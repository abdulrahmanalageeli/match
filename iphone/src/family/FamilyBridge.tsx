import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ArrowRight, Check, ChevronLeft, Clock3, Copy, HeartHandshake, LockKeyhole, LogOut, MessageCircle, MoreHorizontal, Plus, Send, Share2, ShieldCheck, UsersRound, X } from "../BrandIcons";
import { Sheet } from '../community/Sheet';
import { Brand } from '../Brand';
import { LogoHero } from '../onboarding/LogoHero';
import { useCapturePrivacy } from '../privacy/CapturePrivacy';
import { SupportContact } from '../help/SupportContact';
import { KeyboardDismiss } from '../mobile/KeyboardDismiss';
import { feedback } from '../feedback/haptics';
import type { CommunitySource, Connection } from '../community/data';
import { familyChatRoom, familyInviteUrl, familySeatsPerSide, familyShareText, inviteChoices, isFamilyMatchState, relationshipLabels, type FamilyInvite, type FamilyMatchState, type FamilyMessage, type FamilyPendingInvite, type FamilyRelationship, type FamilyRequest, type FamilyRoom, type FamilySeat } from './model';
import { FamilyPreparation } from './FamilyPreparation';
import { FamilyLoading } from './FamilyLoading';
import './family.css';
import './family-seats.css';
import './guidance.css';

const ar = new Intl.NumberFormat('ar-SA');
const time = (value: string) => Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat('ar-SA', { hour: 'numeric', minute: '2-digit' }).format(new Date(value)) : '';
const day = (value: string) => Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat('ar-SA', { calendar: 'gregory', day: 'numeric', month: 'long' }).format(new Date(value)) : '';
const message = (error: unknown) => error instanceof Error && /[؀-ۿ]/.test(error.message) ? error.message : 'تعذّر إتمام الطلب. حاول مرة أخرى.';

export function FamilyFrame({ children, onBack, backLabel = 'رجوع', swipeBack = true, screenRef, inRoom = false }: { children: ReactNode; onBack?: () => void; backLabel?: string; swipeBack?: boolean; screenRef?: RefObject<HTMLElement | null>; inRoom?: boolean }) {
  useCapturePrivacy('chat');
  return <main ref={screenRef} className={'app-screen fb-screen' + (inRoom ? ' fb-in-room' : '')} dir="rtl"><div className="screen-content fb-content">{!inRoom && <header className="fb-navigation">{onBack ? <button data-nf-back={swipeBack || undefined} className="fb-back" type="button" onClick={onBack}><ArrowRight size={16} /> {backLabel}</button> : <span />}<Brand compact /></header>}{children}</div></main>;
}

export function ConfirmFamilyAction({ title, description, confirmLabel = 'تأكيد', busy, onCancel, onConfirm }: { title: string; description: string; confirmLabel?: string; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const element = ref.current; element?.showModal(); return () => element?.close(); }, []);
  return <dialog ref={ref} className="fb-dialog" dir="rtl" aria-labelledby="fb-confirm-title" onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}><span className="fb-dialog-icon"><ShieldCheck size={24} /></span><h2 id="fb-confirm-title">{title}</h2><p>{description}</p><div><button className="btn-secondary" disabled={busy} autoFocus onClick={onCancel}>تراجع</button><button className="btn-primary" disabled={busy} onClick={onConfirm}>{busy ? 'لحظة…' : confirmLabel}</button></div></dialog>;
}

export function FamilyChat({ room, request, guardian, onBack, exitLabel, onExit, initialMessage }: { initialMessage?:string;room: FamilyRoom; request: FamilyRequest; guardian: boolean; onBack: () => void; exitLabel: string; onExit: () => void }) {
  const [rows, setRows] = useState<FamilyMessage[]>([]), [draft, setDraft] = useState(''), [error, setError] = useState('');
  const [loading, setLoading] = useState(true), [access, setAccess] = useState(true), [older, setOlder] = useState(false), [hasOlder, setHasOlder] = useState(false);
  const [pending, setPending] = useState<{ body: string; clientId: string; failed: boolean } | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [details, setDetails] = useState(false);
  const composer = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null), atBottom = useRef(true), latestRead = useRef(''), generation = useRef(0), sending = useRef(false), currentRows = useRef<FamilyMessage[]>([]);
  const readVisible = useCallback(() => {
    const last = currentRows.current.filter(item => !item.senderIsMe).at(-1), container = log.current;
    if (!last || !container || latestRead.current === last.id || document.hidden || document.querySelector('dialog[open]')) return;
    const element = container.querySelector<HTMLElement>(`[data-message-id="${last.id}"]`);
    if (!element) return;
    const bounds = element.getBoundingClientRect(), area = container.getBoundingClientRect(), viewport = window.visualViewport;
    const top = Math.max(area.top, viewport?.offsetTop ?? 0), bottom = Math.min(area.bottom, (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight));
    if (bounds.height <= 0 || bounds.bottom <= top || bounds.bottom > bottom + 1) return;
    latestRead.current = last.id;
    void request('read', { roomId: room.id, messageId: last.id }).catch(() => { if (latestRead.current === last.id) latestRead.current = ''; });
  }, [request, room.id]);
  const refresh = useCallback(async () => {
    const ticket = generation.current;
    try {
      const value = await request('messages', { roomId: room.id });
      if (ticket !== generation.current || document.hidden) return;
      if (!Array.isArray(value)) throw Error('تعذّر فتح رسائل المساحة.');
      const messages = value as FamilyMessage[];
      const known = new Map(currentRows.current.map(item => [item.id, item])); messages.forEach(item => known.set(item.id, item));
      const merged = Array.from(known.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
      currentRows.current = merged; setRows(merged); setLoading(false); setAccess(true); setError('');
      if (currentRows.current.length <= 50) setHasOlder(messages.length === 50);
    } catch (cause) { if (ticket === generation.current) { currentRows.current = []; setRows([]); setAccess(false); setLoading(false); setError(message(cause)); } }
  }, [request, room.id]);
  useLayoutEffect(() => {
    generation.current += 1; currentRows.current = []; setRows([]); setPending(null); setDraft(''); setError(''); setLoading(true); setAccess(true); latestRead.current = ''; sending.current = false;
    let fetching: number | null = null;
    async function load() { const ticket = generation.current; if (document.hidden || fetching === ticket) return; fetching = ticket; try { await refresh(); } finally { if (fetching === ticket) fetching = null; } }
    function visible() { generation.current += 1; currentRows.current = []; setRows([]); setAccess(false); if (!document.hidden) { fetching = null; setLoading(true); void load(); } }
    void load(); const timer = window.setInterval(() => void load(), 5000); document.addEventListener('visibilitychange', visible);
    return () => { generation.current += 1; clearInterval(timer); document.removeEventListener('visibilitychange', visible); };
  }, [refresh]);
  useLayoutEffect(() => { if (atBottom.current && log.current) log.current.scrollTop = log.current.scrollHeight; const frame = requestAnimationFrame(readVisible); return () => cancelAnimationFrame(frame); }, [rows, pending, preparing, details, readVisible]);
  useLayoutEffect(() => {
    const element = log.current;
    if (!element) return;
    const observer = new ResizeObserver(() => { if (atBottom.current) element.scrollTop = element.scrollHeight; readVisible(); });
    observer.observe(element);
    return () => observer.disconnect();
  }, [readVisible]);
  useEffect(() => {
    window.addEventListener('scroll', readVisible, true); window.addEventListener('resize', readVisible);
    window.visualViewport?.addEventListener('resize', readVisible); window.visualViewport?.addEventListener('scroll', readVisible);
    return () => { window.removeEventListener('scroll', readVisible, true); window.removeEventListener('resize', readVisible); window.visualViewport?.removeEventListener('resize', readVisible); window.visualViewport?.removeEventListener('scroll', readVisible); };
  }, [readVisible]);
  const [jumpTarget,setJumpTarget]=useState(initialMessage);
  useEffect(()=>{setJumpTarget(initialMessage);},[initialMessage]);
  useEffect(()=>{
    if(!jumpTarget||loading||!access||!log.current)return;
    atBottom.current=false;
    const row=Array.from(log.current.querySelectorAll<HTMLElement>('[data-message-id]')).find(el=>el.dataset.messageId===jumpTarget);
    if(row){log.current.scrollTop+=row.getBoundingClientRect().top-log.current.getBoundingClientRect().top-20;row.focus({preventScroll:true});setJumpTarget(undefined);}
    else if(hasOlder&&!older&&!error)void loadOlder();
    else if(!hasOlder){setError('الرسالة لم تعد متاحة في هذه الغرفة.');setJumpTarget(undefined);}
  },[jumpTarget,rows,loading,access,hasOlder,older,error]);
  async function send(retry = false) {
    if (sending.current || !room.canSend || !access) return;
    const item = retry ? pending : { body: draft.trim(), clientId: crypto.randomUUID(), failed: false };
    if (!item?.body || item.body.length > 1000) return;
    const ticket = generation.current; sending.current = true; setPending({ ...item, failed: false }); if (!retry) setDraft(''); atBottom.current = true;
    try { await request('send', { roomId: room.id, body: item.body, clientId: item.clientId }); if (ticket !== generation.current) return; setPending(null); await refresh(); }
    catch (cause) { if (ticket === generation.current) { setPending({ ...item, failed: true }); setError(message(cause)); } }
    finally { if (ticket === generation.current) sending.current = false; }
  }
  async function loadOlder() {
    if (older || !rows.length) return;
    const ticket = generation.current; setOlder(true);
    const height = log.current?.scrollHeight ?? 0;
    try { const result = await request('messages', { roomId: room.id, beforeId: rows[0].id }); if (ticket !== generation.current || !Array.isArray(result)) return; const oldRows = result as FamilyMessage[]; currentRows.current = [...oldRows.filter(item => !currentRows.current.some(existing => existing.id === item.id)), ...currentRows.current]; setRows(currentRows.current); setHasOlder(oldRows.length === 50); requestAnimationFrame(() => { if (ticket === generation.current && log.current) log.current.scrollTop += log.current.scrollHeight - height; }); }
    catch (cause) { if (ticket === generation.current) setError(message(cause)); }
    finally { if (ticket === generation.current) setOlder(false); }
  }
  return <><section className="fb-chat" aria-label={`المحادثة العائلية: ${room.title}`}>
    <header className="fb-chat-header">
      <button data-nf-back={!pending && !draft.trim() ? 'local' : undefined} type="button" className="fb-room-icon" onClick={onBack} aria-label="رجوع"><ArrowRight size={20}/></button>
      <span className="fb-chat-emblem" aria-hidden="true"><UsersRound size={19}/></span>
      <div className="fb-chat-identity"><h1>{room.title}</h1><p>محادثة مستقلة <i aria-hidden="true">·</i> المشاركون ({ar.format(room.participants.filter(item => !item.left).length)})</p></div>
      <KeyboardDismiss/>
      <button className="fb-room-icon" type="button" aria-label="تفاصيل الغرفة والمشاركون" aria-haspopup="dialog" onClick={() => setDetails(true)}><MoreHorizontal size={21}/></button>
    </header>
    <div className="fb-chat-log" ref={log} role="log" aria-label="رسائل جسر الأهل" onScroll={() => { if (log.current) atBottom.current = log.current.scrollHeight - log.current.scrollTop - log.current.clientHeight < 12; readVisible(); }}>
    {hasOlder && <button className="fb-history" disabled={older} onClick={() => void loadOlder()}>{older ? 'جارٍ التحميل…' : 'الرسائل السابقة'}</button>}{loading && <FamilyLoading view="chat"/>}{!loading && access && !rows.length && <div className="fb-first-message"><HeartHandshake size={28} /><h3>غرفة لبداية طيبة</h3><p>ابدؤوا بالسلام والتعريف بأنفسكم.</p></div>}
    {rows.map((item, index) => <div key={item.id}>{(!index || day(rows[index - 1].createdAt) !== day(item.createdAt)) && <p className="fb-message-day">{day(item.createdAt)}</p>}<article tabIndex={-1} data-message-id={item.id} className={'fb-message' + (item.senderIsMe ? ' fb-message-mine' : '')}><strong>{item.senderIsMe ? 'أنت' : item.senderName}</strong><p dir="auto">{item.body}</p><small>{time(item.createdAt)}{item.senderIsMe && <Check size={12} aria-label="أُرسلت" />}</small></article></div>)}
    {pending && !rows.some(item => item.clientId === pending.clientId) && <article className="fb-message fb-message-mine fb-message-pending"><strong>أنت</strong><p dir="auto">{pending.body}</p><small>{pending.failed ? 'لم تُرسل' : 'جارٍ الإرسال…'}</small>{pending.failed && <div><button type="button" onClick={() => void send(true)}>إعادة المحاولة</button><button type="button" onClick={() => { setDraft(pending.body); setPending(null); }}>تعديل</button></div>}</article>}
  </div>{error && <p className="fb-error" role="alert">{error}</p>}
    <form className="fb-composer" onSubmit={event => { event.preventDefault(); void send(); }}>
      <textarea ref={composer} enterKeyHint="enter" aria-label="رسالتك إلى الأسرة" placeholder="رسالتك إلى الأسرة…" maxLength={1000} rows={draft.includes('\n') ? 3 : 1} value={draft} disabled={!access || !room.canSend} onChange={event => setDraft(event.target.value)} />
      <button type="submit" className="fb-send" onPointerDown={event => { if (event.pointerType === 'touch') event.preventDefault(); }} disabled={!draft.trim() || Boolean(pending) || !access || !room.canSend} aria-label="إرسال رسالة إلى الأسرة"><Send size={19}/></button>
    </form>
  </section>
    {details && <Sheet title="غرفة الأهل" className="fb-room-details" swipeToDismiss onClose={() => setDetails(false)}>
      <p className="fb-room-privacy"><LockKeyhole size={15}/>الغرفة منفصلة عن محادثتكما الخاصة؛ لا يرى الأهل رسائلكما ولا صوركما.</p>
      <h3>المشاركون</h3>
      <ul>{room.participants.map(person => <li key={person.id}><span className="fb-room-initial" aria-hidden="true">{Array.from(person.name)[0]}</span><strong>{person.name}</strong><small>{person.left ? 'غادر الغرفة' : person.role === 'family' ? 'من الأهل' : 'طرف التعارف'}</small></li>)}</ul>
      <button type="button" className="fb-room-option" disabled={!access || !room.canSend || Boolean(pending) || Boolean(draft.trim())} onClick={() => { setDetails(false); setPreparing(true); }}><HeartHandshake size={18}/>{guardian ? 'تجهيز خطوة قادمة' : 'تجهيز تعريف أو خطوة قادمة'}<ChevronLeft size={15}/></button>
      <details className="fb-room-support"><summary><ShieldCheck size={18}/>مساعدة أو إبلاغ</summary><SupportContact subject="مساعدة أو بلاغ في جسر الأهل" context="غرفة الأهل"/></details>
      <button type="button" className="fb-room-option fb-room-close" onClick={() => { setDetails(false); onExit(); }}><LogOut size={17}/>{exitLabel}</button>
    </Sheet>}
    {access && room.canSend && <FamilyPreparation room={room} guardian={guardian} open={preparing} onClose={() => setPreparing(false)} onDraft={body => { setDraft(body); setPreparing(false); requestAnimationFrame(() => composer.current?.focus()); }}/>} </>;
}

const initial = (name: string) => Array.from(name.trim().replace(/^(أبو|ابو|أم|ام|بنت|بن)\s+/, ''))[0] ?? '؟';
type Confirm = { title: string; description: string; confirmLabel: string; run: () => Promise<void> };

/** One seat in the majlis: a relative who joined, a link still unopened, or an open place. */
function Seat({ seat, invite, side, onTap, label }: { seat?: FamilySeat; invite?: FamilyPendingInvite; side: 'mine' | 'peer'; onTap?: () => void; label: string }) {
  const kind = seat ? 'joined' : invite ? 'waiting' : onTap ? 'open' : 'empty';
  const body = <>
    <span className="fs-avatar" aria-hidden="true">{seat ? initial(seat.name) : invite ? <Clock3 size={17}/> : kind === 'open' ? <Plus size={18}/> : null}</span>
    <span className="fs-copy">
      <strong>{seat ? seat.name : invite ? relationshipLabels[invite.relationship] : kind === 'open' ? 'ادعُ' : ''}</strong>
      <small>{seat ? relationshipLabels[seat.relationship] : invite ? 'لم يفتح الرابط بعد' : kind === 'open' ? 'أحدًا من أهلك' : ''}</small>
    </span>
  </>;
  return onTap ? <button type="button" className="fs-seat" data-kind={kind} data-side={side} aria-label={label} onClick={onTap}>{body}</button>
    : <div className="fs-seat" data-kind={kind} data-side={side} aria-label={label} role="listitem">{body}</div>;
}

function InvitePicker({ busy, onPick, onClose, replacing }: { busy: boolean; onPick: (relationship: FamilyRelationship) => void; onClose: () => void; replacing?: FamilyRelationship }) {
  const [choice, setChoice] = useState<FamilyRelationship | null>(replacing ?? null);
  return <Sheet title={replacing ? 'رابط جديد' : 'من تدعو؟'} className="fs-picker" swipeToDismiss dismissDisabled={busy} onClose={onClose}>
    <p className="fs-picker-lead">{replacing ? 'نرسل رابطًا جديدًا ويتوقف الرابط السابق.' : 'يصله رابط يفتحه ويكتب اسمه فقط، بلا حساب ولا كلمة مرور.'}</p>
    {!replacing && <div className="fs-choices" role="radiogroup" aria-label="صلة القرابة">{inviteChoices.map(item => <button key={item.id} type="button" role="radio" aria-checked={choice === item.id} className="fs-choice" onClick={() => setChoice(item.id)}>{item.label}</button>)}</div>}
    <button type="button" className="btn-primary fb-full fs-send" disabled={!choice || busy} onClick={() => choice && onPick(choice)}><Share2 size={17}/>{busy ? 'نجهّز الرابط…' : 'أرسل الرابط'}</button>
    <p className="fs-picker-note"><LockKeyhole size={13}/> الرابط صالح ٧ أيام ولشخص واحد.</p>
  </Sheet>;
}

function SharedLink({ url, onClose }: { url: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false), [failed, setFailed] = useState(false);
  return <Sheet title="انسخ الرابط وأرسله" className="fs-picker" swipeToDismiss onClose={onClose}>
    <p className="fs-picker-lead">أرسله بالطريقة التي تناسبك، مثل واتساب أو رسالة نصية.</p>
    <input className="fs-link" readOnly dir="ltr" value={url} aria-label="رابط الدعوة" onFocus={event => event.currentTarget.select()}/>
    <button type="button" className="btn-primary fb-full fs-send" onClick={() => void navigator.clipboard.writeText(url).then(() => { setCopied(true); feedback('success'); }).catch(() => setFailed(true))}><Copy size={16}/>{copied ? 'نُسخ الرابط' : 'نسخ الرابط'}</button>
    {failed && <p className="fs-picker-note" role="status">حدّد الرابط وانسخه يدويًا.</p>}
  </Sheet>;
}

/** «إشراك الأهل» for one accepted introduction. */
function FamilyMatchPanel({ request, connectionId, peerName, onBack, backLabel, initialRoom, initialMessage, testMode = false }: { request: FamilyRequest; connectionId: string; peerName?: string; onBack: () => void; backLabel: string; initialRoom?: string; initialMessage?: string; testMode?: boolean }) {
  const [state, setState] = useState<FamilyMatchState | null>(null), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false), [retry, setRetry] = useState(0), [chat, setChat] = useState(false);
  const [picker, setPicker] = useState<{ replace?: FamilyPendingInvite } | null>(null), [shared, setShared] = useState(''), [confirm, setConfirm] = useState<Confirm | null>(null);
  const generation = useRef(0), mutating = useRef(false), heading = useRef<HTMLHeadingElement>(null);
  const load = useCallback(async () => {
    const ticket = generation.current, value = await request('match_state', { connectionId });
    if (ticket !== generation.current || document.hidden) return;
    if (!isFamilyMatchState(value)) throw Error('تعذّر فتح غرفة الأهل.');
    setState(value); setError('');
  }, [request, connectionId]);
  useLayoutEffect(() => {
    generation.current += 1; setState(null); setError(''); heading.current?.focus({ preventScroll: true });
    let pending = false;
    async function refresh() { if (document.hidden || pending || mutating.current) return; pending = true; const ticket = generation.current; try { await load(); } catch (cause) { if (ticket === generation.current) setError(message(cause)); } finally { pending = false; } }
    void refresh(); const timer = window.setInterval(() => void refresh(), 6000);
    const visible = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', visible);
    return () => { generation.current += 1; clearInterval(timer); document.removeEventListener('visibilitychange', visible); };
  }, [load, retry]);
  const opened = useRef(false);
  useEffect(() => { if (!opened.current && initialRoom && state?.room?.id === initialRoom && state.room.canRead) { opened.current = true; setChat(true); } }, [state, initialRoom]);

  async function act<T>(work: () => Promise<T>, done?: (value: T) => void | Promise<void>) {
    if (mutating.current) return; mutating.current = true; const ticket = ++generation.current; setBusy(true); setError(''); setNotice('');
    try { const value = await work(); if (ticket !== generation.current) return; await done?.(value); if (!testMode) feedback('success'); }
    catch (cause) { if (ticket === generation.current) setError(message(cause)); }
    finally { mutating.current = false; if (ticket === generation.current) { setBusy(false); setConfirm(null); } }
  }
  function invite(relationship: FamilyRelationship) {
    void act(() => request('invite', { connectionId, relationship, ...(picker?.replace ? { replaceInviteId: picker.replace.id } : {}) }) as Promise<FamilyInvite>, async result => {
      setState(result.state); setPicker(null);
      const url = familyInviteUrl(result.token, import.meta.env.VITE_MARRIAGE_FAMILY_PUBLIC_URL?.trim() || window.location.origin);
      if (navigator.share) {
        try { await navigator.share({ title: 'غرفة الأهل في وُدَين', text: familyShareText(name), url }); setNotice('أُرسلت الدعوة. سيظهر الاسم هنا عندما ينضم.'); return; }
        catch (cause) { if (cause instanceof Error && cause.name === 'AbortError') { setShared(url); return; } }
      }
      setShared(url);
    });
  }
  const name = peerName || state?.peerName || 'الطرف الآخر';
  const mine = state?.myFamily ?? [], theirs = state?.peerFamily ?? [], invites = state?.invites ?? [];
  const room = state?.room, active = room?.status === 'active' && room.canRead;
  if (chat && room && active) return <FamilyFrame inRoom swipeBack={false}><FamilyChat key={room.id} room={familyChatRoom(room, connectionId)} request={request} guardian={false} initialMessage={room.id === initialRoom ? initialMessage : undefined}
    onBack={() => { setChat(false); void load().catch(() => {}); }} exitLabel="إيقاف مشاركة الأهل"
    onExit={() => setConfirm({ title: 'إيقاف مشاركة الأهل؟', description: 'تُغلق غرفة الأهل للجميع ويتوقف وصولهم إليها. يمكنكما دعوة الأهل من جديد لاحقًا في غرفة جديدة.', confirmLabel: 'إيقاف', run: async () => { await act(() => request('consent', { connectionId, agree: false }), value => { if (isFamilyMatchState(value)) setState(value); setChat(false); }); } })}/>
    {confirm && <ConfirmFamilyAction {...confirm} busy={busy} onCancel={() => setConfirm(null)} onConfirm={() => void confirm.run()}/>}</FamilyFrame>;

  const status = !state?.available ? '' : active ? (theirs.length + mine.length ? '' : 'الغرفة مفتوحة، ولم ينضم أحد من الأهل بعد.')
    : state.mine && !state.peerInvited ? `أبلغنا ${name} برغبتك في إشراك الأهل. تفتح الغرفة عندما يُدعى أحد من أهل ${name} أيضًا.`
    : !state.mine && state.peerInvited ? `وصلتك دعوة لإشراك الأهل من ${name}. ادعُ أحدًا من أهلك لتفتح الغرفة.`
    : `تفتح الغرفة عندما يدعو كل منكما أحدًا من أهله.`;
  const openSeats = Math.max(0, familySeatsPerSide - mine.length - invites.length);
  return <FamilyFrame onBack={onBack} backLabel={backLabel} swipeBack={!busy && !picker && !shared && !confirm}>
    <section className="fs-hero">
      <LogoHero size="medium"/>
      <h1 ref={heading} tabIndex={-1}>غرفة الأهل</h1>
      <p>محادثة تجمع أهلك وأهل {name}. لا يرون محادثتكما ولا صوركما.</p>
    </section>
    {error && <div className="fb-feedback fb-error" role="alert"><p>{error}</p>{!state && <button className="fb-text-button" onClick={() => setRetry(value => value + 1)}>إعادة المحاولة</button>}</div>}
    {notice && <p className="fs-notice" role="status"><Check size={15}/>{notice}</p>}
    {!state && !error && <FamilyLoading view="hub"/>}
    {state && !state.available && <p className="fs-status">إشراك الأهل متاح مع تعارف مقبول ونشط فقط.</p>}
    {state?.available && <>
      <div className="fs-majlis" data-open={active || undefined}>
        <section className="fs-side" aria-labelledby="fs-mine"><h2 id="fs-mine">أهلك</h2><div role="list" className="fs-seats">
          {mine.map(seat => <Seat key={seat.id} seat={seat} side="mine" label={`${seat.name}، ${relationshipLabels[seat.relationship]}. خيارات`} onTap={() => setConfirm({ title: `إزالة ${seat.name}؟`, description: 'يخرج من غرفة الأهل وتبقى رسائله السابقة للبقية.', confirmLabel: 'إزالة', run: async () => { await act(() => request('remove_relative', { connectionId, participantId: seat.id }), value => { if (isFamilyMatchState(value)) setState(value); setNotice(`أُزيل ${seat.name} من الغرفة.`); }); } })}/>)}
          {invites.map(item => <div key={item.id} className="fs-waiting"><Seat invite={item} side="mine" label={`${relationshipLabels[item.relationship]}، لم يفتح الرابط بعد`}/><div className="fs-waiting-actions"><button type="button" disabled={busy} onClick={() => setPicker({ replace: item })}>رابط جديد</button><button type="button" disabled={busy} onClick={() => void act(() => request('revoke_invite', { inviteId: item.id, connectionId }), () => load())}>إلغاء</button></div></div>)}
          {Array.from({ length: openSeats }, (_, index) => <Seat key={'open' + index} side="mine" label={index ? 'مكان فارغ' : 'ادعُ أحدًا من أهلك'} onTap={index ? undefined : () => { if (!busy) setPicker({}); }}/>)}
        </div></section>
        <span className="fs-table" aria-hidden="true"/>
        <section className="fs-side" aria-labelledby="fs-peer"><h2 id="fs-peer">أهل {name}</h2><div role="list" className="fs-seats">
          {theirs.map(seat => <Seat key={seat.id} seat={seat} side="peer" label={`${seat.name}، ${relationshipLabels[seat.relationship]}`}/>)}
          {Array.from({ length: Math.max(0, familySeatsPerSide - theirs.length) }, (_, index) => <Seat key={'peer' + index} side="peer" label="مكان فارغ"/>)}
        </div></section>
      </div>
      {status && <p className="fs-status" role="status">{status}</p>}
      {active && <button type="button" className="btn-primary fb-full fs-open" onClick={() => setChat(true)}><MessageCircle size={18}/>فتح غرفة الأهل{room.unread > 0 && <span className="fb-unread" aria-label={`${room.unread} رسائل جديدة`}>{ar.format(room.unread)}</span>}</button>}
      <details className="fs-privacy"><summary><LockKeyhole size={15}/>من يرى ماذا؟</summary><p>يرى الأهل رسائل هذه الغرفة وأسماء من فيها فقط. محادثتكما الخاصة وصوركما وإجاباتكما تبقى لكما. الاسم وصلة القرابة يكتبهما المدعو بنفسه، وليسا توثيقًا للهوية.</p><p>يمكنك إزالة من دعوته في أي وقت، ويستطيع كل مدعو مغادرة الغرفة. تُغلق الغرفة إذا انتهى التعارف.</p></details>
      {state.mine && <button type="button" className="fs-stop" disabled={busy} onClick={() => setConfirm({ title: 'إيقاف مشاركة الأهل؟', description: 'تُغلق غرفة الأهل للجميع وتتوقف الروابط التي لم تُستخدم. يمكنكما البدء من جديد لاحقًا.', confirmLabel: 'إيقاف', run: async () => { await act(() => request('consent', { connectionId, agree: false }), value => { if (isFamilyMatchState(value)) setState(value); setNotice('توقفت مشاركة الأهل في هذا التعارف.'); }); } })}>إيقاف مشاركة الأهل</button>}
    </>}
    <SupportContact subject="مساعدة في غرفة الأهل" context="دعوة الأهل أو غرفة الأهل"/>
    {picker && <InvitePicker busy={busy} replacing={picker.replace?.relationship} onClose={() => !busy && setPicker(null)} onPick={invite}/>}
    {shared && <SharedLink url={shared} onClose={() => { setShared(''); setNotice('سيظهر الاسم هنا عندما ينضم.'); }}/>}
    {confirm && <ConfirmFamilyAction {...confirm} busy={busy} onCancel={() => setConfirm(null)} onConfirm={() => void confirm.run()}/>}
  </FamilyFrame>;
}

/** From Settings or a notification: choose the introduction, or jump to the room a notification named. */
function FamilyOverview({ source, request, onBack, initialRoom, initialMessage }: { source: CommunitySource; request: FamilyRequest; onBack: () => void; initialRoom?: string; initialMessage?: string }) {
  const [connections, setConnections] = useState<Connection[] | null>(null), [selected, setSelected] = useState<Connection | null>(null), [error, setError] = useState('');
  useEffect(() => { let active = true;
    void source.inbox().then(async items => {
      const accepted = items.filter(item => item.status === 'accepted' && source.familyEligibleConnection?.(item.id) !== false);
      if (!active) return; setConnections(accepted);
      if (initialRoom) {
        const rooms = await request('state').then(value => (value as { rooms?: FamilyRoom[] }).rooms ?? []).catch(() => [] as FamilyRoom[]);
        const target = accepted.find(item => item.id === rooms.find(room => room.id === initialRoom)?.connectionId);
        if (active && target) setSelected(target);
      } else if (accepted.length === 1) setSelected(accepted[0]);
    }).catch(cause => { if (active) setError(message(cause)); });
    return () => { active = false; }; }, [source, request, initialRoom]);
  if (selected) return <FamilyMatchPanel request={request} connectionId={selected.id} peerName={selected.person.alias} testMode={source.familyTestMode} initialRoom={initialRoom} initialMessage={initialMessage}
    backLabel={connections && connections.length > 1 ? 'التعارفات' : 'رجوع'} onBack={connections && connections.length > 1 ? () => setSelected(null) : onBack}/>;
  return <FamilyFrame onBack={onBack}>
    <section className="fs-hero"><LogoHero size="medium"/><h1>غرفة الأهل</h1><p>اختر التعارف الذي تريد إشراك الأهل فيه.</p></section>
    {error && <p className="fb-feedback fb-error" role="alert">{error}</p>}
    {!connections && !error && <FamilyLoading view="hub"/>}
    {connections && !connections.length && <p className="fs-status">تظهر غرفة الأهل داخل التعارف المقبول. افتح المحادثة ثم «إشراك الأهل».</p>}
    {connections && connections.length > 0 && <ul className="fs-matches">{connections.map(item => <li key={item.id}><button type="button" onClick={() => setSelected(item)}><UsersRound size={19}/><span>{item.person.alias}</span><ChevronLeft size={16}/></button></li>)}</ul>}
  </FamilyFrame>;
}

export function FamilyBridgePanel({ source, onBack, connectionId, name, initialRoom, initialMessage }: { initialRoom?: string; initialMessage?: string; focusLink?: string; source: CommunitySource; onBack: () => void; connectionId?: string; name?: string }) {
  if (!source.family) return <FamilyFrame onBack={onBack}><p className="fb-feedback">غرفة الأهل غير متاحة في هذه الجلسة.</p></FamilyFrame>;
  if (connectionId) return <FamilyMatchPanel request={source.family} connectionId={connectionId} peerName={name} onBack={onBack} backLabel="العودة للمحادثة" initialRoom={initialRoom} initialMessage={initialMessage} testMode={source.familyTestMode}/>;
  return <FamilyOverview source={source} request={source.family} onBack={onBack} initialRoom={initialRoom} initialMessage={initialMessage}/>;
}
