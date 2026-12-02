import { useEffect, useMemo, useRef, useState } from 'react';
import { Sheet } from './Sheet';
import { MotionPressButton } from '../motion/Reanimated';
import { SuccessNotice } from './SuccessNotice';
import { HelpButton } from '../help/HelpCenter';
import memberAr from '../member-copy.ts';
import { Check, ChevronLeft, Heart, LockKeyhole, MessageCircle, RotateCcw, Sparkles, UsersRound } from '../BrandIcons';
import { journeyTopics, type CommunitySource, type Connection, type JourneyLadder, type JourneyReadinessAnswer, type JourneyTopicKey, type StepProgress } from './data';
import './journey-ladder.css';

const ar = new Intl.NumberFormat('ar-SA', { numberingSystem: 'arab' });
const stageNames = ['التعارف الأول', 'مناقشة أساسيات الزواج', 'الأهل'] as const;
const stageNotes = ['تعرّفا على قيم بعضكما وحياتكما اليومية.', 'الأسئلة التي تُبنى عليها الحياة معًا.', 'من يتواصل، ومتى، وكيف تكون الزيارة الأولى.'] as const;
const DAY = 86_400_000;

/** Each topic, and a question that opens it gently. The question becomes a draft the member reviews before sending. */
export const topicCopy: Record<JourneyTopicKey, [label: string, question: string]> = {
  'first:values': ['القيم والدين', 'وش القيم اللي ما تتنازل عنها في بيتك؟'],
  'first:daily': ['يومك المعتاد', 'كيف يكون يومك العادي من الصباح للمساء؟'],
  'first:work': ['العمل والطموح', 'وين تشوف نفسك في شغلك بعد خمس سنين؟'],
  'first:family': ['العائلة', 'حدّثني عن أهلك وعلاقتك فيهم.'],
  'first:interests': ['الاهتمامات', 'وش الشي اللي يسعدك وتسويه بوقت فراغك؟'],
  'basics:home': ['السكن ومكانه', 'وين تتخيل نسكن، وقريب من مين؟'],
  'basics:work': ['عمل الزوجة', 'وش رأيك في عمل الزوجة بعد الزواج؟'],
  'basics:children': ['الأطفال وتوقيتهم', 'متى تتمنى يجينا أطفال، وكم؟'],
  'basics:money': ['المال والمصاريف', 'كيف تتخيل نرتّب مصاريف البيت بيننا؟'],
  'basics:mahr': ['المهر والتجهيزات', 'وش توقعاتك عن المهر والتجهيزات؟'],
  'basics:family': ['الأهل والزيارات', 'كم مرة تتخيل نزور الأهل، وكيف نوازن بين الطرفين؟'],
  'basics:date': ['موعد الزواج', 'متى تشوف الوقت المناسب للزواج؟'],
  'family:who': ['من يتواصل مع الأهل', 'مين أنسب شخص يتواصل مع أهلي؟'],
  'family:first-call': ['أول اتصال', 'متى نرتّب أول اتصال بين الأهل؟'],
  'family:visit': ['الزيارة الأولى', 'كيف تتخيل أول زيارة؟'],
  'family:expectations': ['توقعات الأهل', 'وش أهم شي يهتم فيه أهلك؟'],
};

export function isLadder(value: StepProgress | null | undefined): value is JourneyLadder {
  return Boolean(value && 'topics' in value && (value as JourneyLadder).topics);
}

/** How far the current step's topics are: a topic counts once both of you ticked it. */
export function stepCounts(ladder: JourneyLadder) {
  const list = journeyTopics[Math.min(ladder.stage, 2)] as readonly string[];
  const peer = new Set(ladder.topics.peer);
  const both = list.filter(topic => ladder.topics.mine.includes(topic) && peer.has(topic)).length;
  return { both, total: list.length };
}

/** Whether to ask about readiness now: the step's topics are done, or a week has passed on it. */
export function readinessDue(ladder: JourneyLadder, now = Date.now()) {
  if (!ladder.pactSigned || ladder.stage >= 2) return false;
  const answer = ladder.readiness;
  if (answer?.answer === 'ready' || answer?.answer === 'not_fit') return false;
  if (answer?.answer === 'later' && now - Date.parse(answer.answeredAt) < 3 * DAY) return false;
  const { both, total } = stepCounts(ladder);
  const since = ladder.updatedAt ? Date.parse(ladder.updatedAt) : NaN;
  return both === total || (Number.isFinite(since) && now - since >= 7 * DAY);
}

type View = 'ladder' | 'topics' | 'ready' | 'exclusive';

export function JourneyLadderSheet({ source, connection, close, onEnd, reviewExclusive, choose, hasDraft, openInsights, openFamily, onCompletion, onProgress }: {
  source: CommunitySource; connection: Connection; close: () => void; onEnd: () => void; reviewExclusive?: boolean;
  onProgress: (value: StepProgress) => void; choose: (text: string) => void; hasDraft: boolean; openInsights: () => void; openFamily?: () => void; onCompletion?: () => void;
}) {
  const [ladder, setLadder] = useState<JourneyLadder | null>(null);
  const [woman, setWoman] = useState<boolean | null>(null);
  const [view, setView] = useState<View>(reviewExclusive ? 'exclusive' : 'ladder');
  const [answer, setAnswer] = useState<JourneyReadinessAnswer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{ title: string; detail: string; quiet?: boolean } | null>(null);
  const [others, setOthers] = useState<Connection[] | null>(null);
  const [retry, setRetry] = useState(0);
  const name = connection.person.alias;
  const g = (f: string, m: string) => woman ? f : m;
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true, sequence = 0;
    async function read() {
      if (!source.journey || document.hidden) return;
      const current = ++sequence;
      try {
        const [value, inbox] = await Promise.all([source.journey(connection.id), source.inbox().catch(() => null)]);
        if (active && current === sequence) { setLadder(value); setOthers(inbox?.filter(item => item.id !== connection.id) ?? null); setError(''); }
      } catch (e) { if (active && current === sequence) setError(messageFor(e)); }
    }
    void read();
    source.agreement?.(connection.id).then(pact => { if (active) setWoman(pact.actor === 'reham'); }).catch(() => undefined);
    const stop = source.watch(read);
    return () => { active = false; stop(); };
  }, [source, connection.id, retry]);
  useEffect(() => { body.current?.closest('.sheet-body, [role=dialog]')?.scrollTo?.({ top: 0 }); }, [view]);

  async function act(request: Parameters<NonNullable<CommunitySource['journey']>>[1]) {
    if (!source.journey || busy || !request) return null;
    setBusy(true); setError('');
    try {
      const next = await source.journey(connection.id, request);
      setLadder(next); onProgress(next);
      return next;
    } catch (e) { setError(messageFor(e)); setRetry(n => n + 1); return null; }
    finally { setBusy(false); }
  }
  async function saveReadiness() {
    if (!ladder || !answer || ladder.stage >= 2) return;
    const target = (ladder.stage + 1) as 1 | 2;
    const next = await act({ action: 'ready', target, answer, exclusive: target === 2 && answer === 'ready' && !ladder.exclusive ? true : undefined });
    if (!next) return;
    setView('ladder'); setAnswer(null);
    if (next.opened === 'stage') setNotice({ title: 'كلاكما مستعدّ', detail: `بدأت مرحلة ${stageNames[next.stage]}، وظهرت لكما مواضيعها.` });
    else if (answer === 'ready') setNotice({ title: 'حُفظت إجابتك بسرية', detail: `تبدأ المرحلة حين يختارها ${name} أيضًا. لن يعرف إجابتك قبل ذلك.`, quiet: true });
    else if (answer === 'later') setNotice({ title: 'خذا وقتكما', detail: 'نسألك من جديد بعد ثلاثة أيام. إجابتك لا تظهر للطرف الآخر.', quiet: true });
  }
  async function wish(value: boolean) {
    const next = await act({ action: 'exclusive_wish', wish: value });
    if (!next) return;
    setView('ladder');
    setNotice(next.opened === 'exclusive'
      ? { title: 'اخترتما التعارف الحصري', detail: 'اختاره كلٌّ منكما بنفسه. توقفت الترشيحات والطلبات الأخرى.' }
      : value ? { title: 'حُفظت رغبتك بسرية', detail: `يبدأ التعارف الحصري حين يرغب فيه ${name} أيضًا.`, quiet: true }
      : { title: 'سُحبت رغبتك', detail: 'لم يعرف بها الطرف الآخر.', quiet: true });
  }
  async function clearExclusive() {
    if (!source.journeyChoice || !ladder || busy) return;
    setBusy(true); setError('');
    try {
      await source.journeyChoice(connection.id, 'exclusive', 'clear', ladder.exclusiveId);
      const next = await source.journey!(connection.id); setLadder(next); onProgress(next);
      setNotice({ title: 'سُحبت الحصرية', detail: 'تبقى هذه المحادثة متاحة، ولا تُفتح المحادثات السابقة تلقائيًا.', quiet: true });
    } catch (e) { setError(messageFor(e)); }
    finally { setBusy(false); }
  }
  async function rewind(agree: boolean) {
    if (!source.rewindStep || !ladder || busy) return;
    setBusy(true); setError('');
    try {
      await source.rewindStep(connection.id, ladder.stage, agree);
      const next = await source.journey!(connection.id); setLadder(next); onProgress(next);
    } catch (e) { setError(messageFor(e)); }
    finally { setBusy(false); }
  }

  const dismissable = view === 'ladder' && !busy;
  const title = view === 'topics' ? 'مواضيع المرحلة' : view === 'ready' ? 'سؤال الاستعداد' : view === 'exclusive' ? 'التعارف الحصري' : 'مسار التعارف';
  return <Sheet swipeToDismiss={dismissable} title={title} onClose={() => { if (busy) return; if (view !== 'ladder' && !reviewExclusive) setView('ladder'); else close(); }}>
    <div className="jl" ref={body} data-view={view}>
      {notice && <SuccessNotice {...notice} close={() => setNotice(null)}/>}
      {!ladder && !error && <div className="jl-loading" role="status" aria-label="جارٍ تحميل مسار التعارف" aria-busy="true"><span/><span/><span/></div>}
      {ladder && view === 'ladder' && <Ladder ladder={ladder} name={name} g={g} busy={busy} open={setView} onCompletion={onCompletion}/>}
      {ladder && view === 'topics' && <Topics ladder={ladder} name={name} g={g} busy={busy} hasDraft={hasDraft}
        toggle={(topic, done) => void act({ action: 'topic', topic, done })} ask={text => { choose(text); close(); }}
        ready={() => setView('ready')}/>}
      {ladder && view === 'ready' && <Readiness ladder={ladder} name={name} g={g} busy={busy} answer={answer ?? (ladder.readiness?.answer ?? null)}
        choose={setAnswer} save={() => void saveReadiness()} end={onEnd} back={() => setView('ladder')}/>}
      {ladder && view === 'exclusive' && <Exclusive ladder={ladder} name={name} g={g} busy={busy} others={others}
        wish={value => void wish(value)} back={() => { if (reviewExclusive) close(); else setView('ladder'); }}/>}
      {error && <p className="jl-error" role="alert">{error} <button type="button" className="btn-text" onClick={() => setRetry(n => n + 1)}>إعادة المحاولة</button></p>}
      {ladder && view === 'ladder' && <>
        {ladder.exclusive && source.journeyChoice && <details className="nf-journey-option">
          <summary><LockKeyhole size={18}/><span><strong>التعارف الحصري</strong><small>يمكن لأي منكما سحبه في أي وقت</small></span><ChevronLeft size={15}/></summary>
          <div className="nf-journey-option-content"><p>{ladder.stage === 2 ? 'سحب الحصرية يُعيدكما إلى ما قبل «الأهل».' : 'تبقى هذه المحادثة متاحة، ولا تُفتح المحادثات السابقة تلقائيًا.'}</p>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => void clearExclusive()}>سحب الحصرية</button></div>
        </details>}
        {ladder.stage > 0 && source.rewindStep && <details className="nf-journey-option" open={Boolean(ladder.rewindPeer || ladder.rewindMine) || undefined}>
          <summary><RotateCcw size={18}/><span><strong>مساحة لخطوة أهدأ</strong><small>{ladder.rewindPeer ? 'اقتراح عودة · بانتظار موافقتك' : ladder.rewindMine ? 'اقتراحك بانتظار الطرف الآخر' : 'العودة مرحلة واحدة باتفاقكما'}</small></span><ChevronLeft size={15}/></summary>
          <div className="nf-journey-option-content">
            <p className="dr-rewind-warning">{memberAr.rewindEffect[ladder.stage - 1]}</p>
            {ladder.rewindMine ? <button type="button" className="btn-secondary" disabled={busy} onClick={() => void rewind(false)}>{memberAr.withdrawRewind}</button>
              : <button type="button" className="btn-secondary" disabled={busy} onClick={() => void rewind(true)}>{(ladder.rewindPeer ? memberAr.acceptRewind : memberAr.proposeRewind)[ladder.stage - 1]}</button>}
          </div>
        </details>}
        {onCompletion && ladder.stage === 2 && <MotionPressButton className="nf-journey-tool" disabled={busy} onClick={onCompletion}><Heart size={19}/><span><strong>نحو بداية جديدة</strong><small>خيارات الاستمرار خارج التطبيق وخصوصية الحساب</small></span><ChevronLeft size={15}/></MotionPressButton>}
        {openFamily && <MotionPressButton className="nf-journey-tool" disabled={busy} onClick={openFamily}><UsersRound size={19}/><span><strong>جسر الأهل</strong><small>راجعا الموافقات أولًا؛ لا تُرسل دعوة تلقائيًا.</small></span><ChevronLeft size={15}/></MotionPressButton>}
        <MotionPressButton className="nf-journey-tool" disabled={busy} onClick={openInsights}><Sparkles size={19}/><span><strong>حديث أقرب</strong><small>أفكار من توافقكما</small></span><ChevronLeft size={15}/></MotionPressButton>
        <div className="nf-journey-footer"><HelpButton topic="journey" label="كيف يعمل المسار؟"/>
          <button className="btn-text nf-journey-end" disabled={busy} onClick={onEnd}>إنهاء التعارف</button></div>
      </>}
    </div>
  </Sheet>;
}

type Part = { ladder: JourneyLadder; name: string; g: (f: string, m: string) => string; busy: boolean };

function Segments({ both, total }: { both: number; total: number }) {
  return <span className="jl-seg" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${total},1fr)` }}>
    {Array.from({ length: total }, (_, i) => <i key={i} data-on={i < both || undefined}/>)}
  </span>;
}

function Ladder({ ladder, name, g, busy, open, onCompletion }: Part & { open: (view: View) => void; onCompletion?: () => void }) {
  const { both, total } = stepCounts(ladder);
  const due = readinessDue(ladder);
  const rungs = [
    { title: 'ميثاق التعارف', note: ladder.pactSigned ? 'وقّعتما الميثاق، وبدأ تعارفكما الجاد.' : 'يبدأ المسار بتوقيعكما الميثاق في المحادثة.', state: ladder.pactSigned ? 'done' : 'now' },
    ...stageNames.map((title, index) => ({ title, note: index === 2 && !ladder.exclusive && ladder.stage < 2 ? 'بعد التعارف الحصري: من يتواصل مع الأهل، ومتى.' : stageNotes[index],
      state: !ladder.pactSigned ? 'next' : ladder.stage > index ? 'done' : ladder.stage === index ? 'now' : 'next' })),
    { title: 'الرؤية الشرعية والخطبة', note: 'خطوتكما خارج التطبيق، بالطريقة التي يتفق عليها الأهل.', state: 'next' },
  ];
  const answer = ladder.readiness;
  return <>
    <div className="jl-head">
      <p>لكل مرحلة مواضيعها. حين تشعران بالاستعداد يخبرنا كلٌّ منكما بسرية، وتُفتح المرحلة التالية حين تتفق إجابتاكما.</p>
      {ladder.exclusive && <span className="jl-exclusive-chip"><LockKeyhole size={13} aria-hidden="true"/>تعارف حصري</span>}
    </div>
    <ol className="jl-ladder" aria-label="مراحل التعارف">
      {rungs.map((rung, index) => <li key={rung.title} data-state={rung.state} aria-current={rung.state === 'now' ? 'step' : undefined}>
        <span className="jl-dot" aria-hidden="true">{rung.state === 'done' ? <Check size={14}/> : ar.format(index + 1)}</span>
        <div className="jl-rung">
          <h3>{rung.title}{rung.state === 'done' && <span className="mi-sr-only"> · مكتملة</span>}</h3>
          <p>{rung.note}</p>
          {rung.state === 'now' && index > 0 && <>
            <div className="jl-progress"><Segments both={both} total={total}/><span>{ar.format(both)} من {ar.format(total)} مواضيع</span></div>
            <button type="button" className="jl-link" disabled={busy} onClick={() => open('topics')}>متابعة المواضيع<ChevronLeft size={14} aria-hidden="true"/></button>
            {ladder.stage < 2 && (due
              ? <div className="jl-ask">
                  <b>{both === total ? 'أكملتما مواضيع هذه المرحلة' : 'مرّ أسبوع على هذه المرحلة'}</b>
                  <span>{g('هل أنتِ مستعدّة', 'هل أنت مستعدّ')} لـ«{stageNames[ladder.stage + 1]}»؟ إجابتك خاصة.</span>
                  <button type="button" className="jl-link" disabled={busy} onClick={() => open('ready')}>{g('أجيبي بسرية', 'أجب بسرية')}<ChevronLeft size={14} aria-hidden="true"/></button>
                </div>
              : <p className="jl-private"><LockKeyhole size={14} aria-hidden="true"/>
                  <span>{answer?.answer === 'ready' ? `إجابتك: ${g('مستعدّة', 'مستعدّ')}. تبدأ المرحلة حين يختارها ${name} أيضًا.`
                    : answer?.answer === 'not_fit' ? 'سجّلت أنك لا ترى توافقًا. إجابتك لا تظهر للطرف الآخر.'
                    : 'نسألكما بسرية بعد الموضوع الأخير.'}</span>
                  <button type="button" className="jl-link-inline" disabled={busy} onClick={() => open('ready')}>{answer ? 'تغيير إجابتي' : g('أنا مستعدّة الآن', 'أنا مستعدّ الآن')}</button>
                </p>)}
            {ladder.pactSigned && !ladder.exclusive && <div className="jl-exclusive">
              <b>التعارف الحصري</b>
              <small>{ladder.exclusiveWish
                ? `رغبتك محفوظة بسرية، ويبدأ حين يرغب فيه ${name} أيضًا.`
                : `متاح لكما منذ وقّعتما الميثاق، وهو شرط قبل «الأهل». ${g('أخبرينا', 'أخبرنا')} بسرية إن ${g('رغبتِ', 'رغبت')} فيه.`}</small>
              <button type="button" className="jl-link-inline" disabled={busy} onClick={() => open('exclusive')}>{ladder.exclusiveWish ? 'مراجعة رغبتي' : g('أرغب فيه', 'أرغب فيه')}</button>
            </div>}
          </>}
          {index === 4 && ladder.stage === 2 && onCompletion && <button type="button" className="jl-link" onClick={onCompletion}>نحو بداية جديدة<ChevronLeft size={14} aria-hidden="true"/></button>}
        </div>
      </li>)}
    </ol>
  </>;
}

function Topics({ ladder, name, g, busy, hasDraft, toggle, ask, ready }: Part & { hasDraft: boolean; toggle: (topic: JourneyTopicKey, done: boolean) => void; ask: (text: string) => void; ready: () => void }) {
  const stage = Math.min(ladder.stage, 2);
  const list = journeyTopics[stage];
  const { both, total } = stepCounts(ladder);
  const mine = new Set(ladder.topics.mine), peer = new Set(ladder.topics.peer);
  return <>
    <div className="jl-head">
      <p className="jl-eyebrow">المرحلة {ar.format(stage + 2)} من ٥</p>
      <h2>{stageNames[stage]}</h2>
      <p>{g('ناقشتما', 'ناقشتما')} <b>{ar.format(both)} من {ar.format(total)}</b>. {g('علّمي', 'علّم')} الموضوع حين {g('تشعرين', 'تشعر')} أنكما أخذتما حقّه، ولا يكتمل إلا بعلامتكما معًا.</p>
      <Segments both={both} total={total}/>
    </div>
    <ul className="jl-topics">
      {list.map(topic => {
        const [label, question] = topicCopy[topic];
        const me = mine.has(topic), them = peer.has(topic);
        return <li key={topic} data-both={me && them || undefined}>
          <span className="jl-topic-text"><b>{label}</b><small>{me && them ? 'ناقشتماه معًا' : me ? `علّمتَه · بانتظار ${name}` : them ? `علّمه ${name}` : 'لم تبدآ بعد'}</small></span>
          <button type="button" className="jl-ask-topic" disabled={busy || hasDraft} aria-label={`اقتراح سؤال عن ${label}`} onClick={() => ask(question)}><MessageCircle size={16} aria-hidden="true"/></button>
          <span className="jl-ticks">
            <button type="button" className="jl-tick" aria-pressed={me} disabled={busy} aria-label={`${label}: ${me ? 'ناقشته' : 'لم أناقشه بعد'}`} onClick={() => toggle(topic, !me)}>{me && <Check size={11}/>}</button>
            <span className="jl-tick" data-on={them || undefined} aria-label={`${name}: ${them ? 'علّمه' : 'لم يعلّمه بعد'}`} role="img">{them && <Check size={11}/>}</span>
            <small aria-hidden="true">{g('أنتِ', 'أنت')}</small><small aria-hidden="true">{name}</small>
          </span>
        </li>;
      })}
    </ul>
    {hasDraft && <p className="jl-note">أكمل مسودتك أو امسحها لاقتراح سؤال جديد.</p>}
    {ladder.stage < 2 && ladder.pactSigned && <p className="jl-private"><LockKeyhole size={14} aria-hidden="true"/><span>بعد الموضوع الأخير نسألكما بسرية عن الاستعداد لـ«{stageNames[ladder.stage + 1]}».</span>
      <button type="button" className="jl-link-inline" disabled={busy} onClick={ready}>{g('أجيبي الآن', 'أجب الآن')}</button></p>}
  </>;
}

function Readiness({ ladder, name, g, busy, answer, choose, save, end, back }: Part & { answer: JourneyReadinessAnswer | null; choose: (value: JourneyReadinessAnswer) => void; save: () => void; end: () => void; back: () => void }) {
  if (ladder.stage >= 2) return null;
  const target = ladder.stage + 1, next = stageNames[target];
  const needsExclusive = target === 2 && !ladder.exclusive;
  const { both, total } = stepCounts(ladder);
  const options: [JourneyReadinessAnswer, string, string][] = [
    ['ready', g('مستعدّة', 'مستعدّ'), needsExclusive ? `تبدأ المرحلة مع التعارف الحصري إن كان ${name} مستعدًّا أيضًا.` : `تبدأ المرحلة إن كان ${name} مستعدًّا أيضًا.`],
    ['later', 'أحتاج وقتًا أطول', 'نسألك من جديد بعد ثلاثة أيام.'],
    ['not_fit', 'لا أرى توافقًا بيننا', 'نساعدك على إنهاء التعارف برسالة ختام كريمة.'],
  ];
  const saved = ladder.readiness?.answer;
  return <>
    <div className="jl-head">
      <p className="jl-eyebrow">{both === total ? `أكملتما مواضيع ${stageNames[ladder.stage]}` : stageNames[ladder.stage]}</p>
      <h2>{g('هل أنتِ مستعدّة', 'هل أنت مستعدّ')} لـ«{next}»؟</h2>
    </div>
    <div className="jl-change">
      <b>إذا اختار كلاكما «{g('مستعدّة', 'مستعدّ')}»</b>
      {target === 1 ? <p>تظهر لكما سبعة مواضيع أساسية: السكن، العمل، الأطفال، المال، المهر، الأهل، موعد الزواج.</p>
        : <p>تظهر لكما مواضيع التواصل مع الأهل، ويُتاح جسر الأهل ومشاركة رقم وليّ الأمر.</p>}
      {needsExclusive ? <p>ويبدأ معها التعارف الحصري، فهو شرط قبل «الأهل»: {memberAr.exclusiveEffect}</p>
        : target === 1 && !ladder.exclusive ? <p>التعارف الحصري يبقى اختيارًا مستقلًا، ويلزم قبل «الأهل».</p> : null}
    </div>
    <p className="jl-private"><LockKeyhole size={14} aria-hidden="true"/><span>إجابتك خاصة. لا يعرفها {name} إلا إذا أجاب مثلك.</span></p>
    <div className="jl-options" role="radiogroup" aria-label={`استعدادك لـ${next}`}>
      {options.map(([value, label, note]) => <button key={value} type="button" role="radio" aria-checked={answer === value} disabled={busy} onClick={() => choose(value)}>
        <i aria-hidden="true">{answer === value && <Check size={11}/>}</i><span><b>{label}</b><small>{note}</small></span>
      </button>)}
    </div>
    {saved === 'not_fit' && answer === 'not_fit'
      ? <MotionPressButton className="btn-primary jl-save" disabled={busy} onClick={end}>إنهاء التعارف برسالة ختام</MotionPressButton>
      : <MotionPressButton className="btn-primary jl-save" disabled={busy || !answer || (answer === saved && saved !== 'later')} onClick={save}>{busy ? 'جارٍ الحفظ…' : 'حفظ إجابتي'}</MotionPressButton>}
    <button type="button" className="btn-text" disabled={busy} onClick={back}>رجوع</button>
  </>;
}

function Exclusive({ ladder, name, g, busy, others, wish, back }: Part & { others: Connection[] | null; wish: (value: boolean) => void; back: () => void }) {
  const closing = useMemo(() => others?.filter(item => item.status === 'accepted' || item.status === 'pending') ?? null, [others]);
  if (ladder.exclusive) return <>
    <div className="jl-head"><h2>أنتما في تعارف حصري</h2><p>اختاره كلٌّ منكما بنفسه. الترشيحات والطلبات الأخرى متوقفة.</p></div>
    <button type="button" className="btn-text" onClick={back}>رجوع</button>
  </>;
  return <>
    <div className="jl-head">
      <p className="jl-eyebrow">خيار مستقل · شرط قبل «الأهل»</p>
      <p>{memberAr.exclusiveEffect}</p>
    </div>
    {closing && closing.length > 0 && <details className="jl-closing"><summary>ما سيُغلق في حسابك <span>{ar.format(closing.length)}</span></summary>
      <ul>{closing.map(item => <li key={item.id}>{item.person.alias} · {item.status === 'accepted' ? 'محادثة' : 'طلب'}</li>)}</ul></details>}
    <p className="jl-private"><LockKeyhole size={14} aria-hidden="true"/><span>رغبتك خاصة. لا يعرفها {name} إلا إذا رغب فيه مثلك، فيبدأ لكما معًا.</span></p>
    {ladder.exclusiveWish
      ? <><p className="jl-saved"><Check size={15} aria-hidden="true"/>رغبتك محفوظة بسرية.</p>
          <MotionPressButton className="btn-secondary jl-save" disabled={busy} onClick={() => wish(false)}>سحب رغبتي</MotionPressButton></>
      : <MotionPressButton className="btn-primary jl-save" disabled={busy || !ladder.pactSigned} onClick={() => wish(true)}>{g('أرغب في التعارف الحصري', 'أرغب في التعارف الحصري')}</MotionPressButton>}
    <button type="button" className="btn-text" disabled={busy} onClick={back}>ليس الآن</button>
  </>;
}

/** The moment a step or exclusivity opens, shown once in the conversation, in the same quiet form as the pact notices. */
export function JourneyMilestone({ ladder, seen, onOpen, onDone }: { ladder: JourneyLadder; seen: { stage: number; exclusive: boolean }; onOpen: () => void; onDone: () => void }) {
  const stageOpened = ladder.stage > seen.stage;
  const exclusiveOpened = !stageOpened && Boolean(ladder.exclusive) && !seen.exclusive;
  if (!stageOpened && !exclusiveOpened) return null;
  const { total } = stepCounts(ladder);
  return <aside className="cm-agreement-notice jl-milestone" aria-label="مسار التعارف">
    <span className="cm-agreement-seal jl-milestone-seal" aria-hidden="true"><img src="/brand/wudayn-emblem-v2.png" width="22" height="24" alt=""/></span>
    <div className="cm-agreement-notice-copy" role="status">
      <h3>{stageOpened ? `كلاكما مستعدّ · بدأت ${stageNames[ladder.stage]}` : 'اخترتما التعارف الحصري'}</h3>
      <p>{stageOpened ? `اختارها كلٌّ منكما بنفسه. أمامكما ${ar.format(total)} مواضيع تتناقشان فيها على راحتكما.` : 'اختاره كلٌّ منكما بنفسه، وتوقفت الترشيحات والطلبات الأخرى.'}</p>
    </div>
    <div className="jl-milestone-actions">
      {stageOpened && <button type="button" onClick={onOpen}>مواضيع المرحلة<ChevronLeft size={15} aria-hidden="true"/></button>}
      <button type="button" className="jl-milestone-dismiss" onClick={onDone}>إخفاء</button>
    </div>
  </aside>;
}

function messageFor(error: unknown) {
  return error instanceof Error && /[؀-ۿ]/.test(error.message) ? error.message : 'تعذّر تحميل المسار. حاول مجددًا.';
}
