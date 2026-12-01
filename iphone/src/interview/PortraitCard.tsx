import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Sheet } from '../community/Sheet';
import { ChevronDown, Pencil } from '../BrandIcons';
import './portrait-card.css';

type Option = { code: string; label: string };
type Field = { id: string; label: string; prompt: string; options: Option[] };
export type PortraitLine = { field: Field; option: Option; kind: 'self' | 'partner' | 'trait' };

const number = new Intl.NumberFormat('ar-SA');

const still = () => document.documentElement.dataset.nfMotion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;
type Press = { x: number; y: number; w: number; h: number; text: string; at: number };
const ease = 'cubic-bezier(.32,.72,0,1)';
/** The new line writes itself in, word by word (whole words keep Arabic letters joined). */
function land(card: HTMLElement) {
  card.removeAttribute('data-arriving');
  card.setAttribute('data-landed', '');
  window.setTimeout(() => card.removeAttribute('data-landed'), 1400);
}
/**
 * The answer itself travels into «لوحتك»: the chosen words lift off the option as a small
 * burgundy label, arc down and set into the card, where the new line then writes itself in.
 * One element, transform and opacity only, started after the tap has been handled.
 */
function fly(from: Press | null, card: HTMLElement | null, host: HTMLElement | null) {
  if (!card) return;
  const line = card.querySelector<HTMLElement>('.wi-portrait-lines strong');
  if (!from || !host || !line || performance.now() - from.at > 1200 || still()) { if (!still()) land(card); return; }
  const to = line.getBoundingClientRect();
  const ghost = document.createElement('span');
  ghost.className = 'wi-portrait-ghost';
  ghost.textContent = from.text;
  host.append(ghost);
  const own = ghost.getBoundingClientRect();
  // Start centred on the option, end on the line's reading edge (right, in Arabic).
  const startX = from.x + from.w / 2 - own.width / 2, startY = from.y + from.h / 2 - own.height / 2;
  ghost.style.left = `${startX}px`; ghost.style.top = `${startY}px`;
  const endX = to.right - own.width * .8, endY = to.top + to.height / 2 - own.height / 2;
  const dx = endX - startX, dy = endY - startY;
  const bow = (innerWidth / 2 - (startX + own.width / 2)) * .35, lift = Math.min(56, Math.abs(dy) * .14);
  card.setAttribute('data-arriving', '');
  const flight = ghost.animate([
    { transform: 'translate(0,0) scale(.94)', opacity: 0, filter: 'blur(2px)' },
    { transform: 'translate(0,-10px) scale(1.04)', opacity: 1, filter: 'blur(0)', offset: .18 },
    { transform: `translate(${dx * .45 + bow}px, ${dy * .4 - lift}px) scale(.95) rotate(-2deg)`, opacity: 1, offset: .55 },
    { transform: `translate(${dx}px, ${dy}px) scale(.8)`, opacity: 1, offset: .9 },
    { transform: `translate(${dx}px, ${dy}px) scale(.8)`, opacity: 0 },
  ], { duration: 720, easing: 'cubic-bezier(.45,0,.2,1)' });
  flight.onfinish = flight.oncancel = () => {
    ghost.remove();
    land(card);
    card.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.015)', offset: .3 }, { transform: 'scale(1)' }], { duration: 380, easing: ease });
  };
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
    <strong>{fresh ? (line.kind === 'trait' ? line.field.prompt : line.option.label).split(' ').map((word, index) =>
      <span key={index} className="wi-portrait-word" style={{ '--i': index } as CSSProperties}>{word} </span>)
      : line.kind === 'trait' ? line.field.prompt : line.option.label}</strong>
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
    const timer = window.setTimeout(() => { setShown(lines.length); setTicked(true); }, pressedRecently() ? 640 : 0);
    return () => window.clearTimeout(timer);
  }, [lines.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const [fresh, setFresh] = useState<string>();
  // Luna runs in a modal dialog (the top layer): the card belongs to that dialog, outside
  // the session's own transformed panes that would otherwise carry a fixed card.
  const anchor = useRef<HTMLSpanElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setHost(anchor.current?.closest('dialog') ?? document.body), []);
  const newest = lines[0]?.field.id, count = useRef(lines.length);
  // Where the member's last answer was pressed, so the answer can travel into the portrait.
  const pressed = useRef<Press | null>(null);
  const pressedRecently = () => Boolean(pressed.current && performance.now() - pressed.current.at < 1200);
  const card = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!host) return;
    const remember = (event: Event) => {
      const option = (event.target as Element | null)?.closest?.('.wi-hybrid-option, .wi-answer-segment');
      if (!option) return;
      const box = option.getBoundingClientRect();
      const text = (option.querySelector('.wi-answer-short')?.textContent ?? option.textContent ?? '').trim();
      pressed.current = { x: box.left, y: box.top, w: box.width, h: box.height, text, at: performance.now() };
    };
    host.addEventListener('click', remember, true);
    return () => host.removeEventListener('click', remember, true);
  }, [host]);
  useEffect(() => {
    const grew = lines.length > count.current;
    count.current = lines.length;
    if (!grew || !newest) return;
    setFresh(newest);
    fly(pressed.current, card.current, host);
    pressed.current = null;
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
        <span className="wi-portrait-count" aria-hidden="true">
          <span className="wi-portrait-number"><bdi key={shown} data-tick={ticked || undefined}>{number.format(shown)}</bdi></span>
          <small>من {number.format(total)}</small>
        </span>
        <span className="wi-portrait-meter" aria-hidden="true"><span style={{ transform: `scaleX(${total ? shown / total : 0})` }}/></span>
        <ChevronDown size={16} aria-hidden="true"/>
      </span>
      {lines.length ? <span className="wi-portrait-lines" aria-hidden="true">
        {lines.slice(0, 1).map(line => <Line key={line.field.id} line={line} partnerWord={partnerWord} fresh={line.field.id === fresh}/>)}
      </span> : <span className="wi-portrait-empty" aria-hidden="true">هنا تتشكّل صورتك، من إجاباتك أنت.</span>}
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
function phrase(line: PortraitLine) {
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

/** The closing: the portrait as a few sentences, the moment before the member confirms it. */
export function PortraitClosing({ lines, total, gender }: { lines: readonly PortraitLine[]; total: number; gender?: string }) {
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
  return <section className="wi-portrait-closing" aria-label="لوحتك">
    <span className="wi-portrait-title">لوحتك<small>من {number.format(lines.length)} إجابة{total > lines.length ? ` من ${number.format(total)}` : ''}</small></span>
    {core.length > 0 && <p>{arabicList(core.map(phrase))}.</p>}
    {differs.length > 0 && <p><b>وفي {partnerWord}</b> {arabicList(differs.slice(0, 4).map(line => `${line.field.label}: ${line.option.label}`))}.</p>}
    {shared && <p>وأتمنى {someone} هذه الاختيارات.</p>}
    {(everyday > 0 || traits > 0) && <p className="wi-portrait-traits">{[
      everyday > 0 && `${number.format(everyday)} إجابات عن يومنا وطريقة الخلاف`,
      traits > 0 && `${number.format(traits)} ${traits > 10 ? 'ملمحًا' : 'ملامح'} من شخصيتي كما أراها`,
    ].filter(Boolean).join('، و')}.</p>}
  </section>;
}
