import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { isolateCommunityServices } from './fixtures/isolated-community-services.mjs';
import { boundedFamilyPayload, createDemoFamily, familyChatRoom, familyInviteUrl, familyPublicOrigin, familyShareText, validFamilyToken, unwrapFamilyResult } from '../src/family/model.ts';

const compile = async path => isolateCommunityServices(ts.transpileModule(await readFile(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
const url = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
const model = JSON.stringify(new URL('../src/family/model.ts', import.meta.url).href);
const rewrite = source => source.replaceAll("'../family/model'", model).replaceAll("'./model'", model).replaceAll("'../readiness/model'", JSON.stringify(new URL('../src/readiness/model.ts', import.meta.url).href));
const dataUrl = url(rewrite(await compile('../src/community/data.ts'))
  .replace("'../profile/profileOptions'",JSON.stringify(new URL('../src/profile/profileOptions.ts',import.meta.url).href))
 .replace("'./simulation'",JSON.stringify(new URL('../src/community/simulation.ts',import.meta.url).href))
 .replace(/import\s*\{[^}]+\}\s*from ["']\.\.\/ai\/client["'];?/, "const requestAi=async()=>{throw Error('offline')};")
 .replace(/import\s*\{[^}]+\}\s*from ["']\.\.\/verification\/client["'];?/, 'const manualVerificationSource=()=>({});')
  .replace(/import\s*\{[^}]+\}\s*from ["']\.\.\/cloud["'];?/g, '')
  .replace(/import\s*\{[^}]+\}\s*from ["']\.\/updates["'];?/, '')
  .replace('"../compatibility/model"', JSON.stringify(new URL('../src/compatibility/model.ts', import.meta.url).href))
  .replace('"../beena/model"', JSON.stringify(new URL('../src/beena/model.ts', import.meta.url).href))
  .replace('"../compatibility/personality"', JSON.stringify(new URL('../src/compatibility/personality.ts', import.meta.url).href))
  + '\nconst cloud={}; const callRpc=(...args)=>globalThis.__familyRpc(...args); class CloudError extends Error{} const privateUpdates=()=>()=>()=>{};');
const { cloudCommunity, demoCommunity, demoProfile } = await import(dataUrl);
const { pairSource, testProfile } = await import(url(rewrite(await compile('../src/testing/pair.ts'))
  .replace(/import\s*\{[^}]+\}\s*from ["']\.\.\/ai\/client["'];?/, "const requestAi=async()=>{throw Error('offline')};")
 .replace(/import\s*\{[^}]+\}\s*from ["']\.\.\/verification\/client["'];?/, 'const manualVerificationSource=()=>({});')
  .replace("'../community/data'", JSON.stringify(dataUrl))
  .replace("'../compatibility/model'", JSON.stringify(new URL('../src/compatibility/model.ts', import.meta.url).href))
  .replace("'../beena/model'", JSON.stringify(new URL('../src/beena/model.ts', import.meta.url).href))
  .replace(/import\s*\{[^}]+\}\s*from ['"]\.\.\/deployment['"];?/, "const marriageProjectUrl='https://test.invalid'; const marriagePublishableKey='public-test-key';")));

test('family invitation uses fragment only and rejects malformed tokens', () => {
  const token = 'ab'.repeat(32), link = new URL(familyInviteUrl(token, 'https://nisfayn-preview.vercel.app'));
  assert.equal(link.search, '?family=1'); assert.equal(link.hash, '#invite=' + token);
  assert.equal(link.pathname, '/'); assert.equal(link.search.includes(token), false);
  for (const invalid of ['123', 'g'.repeat(64), '<script>', token + 'x']) assert.equal(validFamilyToken(invalid), false);
  assert.throws(() => familyInviteUrl('short', 'https://example.test'));
});
test('native and local origins fall back to the public web page; the secret stays in the fragment', () => {
  const token = 'ab'.repeat(32);
  for (const base of ['', 'null', 'capacitor://localhost', 'http://localhost:5173', 'https://localhost', 'https://127.0.0.1', 'https://192.168.1.2', 'https://user:secret@example.test', 'javascript:alert(1)']) {
    assert.equal(familyInviteUrl(token, base), familyPublicOrigin + '/?family=1#invite=' + token, base);
  }
  assert.equal(familyInviteUrl(token, 'https://family.example.test/path?x=1'), 'https://family.example.test/?family=1#invite=' + token);
  assert.match(familyShareText('سارة'), /أهل سارة/); assert.doesNotMatch(familyShareText('سارة'), /ab{3}/);
});
test('invitations accept only known relationships and messages stay bounded', () => {
  assert.deepEqual(boundedFamilyPayload('invite', { connectionId: 'match', relationship: 'mother', role: 'admin', replaceInviteId: 'old' }), { connectionId: 'match', relationship: 'mother', replaceInviteId: 'old' });
  for (const relationship of ['cousin', '', undefined, '__proto__']) assert.throws(() => boundedFamilyPayload('invite', { connectionId: 'match', relationship }), /من تدعو/);
  assert.throws(() => boundedFamilyPayload('send', { body: ' '.repeat(20) }));
  assert.throws(() => boundedFamilyPayload('send', { body: 'x'.repeat(1001) }));
  assert.deepEqual(boundedFamilyPayload('send', { roomId: 'room', body: ' أهلا ', clientId: 'one', senderId: 'forged' }), { roomId: 'room', body: 'أهلا', clientId: 'one' });
  assert.throws(() => unwrapFamilyResult({ error: 'انتهت صلاحية الدعوة', code: 'invalid_invite' }), /انتهت/);
  const room = familyChatRoom({ id: 'r', status: 'waiting', canRead: false, unread: 0, participants: [] }, 'match');
  assert.equal(room.status, 'pending'); assert.equal(room.canSend, false); assert.equal(room.title, 'غرفة الأهل');
});
test('local demo creates invitations but never invents a relative who joined', async () => {
  let active = true;
  const request = createDemoFamily(id => active && id === 'accepted' ? { id: 'peer', name: 'عضو تجريبي' } : null, () => 'عضو', () => {});
  const empty = await request('match_state', { connectionId: 'accepted' });
  assert.equal(empty.available, true); assert.equal(empty.room, null); assert.deepEqual(empty.myFamily, []);
  const invite = await request('invite', { connectionId: 'accepted', relationship: 'father' });
  assert.match(invite.token, /^[0-9a-f]{64}$/); assert.equal(invite.state.room.status, 'waiting'); assert.equal(invite.state.invites.length, 1);
  assert.deepEqual(invite.state.myFamily, []); assert.equal(invite.state.peerInvited, false);
  await request('invite', { connectionId: 'accepted', relationship: 'mother' }); await request('invite', { connectionId: 'accepted', relationship: 'brother' });
  await assert.rejects(request('invite', { connectionId: 'accepted', relationship: 'sister' }), /ثلاثة/);
  await assert.rejects(request('send', { roomId: 'x', body: 'مرحبا' }), /معاينة محلية/);
  active = false; assert.equal((await request('match_state', { connectionId: 'accepted' })).available, false);
  active = true; assert.equal((await request('match_state', { connectionId: 'accepted' })).invites.length, 0);
});
test('member family RPC stays user-bound; family data never becomes a discovery profile', async t => {
  const calls = []; globalThis.window = { setTimeout, clearTimeout }; globalThis.__familyRpc = async (...args) => { calls.push(args); return {}; };
  t.after(() => { delete globalThis.window; delete globalThis.__familyRpc; });
  const member = cloudCommunity('owner');
  await member.family('state', { connectionId: 'match' });
  assert.equal(calls[0][0], 'marriage_family'); assert.deepEqual(calls[0][1], { action: 'state', payload: { connectionId: 'match' } }); assert.equal(calls[0][2], 'owner');
  await member.shareFamilyContact('match', '+966112345678', {closeNow:true, allowRematch:true});
  await member.familyContact('match');
  assert.deepEqual(calls[1].slice(0,3), ['marriage_share_family_contact', {selected_request:'match',family_phone:'+966112345678',close_now:true,allow_rematch:true}, 'owner']);
  assert.deepEqual(calls[2].slice(0,3), ['marriage_family_contact', {selected_request:'match'}, 'owner']);
  const demo = demoCommunity(() => demoProfile); const people = await demo.discover({ mode: 'all' });
  assert(people.every(person => !('familyLinks' in person) && !('familyRooms' in person) && !('guardian' in person)));
});
test('paired family RPC overrides injected action and carries the private session', async t => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (_url, init) => { calls.push(JSON.parse(init.body)); return new Response('{}', { headers: { 'Content-Type': 'application/json' } }); };
  t.after(() => { globalThis.fetch = original; });
  const profile = testProfile('reham'), source = pairSource({ actor: 'reham', session: 'private-session', profile, profileRevision: 'test' }, () => profile).source;
  assert.equal(source.familyEligibleConnection('tester-pair'), true); assert.equal(source.familyEligibleConnection('fictional'), false);
  await source.family('state', { action: 'delete_family' });
  assert.deepEqual(calls, [{ action: 'family', session: 'private-session', payload: { action: 'state' } }]);
});
test('a relative joins with a name only, keeps an isolated session, and RPCs stay bound to that relative', async t => {
  const calls = []; let sessionUser = 'relative';
  const fake = { auth: { getSession: async () => ({ data: { session: { user: { id: sessionUser } } } }), setSession: async value => { calls.push({ setSession: value }); return { data: { session: { user: { id: 'relative' } } }, error: null }; }, signOut: async () => { calls.push({ logout: true }); return { error: null }; } },
    rpc: (name, args) => { calls.push({ name, args }); return { abortSignal: async () => ({ data: name === 'marriage_family_invite' ? { inviterName: 'عضو', relationship: 'father' } : { role: 'guardian', rooms: [] }, error: null }) }; } };
  globalThis.__familyCreateClient = (host, key, options) => { calls.push({ host, key, options }); return fake; };
  globalThis.__familyEnv = {};
  const original = globalThis.fetch; let response = { ok: true, session: { access_token: 'a', refresh_token: 'r' } }, status = 200;
  globalThis.fetch = async (target, init) => { calls.push({ fetch: String(target), body: JSON.parse(init.body), credentials: init.credentials }); return new Response(JSON.stringify(response), { status, headers: { 'Content-Type': 'application/json' } }); };
  t.after(() => { delete globalThis.__familyCreateClient; delete globalThis.__familyEnv; globalThis.fetch = original; });
  const compiled = rewrite(await compile('../src/family/client.ts'))
    .replace(/import\s*\{[^}]+\}\s*from ['"]@supabase\/supabase-js['"];?/, 'const createClient=(...args)=>globalThis.__familyCreateClient(...args);')
    .replace(/import\s*\{[^}]+\}\s*from ['"]\.\.\/session['"];?/, 'const authStorage={};')
    .replace("'../deployment'", JSON.stringify(new URL('../src/deployment.ts', import.meta.url).href))
    .replaceAll('import.meta.env', 'globalThis.__familyEnv');
  const client = await import(url(compiled));
  const token = 'AB'.repeat(32);
  assert.equal(await client.familyInvitePreview('short'), null);
  assert.equal((await client.familyInvitePreview(token)).relationship, 'father');
  assert.equal(calls[0].options.auth.storageKey, 'nisfayn-family-sb-wupkifqbwhhebwrgvwai.supabase.co'); assert.equal(calls[0].options.auth.detectSessionInUrl, false);
  assert.deepEqual(calls[1], { name: 'marriage_family_invite', args: { invite_token: token.toLowerCase() } });
  assert.equal(await client.joinFamily(token, '  أبو فهد '), 'relative');
  const sent = calls.find(call => call.fetch);
  assert.match(sent.fetch, /\/functions\/v1\/family-join$/); assert.equal(sent.credentials, 'omit');
  assert.deepEqual(sent.body, { token: token.toLowerCase(), displayName: 'أبو فهد', adult: true, consentVersion: 'family-v1' });
  assert.deepEqual(calls.find(call => call.setSession).setSession, { access_token: 'a', refresh_token: 'r' });
  await client.guardianFamilyRequest('relative')('match_state');
  assert.equal(calls.at(-1).name, 'marriage_family');
  sessionUser = 'someone-else'; const count = calls.length; await assert.rejects(client.guardianFamilyRequest('relative')('match_state'), /انتهت جلستك/); assert.equal(calls.length, count);
  response = { error: 'انتهت صلاحية الدعوة أو استُخدمت.' }; status = 410; await assert.rejects(client.joinFamily(token, 'أبو فهد'), /انتهت صلاحية/);
});
