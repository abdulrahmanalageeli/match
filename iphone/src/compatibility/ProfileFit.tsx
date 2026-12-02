import { useContext, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CheckCheck, ChevronDown, CircleAlert, CircleHelp, Fingerprint, Layers3, MessageCircle, Quote, RefreshCw, ScanLine, Send, ShieldCheck, SlidersHorizontal } from '../BrandIcons';
import { dimensionsForVersion, personalityPercentage, preferencePercentage, type MatchFit } from './model';
import { readPreferenceEvidence, reciprocalTopicAgreement, type PreferenceTopicStatus } from './preference-evidence';
import { analyzePersonality, currentPersonalityDomains, personalityDomains } from './personality-analysis';
import { AskInChat } from '../community/chatBridge';
import { feedback } from '../feedback/haptics';
import './profileFit.css';

/* Profile التوافق tab, below the score card: one interactive reading instead of nested PDF-like panels.
   Segmented topic explorer, tap-to-open rows, animated domain bars, swipeable insights, a question shuffler. */

const ar = new Intl.NumberFormat('ar-SA', { numberingSystem: 'arab' });
type Group = 'aligned' | 'discussion' | 'missing';
type Status = PreferenceTopicStatus | 'discussion';
const groupOf = (status: Status): Group => status === 'aligned' ? 'aligned' : status === 'missing' ? 'missing' : 'discussion';
const statusLine: Record<Status, string> = {
  discussion: 'تظهر المقارنة اختلافًا يستحق الحديث. قد يساعدكما مثال من الحياة على فهم ما يناسب كل طرف.',
  aligned: 'رغبة كل طرف تتوافق مع إجابة الآخر.',
  conditional: 'هناك مرونة أو قرار لم يُحسم أو توقيتان متقاربان. وضّحا الظروف التي تناسبكما.',
  one_sided: 'يناسب الاختيار أحدكما. ما الذي يحتاجه الطرف الآخر؟',
  different: 'تختلف رغبتاكما هنا. أين توجد مساحة للاتفاق؟',
  missing: 'نحتاج إلى إجابات من الطرفين لمقارنة هذا الموضوع.',
};
const statusTag: Record<Status, string> = { discussion: 'للنقاش', aligned: 'متوافق', conditional: 'مشروط', one_sided: 'من طرف', different: 'مختلف', missing: 'ناقص' };
const concerns: Record<string, string> = {
  relocation: 'كل منكما يريد البقاء في مدينته، ومدينتاكما مختلفتان.',
  age_range: 'العمر خارج النطاق المفضّل لأحد الطرفين على الأقل.',
  children_intent: 'تختلف رغبتكما الشخصية في الإنجاب.',
  location_unknown: 'نحتاج معرفة المدينتين لتقييم إمكانية السكن في مدينة مشتركة.',
};
const PREVIEW = 4;

function Card({ icon, title, note, children, order, className = '' }: { icon: ReactNode; title: string; note?: ReactNode; children: ReactNode; order: number; className?: string }) {
  const id = useId();
  return <section className={`pf-card ${className}`} aria-labelledby={id} style={{ '--i': order } as CSSProperties}>
    <header className="pf-card-head"><span className="pf-tile" aria-hidden="true">{icon}</span><div><h3 id={id}>{title}</h3>{note && <p>{note}</p>}</div></header>
    {children}
  </section>;
}

function AskButton({ text }: { text: string }) {
  const ask = useContext(AskInChat);
  return ask ? <button type="button" className="pf-ask" onClick={() => { feedback('selection'); ask(text); }}><Send size={14} aria-hidden="true"/>اسأل في المحادثة</button> : null;
}

function Expand({ open, id, children }: { open: boolean; id: string; children: ReactNode }) {
  return <div id={id} className="pf-expand" data-open={open || undefined} inert={!open}><div>{children}</div></div>;
}

function TopicRow({ id, status, version, open, toggle }: { id: string; status: Status; version: string; open: boolean; toggle: () => void }) {
  const panel = useId();
  const definition = dimensionsForVersion(version).find(item => item.id === id);
  if (!definition) return null;
  const tone = groupOf(status);
  const text = status === 'aligned' && definition.reason ? definition.reason : statusLine[status];
  return <li className="pf-topic" data-tone={tone} data-open={open || undefined}>
    <button type="button" className="pf-row" aria-expanded={open} aria-controls={panel} onClick={toggle}>
      <span className="pf-dot" aria-hidden="true"/><span className="pf-row-title">{definition.title}</span>
      <span className="pf-tag">{statusTag[status]}</span><ChevronDown className="pf-chev" size={16} aria-hidden="true"/>
    </button>
    <Expand open={open} id={panel}>
      <p>{text}</p>
      {status !== 'missing' && definition.discussion && <blockquote className="pf-prompt"><Quote size={14} aria-hidden="true"/><span><small>سؤال يفتح الحوار</small>{definition.discussion}</span></blockquote>}
      {status !== 'missing' && definition.discussion && <AskButton text={definition.discussion}/>}
    </Expand>
  </li>;
}

function Preferences({ fit, order }: { fit: MatchFit; order: number }) {
  const readout = readPreferenceEvidence(fit);
  const percentage = preferencePercentage(fit);
  const agreement = reciprocalTopicAgreement(fit, readout);
  const counts = { aligned: 0, discussion: 0, missing: 0 } as Record<Group, number>;
  readout.topics.forEach(topic => { counts[groupOf(topic.status)]++; });
  const first: Group = counts.aligned ? 'aligned' : counts.discussion ? 'discussion' : 'missing';
  const [view, setView] = useState<Group>(first);
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const listId = useId();
  const total = readout.topics.length;
  const shown = readout.topics.filter(topic => groupOf(topic.status) === view);
  const visible = all ? shown : shown.slice(0, PREVIEW);
  const practical = (fit.practicalConcerns ?? []).filter(key => concerns[key]);
  const segments: { key: Group; label: string }[] = [{ key: 'aligned', label: 'اتفاق' }, { key: 'discussion', label: 'للنقاش' }, { key: 'missing', label: 'لم يكتمل' }];
  const index = segments.findIndex(segment => segment.key === view);
  const note = agreement ? `اتفاق متبادل في ${ar.format(agreement.agreed)} من ${ar.format(agreement.total)} موضوعًا`
    : percentage === null ? 'صورة تتضح كلما اكتملت إجاباتكما' : `${ar.format(total)} موضوعًا في الحياة الزوجية`;
  return <Card icon={<SlidersHorizontal size={17}/>} title="ما الذي يجمعكما؟" note={note} order={order} className="pf-preferences">
    {readout.source === 'unavailable' ? <p className="pf-empty"><ScanLine size={18} aria-hidden="true"/>تعذّر عرض أسباب هذه النتيجة الآن. أعد فتح الملف للمحاولة مجددًا.</p> : <>
      {total > 0 && <div className="pf-spread" role="img" aria-label={`اتفاق ${ar.format(counts.aligned)}، للنقاش ${ar.format(counts.discussion)}، لم يكتمل ${ar.format(counts.missing)}`}>
        {segments.map(({ key }) => counts[key] > 0 && <span key={key} data-tone={key} data-active={view === key || undefined} style={{ flexGrow: counts[key] }}/>)}
      </div>}
      <div className="pf-segments" role="tablist" aria-label="تصنيف المواضيع" style={{ '--seg': index } as CSSProperties}>
        <span className="pf-thumb" aria-hidden="true"/>
        {segments.map(({ key, label }) => <button key={key} type="button" role="tab" aria-selected={view === key} aria-controls={listId} data-tone={key}
          onClick={() => { setView(key); setOpen(null); setAll(false); }}>
          <strong>{ar.format(counts[key])}</strong><span>{label}</span>
        </button>)}
      </div>
      <div id={listId} role="tabpanel" className="pf-topics" key={view}>
        {shown.length ? <ul>{visible.map(topic => <TopicRow key={topic.id} {...topic} version={fit.version} open={open === topic.id} toggle={() => setOpen(current => current === topic.id ? null : topic.id)}/>)}</ul>
          : <p className="pf-empty">{view === 'aligned' ? 'لا توجد مواضيع مكتملة تحقق توافقًا في الاتجاهين حتى الآن.' : view === 'discussion' ? 'لا تظهر نقاط اختلاف في المواضيع المكتملة حاليًا.' : 'اكتملت الإجابات المطلوبة لمقارنة جميع المواضيع.'}</p>}
        {shown.length > PREVIEW && <button type="button" className="pf-more" aria-expanded={all} aria-controls={listId} onClick={() => setAll(value => !value)}>
          <span>{all ? 'عرض أقل' : 'عرض الكل'}</span>{!all && <span className="pf-count" aria-hidden="true">+{ar.format(shown.length - PREVIEW)}</span>}<ChevronDown size={15} aria-hidden="true"/>
        </button>}
      </div>
      {practical.length > 0 && <ul className="pf-practical" aria-label="ملاحظات عملية">{practical.map(key => <li key={key}><CircleAlert size={16} aria-hidden="true"/><span>{concerns[key]}</span></li>)}</ul>}
    </>}
  </Card>;
}

function Insights({ items }: { items: { kind: 'strength' | 'discussion'; title: string; interpretation: string; prompt: string }[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  if (!items.length) return null;
  const onScroll = () => { const node = track.current; if (!node) return; setPage(Math.round(Math.abs(node.scrollLeft) / Math.max(1, node.clientWidth * .86))); };
  return <div className="pf-insights">
    <div className="pf-insight-track" ref={track} onScroll={onScroll}>
      {items.map(item => <article key={item.kind} className="pf-insight" data-kind={item.kind}>
        <span className="pf-insight-kind">{item.kind === 'strength' ? <CheckCheck size={15} aria-hidden="true"/> : <MessageCircle size={15} aria-hidden="true"/>}{item.kind === 'strength' ? 'نقطة تقارب' : 'مساحة لفهم أعمق'}</span>
        <h4>{item.title}</h4><p>{item.interpretation}</p>
        <blockquote className="pf-prompt"><Quote size={14} aria-hidden="true"/><span>{item.prompt}</span></blockquote>
        <AskButton text={item.prompt}/>
      </article>)}
    </div>
    {items.length > 1 && <div className="pf-dots" aria-hidden="true">{items.map((item, i) => <i key={item.kind} data-on={i === page || undefined}/>)}</div>}
  </div>;
}

function Personality({ fit, order }: { fit: MatchFit; order: number }) {
  const [open, setOpen] = useState<string | null>(null);
  const percentage = personalityPercentage(fit);
  const unverifiable = percentage === null && fit.personality?.complete === true;
  const analysis = percentage === null ? null : analyzePersonality(fit.personality);
  const total = fit.personality?.total ?? 12;
  const close = analysis ? analysis.distribution.same + analysis.distribution.near : 0;
  const note = analysis ? `${ar.format(close)} من ${ar.format(total)} عبارة متقاربة` : unverifiable ? 'نحتاج نحدّث النتيجة' : percentage === null ? 'بانتظار اكتمال التقييمين' : 'قراءة موجزة';
  const insights = analysis ? [
    ...(analysis.strengths[0] ? [{ kind: 'strength' as const, ...analysis.strengths[0] }] : []),
    ...(analysis.discussion[0] ? [{ kind: 'discussion' as const, ...analysis.discussion[0] }] : []),
  ] : [];
  return <Card icon={<Fingerprint size={17}/>} title="انسجام الشخصية" note={note} order={order} className="pf-personality">
    {percentage === null ? <p className="pf-empty"><ScanLine size={18} aria-hidden="true"/>{unverifiable ? 'ما قدرنا نتحقق من تفاصيل النتيجة. حدّث الملف وجرّب مرة ثانية.' : `تظهر القراءة عندما يجيب كلاكما عن عبارات الشخصية ${fit.personality?.version === 'personality-v2' ? 'الخمس عشرة' : 'الاثنتي عشرة'}.`}</p>
      : analysis ? <>
        <ul className="pf-domains">{analysis.domains.map((domain, i) => {
          const definition = [...personalityDomains, ...currentPersonalityDomains].find(item => item.id === domain.id);
          if (!definition || domain.percentage == null) return null;
          const isOpen = open === domain.id;
          return <li key={domain.id} data-open={isOpen || undefined} style={{ '--i': i, '--v': domain.percentage / 100 } as CSSProperties}>
            <button type="button" className="pf-domain" aria-expanded={isOpen} aria-controls={`pf-d-${domain.id}`} onClick={() => setOpen(current => current === domain.id ? null : domain.id)}>
              <span className="pf-domain-name">{definition.title}</span>
              <strong>{ar.format(domain.percentage)}<small>٪</small></strong>
              <span className="pf-meter" role="meter" aria-label={`تقارب ${definition.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={domain.percentage}><span/></span>
            </button>
            <Expand open={isOpen} id={`pf-d-${domain.id}`}><p>{definition.description}</p></Expand>
          </li>;
        })}</ul>
        <Insights items={insights}/>
      </> : <p className="pf-empty">تفاصيل المحاور غير متاحة لهذا التقييم.</p>}
  </Card>;
}

function Questions({ questions, order }: { questions: string[]; order: number }) {
  const [index, setIndex] = useState(0);
  if (!questions.length) return null;
  return <section className="pf-question" aria-labelledby="pf-question-title" style={{ '--i': order } as CSSProperties}>
    <header className="pf-question-head"><span className="pf-tile" aria-hidden="true"><MessageCircle size={17}/></span><h3 id="pf-question-title">سؤال لبداية أوضح</h3></header>
    <div className="pf-question-body">
      <p key={index} aria-live="polite">{questions[index]}</p>
      <AskButton text={questions[index]}/>
      {questions.length > 1 && <div className="pf-question-foot">
        <span className="pf-dots" aria-hidden="true">{questions.map((q, i) => <i key={q} data-on={i === index || undefined}/>)}</span>
        <button type="button" className="pf-shuffle" onClick={() => setIndex(value => (value + 1) % questions.length)}><RefreshCw size={15} aria-hidden="true"/>سؤال آخر</button>
      </div>}
    </div>
  </section>;
}

function About({ order }: { order: number }) {
  const [open, setOpen] = useState<number | null>(null);
  const rows: { icon: ReactNode; title: string; body: ReactNode }[] = [
    { icon: <Layers3 size={16}/>, title: 'الحياة كما تتخيّلانها', body: <dl className="pf-starters">
      <div><dt>البيت</dt><dd>كيف تتخيّلان يومًا عاديًا في بيتكما؟</dd></div>
      <div><dt>الوقت</dt><dd>كيف تحبّان قضاء وقتكما بين العمل والأهل والراحة؟</dd></div>
      <div><dt>الحوار</dt><dd>متى تحبّان الرجوع للحديث بعد اختلاف؟</dd></div>
    </dl> },
    { icon: <ShieldCheck size={16}/>, title: 'خصوصية اختياراتكما', body: <p>تبقى تفضيلات كل طرف وإجاباته عن الشخصية خاصة. يرى كلاكما القراءة فقط.</p> },
    { icon: <CircleHelp size={16}/>, title: 'كيف تُقرأ النسب؟', body: <p>يعني الاتفاق أن رغبة كل طرف تتوافق مع إجابة الآخر. وتصف نسبة الشخصية مدى تشابه إجاباتكما، لا أفضلية أحدكما.</p> },
  ];
  return <section className="pf-card pf-about" aria-label="عن هذه القراءة" style={{ '--i': order } as CSSProperties}>
    {rows.map((row, i) => <div key={row.title} className="pf-about-row" data-open={open === i || undefined}>
      <button type="button" className="pf-row" aria-expanded={open === i} aria-controls={`pf-a-${i}`} onClick={() => setOpen(current => current === i ? null : i)}>
        <span className="pf-tile pf-tile-sm" aria-hidden="true">{row.icon}</span><span className="pf-row-title">{row.title}</span><ChevronDown className="pf-chev" size={16} aria-hidden="true"/>
      </button>
      <Expand open={open === i} id={`pf-a-${i}`}>{row.body}</Expand>
    </div>)}
  </section>;
}

export function ProfileFit({ fit, hasPersonality, questions }: { fit: MatchFit; hasPersonality: boolean; questions: string[] }) {
  const root = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const node = root.current;
    if (!node || typeof IntersectionObserver === 'undefined') { setSeen(true); return; }
    const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) { setSeen(true); observer.disconnect(); } }, { threshold: .05 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return <div className="pf-sheet" ref={root} data-seen={seen || undefined}>
    <Preferences fit={fit} order={0}/>
    {hasPersonality && <Personality fit={fit} order={1}/>}
    <Questions questions={questions} order={2}/>
    <About order={3}/>
  </div>;
}
