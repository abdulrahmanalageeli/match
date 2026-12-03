import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Sheet } from '../community/Sheet';
import { ChevronDown, Pencil } from '../BrandIcons';
import { feedback } from '../feedback/haptics';
import './portrait-card.css';

type Option = { code: string; label: string };
type Field = { id: string; label: string; prompt: string; options: Option[] };
export type PortraitLine = { field: Field; option: Option; kind: 'self' | 'partner' | 'trait' };

const number = new Intl.NumberFormat('ar-SA');

const still = () => document.documentElement.dataset.nfMotion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;
/**
 * At the moment an answer is chosen, the portrait's number rolls up and «+١» rises from it,
 * while the answer itself fills from the touch (its own CSS). Nothing travels between them.
 */
function celebrate(card: HTMLElement | null) {
  if (!card || still()) return;
  const count = card.querySelector<HTMLElement>('.wi-portrait-count');
  if (count) {
    const plus = document.createElement('span');
    plus.className = 'wi-portrait-plus';
    plus.textContent = '+١';
    plus.dir = 'ltr';
    count.append(plus);
    plus.animate([{ transform: 'translate(8px, 3px) scale(.7)', opacity: 0 }, { transform: 'translate(0, 0) scale(1)', opacity: 1, offset: .3 },
      { transform: 'translate(-2px, -6px)', opacity: 1, offset: .7 }, { transform: 'translate(-4px, -9px)', opacity: 0 }],
      { duration: 900, easing: 'cubic-bezier(.2,.7,.25,1)' }).onfinish = () => plus.remove();
    count.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)', offset: .3 }, { transform: 'scale(1)' }],
      { duration: 520, easing: 'cubic-bezier(.32,.72,0,1)' });
  }
}

/** Only answers the member chose (never Luna's pending proposals or a partner answer inferred from their own). */
export function portraitOf(fields: readonly Field[], choices: Readonly<Record<string, string[] | undefined>>, excluded: ReadonlySet<string>, recent: readonly string[]) {
  const lines = fields.flatMap((field): PortraitLine[] => {
    const values = choices[field.id];
    const option = values?.length === 1 && !excluded.has(field.id) ? field.options.find(item => item.code === values[0]) : undefined;
    if (!option) return [];
    return [{ field, option, kind: field.id.startsWith('personality:') ? 'trait' : field.id.endsWith(':partner') ? 'partner' : 'self' }];
  });
  // The newest answers lead; the rest keep the questionnaire's order.
  const rank = (line: PortraitLine) => { const at = recent.lastIndexOf(line.field.id); return at < 0 ? -1 : at; };
  return [...lines].sort((a, b) => rank(b) - rank(a));
}

function Line({ line, partnerWord, fresh }: { line: PortraitLine; partnerWord: string; fresh?: boolean }) {
  const context = line.kind === 'partner' ? `في ${partnerWord} · ${line.field.label}` : line.kind === 'trait' ? line.option.label : line.field.label;
  return <span className="wi-portrait-line" data-fresh={fresh || undefined}>
    <small>{context}{fresh && <em>أُضيفت للتو</em>}</small>
    <strong>{line.kind === 'trait' ? line.field.prompt : line.option.label}</strong>
  </span>;
}

/**
 * «لوحتك»: what the member has said about themselves, written as they answer.
 * A burgundy card that peeks from the bottom of the session, a single line while the
 * keyboard is open, and the full list in a sheet where any line can be changed.
 */
export function PortraitCard({ lines, total, gender, onEdit, disabled = false, chapter }: {
  lines: readonly PortraitLine[]; total: number; gender?: string; chapter?: number;
  onEdit: (fieldId: string) => void; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  // The count moves when the answer arrives in the card, not when the option is tapped.
  const [shown, setShown] = useState(lines.length), [ticked, setTicked] = useState(false);
  useEffect(() => {
    if (lines.length <= shown || still()) { setShown(lines.length); setTicked(false); return; }
    setShown(lines.length); setTicked(true);
  }, [lines.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const [fresh, setFresh] = useState<string>();
  // Luna runs in a modal dialog (the top layer): the card belongs to that dialog, outside
  // the session's own transformed panes that would otherwise carry a fixed card.
  const anchor = useRef<HTMLSpanElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setHost(anchor.current?.closest('dialog') ?? document.body), []);
  const newest = lines[0]?.field.id, count = useRef(lines.length);
  const card = useRef<HTMLButtonElement>(null);
  // The answer fills from where it was touched: the touch point is handed to the option's own style.
  useEffect(() => {
    if (!host) return;
    const remember = (event: Event) => {
      const option = (event.target as Element | null)?.closest?.('.wi-hybrid-option') as HTMLElement | null;
      if (!option) return;
      const box = option.getBoundingClientRect(), tap = event as MouseEvent;
      const inside = tap.clientX >= box.left && tap.clientX <= box.right && tap.clientY >= box.top && tap.clientY <= box.bottom;
      option.style.setProperty('--tap-x', `${inside ? tap.clientX - box.left : box.width - 28}px`);
      option.style.setProperty('--tap-y', `${inside ? tap.clientY - box.top : box.height / 2}px`);
    };
    host.addEventListener('click', remember, true);
    return () => host.removeEventListener('click', remember, true);
  }, [host]);
  useEffect(() => {
    const grew = lines.length > count.current;
    count.current = lines.length;
    if (!grew || !newest) return;
    setFresh(newest);
    celebrate(card.current);
    const timer = window.setTimeout(() => setFresh(undefined), 2600);
    return () => window.clearTimeout(timer);
  }, [lines.length, newest]);
  const partnerWord = gender === 'woman' ? 'شريكك' : gender === 'man' ? 'شريكتك' : 'الشريك';
  const groups: [PortraitLine['kind'], string][] = [['self', 'عنّي'], ['partner', `ما أتمناه في ${partnerWord}`], ['trait', 'كيف أرى نفسي']];
  // A topic finished: light passes once across the portrait, as a page turning.
  const sheen = useRef<HTMLSpanElement>(null), lastChapter = useRef(chapter);
  useEffect(() => {
    const previous = lastChapter.current;
    lastChapter.current = chapter;
    if (previous === undefined || chapter === undefined || chapter <= previous || still()) return;
    sheen.current?.animate([{ transform: 'translateX(120%)', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'translateX(-120%)', opacity: 0 }],
      { duration: 900, easing: 'cubic-bezier(.45,0,.2,1)', delay: 380 });
  }, [chapter]);
  return <>
    <span ref={anchor} hidden/>
    {host && createPortal(<button ref={card} type="button" className="wi-portrait-card" data-empty={!lines.length || undefined} disabled={disabled}
      aria-label={`لوحتك، ${number.format(lines.length)} من ${number.format(total)}. افتحها لتراجعها`} onClick={() => setOpen(true)}>
      <span ref={sheen} className="wi-portrait-sheen" aria-hidden="true"/>
      <span className="wi-portrait-head">
        <span className="wi-portrait-title">لوحتك</span>
        <span className="wi-portrait-meter" aria-hidden="true"><span style={{ transform: `scaleX(${total ? shown / total : 0})` }}/></span>
        <span className="wi-portrait-count" aria-hidden="true">
          <span className="wi-portrait-number">
            {ticked && <bdi key={'was' + shown} data-out>{number.format(shown - 1)}</bdi>}
            <bdi key={shown} data-tick={ticked || undefined}>{number.format(shown)}</bdi>
          </span>
          <small>من {number.format(total)}</small>
        </span>
        <ChevronDown size={16} aria-hidden="true"/>
      </span>
      {lines.length ? <span className="wi-portrait-lines" aria-hidden="true">
        {lines.slice(0, 2).map(line => <Line key={line.field.id} line={line} partnerWord={partnerWord} fresh={line.field.id === fresh}/>)}
      </span> : <span className="wi-portrait-empty" aria-hidden="true">هنا تتشكّل صورتك، من إجاباتك أنت.<small>كل إجابة تختارها تنضاف هنا، وتقدر تعدّلها متى ما تبي.</small></span>}
    </button>, host)}
    {open && <Sheet title="لوحتك" className="wi-context-sheet wi-portrait-sheet" localBack swipeToDismiss onClose={() => setOpen(false)}>
      <p className="wi-portrait-sheet-lead">من {number.format(lines.length)} إجابة اخترتها. اضغط أي سطر لتعدّله.</p>
      <div className="wi-context-sheet-body">
        {groups.map(([kind, title]) => {
          const items = lines.filter(line => line.kind === kind);
          return items.length ? <section key={kind} aria-label={title}>
            <h3>{title}</h3>
            <ul>{items.map(line => <li key={line.field.id}><button type="button" disabled={disabled}
              onClick={() => { setOpen(false); onEdit(line.field.id); }}>
              <Line line={line} partnerWord={partnerWord}/><Pencil size={14} aria-hidden="true"/>
            </button></li>)}</ul>
          </section> : null;
        })}
      </div>
    </Sheet>}
  </>;
}

const topicOf = (line: PortraitLine) => line.field.id.split(':')[1];
const essentials = ['children_plan', 'marriage_timeline', 'residence_plan', 'housing_arrangement', 'wife_work', 'financial_provision'];
/** The essentials read as a sentence about the member, not as a list of answers. */
export function portraitPhrase(line: PortraitLine) {
  const { code, label } = line.option;
  switch (topicOf(line)) {
    case 'children_plan': return code === 'C' ? 'لم أحسم قراري في الإنجاب بعد' : label;
    case 'marriage_timeline': return ['A','B','C'].includes(code) ? `أتمنى الخطوة الرسمية ${label}` : code === 'D' ? 'لم أحدد موعد الخطوة الرسمية بعد' : 'مرن في موعد الخطوة الرسمية';
    case 'housing_arrangement': return `وفي السكن: ${label}`;
    case 'financial_provision': return `وفي مصاريف البيت: ${label}`;
    default: return label;
  }
}
const arabicList = (items: readonly string[]) => items.length < 2 ? items.join('') : `${items.slice(0, -1).join('، ')}، ${items.at(-1)}`;

/**
 * The closing, the moment before the member confirms. In registration it is Luna's reading:
 * the essentials in the member's own sentences, then how they described themselves, said back.
 */
export function PortraitClosing({ lines, total, gender, name, mirrors, onEditTrait }: {
  lines: readonly PortraitLine[]; total: number; gender?: string;
  /** Registration: the member's first name. */
  name?: string;
  /** Registration: the member's own trait ratings said back, strongest first. Its presence makes this Luna's reading. */
  mirrors?: readonly { domain: string; title: string; text: string }[];
  /** Opens the statements behind one mirrored line so the member can change them. */
  onEditTrait?: (domain: string) => void;
}) {
  if (!lines.length) return null;
  const own = lines.filter(line => line.kind === 'self');
  const core = essentials.flatMap(id => own.filter(line => topicOf(line) === id));
  const everyday = own.length - core.length;
  const ownCode = new Map(own.map(line => [topicOf(line), line.option.code]));
  // Only where the wish for a partner differs from the member's own answer is it news.
  const differs = lines.filter(line => line.kind === 'partner' && ownCode.get(topicOf(line)) !== line.option.code);
  const shared = lines.some(line => line.kind === 'partner') && !differs.length;
  const traits = lines.filter(line => line.kind === 'trait').length;
  const partnerWord = gender === 'woman' ? 'شريكي' : gender === 'man' ? 'شريكتي' : 'الشريك';
  const someone = gender === 'man' ? 'شريكة تشاركني' : 'شريكًا يشاركني';
  const reading = mirrors !== undefined;
  const said = (mirrors ?? []).slice(0, 3);
  const counted = [
    everyday > 0 && `${number.format(everyday)} إجابات عن يومنا وطريقة الخلاف`,
    traits > 0 && !said.length && `${number.format(traits)} ${traits > 10 ? 'ملمحًا' : 'ملامح'} من شخصيتي كما أراها`,
  ].filter(Boolean);
  return <section className="wi-portrait-closing" data-reading={reading || undefined} aria-label={reading ? 'قراءة لونا' : 'لوحتك'}>
    <span className="wi-portrait-title">
      {reading ? <span className="wi-reading-by">قراءتي لك{name ? ` يا ${name}` : ''}</span> : 'لوحتك'}
      <small>من {number.format(lines.length)} إجابة{total > lines.length ? ` من ${number.format(total)}` : ''}</small>
    </span>
    {reading && core.length > 0 && <b className="wi-reading-label">بكلامك</b>}
    {core.length > 0 && <p>{arabicList(core.map(portraitPhrase))}.</p>}
    {differs.length > 0 && <p><b>وفي {partnerWord}</b> {arabicList(differs.slice(0, 4).map(line => `${line.field.label}: ${line.option.label}`))}.</p>}
    {shared && <p>وأتمنى {someone} هذه الاختيارات.</p>}
    {said.length > 0 && <div className="wi-reading-self">
      <b className="wi-reading-label">{gender === 'woman' ? 'كما وصفتِ نفسك' : 'كما وصفت نفسك'}</b>
      <ul>{said.map(item => <li key={item.domain}>{onEditTrait
        ? <button type="button" aria-label={`${item.title}: ${item.text}. تعديل إجاباتي`} onClick={() => onEditTrait(item.domain)}>
          <span><small>{item.title}</small><span>{item.text}.</span></span><Pencil size={14} aria-hidden="true"/></button>
        : <span><small>{item.title}</small><span>{item.text}.</span></span>}</li>)}</ul>
    </div>}
    {counted.length > 0 && <p className="wi-portrait-traits">{counted.join('، و')}.</p>}
  </section>;
}

/**
 * The night-sky reveal: before the review, Luna reads the member back on the sky she opened with.
 * Her lines arrive one at a time; a tap brings the rest at once. Nothing here is new information:
 * it is the member's own sentences and their own ratings said back, then the review to edit them.
 */
export function LunaReveal({ lines, gender, name, mirrors, onDone }: {
  lines: readonly PortraitLine[]; gender?: string; name?: string;
  mirrors: readonly { domain: string; title: string; text: string }[];
  onDone: () => void;
}) {
  const own = lines.filter(line => line.kind === 'self');
  const spoken = [
    ...essentials.flatMap(id => own.filter(line => topicOf(line) === id)).slice(0, 3)
      .map(line => ({ key: line.field.id, label: undefined as string | undefined, text: portraitPhrase(line).replace(/^وفي [^:]+: /, '') })),
    ...mirrors.slice(0, 3).map(item => ({ key: item.domain, label: item.title, text: item.text })),
  ];
  const instant = still();
  const [shown, setShown] = useState(instant ? spoken.length : 0);
  const [leaving, setLeaving] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null), heading = useRef<HTMLHeadingElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setHost(anchor.current?.closest('dialog') ?? document.body), []);
  useEffect(() => { if (host) heading.current?.focus({ preventScroll: true }); }, [host]);
  useEffect(() => {
    if (shown >= spoken.length) return;
    const timer = window.setTimeout(() => setShown(count => count + 1), shown === 0 ? 1500 : 1100);
    return () => window.clearTimeout(timer);
  }, [shown, spoken.length]);
  useEffect(() => { if (shown === spoken.length && spoken.length && !instant) feedback('success'); }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps
  const finish = () => {
    if (leaving) return;
    if (instant) { onDone(); return; }
    setLeaving(true);
    window.setTimeout(onDone, 560);
  };
  const complete = shown >= spoken.length;
  const firstMirror = spoken.findIndex(item => item.label);
  return <>
    <span ref={anchor} hidden/>
    {host && createPortal(<section className="wi-reveal" role="dialog" aria-modal="true" aria-labelledby="wi-reveal-title"
      data-leaving={leaving || undefined} onClick={() => { if (!complete) setShown(spoken.length); }}>
      <div className="wi-night-sky" aria-hidden="true"><span className="wi-night-stars"/><span className="wi-night-stars wi-night-stars-far"/></div>
      <div className="wi-reveal-moon" aria-hidden="true"><span className="wi-moon-halo"/><img src="/brand/sculptures/luna.webp" width="347" height="460" alt="" decoding="async"/></div>
      <header className="wi-reveal-head">
        <span className="wi-moon-name">لونا</span>
        <h2 id="wi-reveal-title" ref={heading} tabIndex={-1}>{name ? `قراءتي لك يا ${name}` : 'قراءتي لك'}</h2>
      </header>
      <ol className="wi-reveal-lines" aria-live="polite">
        {spoken.slice(0, shown).map((item, index) => <li key={item.key} data-first-mirror={index === firstMirror || undefined}>
          {index === 0 && !item.label && <small className="wi-reveal-section">بكلامك</small>}
          {index === firstMirror && <small className="wi-reveal-section">{gender === 'woman' ? 'وكما وصفتِ نفسك' : 'وكما وصفت نفسك'}</small>}
          {item.label && <small>{item.label}</small>}
          <span>{item.text}.</span>
        </li>)}
      </ol>
      <footer className="wi-reveal-foot" data-ready={complete || undefined}>
        {complete
          ? <button type="button" className="wi-reveal-next" onClick={event => { event.stopPropagation(); finish(); }}>{gender === 'woman' ? 'شوفي لوحتك كاملة' : 'شوف لوحتك كاملة'}</button>
          : <span className="wi-reveal-hint">{gender === 'woman' ? 'اضغطي لعرض الباقي' : 'اضغط لعرض الباقي'}</span>}
      </footer>
    </section>, host)}
  </>;
}
