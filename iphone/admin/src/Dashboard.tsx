import { lazy, Suspense } from 'react';
const PublicationAdmin = lazy(() => import('./PublicationAdmin').then(m => ({ default: m.PublicationAdmin })));
const LaunchAnalytics = lazy(() => import('./LaunchAnalytics').then(m => ({ default: m.LaunchAnalytics })));
const MemberSignals = lazy(() => import('./LaunchAnalytics').then(m => ({ default: m.MemberSignals })));
const MemberOperations = lazy(() => import('./MemberOperations').then(m => ({ default: m.MemberOperations })));
const ConductAdmin = lazy(() => import('./ConductAdmin').then(m => ({ default: m.ConductAdmin })));
const FamilyBridgeAdmin = lazy(() => import('./FamilyBridge').then(m => ({ default: m.FamilyBridgeAdmin })));
const VerificationAdmin = lazy(() => import('./Verification').then(m => ({ default: m.VerificationAdmin })));
const PortraitReview = lazy(() => import('./PortraitReview').then(m => ({ default: m.PortraitReview })));
const SupportAdmin = lazy(() => import('./Support').then(m => ({ default: m.SupportAdmin })));
const DeletedPhoneBlock = lazy(() => import('./DeletedPhoneBlock').then(m => ({ default: m.DeletedPhoneBlock })));
import {MembershipControls,MemberLookup} from './MembershipControls';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Activity, ArrowDownLeft, ArrowLeft, ArrowUpRight, BarChart3, MoreHorizontal, BellRing, HeartPulse, Scale, Bell, Check, CheckCircle2, ChevronLeft, ClipboardCheck, FileClock, Flag, Gavel, HeartHandshake, LayoutDashboard, LifeBuoy, LogOut, Megaphone, RefreshCw, SearchCheck, ShieldCheck, UserCog, Users, X } from 'lucide-react';
import { Brand } from './Auth';
import { since, overdue } from './time';
const StaffAlerts = lazy(() => import('./StaffAlerts').then(m => ({ default: m.StaffAlerts })));
const Insights = lazy(() => import('./Insights').then(m => ({ default: m.Insights })));
import heroEmblem from './assets/wudayn-emblem.webp?url';
import { AccountControls } from './AccountControls';
import { InterviewReview } from './InterviewReview';
import { RegistrationScreeningPanel } from './RegistrationScreening';
import { call, AdminError, friendly, mode } from './client';
import type { Access, AdminApi, AuditRow, MemberDetail, MemberRow, Operations, Overview, ReportAction, ReportRow, ReviewAction, StaffRole } from './types';

type Page = 'alerts' | 'insights' | 'analytics' | 'memberOps' | 'publishing' | 'conduct' | 'overview' | 'applications' | 'reports' | 'audit' | 'operations' | 'family' | 'verification' | 'support';
const titles: Record<Page, string> = { alerts:'تنبيهات الفريق', insights:'الصحة والنمو', analytics:'مؤشرات الإطلاق', memberOps:'خدمة الأعضاء', publishing:'النشر والتحديثات', conduct:'التنبيهات والمراجعة', overview: 'نظرة عامة', applications: 'الحسابات والعضوية', reports: 'البلاغات', audit: 'سجل الإجراءات', operations: 'التشغيل والمتابعة', family: 'جسر الأهل', verification: 'التحقق والشارات', support: 'طلبات المساعدة' };
const roleNames: Record<string, string> = { support:'أخصائي دعم الأعضاء', owner: 'مالك مساحة الإدارة', reviewer: 'مراجع العضوية', moderator: 'مشرف السلامة', database: 'إدارة قاعدة البيانات', invitation: 'تفعيل حساب الفريق' };
const actionNames: Record<string, string> = { membership_managed:"إدارة العضوية ولونا", approve: 'اعتماد العضوية', suspend: 'تعليق الحساب', restore: 'رفع التعليق', return_pending: 'إعادة للمراجعة', pause: 'إيقاف الظهور', resume: 'استئناف الظهور', edit_profile: 'تعديل الملف', grant_access: 'منح وصول مجاني', revoke_access: 'إلغاء الوصول المجاني', set_dummy: 'تغيير تصنيف الحساب', assign_self: 'استلام البلاغ', resolve: 'إغلاق البلاغ', reopen: 'إعادة فتح البلاغ', member_viewed: 'مراجعة الملف', staff_granted: 'تفعيل صلاحية', staff_changed: 'تعديل صلاحية', staff_removed: 'إزالة صلاحية', staff_invited: 'حجز صلاحية', staff_invitation_claimed: 'تفعيل الحجز', staff_invitation_changed: 'تحديث حجز الصلاحية', staff_invitation_removed: 'إزالة حجز الصلاحية' };
Object.assign(actionNames, { family_link_approved: 'اعتماد ربط الأهل', family_link_rejected: 'رفض طلب ربط الأهل', family_link_revoked: 'سحب اعتماد ربط الأهل' });
Object.assign(actionNames,{luna_transcript_reviewed:'مراجعة حوار لونا بإذن العضو',registration_phase_updated:'مرحلة التسجيل المبكر',membership_promotion:'تحديث عرض العضوية',release_policy_updated:'تعديل التحديثات والصيانة',publication_created:'نشر تحديث',publication_corrected:'تصحيح منشور',publication_withdrawn:'سحب منشور',luna_search_paused:'إيقاف بحث لونا',luna_search_resumed:'استعادة بحث لونا'});
actionNames.release_phone_block = 'رفع حظر رقم حساب محذوف';
Object.assign(actionNames, { legal_hold_place: 'تفعيل الحفظ القانوني', legal_hold_release: 'رفع الحفظ القانوني', legal_hold_view: 'الاطلاع على الحفظ القانوني', ai_threshold_updated: 'تعديل حد تنبيه الذكاء الاصطناعي' });
actionNames.registration_review_cleared = 'إغلاق متابعة التسجيل';
Object.assign(actionNames, { view_evidence: 'فتح رسالة مرفقة ببلاغ', verification_approve: 'اعتماد تحقق يدوي', verification_reject: 'رفض طلب التحقق', verification_request_changes: 'طلب استكمال التحقق', verification_revoke: 'سحب شارة التحقق', verification_evidence_viewed: 'فتح مستند تحقق خاص', verification_evidence_access: 'فتح مستند تحقق خاص' });
const number = new Intl.NumberFormat('ar-SA');
const date = (value: string | null) => value ? new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value)) : '—';
const initials = (name: string | null) => name?.trim().slice(0, 1) || 'ن';

function Empty({ title, children }: { title: string; children?: ReactNode }) { return <div className="empty"><span><CheckCircle2 size={27} /></span><h3>{title}</h3><p>{children}</p></div>; }
function Loading() { return <div className="list-loading" role="status" aria-label="جارٍ تحميل البيانات"><span className="skeleton" /><span className="skeleton" /><span className="skeleton" /></div>; }
function Lazy({ children }: { children: ReactNode }) { return <Suspense fallback={<Loading />}>{children}</Suspense>; }
function Notice({ error, children }: { error?: boolean; children: ReactNode }) { return <p className={error ? 'notice error' : 'notice'} role={error ? 'alert' : 'status'}>{children}</p>; }
const registrationReasons: Record<string, string> = {
  repeat_registration: 'ارتباط برقم جوال أو جهاز سبق ربطه بحساب موقوف. تحقّق من السياق قبل اتخاذ قرار.',
  application_changed: 'تغيّرت بيانات الطلب أو الصورة أثناء التحقق. راجع أحدث نسخة قبل القرار.',
  photo_review: 'تحتاج صورة الملف إلى مراجعة المطابقة.',
  open_safety_report: 'يوجد بلاغ سلامة مفتوح يحتاج إلى مراجعة.',
  phone_unverified: 'لم يكتمل توثيق رقم الجوال.',
  readiness_unconfirmed: 'تحتاج إجابات الجاهزية واتفاق العضوية إلى تأكيد.',
  assessment_unconfirmed: 'لم يتأكّد اكتمال تقييم التوافق.',
  consent_unconfirmed: 'لم يتأكّد تسجيل الموافقات المطلوبة.',
  eligibility_unconfirmed: 'تعذّر التحقّق من استيفاء شروط التسجيل.',
  family_managed: 'حساب عائلي سجّله أحد الأقارب. تحقّق من علم صاحب الملف وموافقته قبل القبول.',
  profile_contact_details: 'في نص الملف وسيلة تواصل (رقم أو حساب أو دعوة للتواصل خارج وُدَين). راجع النص قبل القبول.',
  screening_hold: 'علّق فحص الطلب هذا الحساب (حساب آخر لنفس الشخص، أو ملاحظة حمراء من لونا، أو عدة علامات تحذير معًا). افتح «فحص الطلب» لمعرفة السبب. العضو يعرف أن حسابه بانتظار موافقة الإدارة.',
};
function canCloseRegistrationReview(row: MemberRow, role: StaffRole) {
  return role !== 'moderator' && row.status === 'approved' && !row.suspended && !row.applicationReviewResolvedAt && !!row.applicationReviewReasons?.length;
}
function Badge({ member }: { member: MemberRow }) { return <span className={'badge ' + (member.suspended || (member.status === 'pending' && member.applicationReviewReasons?.includes('screening_hold')) ? 'rose' : member.status === 'approved' ? 'green' : 'gold')}>{member.suspended ? 'معلّق' : member.status === 'approved' ? (member.applicationDecision === 'automatic' ? 'معتمد تلقائيًا' : 'معتمد') : member.status === 'pending' ? (member.applicationDecision === 'awaiting_photo' ? 'بانتظار الصورة' : member.applicationReviewReasons?.includes('screening_hold') ? 'علّقه الفحص' : 'بانتظار المراجعة') : 'مسودة'}</span>; }
function AccountTags({ member }: { member: MemberRow }) { return <span className="account-tags"><Badge member={member}/>{member.isDummy && <span className="badge dummy">حساب تجريبي</span>}{member.paused && <span className="badge gold">الظهور متوقف</span>}</span>; }

function Modal({ title, close, busy, children, sheet }: { title: string; close: () => void; busy?: boolean; children: ReactNode; sheet?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const element = ref.current!, previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    element.showModal(); heading.current?.focus({ preventScroll: true });
    return () => { element.close(); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  return <dialog ref={ref} className={sheet ? 'detail-sheet more-sheet' : 'detail-sheet'} dir="rtl" aria-labelledby="detail-title" onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <header className="sheet-head"><h2 id="detail-title" ref={heading} tabIndex={-1}>{title}</h2><button className="icon-button close-button" aria-label="إغلاق" onClick={close} disabled={busy}><X size={20} /></button></header>
    <div className="sheet-body">{children}</div>
  </dialog>;
}

function MemberSheet({ id, api, role, close, completed, onError, openOps, live }: { live:boolean;openOps:()=>void; id: string; api: AdminApi; role: StaffRole; close: () => void; completed: () => void; onError: (e: unknown) => void }) {
  const [detail, setDetail] = useState<MemberDetail | null>(null), [error, setError] = useState(''), [attempt, setAttempt] = useState(0), [busy, setBusy] = useState(false);
  const [action, setAction] = useState<ReviewAction | 'registration_review_cleared'>('approve'), [reason, setReason] = useState(''), [verified, setVerified] = useState(false);
  const intent = useRef<{ fingerprint: string; id: string } | null>(null);
  useEffect(() => {
    let live = true; setDetail(null); setError(''); setVerified(false); setReason('');
    void api.member(id).then(value => { if (live) { setDetail(value); setAction(canCloseRegistrationReview(value, role) ? 'registration_review_cleared' : value.suspended ? 'restore' : value.status === 'pending' && role !== 'moderator' ? 'approve' : role === 'reviewer' ? 'return_pending' : 'suspend'); } }, problem => { if (live) { setError(friendly(problem)); onError(problem); } });
    return () => { live = false; };
  }, [id, api, attempt, role, onError]);
  const actions: (ReviewAction | 'registration_review_cleared')[] = detail ? [
    ...(canCloseRegistrationReview(detail, role) ? ['registration_review_cleared' as const] : []),
    ...(!detail.suspended && detail.status === 'pending' && role !== 'moderator' ? ['approve' as const] : []),
    ...(!detail.suspended && detail.status !== 'pending' && role !== 'moderator' ? ['return_pending' as const] : []),
    ...(role !== 'reviewer' ? [detail.suspended ? 'restore' as const : 'suspend' as const] : []),
    ...(role === 'owner' ? [detail.paused ? 'resume' as const : 'pause' as const] : []),
  ] : [];
  const basics = detail?.marriageBasics;
  const conductSuspension = Boolean(live && detail && !detail.isDummy && detail.accountSource !== 'pair_test' && role !== 'reviewer' && action === 'suspend');
  const publicFacts = basics ? [
    ['الطول', basics.heightCm == null ? undefined : `${number.format(basics.heightCm)} سم`],
    ['الوزن', basics.weightKg == null ? undefined : `${number.format(basics.weightKg)} كجم`],
    ['الجنسية', basics.nationality],
    ['الخلفية القبلية', basics.tribalBackground && { tribal: 'قبلي', non_tribal: 'غير قبلي', prefer_not_to_say: 'يفضّل عدم الإفصاح' }[basics.tribalBackground]],
    ['القبيلة', basics.tribeName],
    ['الحالة الاجتماعية', basics.maritalStatus && { never_married: 'لم يسبق الزواج', divorced: 'مطلّق / مطلّقة', widowed: 'أرمل / أرملة' }[basics.maritalStatus]],
    ['عدد الأبناء', basics.childrenCount == null ? undefined : number.format(basics.childrenCount)],
    ['التدخين', basics.smoking && { never: 'لا يدخّن', sometimes: 'أحيانًا', yes: 'يدخّن' }[basics.smoking]],
    ['درجة البشرة المختارة', basics.skinTone && `الدرجة ${number.format(Number(basics.skinTone.slice(5)))}`],
    ['اللباس الحالي', basics.dressStyle && { hijab: 'حجاب', niqab: 'نقاب', uncovered: 'دون غطاء رأس' }[basics.dressStyle]],
    ['الموقف من تغيير اللباس', basics.dressFlexibility && { keep: 'أرغب في الاستمرار باختياري الحالي', open_to_discussion: 'منفتحة على النقاش دون التزام بالتغيير', open_to_change: 'منفتحة على التغيير إذا اقتنعت به', prefer_not_to_say: 'أفضل عدم الإفصاح' }[basics.dressFlexibility]],
  ].filter(([, value]) => value != null && value !== '') : [];
  async function submit() {
    if (!detail || conductSuspension || busy || reason.trim().length < 3 || (action === 'approve' && !verified)) return;
    const fingerprint = JSON.stringify([id, action, detail.revision, reason.trim()]);
    if (intent.current?.fingerprint !== fingerprint) intent.current = { fingerprint, id: crypto.randomUUID() };
    setBusy(true); setError('');
    try {
      if (action === 'registration_review_cleared') await api.clearRegistrationReview(id, detail.revision, reason.trim());
      else await api.review(id, action, detail.revision, reason.trim(), intent.current.id);
      completed();
    }
    catch (problem) { setError(friendly(problem)); onError(problem); }
    finally { setBusy(false); }
  }
  return <Modal title={detail?.displayName || 'مراجعة الملف'} close={close} busy={busy}>
    {error && <Notice error>{error}</Notice>}
    {!detail ? error ? <button className="secondary" onClick={() => setAttempt(v => v + 1)}>إعادة المحاولة</button> : <Loading /> : <>
      <div className="member-identity"><span className="avatar large-avatar" aria-hidden="true">{initials(detail.displayName)}</span><div><h3>{detail.displayName}</h3><p>{number.format(detail.age)} عامًا · {detail.city}</p><code dir="ltr" className="member-id">{detail.memberId}</code></div></div>
      <AccountTags member={detail} />
      {detail.accountSource === 'pair_test' && <p className="notice">حساب اختبار خاص. تُطبّق القرارات على الحساب المستخدم في تطبيق الاختبار، ويظل موسومًا بأنه وهمي.</p>}
      {(!live || detail.accountSource !== 'discovery_demo') && role !== 'moderator' && api.registrationScreening && <RegistrationScreeningPanel key={'screening:' + id} id={id} api={api} open={detail.status === 'pending' && !!detail.applicationReviewReasons?.includes('screening_hold')} />}
      {detail.accountSource !== 'discovery_demo' && role !== 'moderator' && <InterviewReview key={id} id={id} api={api} onError={onError} />}
      {detail.accountSource !== 'discovery_demo' && <dl className="member-facts"><div><dt>الوصول للتعارف</dt><dd>{detail.accessActive ? 'مفعّل' : 'غير مفعّل'}</dd></div><div><dt>تاريخ انتهاء الوصول</dt><dd>{date(detail.accessUntil || null)}</dd></div><div><dt>انتهاء منحة الوصول المجاني</dt><dd>{date(detail.manualAccessUntil || null)}</dd></div></dl>}
      <dl className="member-facts"><div><dt>المهنة</dt><dd>{detail.profession}</dd></div>{(detail.submittedAt || detail.accountSource !== 'discovery_demo') && <div><dt>تاريخ التقديم</dt><dd>{date(detail.submittedAt)}</dd></div>}<div><dt>العمر المفضّل للطرف الآخر</dt><dd>{number.format(detail.preferredMinAge)}–{number.format(detail.preferredMaxAge)}</dd></div><div><dt>إشراك الأسرة</dt><dd>{detail.familyPreference || 'لم يُحدد'}</dd></div>{detail.familyManager && <div><dt>متابعة الملف</dt><dd>{detail.familyManager}</dd></div>}</dl>
      {role !== 'moderator' && !!detail.applicationReviewReasons?.length && <section className="quiet-box">
        <strong>{detail.applicationReviewResolvedAt ? 'أُغلقت متابعة التسجيل' : 'سبب إحالة الطلب للفريق'}</strong>
        <ul>{(detail.applicationReviewReasons ?? []).map(code => <li key={code}>{registrationReasons[code] ?? 'يلزم التحقق من بيانات الطلب.'}</li>)}</ul>
        {detail.applicationReviewResolvedAt ? <small>{date(detail.applicationReviewResolvedAt)}</small> : canCloseRegistrationReview(detail, role) && <p>حساب العضو مفعّل أثناء المتابعة.</p>}
      </section>}
      {detail.safetyHold && <p className="notice error" role="status">أُخفي هذا الملف من الاستكشاف تلقائيًا {since(detail.safetyHold.since)} بعد بلاغ اشتباه بعمر دون ١٨. راجع البلاغ، ثم اختر «استئناف الظهور» إن ثبت بلوغه، أو علّق الحساب.</p>}
      {detail.repeatReview && !detail.applicationReviewReasons?.includes('repeat_registration') && <p className="quiet-box">يتشارك هذا الحساب جهازًا أو رقمًا موثّقًا مع حساب موقوف. تحقّق من السياق قبل اتخاذ أي إجراء.</p>}
      <section className="profile-bio"><h3>النبذة الشخصية</h3><p>{detail.bio}</p><div className="interest-list">{detail.interests.map(interest => <span key={interest}>{interest}</span>)}</div></section>
      {(detail.education || detail.marriageIntent) && <dl className="member-facts">
        {detail.education && <div><dt>التعليم</dt><dd>{detail.education}</dd></div>}
        {detail.marriageIntent && <div><dt>النية من التعارف</dt><dd>{detail.marriageIntent}</dd></div>}
      </dl>}
      {!!publicFacts.length && <section className="review-section">
        <h3>تفاصيل الملف العامة</h3><p className="muted">معلومات اختار العضو إضافتها إلى ملفه العام.</p>
        <dl className="member-facts">{publicFacts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd dir="auto">{value}</dd></div>)}</dl>
      </section>}
      {detail.publicAvatar && <section className="review-section">
        <h3>الصورة الرمزية العامة</h3><p className="muted">اختيارات العضو للصورة الرمزية، مستقلة عن تفاصيل المظهر.</p>
        <dl className="member-facts">
          <div><dt>الشكل المختار</dt><dd>{{ hijab: 'حجاب', niqab: 'نقاب', uncovered: 'دون غطاء رأس' }[detail.publicAvatar.style]}</dd></div>
          <div><dt>لون الصورة الرمزية</dt><dd>الدرجة {number.format(Number(detail.publicAvatar.skinTone.slice(5)))}</dd></div>
        </dl>
      </section>}
      {([
        ['ما يبحث عنه العضو', detail.lookingFor],
        ['تصوّره للحياة المشتركة', detail.lifeTogether],
        ['قيمه واحتياجاته الأساسية', detail.valuesStatement],
      ] as const).map(([label, content]) => content ? <section className="profile-bio" key={label}><h3>{label}</h3><p dir="auto">{content}</p></section> : null)}
      {detail.beenaStory && <section className="profile-bio"><h3>قصة بيننا · موقف من الحياة</h3><p className="muted">اختار العضو مشاركة هذه القصة على ملفه. راجع النص قبل اعتماد العضوية.</p><p dir="auto" style={{ whiteSpace: 'pre-wrap' }}>{detail.beenaStory.text}</p></section>}
      {detail.accountSource !== 'discovery_demo' && <section className="review-section quiet-box"><h3><ShieldCheck size={17} /> الموافقة والجاهزية</h3><p>{number.format(detail.answeredTopics)} إجابة مسجّلة · {detail.assessmentVersion}</p><p>آخر موافقة: {date(detail.consentedAt)}</p><small>يعتمد التسجيل على تاريخ الميلاد المُدخل وإقرار العضو ببلوغه ١٨ عامًا. تحقّق من الأهلية عند وجود ما يستدعي المتابعة.</small></section>}
      {!!actions.length && <section className="review-section"><h3>قرار المراجعة</h3><div className="choice-row">{actions.map(choice => <button key={choice} className={action === choice ? 'choice selected' : 'choice'} onClick={() => setAction(choice)} disabled={busy}>{actionNames[choice]}</button>)}</div>
        {action === 'restore' && <p className="muted">يعود الملف للمراجعة. المحادثات السابقة تبقى مغلقة.</p>}{action === 'return_pending' && <p className="muted">يحتاج الحساب اعتمادًا جديدًا قبل العودة للتعارف.</p>}{action === 'pause' && <p className="muted">يتوقف ظهور الحساب في الاكتشاف.</p>}
        {action === 'approve' && <label className="check-label"><input type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)} disabled={busy} />تحققت من أهلية العضو والعمر وفق إجراء الفريق.</label>}
        {conductSuspension ? <Lazy><ConductAdmin key={id} memberId={id} initialKind="suspension" onIssued={completed}/></Lazy> : <>
        <label>سبب القرار<textarea rows={3} value={reason} maxLength={500} onChange={e => setReason(e.target.value)} placeholder="اذكر سببًا واضحًا للمراجعة…" disabled={busy} /></label><small className="muted">يسجَّل اسمك والسبب مع القرار.</small>
        <button className={action === 'suspend' ? 'primary danger' : 'primary'} disabled={busy || reason.trim().length < 3 || (action === 'approve' && !verified)} onClick={() => void submit()}>{busy ? 'جارٍ حفظ القرار…' : 'تأكيد ' + actionNames[action]}<Check size={17} /></button>
        </>}
      </section>}
      {live && role==='owner' && detail.accountSource !== 'discovery_demo' && <><button className="secondary" onClick={openOps}>فتح سجل العضو وخيارات الإصلاح</button><Lazy><MemberSignals memberId={id}/></Lazy></>}
      {role === 'owner' && detail.accountSource !== 'discovery_demo' && api.legalHold && <LegalHoldControl key={id + String(detail.legalHold)} id={id} api={api} held={Boolean(detail.legalHold)} onError={onError} />}
      {role === 'owner' && detail.accountSource !== 'discovery_demo' && <MembershipControls live={live} member={detail} api={api} completed={completed}/>}
      {role === 'owner' && <AccountControls operationalGrants={live&&detail.accountSource!=='pair_test'} key={detail.revision} member={detail} api={api} busy={busy} setBusy={setBusy} completed={completed} onError={onError}/>}
      {error && <button className="text-button" disabled={busy} onClick={() => setAttempt(v => v + 1)}>تحديث الملف ومراجعته مجددًا</button>}
    </>}
  </Modal>;
}

function LegalHoldControl({ id, api, held: initial, onError }: { id: string; api: AdminApi; held: boolean; onError: (e: unknown) => void }) {
  const [held, setHeld] = useState(initial), [reason, setReason] = useState(''), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [open, setOpen] = useState(false);
  async function change() {
    if (busy || reason.trim().length < 5) return; setBusy(true); setMessage('');
    try { const result = await api.legalHold!(id, held ? 'release' : 'place', reason.trim()); setHeld(result.held); setReason(''); setOpen(false); setMessage(result.held ? 'وُضع الحساب تحت الحفظ القانوني. لن يُحذف حتى ترفع الحفظ.' : 'رُفع الحفظ القانوني.'); }
    catch (problem) { setMessage(friendly(problem)); onError(problem); }
    finally { setBusy(false); }
  }
  return <section className="review-section legal-hold"><h3><Scale size={17} aria-hidden="true" /> الحفظ القانوني {held && <span className="badge rose">مفعّل</span>}</h3>
    <p className="muted">{held ? 'لا يمكن حذف هذا الحساب، وتبقى الرسائل المرفقة بالبلاغات محفوظة. لا يظهر للعضو أي إشعار بذلك.' : 'عند طلب رسمي من جهة مختصة أو نزاع قائم: يمنع حذف الحساب ويحفظ الأدلة المرتبطة به. يُسجَّل اسمك والسبب.'}</p>
    {message && <p className="notice" role="status">{message}</p>}
    {open ? <><label>السبب<textarea rows={2} maxLength={500} value={reason} disabled={busy} onChange={event => setReason(event.target.value)} placeholder={held ? 'لماذا يُرفع الحفظ الآن؟' : 'مثال: طلب رسمي رقم … بتاريخ …'} /></label>
      <div className="wd-admin-actions"><button className={held ? 'secondary' : 'primary danger'} disabled={busy || reason.trim().length < 5} onClick={() => void change()}>{held ? 'رفع الحفظ القانوني' : 'تفعيل الحفظ القانوني'}</button><button className="text-button" disabled={busy} onClick={() => setOpen(false)}>إلغاء</button></div></>
      : <button className="secondary fit-button" onClick={() => setOpen(true)}>{held ? 'رفع الحفظ…' : 'تفعيل الحفظ…'}</button>}
  </section>;
}

function ReportSheet({ report, api, close, completed, onError, onMember, canAct, canViewEvidence, reload }: { canViewEvidence: boolean; report: ReportRow; api: AdminApi; close: () => void; completed: () => void; onError: (e: unknown) => void; onMember: () => void; canAct: boolean; reload: () => void }) {
  const [action, setAction] = useState<ReportAction>(report.resolvedAt ? 'reopen' : report.assignedTo ? 'resolve' : 'assign_self');
  const [reason, setReason] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const intent = useRef<{ fingerprint: string; id: string } | null>(null);
  const [excerpt,setExcerpt] = useState('');
  async function viewExcerpt() {
    if (!api.reportExcerpt || busy) return;
    setBusy(true);
    try {
      const evidence = await api.reportExcerpt(report.reportId);
      setExcerpt(evidence ? (evidence.body || (evidence.kind==='photo' ? 'صورة' : evidence.kind==='audio' ? 'رسالة صوتية' : 'النص غير متاح')) + ' · متاح حتى ' + date(evidence.expiresAt) : 'انتهت مدة المرفق.');
    } catch(problem) { setExcerpt(friendly(problem)); onError(problem); }
    finally { setBusy(false); }
  }
  const actions: ReportAction[] = report.resolvedAt ? ['reopen'] : ['assign_self', 'resolve'];
  async function submit() {
    if (!canAct || busy || reason.trim().length < 3) return;
    const fingerprint = JSON.stringify([report.reportId, action, report.revision, reason.trim()]);
    if (intent.current?.fingerprint !== fingerprint) intent.current = { fingerprint, id: crypto.randomUUID() };
    setBusy(true); setError('');
    try { await api.reportAction(report.reportId, action, report.revision, reason.trim(), intent.current.id); completed(); }
    catch (problem) { setError(friendly(problem)); onError(problem); }
    finally { setBusy(false); }
  }
  return <Modal title="مراجعة البلاغ" close={close} busy={busy}><span className={'badge ' + (report.resolvedAt ? 'green' : 'rose')}>{report.resolvedAt ? 'مغلق' : 'مفتوح'}</span>{report.isDummy && <span className="badge dummy report-dummy">وهمي · Dummy</span>}<h3 className="report-person">الحساب المعني · {report.reportedName || 'عضو'}</h3><p className="muted">{date(report.createdAt)} · {report.assignedName ? 'لدى ' + report.assignedName : 'غير مسند'}</p><blockquote className="report-evidence">{report.reason}</blockquote><p className="muted small">هذا نص البلاغ المقدَّم. لا تتيح هذه الشاشة تصفح المحادثات الخاصة.</p>{canViewEvidence && report.hasEvidence && api.reportExcerpt && <><button className="secondary" disabled={busy} onClick={()=>void viewExcerpt()}>عرض الرسالة المرفقة بالبلاغ</button>{excerpt && <blockquote dir="auto">{excerpt}</blockquote>}</>}<button className="secondary" disabled={busy} onClick={onMember}>مراجعة الملف ذي الصلة<ArrowUpRight size={16} /></button>
    {canAct ? <section className="review-section"><h3>خطوة التحقيق</h3><div className="choice-row">{actions.map(value => <button key={value} className={action === value ? 'choice selected' : 'choice'} onClick={() => setAction(value)} disabled={busy}>{actionNames[value]}</button>)}</div><label>سبب الإجراء<textarea rows={3} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} disabled={busy} placeholder="وثّق سبب الإسناد أو نتيجة المراجعة…" /></label>{error && <><Notice error>{error}</Notice><button className="text-button" onClick={reload} disabled={busy}>تحديث قائمة البلاغات</button></>}<button className="primary" onClick={() => void submit()} disabled={busy || reason.trim().length < 3}>{busy ? 'جارٍ الحفظ…' : 'تأكيد ' + actionNames[action]}<Check size={17} /></button></section> : <p className="quiet-box">يتابع هذا البلاغ مشرف آخر. تعديل إسناده متاح لمالك المساحة.</p>}
  </Modal>;
}

function OverviewPanel({ data, navigate, role }: { data: Overview; navigate: (page: Page) => void; role: StaffRole }) {
  const accepted = data.cohorts.reduce((sum, row) => sum + Number(row.accepted), 0), formal = data.cohorts.reduce((sum, row) => sum + Number(row.formal), 0);
  const tasks = [
    ...(role !== 'moderator' ? [{ page: 'applications' as Page, count: data.counts.pendingApplications, title: 'طلبات بانتظار المراجعة', hint: 'تحقق من الأهلية ووضوح الملف قبل القرار.', icon: <ClipboardCheck /> }] : []),
    ...(role !== 'reviewer' ? [{ page: 'reports' as Page, count: data.counts.openReports, title: 'بلاغات تحتاج متابعة', hint: 'أسند البلاغ لنفسك، ووثّق سبب كل إجراء.', icon: <Flag /> }] : []),
  ];
  const total = tasks.reduce((sum, task) => sum + task.count, 0), first = tasks.find(task => task.count > 0);
  return <>
    <div className="overview-top">
      <section className="hero-card" aria-labelledby="hero-title">
      <div><span className="hero-kicker">يحتاج عنايتك اليوم</span><h2 id="hero-title">{total ? <><b>{number.format(total)}</b> {total === 1 ? 'مهمة مفتوحة' : 'مهام مفتوحة'}</> : 'لا توجد مهام مفتوحة'}</h2>
        <p>{tasks.map(task => `${number.format(task.count)} ${task.page === 'applications' ? 'طلب' : 'بلاغ'}`).join(' · ') || 'كل شيء في مكانه.'}</p>
        {first && <button className="hero-action" onClick={() => navigate(first.page)}>ابدأ بـ{first.page === 'applications' ? 'الطلبات' : 'البلاغات'}<ArrowLeft size={17} aria-hidden="true" /></button>}</div>
      <img src={heroEmblem} alt="" aria-hidden="true" width="132" height="132" />
    </section>
      <Stat icon={<Users />} value={data.counts.approvedMembers} label="عضويات معتمدة" />
      <Stat icon={<ShieldCheck />} value={data.counts.suspendedMembers} label="حسابات معلّقة" />
    </div>
    <div className="overview-grid">
      <div>
        <h2 className="section-title">المهام</h2>
        <div className="list-card">{tasks.map(task => <button key={task.page} className="list-row" onClick={() => navigate(task.page)}><span className="row-icon" aria-hidden="true">{task.icon}</span><span><strong>{task.title}</strong><small>{task.hint}</small></span>{task.count > 0 ? <em className="nav-count alert">{number.format(task.count)}</em> : <Check size={16} className="row-done" aria-label="لا شيء معلّق" />}<ChevronLeft size={18} aria-hidden="true" /></button>)}</div>
      </div>
      <div>
        <h2 className="section-title">جودة البدايات</h2>
        <section className="panel"><div className="outcome-stats"><div><strong>{number.format(accepted)}</strong><span>قبول متبادل</span></div><div><strong>{number.format(formal)}</strong><span>اتفاق على خطوة رسمية</span></div></div><p className="fine-print">ترشيحات ظهرت فعليًا خلال آخر ١٣ أسبوعًا. تعكس تفاعل الأعضاء، ولا تمثّل احتمال نجاح الزواج.</p></section>
        <h2 className="section-title">مبادئ المراجعة</h2>
        <section className="panel checklist"><p><span>١</span>تحقق من الأهلية ووضوح الملف.</p><p><span>٢</span>امنح البلاغات سببًا وقرارًا موثقين.</p><p><span>٣</span>اطّلع على المعلومات اللازمة للمهمة فقط.</p></section>
      </div>
    </div>
  </>;
}
function Stat({ icon, value, label, onClick }: { icon: ReactNode; value: number; label: string; onClick?: () => void }) {
  const contents = <><span className="stat-icon" aria-hidden="true">{icon}</span><strong>{number.format(value)}</strong><span>{label}</span>{onClick && <ChevronLeft className="stat-arrow" size={15} aria-hidden="true" />}</>;
  return onClick ? <button className="stat" onClick={onClick}>{contents}</button> : <div className="stat">{contents}</div>;
}

function OperationsPanel({ api, role, demo, onError }: { api: AdminApi; role: StaffRole; demo: boolean; onError: (e: unknown) => void }) {
  const [data, setData] = useState<Operations | null>(null), [error, setError] = useState(''), [service, setService] = useState(''), [attempt, setAttempt] = useState(0);
  useEffect(() => { if (role !== 'owner') return; let active = true; setError(''); void api.health().then(value => { if (active) setData(value); }, problem => { if (active) { setError(friendly(problem)); onError(problem); } }); return () => { active = false; }; }, [api, role, attempt, onError]);
  async function checkService() {
    if (demo) { setService('فحص توضيحي فقط. لا تُجرى اتصالات خارجية في التجربة.'); return; }
    setService('جارٍ فحص استجابة خدمة الإدارة…');
    try { const response = await fetch('/api/health', { cache: 'no-store', signal: AbortSignal.timeout(10_000) }); const body = await response.json(); if (!response.ok || body.status !== 'ok' || body.service !== 'nisfayn-admin') throw new Error(); setService('خدمة الإدارة تستجيب. هذا الفحص لا يتحقق من تسليم إشعارات Apple.'); }
    catch { setService('تعذّر التحقق من استجابة الخدمة. راجع سجلات النشر.'); }
  }
  return <div className="operations"><section className="panel"><div className="panel-heading"><span className="panel-icon"><Activity size={21} /></span><div><h2>حالة مساحة الإدارة</h2><p>{demo ? 'بيئة تجريبية ببيانات خيالية' : mode === 'staging' ? 'بيئة اختبار مستقلة' : 'متصلة بمشروع وُدَين المخصص'}</p></div></div><button className="secondary fit-button" onClick={() => void checkService()}>فحص استجابة الخدمة<RefreshCw size={15} /></button>{service && <Notice>{service}</Notice>}</section>
    {role !== 'owner' ? <Empty title="مؤشرات التشغيل متاحة للمالك">يبقى وصولك محصورًا في مهام دورك.</Empty> : <>{error && <Notice error>{error}</Notice>}{!data && !error && <Loading />}{data && <><div className="stats-grid"><Stat icon={<Bell />} value={data.push.queued} label="إشعارات في الانتظار" /><Stat icon={<RefreshCw />} value={data.push.retrying} label="محاولات إعادة إرسال" /><Stat icon={<CheckCircle2 />} value={data.push.sent24h} label="أرسلت خلال ٢٤ ساعة" /><Stat icon={<Flag />} value={data.push.failed24h} label="إخفاقات خلال ٢٤ ساعة" /></div><section className="panel"><h2>متابعة الإشعارات</h2><p className="muted">التسليم الفعلي يحتاج إعداد مفاتيح APNs واختباره على iPhone. وجود الطلب في الطابور لا يعني وصوله للجهاز.</p><dl className="member-facts"><div><dt>أقدم إشعار منتظر</dt><dd>{date(data.push.oldestPendingAt)}</dd></div><div><dt>وقت قراءة المؤشرات</dt><dd>{date(data.serverTime)}</dd></div></dl></section><section className="panel"><h2>استقرار التطبيق</h2><p className="muted">أعداد مجمّعة لآخر {number.format(data.retentionDays)} يومًا، دون نص الرسائل أو الإجابات أو معرّفات الأعضاء.</p>{data.clientEvents.length ? <div className="event-list">{data.clientEvents.map((event, i) => <div key={i}><span>{event.event === 'render_error' ? 'خطأ عرض' : event.event === 'unhandled_rejection' ? 'طلب غير مكتمل' : 'خطأ تطبيق'} · <bdi>{event.platform}</bdi></span><strong>{number.format(event.total)}</strong><small>{event.day} · <bdi>{event.release}</bdi></small></div>)}</div> : <p className="quiet-box">لا توجد أحداث مسجّلة في هذه الفترة. هذا لا يثبت خلو التطبيق من الأخطاء.</p>}</section></>}
      <button className="text-button fit-button" onClick={() => setAttempt(v => v + 1)}>تحديث مؤشرات التشغيل<RefreshCw size={14} /></button></>}
  </div>;
}

export function Dashboard({ api, staff, demo, onExit, onAccessChanged }: { api: AdminApi; staff: Access; demo: boolean; onExit: () => void; onAccessChanged: () => void }) {
  const role = staff.role!, [page, setPage] = useState<Page>(role==='support'?'support':!demo&&role==='owner'?'analytics':'overview'), [filter, setFilter] = useState(role === 'moderator' ? 'suspended' : 'all'), [reportFilter, setReportFilter] = useState('open');
  const [overview, setOverview] = useState<Overview | null>(null), [members, setMembers] = useState<MemberRow[]>([]), [reports, setReports] = useState<ReportRow[]>([]), [audit, setAudit] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(false), [error, setError] = useState(''), [revision, setRevision] = useState(0), [more, setMore] = useState(false), [toast, setToast] = useState('');
  const [memberId, setMemberId] = useState<string | null>(null), [report, setReport] = useState<ReportRow | null>(null);
  const [auditInput,setAuditInput]=useState(''),[auditQuery,setAuditQuery]=useState('');
  const [opsId,setOpsId]=useState<string>();
  const [counts, setCounts] = useState<Overview['counts'] | null>(null), [moreOpen, setMoreOpen] = useState(false), [unread, setUnread] = useState(0);
  const refreshAlerts = useCallback(() => { if (api.alerts) void api.alerts('list').then(inbox => setUnread(inbox.unread), () => {}); }, [api]);
  useEffect(() => { refreshAlerts(); const timer = window.setInterval(() => { if (!document.hidden) refreshAlerts(); }, 60_000); return () => window.clearInterval(timer); }, [refreshAlerts, revision]);
  // Notifications open "#reports" etc.; only plain page names the role may see are honoured.
  useEffect(() => {
    const follow = () => { const next = window.location.hash.slice(1) as Page; if (next && next in titles && next !== page) navigate(next); };
    follow(); window.addEventListener('hashchange', follow); return () => window.removeEventListener('hashchange', follow);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (window.location.hash.slice(1) !== page) history.replaceState(null, '', '#' + page); }, [page]);
  useEffect(() => {
    if (role === 'support') return;
    let active = true;
    void api.overview().then(value => { if (active) setCounts(value.counts); }, () => { /* Counts are a convenience; the page itself reports errors. */ });
    return () => { active = false; };
  }, [api, role, revision]);
  const generation = useRef(0), mainHeading = useRef<HTMLHeadingElement>(null);
  const onError = useCallback((problem: unknown) => { if (problem instanceof AdminError && (problem.code === '42501' || problem.code === 'PGRST301')) onAccessChanged(); }, [onAccessChanged]);
  const navigate = (next: Page) => { if (role==='support' && next!=='support' && next!=='alerts') return; if (next === 'insights' && role !== 'owner') return; if ((next === 'reports' || next === 'support') && role === 'reviewer' || (next === 'family' || next === 'verification') && role === 'moderator') return; setPage(next); setError(''); setToast(''); setMemberId(null); setReport(null); window.scrollTo(0, 0); };
  useEffect(() => { mainHeading.current?.focus({ preventScroll: true }); document.querySelector('.sidebar .nav-item.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [page]);
  useEffect(() => {
    if (['publishing','conduct','memberOps','analytics','alerts','insights'].includes(page) || page === 'operations' || page === 'family' || page === 'verification' || page === 'support') { setMore(false); setLoading(false); return; }
    const ticket = ++generation.current; setLoading(true); setError(''); setMore(false); setMembers([]); setReports([]); setAudit([]);
    const work = page === 'overview' ? api.overview() : page === 'applications' ? api.applications(filter) : page === 'reports' ? api.reports(reportFilter) : auditQuery&&!demo ? call<AuditRow[]>('wudayn_staff_search',{query:auditQuery}):api.audit();
    void work.then(result => {
      if (generation.current !== ticket) return;
      if (page === 'overview') { setOverview(result as Overview); setCounts((result as Overview).counts); }
      else if (page === 'applications') setMembers(result as MemberRow[]);
      else if (page === 'reports') setReports(result as ReportRow[]);
      else setAudit(result as AuditRow[]);
      if (Array.isArray(result)) setMore(result.length === (page === 'audit' ? 100 : 50));
    }, problem => { if (generation.current === ticket) { setError(friendly(problem)); onError(problem); } }).finally(() => { if (generation.current === ticket) setLoading(false); });
    return () => { generation.current++; };
  }, [page, filter, reportFilter, revision, api, onError,auditQuery,demo]);
  async function loadMore() {
    if (loading || !more) return; const ticket = generation.current; setLoading(true); setError('');
    try {
      const rows = page === 'applications' ? await api.applications(filter, members.at(-1)?.memberId) : page === 'reports' ? await api.reports(reportFilter, reports.at(-1)?.reportId) : auditQuery&&!demo?await call<AuditRow[]>('wudayn_staff_search',{query:auditQuery,before_id:audit.at(-1)?.id}):await api.audit(audit.at(-1)?.id);
      if (generation.current !== ticket) return;
      if (page === 'applications') setMembers(old => [...old, ...(rows as MemberRow[])]);
      else if (page === 'reports') setReports(old => [...old, ...(rows as ReportRow[])]);
      else setAudit(old => [...old, ...(rows as AuditRow[])]);
      setMore(rows.length === (page === 'audit' ? 100 : 50));
    } catch (problem) { if (generation.current === ticket) { setError(friendly(problem)); onError(problem); } }
    finally { if (generation.current === ticket) setLoading(false); }
  }
  const completed = () => { setMemberId(null); setReport(null); setToast('حُفظ القرار وسُجّل في سجل الإجراءات.'); setRevision(v => v + 1); };
  const icons: Record<Page, ReactNode> = { alerts: <BellRing />, insights: <HeartPulse />, analytics: <BarChart3 />, overview: <LayoutDashboard />, applications: <Users />, verification: <ShieldCheck />, family: <HeartHandshake />, memberOps: <UserCog />, support: <LifeBuoy />, reports: <Flag />, conduct: <Gavel />, publishing: <Megaphone />, audit: <FileClock />, operations: <Activity /> };
  const allowed: Page[] = role === 'support' ? ['support', ...(api.alerts ? ['alerts' as const] : [])] : [
    ...(!demo && role === 'owner' ? ['analytics' as const] : []), 'overview', ...(api.alerts ? ['alerts' as const] : []), 'applications',
    ...(role !== 'moderator' ? ['verification' as const, 'family' as const] : []),
    ...(!demo && role === 'owner' ? ['memberOps' as const] : []),
    ...(role !== 'reviewer' ? ['support' as const, 'reports' as const] : []),
    ...(!demo && role !== 'reviewer' ? ['conduct' as const] : []),
    ...(!demo && role === 'owner' ? ['publishing' as const] : []),
    ...(role === 'owner' && api.insights ? ['insights' as const] : []), ...(role === 'owner' ? ['audit' as const] : []), 'operations'];
  const shortTitles: Record<Page, string> = { ...titles, alerts: 'التنبيهات', insights: 'الصحة', overview: 'الرئيسية', applications: 'الحسابات', verification: 'التحقق', support: 'المساعدة', operations: 'التشغيل', analytics: 'المؤشرات', memberOps: 'خدمة الأعضاء', publishing: 'النشر', conduct: 'التنبيهات', audit: 'السجل' };
  const groups: [string, Page[]][] = [['اليوم', ['overview', 'alerts', 'analytics']], ['الأعضاء', ['applications', 'verification', 'family', 'memberOps', 'support']], ['السلامة', ['reports', 'conduct']], ['المنصة', ['insights', 'publishing', 'audit', 'operations']]];
  const badge: Partial<Record<Page, number>> = { ...(counts ? { applications: counts.pendingApplications, reports: counts.openReports } : {}), ...(unread ? { alerts: unread } : {}) };
  const refreshable = !['operations','analytics','memberOps','publishing','conduct','alerts','insights'].includes(page);
  return <div className="admin-layout wd-admin-shell">
    <aside className="sidebar"><Brand /><nav aria-label="التنقل الرئيسي">{groups.map(([label, pages]) => { const items = pages.filter(item => allowed.includes(item)); return items.length ? <div key={label} role="group" aria-label={label} style={{ display: 'contents' }}><div className="nav-group" aria-hidden="true">{label}</div>{items.map(item => <button key={item} className={page === item ? 'nav-item active' : 'nav-item'} aria-current={page === item ? 'page' : undefined} onClick={() => navigate(item)}><span className="nav-icon" aria-hidden="true">{icons[item]}</span><span>{titles[item]}</span>{!!badge[item] && <em className={item === 'reports' || item === 'alerts' ? 'nav-count alert' : 'nav-count'} aria-label={number.format(badge[item]!) + ' بانتظار'}>{number.format(badge[item]!)}</em>}</button>)}</div> : null; })}</nav><div className="sidebar-bottom"><span className="staff-avatar" aria-hidden="true">{initials(staff.displayName)}</span><div><strong>{staff.displayName}</strong><small>{roleNames[role]}</small></div><button className="icon-button" aria-label={demo ? 'إنهاء التجربة' : 'تسجيل الخروج'} title={demo ? 'إنهاء التجربة' : 'تسجيل الخروج'} onClick={onExit}><LogOut size={17} /></button></div></aside>
    <main className="dashboard-main"><header className="workspace-top"><span className="crumbs"><span>مساحة الفريق</span></span><span className="top-actions">{api.alerts && <button className="icon-button bell-button" aria-label={unread ? `تنبيهات الفريق · ${number.format(unread)} جديدة` : 'تنبيهات الفريق'} onClick={() => navigate('alerts')}><Bell size={19} />{!!unread && <i>{number.format(unread)}</i>}</button>}<span className={demo ? 'environment demo' : 'environment'}>{demo ? 'بيانات تجريبية' : mode === 'staging' ? 'بيئة الاختبار' : 'بيئة الإنتاج'}</span>{refreshable && <button className="secondary refresh-button" onClick={() => setRevision(v => v + 1)} disabled={loading} aria-label="تحديث البيانات"><RefreshCw size={15} className={loading ? 'spin' : undefined} /><span className="refresh-label">تحديث</span></button>}</span></header>
      {demo && <div className="demo-banner"><span><SparkleMark /> تجربة مستقلة · حسابات وهمية، وتُحفظ قراراتها على هذا المتصفح عند توفر التخزين.</span><button onClick={onExit}>إنهاء التجربة<ArrowLeft size={14} /></button></div>}
      <section className="page-title"><div><h1 ref={mainHeading} tabIndex={-1}>{titles[page]}</h1><p>{page==='alerts'?'البلاغات العاجلة وطلبات المساعدة والملخص اليومي، أولًا بأول.':page==='insights'?'أوقات الاستجابة، استخدام الذكاء الاصطناعي، ولماذا يغادر الأعضاء ومن أين يأتون.':page==='support'?'استلم طلب العضو وتابع الرد معه من هنا.':page==='analytics'?'التسجيل، حضور الأعضاء، ونتائج العضوية.':page==='memberOps'?'ابحث عن الحساب وتابع المشكلة حتى تتأكد من حلها.':page==='publishing'?'جهّز المحتوى وحدّد لمن ومتى يظهر.':page==='conduct'?'تنبيهات الحسابات والتعهّدات وطلبات المراجعة.':page === 'overview' ? 'ما يحتاج عنايتك اليوم، في مكان واحد.' : page === 'applications' ? 'تُعتمد الطلبات المستوفية تلقائيًا، ويمكنك مراجعة الطلبات المُحالة للفريق هنا.' : page === 'family' ? 'روابط عائلية بموافقة العضو ومراجعة الفريق.' : page === 'verification' ? 'مراجعة خاصة، وشارة تصف بالضبط ما تم التحقق منه.' : page === 'reports' ? 'متابعة واضحة تحفظ خصوصية الأطراف وسلامتهم.' : page === 'audit' ? 'سجل موثّق للاطلاع والقرارات، متاح لمالك المساحة.' : 'مؤشرات محددة تساعدك على متابعة جاهزية الخدمة.'}</p></div></section>
      {toast && <Notice>{toast}</Notice>}{error && <Notice error>{error} <button className="inline-button" onClick={() => setRevision(v => v + 1)}>إعادة المحاولة</button></Notice>}
      {page === 'overview' && (loading && !overview ? <Loading /> : overview && <OverviewPanel data={overview} navigate={navigate} role={role} />)}
      {!demo&&page==='analytics'&&role==='owner'&&<Lazy><LaunchAnalytics onMember={id=>{setOpsId(id);navigate('memberOps');}} onQueue={next=>navigate(next)}/></Lazy>}
      {!demo&&page==='memberOps'&&role==='owner'&&<Lazy><MemberOperations key={opsId??'lookup'} initialMemberId={opsId} demo={demo} openProfile={setMemberId}/></Lazy>}
      {!demo&&page==='publishing'&&role==='owner'&&<Lazy><PublicationAdmin staffId={staff.userId}/></Lazy>}
      {!demo&&page==='conduct'&&(role==='owner'||role==='moderator')&&<Lazy><ConductAdmin/></Lazy>}
      {page === 'applications' && <MemberLookup open={setMemberId}/>}
      {page === 'applications' && <section className="panel queue-panel"><div className="panel-heading queue-heading"><div><h2>دليل الحسابات</h2><p>حالة العضوية والظهور لكل حساب.</p></div><div className="filters" role="group" aria-label="حالة العضوية">{(role === 'moderator' ? ['suspended'] : ['all', 'pending', 'approved', 'suspended', 'draft', 'dummy', 'registration_review', ...(demo ? [] : ['repeat_review'])]).map(value => <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{{ all: 'الكل', pending: 'طلبات معلّقة', approved: 'معتمدة', suspended: 'معلّقة', draft: 'مسودات', dummy: 'تجريبية', registration_review: 'متابعة التسجيل', repeat_review: 'مؤشرات تسجيل متكرر' }[value]}</button>)}</div></div>
        {!members.length ? loading ? <Loading /> : !error && <Empty title="لا توجد ملفات في هذه القائمة">ستظهر هنا الملفات المطابقة لحالة المراجعة.</Empty> : <><div className="table-head" aria-hidden="true"><span>العضو</span><span>المهنة والتقديم</span><span>الحالة</span><span /></div><div className="member-list">{members.map(member => <button className="member-row" key={member.memberId} onClick={() => setMemberId(member.memberId)} aria-label={'مراجعة ملف ' + member.displayName}><span className="member-cell"><span className="avatar" aria-hidden="true">{initials(member.displayName)}</span><span className="row-person"><strong>{member.displayName}</strong><small>{number.format(member.age)} عامًا · {member.city}</small></span></span><span className="row-job">{member.profession}<small><bdi>{member.accountSource === 'discovery_demo' ? member.memberId : date(member.submittedAt)}</bdi></small></span><AccountTags member={member} /><ChevronLeft size={16} aria-hidden="true" /></button>)}</div></>}
      </section>}
      {page === 'reports' && <section className="panel queue-panel"><div className="panel-heading queue-heading"><div><h2>متابعة البلاغات</h2><p>إسناد واضح وسبب موثق لكل إجراء.</p></div><div className="filters" role="group" aria-label="حالة البلاغ">{['open', 'resolved'].map(value => <button key={value} aria-pressed={reportFilter === value} onClick={() => setReportFilter(value)}>{value === 'open' ? 'مفتوحة' : 'مغلقة'}</button>)}</div></div>
        {!reports.length ? loading ? <Loading /> : !error && <Empty title="لا توجد بلاغات في هذه القائمة">تُحدَّث القائمة عند تسجيل بلاغ أو تغيير حالته.</Empty> : <div className="reports-list">{reports.map(row => <button className="report-row" key={row.reportId} onClick={() => setReport(row)}><span className="report-mark" aria-hidden="true"><Flag size={20} /></span><span><strong>{row.reportedName || 'عضو'}</strong>{row.isDummy && <span className="badge dummy report-dummy">وهمي · Dummy</span>}{row.minor ? <span className="badge rose">اشتباه بعمر دون ١٨ · مخفي من الاستكشاف</span> : row.urgent && <span className="badge rose">أولوية سلامة</span>}{!row.resolvedAt && overdue(row.createdAt, row.urgent) && <span className="badge gold">تجاوز مدة الاستجابة</span>}<p>{row.reason}</p><small>بانتظار {since(row.createdAt).replace(/^منذ /, 'منذ ')} · {row.assignedName ? 'لدى ' + row.assignedName : 'غير مسند'}</small></span><ChevronLeft size={18} /></button>)}</div>}
      </section>}
      {page==='audit'&&!demo&&<form className="panel wd-admin-form" onSubmit={e=>{e.preventDefault();setAuditQuery(auditInput.trim());}}><label>بحث في سجل الفريق<input type="search" dir="auto" value={auditInput} minLength={2} maxLength={150} placeholder="اسم الموظف، معرّف الحساب، الإجراء أو السبب" onChange={e=>setAuditInput(e.target.value)}/></label><div className="wd-admin-actions"><button className="secondary">بحث</button>{auditQuery&&<button type="button" className="text-button" onClick={()=>{setAuditInput('');setAuditQuery('');}}>مسح البحث</button>}</div></form>}
      {page === 'audit' && <section className="panel queue-panel"><div className="panel-heading"><span className="panel-icon"><FileClock size={21} /></span><div><h2>أثر كل قرار</h2><p>الفاعل والسبب والتوقيت، دون نسخ المحادثات أو الإجابات الخاصة.</p></div></div>{!audit.length ? loading ? <Loading /> : !error && <Empty title="لا توجد إجراءات لعرضها">تظهر هنا المراجعات والقرارات بعد تسجيلها.</Empty> : <ol className="audit-list">{audit.map(row => <li key={row.id}><span className="audit-dot" aria-hidden="true"><Check size={12} /></span><div><strong>{actionNames[row.action] || 'إجراء إداري'}</strong><p>{row.reason}</p><small>{row.actorName} · {roleNames[row.actorRole] || row.actorRole} · <bdi>{row.targetId}</bdi></small></div><time>{date(row.createdAt)}</time></li>)}</ol>}</section>}
      {page === 'alerts' && api.alerts && <Lazy><StaffAlerts api={api} demo={demo} open={next => navigate(next)} onSeen={refreshAlerts} /></Lazy>}
      {page === 'insights' && role === 'owner' && api.insights && <Lazy><Insights api={api} onError={onError} /></Lazy>}
      {page === 'operations' && <OperationsPanel api={api} role={role} demo={demo} onError={onError} />}
      {page === 'applications' && filter === 'suspended' && role !== 'reviewer' && !demo && <Lazy><DeletedPhoneBlock /></Lazy>}
      {page === 'family' && <Lazy><FamilyBridgeAdmin api={api} role={role} refresh={revision} onError={onError}/></Lazy>}
      {page === 'verification' && <Lazy><div className="operations"><PortraitReview refresh={revision} onError={onError}/><VerificationAdmin api={api} role={role} refresh={revision} onError={onError}/></div></Lazy>}
      {page === 'support' && role !== 'reviewer' && <Lazy><SupportAdmin limited={role==='support'} canEditTemplates={role==='owner'} api={api} refresh={revision} onError={onError}/></Lazy>}
      {more && <button className="secondary more-button" disabled={loading} onClick={() => void loadMore()}>{loading ? 'جارٍ التحميل…' : 'تحميل المزيد'}<ArrowDownLeft size={16} /></button>}
      <footer className="workspace-footer"><span>وُدَين · توافق ذكي للزواج</span><span><LockMark /> الوصول بحسب الدور، والقرار باسم صاحبه.</span></footer>
    </main>
    <nav className="tabbar" aria-label="التنقل السريع">{allowed.slice(0, allowed.length > 5 ? 4 : 5).map(item => <button key={item} className={page === item ? 'active' : undefined} aria-current={page === item ? 'page' : undefined} onClick={() => navigate(item)}><span className="tab-icon" aria-hidden="true">{icons[item]}{!!badge[item] && <i>{number.format(badge[item]!)}</i>}</span><span>{shortTitles[item]}</span></button>)}{allowed.length > 5 && <button className={allowed.slice(4).includes(page) ? 'active' : undefined} aria-haspopup="dialog" onClick={() => setMoreOpen(true)}><span className="tab-icon" aria-hidden="true"><MoreHorizontal /></span><span>{allowed.slice(4).includes(page) ? shortTitles[page] : 'المزيد'}</span></button>}</nav>
    {moreOpen && <Modal title="كل الأقسام" close={() => setMoreOpen(false)} sheet>{groups.map(([label, pages]) => { const items = pages.filter(item => allowed.includes(item)); return items.length ? <section key={label} className="list-section"><h3>{label}</h3><div className="list-card">{items.map(item => <button key={item} className="list-row" aria-current={page === item ? 'page' : undefined} onClick={() => { setMoreOpen(false); navigate(item); }}><span className="row-icon" aria-hidden="true">{icons[item]}</span><span><strong>{titles[item]}</strong></span>{!!badge[item] && <em className="nav-count alert">{number.format(badge[item]!)}</em>}<ChevronLeft size={18} aria-hidden="true" /></button>)}</div></section> : null; })}</Modal>}
    {memberId && <MemberSheet live={!demo} openOps={()=>{setOpsId(memberId);navigate('memberOps');}} key={memberId} id={memberId} api={api} role={role} close={() => setMemberId(null)} completed={completed} onError={onError} />}
    {report && <ReportSheet key={report.reportId} report={report} canViewEvidence={role === 'owner' || report.assignedTo === staff.userId} api={api} close={() => setReport(null)} completed={completed} onError={onError} canAct={role === 'owner' || !report.assignedTo || report.assignedTo === staff.userId} reload={() => { setReport(null); setRevision(v => v + 1); }} onMember={() => { setMemberId(report.reportedId); setReport(null); }} />}
  </div>;
}
function SparkleMark() { return <span aria-hidden="true">✦</span>; }
function LockMark() { return <ShieldCheck size={12} aria-hidden="true" />; }
