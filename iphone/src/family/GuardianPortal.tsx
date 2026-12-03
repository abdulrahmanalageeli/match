import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, LockKeyhole, MessageCircle } from '../BrandIcons';
import { LogoHero } from '../onboarding/LogoHero';
import { LegalNotice } from '../legal/LegalNotice';
import { SupportContact, SupportProvider } from '../help/SupportContact';
import { createSupportSource } from '../help/support';
import { feedback } from '../feedback/haptics';
import { familyChatRoom, isFamilyGuestState, relationshipLabels, validFamilyToken, type FamilyGuestRoom, type FamilyGuestState, type FamilyInvitePreview } from './model';
import { familyInvitePreview, guardianClient, guardianError, guardianFamilyRequest, guardianLogout, joinFamily } from './client';
import { ConfirmFamilyAction, FamilyChat, FamilyFrame } from './FamilyBridge';
import { FamilyLoading } from './FamilyLoading';
import { forgetFamilyInvite, rememberFamilyInvite, restoreFamilyInvite } from './pendingInvite';
import './family-seats.css';

type Phase = 'starting' | 'join' | 'room' | 'used' | 'none';

/** The relative's page: open the link, type a name, and you are in the family room. */
export function GuardianPortal({ inviteToken, onExit }: { inviteToken?: string; onExit: () => void }) {
  const [phase, setPhase] = useState<Phase>('starting'), [error, setError] = useState('');
  const [preview, setPreview] = useState<FamilyInvitePreview | null>(null), [token] = useState(() => inviteToken && validFamilyToken(inviteToken) ? inviteToken : restoreFamilyInvite());
  const [userId, setUserId] = useState<string | null>(null), [name, setName] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { if (inviteToken && validFamilyToken(inviteToken)) rememberFamilyInvite(inviteToken); }, [inviteToken]);
  useEffect(() => { let active = true;
    (async () => {
      try {
        const [{ data }, invite] = await Promise.all([guardianClient().auth.getSession(), token ? familyInvitePreview(token).catch(() => null) : Promise.resolve(null)]);
        if (!active) return;
        setUserId(data.session?.user.id ?? null); setPreview(invite);
        setPhase(invite ? 'join' : data.session ? 'room' : token ? 'used' : 'none');
        if (!invite) forgetFamilyInvite();
      } catch (cause) { if (active) { setError(guardianError(cause)); setPhase('none'); } }
    })();
    return () => { active = false; }; }, [token]);
  async function join() {
    if (busy || !token) return;
    setBusy(true); setError('');
    try { const id = await joinFamily(token, name); forgetFamilyInvite(); feedback('success'); setUserId(id); setPhase('room'); }
    catch (cause) { setError(guardianError(cause)); }
    finally { setBusy(false); }
  }
  if (phase === 'starting') return <FamilyFrame><FamilyLoading view="portal"/></FamilyFrame>;
  if (phase === 'room' && userId) return <GuestRoom userId={userId} onSignedOut={() => { setUserId(null); setPhase('none'); }}/>;
  if (phase === 'join' && preview) return <FamilyFrame>
    <section className="fs-hero fj-hero">
      <LogoHero size="large"/>
      <p className="fj-eyebrow">دعوة من <bdi>{preview.inviterName}</bdi></p>
      <h1>انضم إلى غرفة الأهل</h1>
      <p>غرفة محادثة في وُدَين تجمع أهل الطرفين للتعارف وتنسيق الخطوة القادمة.</p>
    </section>
    <form className="fj-form" onSubmit={event => { event.preventDefault(); void join(); }}>
      <label className="fj-field"><span>اسمك كما يظهر للعائلة</span>
        <input autoComplete="name" enterKeyHint="go" value={name} minLength={2} maxLength={60} required disabled={busy} placeholder="مثل: أبو فهد" onChange={event => setName(event.target.value)}/>
        <small>دُعيت بصفتك: {relationshipLabels[preview.relationship]}</small>
      </label>
      {error && <p className="fb-feedback fb-error" role="alert">{error}</p>}
      <button type="submit" className="btn-primary fb-full" disabled={busy || name.trim().length < 2}>{busy ? 'لحظة…' : 'انضمام إلى الغرفة'}</button>
      <p className="fj-fine"><LockKeyhole size={13}/> بلا حساب ولا كلمة مرور. لا ترى محادثتهما الخاصة ولا صورهما.</p>
      <details className="fs-privacy"><summary>بالانضمام تؤكد أن عمرك ١٨ عامًا أو أكثر وتوافق على الشروط</summary><LegalNotice/></details>
    </form>
  </FamilyFrame>;
  return <FamilyFrame onBack={onExit} backLabel="وُدَين">
    <section className="fs-hero fj-hero"><LogoHero size="large"/><h1>{phase === 'used' ? 'انتهت صلاحية هذا الرابط' : 'غرفة الأهل'}</h1>
      <p>{phase === 'used' ? 'استُخدم الرابط من قبل أو مضى عليه أكثر من ٧ أيام. اطلب رابطًا جديدًا ممن دعاك.' : 'افتح رابط الدعوة الذي وصلك من قريبك لتنضم إلى غرفة الأهل.'}</p></section>
    {error && <p className="fb-feedback fb-error" role="alert">{error}</p>}
  </FamilyFrame>;
}

function GuestRoom({ userId, onSignedOut }: { userId: string; onSignedOut: () => void }) {
  const request = useMemo(() => guardianFamilyRequest(userId), [userId]);
  const support = useMemo(() => createSupportSource(guardianClient(), userId), [userId]);
  const [state, setState] = useState<FamilyGuestState | null>(null), [error, setError] = useState(''), [chat, setChat] = useState(false);
  const [confirm, setConfirm] = useState<'leave' | 'delete' | null>(null), [busy, setBusy] = useState(false);
  const opened = useRef(false);
  const load = useCallback(async () => { const value = await request('match_state'); if (!isFamilyGuestState(value)) throw Error('تعذّر فتح غرفة الأهل.'); setState(value); setError(''); return value; }, [request]);
  useEffect(() => {
    let active = true;
    const refresh = () => { if (!document.hidden) void load().then(value => { if (active && !opened.current && value.rooms[0]?.canRead) { opened.current = true; setChat(true); } }).catch(cause => { if (active) setError(guardianError(cause)); }); };
    refresh(); const timer = window.setInterval(refresh, 6000);
    return () => { active = false; clearInterval(timer); };
  }, [load]);
  const room: FamilyGuestRoom | undefined = state?.rooms.find(item => item.status !== 'closed') ?? state?.rooms[0];
  async function run(kind: 'leave' | 'delete') {
    if (!room) return; setBusy(true);
    try {
      if (kind === 'leave') await request('leave_room', { roomId: room.id }); else await request('delete_family');
      await guardianLogout().catch(() => {}); onSignedOut();
    } catch (cause) { setError(guardianError(cause)); setConfirm(null); }
    finally { setBusy(false); }
  }
  const dialog = confirm && <ConfirmFamilyAction busy={busy} onCancel={() => setConfirm(null)} onConfirm={() => void run(confirm)}
    title={confirm === 'leave' ? 'مغادرة غرفة الأهل؟' : 'حذف بياناتك؟'} confirmLabel={confirm === 'leave' ? 'مغادرة' : 'حذف'}
    description={confirm === 'leave' ? 'يتوقف وصولك إلى الغرفة وتبقى رسائلك للبقية. للعودة تحتاج رابطًا جديدًا.' : 'نحذف اسمك ودخولك من هذا الجهاز وتخرج من الغرفة. تبقى رسائلك السابقة باسم «مشارك سابق».'}/>;
  if (chat && room?.canRead) return <SupportProvider source={support}><FamilyFrame inRoom swipeBack={false}>
    <FamilyChat room={familyChatRoom(room, room.connectionId)} request={request} guardian onBack={() => setChat(false)} exitLabel="مغادرة الغرفة" onExit={() => setConfirm('leave')}/>{dialog}
  </FamilyFrame></SupportProvider>;
  return <SupportProvider source={support}><FamilyFrame>
    <section className="fs-hero fj-hero"><LogoHero size="large"/><h1>غرفة الأهل</h1>
      {state?.displayName && <p>أهلًا <bdi>{state.displayName}</bdi></p>}</section>
    {error && <p className="fb-feedback fb-error" role="alert">{error}</p>}
    {!state && !error && <FamilyLoading view="hub"/>}
    {state && !room && <p className="fs-status">لا توجد غرفة متاحة لك الآن.</p>}
    {room && <>
      <p className="fs-status" role="status">{room.status === 'active' ? <>الغرفة مفتوحة. الدعوة من <bdi>{room.inviterName}</bdi>.</>
        : room.status === 'waiting' ? <><Check size={15}/> انضممت. تفتح الغرفة عندما يدعو الطرف الآخر أهله، وسنحفظ مكانك على هذا الجهاز.</>
        : 'أُغلقت هذه الغرفة.'}</p>
      {room.canRead && <button type="button" className="btn-primary fb-full fs-open" onClick={() => setChat(true)}><MessageCircle size={18}/>فتح الغرفة{room.unread > 0 && <span className="fb-unread">{new Intl.NumberFormat('ar-SA').format(room.unread)}</span>}</button>}
      <p className="fj-fine"><LockKeyhole size={13}/> ترى رسائل هذه الغرفة فقط، لا محادثتهما الخاصة ولا صورهما.</p>
      <div className="fj-actions">{room.status !== 'closed' && <button type="button" onClick={() => setConfirm('leave')}>مغادرة الغرفة</button>}<button type="button" onClick={() => setConfirm('delete')}>حذف بياناتي</button></div>
    </>}
    <SupportContact subject="مساعدة في غرفة الأهل" context="مدعو من الأهل — لا أرفق الرابط"/>
    {dialog}
  </FamilyFrame></SupportProvider>;
}
