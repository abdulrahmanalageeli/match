import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createDatabase, addUser, asMember, asService } from './harness.mjs';
import { seedCommunicationMember } from './communication-fixture.mjs';

async function user(db, name) { const u = { id: randomUUID(), sessionId: randomUUID(), email: name + '@example.invalid' }; await addUser(db, u); return u; }
async function staff(db, role, name) { const u = await user(db, name); await db.query('insert into marriage.staff_accounts(user_id,role,display_name) values($1,$2,$3)', [u.id, role, name]); return u; }
async function asStaff(db, u, sql, params = []) {
  await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ sub: u.id, session_id: u.sessionId, role: 'authenticated', aal: 'aal2' })]);
  await db.exec('set role authenticated');
  try { return (await db.query(sql, params)).rows[0].result; } finally { await db.exec('reset role'); }
}
const count = async (db, sql, params = []) => (await db.query(sql, params)).rows[0].n;

test('a suspected-minor report hides the profile at once, ranks first and alerts safety staff', async () => {
  const db = await createDatabase();
  try {
    const reporter = await user(db, 'reporter'), reported = await user(db, 'reported');
    await seedCommunicationMember(db, reporter, 'woman'); await seedCommunicationMember(db, reported, 'man');
    const owner = await staff(db, 'owner', 'مالك'), reviewer = await staff(db, 'reviewer', 'مراجع'), support = await staff(db, 'support', 'دعم');
    await db.query('insert into marriage.reports(member_id,reported_id,reason) values($1,$2,$3)', [reporter.id, reported.id, 'إساءة أو ضغط غير مرغوب']);
    assert.equal(await count(db, 'select count(*)::int n from marriage.staff_alerts'), 0, 'ordinary reports do not page staff');
    const report = randomUUID();
    await db.query('delete from marriage.reports');
    await db.query('insert into marriage.reports(id,member_id,reported_id,reason) values($1,$2,$3,$4)', [report, reporter.id, reported.id, 'يُشتبه أن العضو دون ١٨ عامًا\nيبدو صغيرًا جدًا']);
    assert.equal((await db.query('select paused from marriage.members where id=$1', [reported.id])).rows[0].paused, true);
    assert.equal(await count(db, "select count(*)::int n from marriage.safety_holds where kind='suspected_minor'"), 1);
    const queue = await asStaff(db, owner, "select marriage.admin_reports('open',null) as result");
    assert.equal(queue[0].minor, true); assert.equal(queue[0].urgent, true);
    const detail = await asStaff(db, owner, 'select marriage.admin_member($1) as result', [reported.id]);
    assert.equal(detail.safetyHold.kind, 'suspected_minor'); assert.equal(detail.legalHold, false);
    const ownerInbox = await asStaff(db, owner, "select public.wudayn_staff_alerts('list') as result");
    assert.equal(ownerInbox.unread, 1); assert.equal(ownerInbox.items[0].kind, 'minor_report');
    assert.doesNotMatch(JSON.stringify(ownerInbox.items[0]), /عضو اختبار|يبدو صغيرًا/, 'alerts carry no names or report text');
    assert.equal((await asStaff(db, reviewer, "select public.wudayn_staff_alerts('list') as result")).items.length, 0);
    assert.equal((await asStaff(db, support, "select public.wudayn_staff_alerts('list') as result")).items.length, 0);
    await asStaff(db, owner, "select public.wudayn_staff_alerts('seen') as result");
    assert.equal((await asStaff(db, owner, "select public.wudayn_staff_alerts('list') as result")).unread, 0);
    await db.query('update marriage.members set paused=false where id=$1', [reported.id]);
    assert.equal(await count(db, 'select count(*)::int n from marriage.safety_holds'), 0, 'resuming clears the automatic hold');
  } finally { await db.close(); }
});

test('legal hold is owner-only, audited, and blocks every deletion path', async () => {
  const db = await createDatabase();
  try {
    const member = await user(db, 'held'); await seedCommunicationMember(db, member, 'woman');
    const owner = await staff(db, 'owner', 'مالك'), moderator = await staff(db, 'moderator', 'مشرف');
    await assert.rejects(asStaff(db, moderator, "select public.wudayn_admin_legal_hold($1,'place','طلب رسمي من جهة مختصة') as result", [member.id]), /صلاحية/);
    await assert.rejects(asStaff(db, owner, "select public.wudayn_admin_legal_hold($1,'place','قص') as result", [member.id]), /سببًا/);
    const held = await asStaff(db, owner, "select public.wudayn_admin_legal_hold($1,'place','طلب رسمي من جهة مختصة') as result", [member.id]);
    assert.equal(held.held, true); assert.equal(held.placedBy, 'مالك');
    assert.equal(await count(db, "select count(*)::int n from marriage.staff_audit where action='legal_hold_place'"), 1);
    await assert.rejects(asMember(db, member.id, member.sessionId, () => db.query('select public.marriage_delete_account()')), /تعذّر حذف الحساب/);
    await assert.rejects(db.query('delete from auth.users where id=$1', [member.id]), /تعذّر حذف الحساب/);
    assert.equal(await count(db, 'select count(*)::int n from marriage.members where id=$1', [member.id]), 1);
    await asStaff(db, owner, "select public.wudayn_admin_legal_hold($1,'release','انتهى الطلب الرسمي') as result", [member.id]);
    await asMember(db, member.id, member.sessionId, () => db.query('select public.marriage_delete_account()'));
    assert.equal(await count(db, 'select count(*)::int n from marriage.members where id=$1', [member.id]), 0);
  } finally { await db.close(); }
});

test('support requests alert support staff; the worker delivers once and drops dead subscriptions', async () => {
  const db = await createDatabase();
  try {
    const member = await user(db, 'asker'), helper = await staff(db, 'support', 'دعم');
    await asStaff(db, helper, "select public.wudayn_staff_alerts('subscribe',$1) as result", [{ endpoint: 'https://web.push.apple.com/abc123abc123', keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) } }]);
    await asMember(db, member.id, member.sessionId, () => db.query("select public.marriage_support('create',$1)", [{ category: 'safety', subject: 'مساعدة عاجلة', body: 'أحتاج مساعدة في موضوع خصوصية.', clientId: randomUUID() }]));
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select public.wudayn_staff_alert_batch()'), /permission/i);
    await db.exec('reset role');
    const batch = await asService(db, () => db.query('select public.wudayn_staff_alert_batch() as result')).then(r => r.rows[0].result);
    const safety = batch.find(a => a.kind === 'safety_support');
    assert.ok(safety); assert.equal(safety.subscriptions.length, 1);
    await asService(db, () => db.query('select public.wudayn_staff_alert_done($1,$2,$3)', [[safety.id], [], ['https://web.push.apple.com/abc123abc123']]));
    const again = await asService(db, () => db.query('select public.wudayn_staff_alert_batch() as result')).then(r => r.rows[0].result);
    assert.equal(again.some(a => a.id === safety.id), false);
    assert.equal(await count(db, 'select count(*)::int n from marriage.staff_push_subscriptions'), 0);
  } finally { await db.close(); }
});

test('leave reasons are anonymous and bounded; acquisition keeps first touch; owner insights summarise both', async () => {
  const db = await createDatabase();
  try {
    const member = await user(db, 'leaver'); await seedCommunicationMember(db, member, 'man');
    const owner = await staff(db, 'owner', 'مالك'), moderator = await staff(db, 'moderator', 'مشرف');
    const call = (sql, params) => asMember(db, member.id, member.sessionId, () => db.query(sql, params));
    await call("select public.wudayn_leave_reason('delete','married')");
    await assert.rejects(call("select public.wudayn_leave_reason('delete','because')"), /check|violat/i);
    assert.equal(await count(db, 'select count(*)::int n from marriage.leave_reasons'), 1);
    assert.deepEqual(Object.keys((await db.query('select * from marriage.leave_reasons')).rows[0]).sort(), ['created_at', 'id', 'kind', 'reason']);
    await call('select public.wudayn_acquisition($1)', [{ source: 'TikTok', campaign: 'launch_dec', ref: 'NOURA22' }]);
    await call('select public.wudayn_acquisition($1)', [{ source: 'instagram', heardAbout: 'friend_family' }]);
    const row = (await db.query('select * from marriage.member_acquisition')).rows[0];
    assert.equal(row.source, 'tiktok'); assert.equal(row.campaign, 'launch_dec'); assert.equal(row.heard_about, 'friend_family');
    const other = await user(db, 'other'); await seedCommunicationMember(db, other, 'woman');
    await assert.rejects(asMember(db, other.id, other.sessionId, () => db.query('select public.wudayn_acquisition($1)', [{ source: 'bad source!' }])), /غير صالحة/);
    await assert.rejects(asMember(db, other.id, other.sessionId, () => db.query('select public.wudayn_acquisition($1)', [{ heardAbout: 'radio' }])), /غير صالحة/);
    await assert.rejects(asStaff(db, moderator, 'select public.wudayn_admin_insights(30) as result'), /صلاحية/);
    const insights = await asStaff(db, owner, 'select public.wudayn_admin_insights(30) as result');
    assert.equal(insights.leave[0].reason, 'married'); assert.equal(insights.sources.find(s => s.source === 'friend_family')?.count, 1);
    assert.equal(insights.aiThreshold, 2000); assert.equal(insights.waiting.reportsOpen, 0);
    await asStaff(db, owner, 'select public.wudayn_admin_ai_threshold(60) as result');
    await db.query("insert into marriage.ai_usage(owner_key,feature) select 'member:x','opener' from generate_series(1,61)");
    const batch = await asService(db, () => db.query('select public.wudayn_staff_alert_batch() as result')).then(r => r.rows[0].result);
    assert.equal(batch.filter(a => a.kind === 'ai_spend').length, 1);
    await asService(db, () => db.query('select public.wudayn_staff_alert_batch()'));
    assert.equal(await count(db, "select count(*)::int n from marriage.staff_alerts where kind='ai_spend'"), 1, 'one spend alert per day');
  } finally { await db.close(); }
});

test('saved replies are readable by support staff and editable only by the owner', async () => {
  const db = await createDatabase();
  try {
    const owner = await staff(db, 'owner', 'مالك'), helper = await staff(db, 'support', 'دعم'), reviewer = await staff(db, 'reviewer', 'مراجع');
    const list = await asStaff(db, helper, "select public.wudayn_support_templates('list') as result");
    assert.ok(list.length >= 6);
    await assert.rejects(asStaff(db, helper, "select public.wudayn_support_templates('save',$1) as result", [{ title: 'جديد', body: 'نص الرد الجاهز' }]), /صلاحية/);
    await assert.rejects(asStaff(db, reviewer, "select public.wudayn_support_templates('list') as result"), /صلاحية/);
    const saved = await asStaff(db, owner, "select public.wudayn_support_templates('save',$1) as result", [{ title: 'التحقق', body: 'نراجع طلب التحقق خلال يومي عمل.', sort: 1 }]);
    assert.equal(saved[0].title, 'التحقق');
    await asStaff(db, owner, "select public.wudayn_support_templates('delete',$1) as result", [{ id: saved[0].id }]);
    assert.equal((await asStaff(db, helper, "select public.wudayn_support_templates('list') as result")).length, list.length);
  } finally { await db.close(); }
});
