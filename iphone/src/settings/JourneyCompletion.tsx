import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, HeartHandshake, X } from "../BrandIcons";
import { Brand } from '../Brand';
import { SupportContact } from '../help/SupportContact';
import { feedback } from '../feedback/haptics';

export type JourneyStage = 'engaged' | 'married';
export type JourneyOutcome = { stage: JourneyStage; recordedAt: string };
/** Reads and changes this member's own, opt-in outcome. Nothing is recorded unless the member saves it. */
export type JourneyOutcomeStore = { read(): Promise<JourneyOutcome | null>; save(stage: JourneyStage | null): Promise<JourneyOutcome | null> };

type Props = {
  outcome?: JourneyOutcomeStore;
  paused: boolean;
  busy: boolean;
  demo: boolean;
  canPause: boolean;
  onBack: () => void;
  onPause: () => void;
  onMembership?: () => void;
  onFamily?: () => void;
  onReadiness?: () => void;
};

function PauseForNextStep({ busy, close, confirm }: { busy: boolean; close: () => void; confirm: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const el = dialog.current; el?.showModal(); return () => el?.close(); }, []);
  return <dialog ref={dialog} className="st-dialog st-data-dialog" dir="rtl" aria-labelledby="completion-pause-title"
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <header className="st-data-head"><h2 id="completion-pause-title">إيقاف الترشيحات الآن؟</h2><button className="st-data-close" onClick={close} disabled={busy} aria-label="إغلاق"><X size={20}/></button></header>
    <p>يُخفى ملفك عن الطلبات الجديدة ويُغلق الترشيح المقترح. تبقى المحادثات المقبولة وجسر الأهل متاحة مع صلاحية العضوية. يمكن استئناف الترشيحات من الإعدادات، لكن الترشيح المغلق لا يعود تلقائيًا.</p>
    <p>لا يُعلن هذا خطوبة أو زواجًا، ولا يغيّر حالة الطرف الآخر. يستمر اشتراك Apple حتى تلغي تجديده.</p>
    <form onSubmit={event => { event.preventDefault(); if (!busy) { confirm(); close(); } }}>
      <button className="btn-secondary" type="button" autoFocus onClick={close} disabled={busy}>العودة لترتيب الخطوة</button>
      <button className="btn-primary" disabled={busy}>إيقاف الترشيحات</button>
    </form>
  </dialog>;
}

function ShareOutcome({ store, stage }: { store: JourneyOutcomeStore; stage: JourneyStage }) {
  const [saved, setSaved] = useState<JourneyOutcome | null | undefined>();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { let live = true; store.read().then(v => { if (live) setSaved(v); }, () => { if (live) setSaved(null); }); return () => { live = false; }; }, [store]);
  const label = stage === 'married' ? 'الزواج' : 'الخطوبة';
  async function change(next: JourneyStage | null) {
    if (working) return;
    setWorking(true); setError('');
    try { setSaved(await store.save(next)); feedback(next ? 'success' : 'selection'); }
    catch { setError('تعذّر حفظ اختيارك. حاول مرة ثانية.'); }
    finally { setWorking(false); }
  }
  if (saved === undefined) return null;
  const current = saved?.stage === stage;
  return <div className="st-completion-share" aria-live="polite">
    {current ? <p className="st-completion-status"><Check size={18} aria-hidden="true"/> حُفظت {label} لحسابك. شكرًا لمشاركتنا الخبر.</p>
      : <><h3>أخبر وُدَين بـ{label} (اختياري)</h3>
        <p>نحفظ أن حسابك وصل إلى {label} وتاريخ ذلك فقط، دون اسم الطرف الآخر أو أي تفاصيل. لا يراه أي عضو، ويدخل في أرقام مجمّعة تساعدنا على تحسين التوافق.</p></>}
    {error && <p role="alert" className="form-error">{error}</p>}
    {current ? <button type="button" className="btn-text" disabled={working} onClick={() => change(null)}>إلغاء الحفظ</button>
      : <button type="button" className="btn-secondary" disabled={working} onClick={() => change(stage)}>{working ? 'جارٍ الحفظ…' : 'أخبر وُدَين بـ' + label}</button>}
  </div>;
}

export function JourneyCompletion({ outcome, paused, busy, demo, canPause, onBack, onPause, onMembership, onFamily, onReadiness }: Props) {
  const [stage, setStage] = useState('proceeding');
  const [confirmPause, setConfirmPause] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { window.scrollTo(0, 0); title.current?.focus(); }, []);
  return <main className="app-screen st-completion" dir="rtl"><div className="screen-content">
    <header className="st-top"><button data-nf-back={!busy || undefined} className="st-back" onClick={onBack}><ArrowRight size={18}/> الإعدادات</button><Brand compact/></header>
    <span className="st-dialog-icon" aria-hidden="true"><HeartHandshake/></span>
    <h1 ref={title} tabIndex={-1}>نحو بداية جديدة</h1>
    <label className="st-completion-stage">ما الخطوة التي ترتّب لها؟<select value={stage} onChange={event => setStage(event.target.value)}>
      <option value="proceeding">نرغب في التقدم معًا</option><option value="engaged">تمت الخطوبة</option><option value="married">تم الزواج</option>
    </select></label>
    <p className="st-completion-note">{outcome ? 'اختيار الخطوة هنا لا يُحفظ، إلا إذا أخبرتنا بالخطوبة أو الزواج بنفسك.' : 'هذا الاختيار خاص بهذه الزيارة فقط.'}</p>
    <section className="st-completion-card"><h2>١ · اتفقا على الخطوة القادمة</h2>
      <p>{stage === 'married' ? 'راجعا ما تريدان الاحتفاظ به من بياناتكما، كلّ من حسابه.' : stage === 'engaged' ? 'اتفقا على ترتيبات الخطوبة مع العائلتين.' : 'حدّدا موعدًا للقاء العائلتين ومن يتولى التنسيق.'}</p>
      {stage === 'proceeding' ? <div className="st-completion-prep"><h3>قبل الشوفة</h3><ul>
        <li>اتفقا على من يحضر من الأهل، ومن يتواصل لتحديد الموعد.</li>
        <li>اجعلا اللقاء الأول بحضور الأهل وفي بيت العائلة أو مكان عائلي مناسب.</li>
        <li>جهّز سؤالين أو ثلاثة يهمّك سماع جوابها وجهًا لوجه.</li>
        <li>بعد اللقاء خذ وقتك. لا يلزمك قرار في اليوم نفسه.</li>
      </ul></div> : <p className="st-completion-wish"><HeartHandshake size={18} aria-hidden="true"/>{stage === 'married' ? 'مبارك زواجكما. نتمنى لكما بيتًا عامرًا بالمودة.' : 'مبارك الخطوبة. نتمنى لكما التوفيق في ما هو قادم.'}</p>}
      <div className="st-completion-actions">{onFamily && <button className="btn-secondary" onClick={onFamily}>ترتيب الخطوة مع الأهل</button>}{onReadiness && <button className="btn-secondary" onClick={onReadiness}>مراجعة استعداداتي الخاصة</button>}</div>
      {outcome && stage !== 'proceeding' && <ShareOutcome store={outcome} stage={stage as JourneyStage}/>}
    </section>
    <section className="st-completion-card"><h2>٢ · اختر ظهور ملفك</h2>
      {paused ? <p role="status" className="st-completion-status"><Check size={18}/> الترشيحات متوقفة وملفك مخفي عن الطلبات الجديدة؛ تبقى المحادثات المقبولة متاحة مع صلاحية العضوية.</p> : <><p>يمكنك إخفاء ملفك عن طلبات التعارف الجديدة.</p>{canPause ? <button className="btn-primary" disabled={busy} onClick={() => setConfirmPause(true)}>مراجعة إيقاف الترشيحات</button> : <p>إيقاف الترشيحات متاح مع العضوية الفعّالة.</p>}</>}
    </section>
    <section className="st-completion-card"><h2>٣ · راجع الاشتراك والبيانات</h2>
      <p>{demo ? 'هذه تجربة مجانية ولا توجد دفعة لإلغائها. في الحساب الحقيقي، إيقاف الترشيحات أو حذف الحساب لا يلغي اشتراك Apple.' : 'إيقاف الترشيحات أو حذف الحساب لا يلغي اشتراك Apple. افتح عضويتك ثم إدارة الاشتراك لإيقاف التجديد، وتحقق من تأكيد Apple.'}</p>
      <p>تجد «نسخة من بياناتي» و«حذف حسابي» في الإعدادات. المشاركة الخاصة بالصور والجواز قابلة للإيقاف من أدواتها؛ لا يمكن سحب ما احتفظ به الآخرون سابقًا.</p>
      {onMembership && <button className="btn-secondary" onClick={onMembership}>مراجعة العضوية وإدارة الاشتراك</button>}
    </section>
    <SupportContact subject="مساعدة في إكمال رحلتي في وُدَين"/>
    {confirmPause && <PauseForNextStep busy={busy} close={() => setConfirmPause(false)} confirm={onPause}/>}
  </div></main>;
}
