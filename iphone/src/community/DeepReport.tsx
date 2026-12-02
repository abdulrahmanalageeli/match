import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, CircleAlert, Download, HeartHandshake, ListFilter, LockKeyhole, MessageCircle, Sparkles, X, type LucideIcon } from '../BrandIcons';
import { deepSections, type DeepSnapshot, type DeepSection } from './deepCompatibilityModel';
import { feedback } from '../feedback/haptics';
import { CoupleScene, NamedText, PromptCard, namedPlain } from './DeepScene';
import { readDiscussed, writeDiscussed } from './chatBridge';
import { reportReadings, deepMethodCopy, deepResearchCopy, deepResearchUrl } from './deepReportDocument';

const findingKinds: Record<DeepSnapshot['findings'][number]['kind'], { label: string; icon: LucideIcon }> = {
  strength: { label: 'نقطة تجمعكما', icon: HeartHandshake },
  manageable: { label: 'مساحة للحوار', icon: MessageCircle },
  incompatibility: { label: 'يحتاج قرارًا واضحًا', icon: CircleAlert },
  uncertain: { label: 'مساحة للاستكشاف', icon: Sparkles },
};
const count = new Intl.NumberFormat('ar-SA');

function FindingBody({ id, paragraphs, section, ownSide, peerName, ownName, discussed, peerDiscussed, onDiscussed }: {
  id: string; paragraphs: string[]; section: DeepSection; ownSide: string; peerName: string; ownName?: string; discussed: Set<string>; peerDiscussed: Set<string>; onDiscussed(key: string, done: boolean): void;
}) {
  const side = (ownSide.endsWith('ب') ? 'ب' : 'أ') as 'أ' | 'ب';
  const named = (text: string) => <NamedText text={text} ownSide={side} peerName={peerName} ownName={ownName}/>;
  const lead = paragraphs.findIndex(paragraph => !paragraph.trimEnd().endsWith('؟'));
  return <div className="wd-deep-finding-body">
    {paragraphs.map((paragraph, index) => {
      const portrait = section === 'patterns' && paragraph.match(/^(إليك|إلى [^:\n]{1,70}|لكلٍّ منكما|الطرف [أب])[:：]\s*([\s\S]+)/);
      if (portrait) {
        const label = portrait[1].startsWith('الطرف ') ? (portrait[1]===ownSide ? 'إليك' : 'إلى '+peerName) : portrait[1];
        const mine = label === 'إليك' || label === 'لكلٍّ منكما';
        return <p className="wd-deep-portrait" data-side={mine ? 'own' : 'peer'} key={index}><strong><b aria-hidden="true" className="dx-mini-orb"/>{label}</strong>{named(portrait[2])}</p>;
      }
      const outlook = section === 'conclusion' && paragraph.match(/^(فرصة بينكما|ما قد يصعب|من الآن)[:：]\s*([\s\S]+)/);
      if (outlook) return <p className="wd-deep-outlook-point" key={index}>
        <strong data-tone={outlook[1] === 'فرصة بينكما' ? 'positive' : undefined}>{outlook[1]}</strong>{named(outlook[2])}
      </p>;
      const discussion = paragraph.trimEnd().endsWith('؟');
      if (discussion) {
        // A long reading that ends in a question keeps its prose; only the closing question becomes the prompt card.
        const split = paragraph.length > 170 ? paragraph.trimEnd().match(/^([\s\S]*[.؛!:])\s+([^.؛!:]+؟)$/) : null;
        const question = split ? split[2] : paragraph, key = `${id}:${index}`;
        const prompt = <PromptCard key={index} question={namedPlain(question, side, peerName, ownName)} done={discussed.has(key)} peerDone={peerDiscussed.has(key) ? peerName : undefined} onDone={done => onDiscussed(key, done)}>{named(question)}</PromptCard>;
        return split ? <Fragment key={index}><p className={index === lead || lead < 0 ? 'wd-deep-takeaway' : undefined}>{named(split[1])}</p>{prompt}</Fragment> : prompt;
      }

      const emphasis = index === lead && section !== 'conversation';
      return <p key={index} className={emphasis ? 'wd-deep-takeaway' : undefined}>
        {emphasis ? paragraph.split(/(«[^»]+»)/).map((phrase, part) =>
          part % 2 ? <strong key={part}>{phrase}</strong> : <Fragment key={part}>{named(phrase)}</Fragment>) : named(paragraph)}
      </p>;
    })}
  </div>;
}

export function DeepReport({ snapshot, peerName, ownName, scope, shared, save, saving }: {
  snapshot: Pick<DeepSnapshot, 'requestedByMe' | 'findings'>; peerName: string; ownName?: string; scope?: string;
  shared?(key?: string, done?: boolean): Promise<{ mine: string[]; peer: string[] }>; save?(): void; saving?: boolean;
}) {
  const [discussed, setDiscussed] = useState(() => scope ? readDiscussed(scope) : new Set<string>());
  const [peerDiscussed, setPeerDiscussed] = useState(() => new Set<string>());
  const sharedRef = useRef(shared); sharedRef.current = shared;
  // The other person's ticks arrive from the server when it has them; this device's copy keeps working without it.
  useEffect(() => {
    let live = true;
    void sharedRef.current?.().then(value => {
      if (!live) return;
      setPeerDiscussed(new Set(value.peer));
      setDiscussed(current => { const next = new Set([...current, ...value.mine]); if (scope) writeDiscussed(scope, next); return next; });
    }).catch(() => {});
    return () => { live = false; };
  }, [scope]);
  const markDiscussed = (key: string, done: boolean) => {
    setDiscussed(current => {
      const next = new Set(current); if (done) next.add(key); else next.delete(key);
      if (scope) writeDiscussed(scope, next);
      return next;
    });
    void sharedRef.current?.(key, done).then(value => setPeerDiscussed(new Set(value.peer))).catch(() => {});
  };
  const [selected, setSelected] = useState<string>();
  const [view, setView] = useState<'reading' | 'contents' | 'method'>('reading');
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const scroller = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const pointer = useRef<{x:number;y:number;axis:string} | null>(null);
  const findings = useMemo(() => reportReadings(Object.keys(deepSections).flatMap(section =>
    snapshot.findings.filter(item => item.section === section))), [snapshot.findings]);
  const index = Math.max(0, findings.findIndex(item => item.id === selected));
  const active = findings[index];
  // Local paired readings form a short opening. The index keeps every approved detail.
  const paired = findings.filter(item => item.id.startsWith('interaction-'));
  const sequence = active && paired.includes(active) ? paired : findings;
  const position = active ? sequence.indexOf(active) : 0;
  const opensChapter = active && sequence[position - 1]?.section !== active.section;
  const next = sequence[position + 1];
  const conversation = findings.findIndex(item => item.section === 'conversation');
  const FindingIcon = active ? findingKinds[active.kind].icon : Sparkles;
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
    if (!moved.current) return;
    const frame = requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
    moved.current = false;
    return () => cancelAnimationFrame(frame);
  }, [active?.id, view]);
  function go(next: number) {
    if (!findings[next]) return;
    feedback('selection');
    setDirection(next < index ? 'back' : 'forward');
    moved.current = true;
    setSelected(findings[next].id);
    setView('reading');
  }
  function switchView(target: typeof view) {
    moved.current = true;
    setView(target);
  }
  return <div className="wd-deep-experience" data-section={active?.section} data-view={view} data-saving={saving || undefined}>
    <div className="wd-deep-toolbar">
      {view==='reading' && active
        ? <div className="wd-deep-progress" role="progressbar" aria-label="تقدّم القراءة" aria-valuemin={1} aria-valuemax={sequence.length} aria-valuenow={position + 1}>{sequence.map((item, i) => <span key={item.id} data-done={i < position || undefined} data-current={i === position || undefined}/>)}</div>
        : <span className="wd-deep-private"><LockKeyhole size={13}/> خاص بكما</span>}
      <div className="wd-deep-tools">
        <button type="button" aria-pressed={view==='contents'} aria-label="المحاور" title="المحاور" onClick={()=>switchView(view==='contents'?'reading':'contents')}><ListFilter size={17}/></button>
        <button type="button" aria-pressed={view==='method'} aria-label="المنهجية" title="المنهجية" onClick={()=>switchView(view==='method'?'reading':'method')}><BookOpen size={17}/></button>
        {save && <button type="button" disabled={saving || !findings.length} onClick={save} aria-label={saving?'جارٍ الحفظ…':'حفظ التقرير'} title="حفظ التقرير"><Download size={17}/></button>}
      </div>
    </div>
    <div className="wd-deep-story-scroll" ref={scroller}>
      {view === 'reading' && active ? <div className="wd-deep-story" data-direction={direction} key={active.id}>
        <article className="wd-deep-story-copy" data-kind={active.kind} aria-labelledby={`deep-finding-${active.id}`} onTouchStart={event => {
          const t = event.touches[0];
          pointer.current = event.touches.length === 1 && (window.visualViewport?.scale ?? 1) <= 1
            ? { x: t.clientX, y: t.clientY, axis: '' } : null;
        }} onTouchMove={event => {
          // The card follows the finger once the gesture is clearly horizontal.
          const start = pointer.current, card = event.currentTarget.querySelector<HTMLElement>('.wd-deep-hero');
          if (!start || !card || event.touches.length !== 1) return;
          const t = event.touches[0], dx = t.clientX - start.x, dy = t.clientY - start.y;
          if (!start.axis && Math.hypot(dx, dy) > 8) start.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
          if (start.axis !== 'x') return;
          const edge = !sequence[position + (dx > 0 ? 1 : -1)];
          const pull = edge ? dx * .25 : dx;
          card.style.transition = 'none';
          card.style.transform = `translateX(${pull}px) rotate(${pull / 28}deg)`;
        }} onTouchEnd={event => {
          const start=pointer.current; pointer.current=null;
          const card = event.currentTarget.querySelector<HTMLElement>('.wd-deep-hero');
          const settle = () => { if (card) { card.style.transition = ''; card.style.transform = ''; } };
          if (!start) return settle();
          if (event.touches.length || event.changedTouches.length !== 1 || (window.visualViewport?.scale ?? 1) > 1) return settle();
          const t=event.changedTouches[0], dx=t.clientX-start.x, dy=t.clientY-start.y;
          const target = sequence[position+(dx>0?1:-1)];
          if(start.axis==='x' && Math.abs(dx)>65 && Math.abs(dx)>Math.abs(dy)*1.2 && target) {
            // Fling the card off in the direction of the swipe, then bring in the next one.
            const reduced = document.documentElement.dataset.nfMotion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (card && !reduced) { card.style.transition = 'transform .2s cubic-bezier(.4,0,1,1), opacity .2s ease'; card.style.transform = `translateX(${dx > 0 ? 130 : -130}%) rotate(${dx > 0 ? 8 : -8}deg)`; card.style.opacity = '0'; }
            window.setTimeout(() => { if (card) { card.style.transition=''; card.style.transform=''; card.style.opacity=''; } go(findings.indexOf(target)); }, reduced ? 0 : 190);
          } else settle();
        }} onTouchCancel={event => { pointer.current=null; const card = event.currentTarget.querySelector<HTMLElement>('.wd-deep-hero'); if (card) { card.style.transition=''; card.style.transform=''; } }}>
          <header className="wd-deep-hero" data-opens={opensChapter || undefined}>
            <div className="wd-deep-finding-meta">
              <span className="wd-deep-chapter">{deepSections[active.section]}</span>
              <span aria-live="polite">{count.format(position + 1)} من {count.format(sequence.length)}</span>
            </div>
            <CoupleScene kind={active.kind} ownLabel={ownName ?? 'أنت'} peerName={peerName}/>
            <h3 id={`deep-finding-${active.id}`} ref={heading} tabIndex={-1}>{active.title}</h3>
            <span className="wd-deep-kind-chip"><FindingIcon size={13}/>{findingKinds[active.kind].label}</span>
          </header>
          {active.body.length > 0 && <FindingBody id={active.id} paragraphs={active.body} section={active.section} ownSide={snapshot.requestedByMe?'الطرف أ':'الطرف ب'} peerName={peerName} ownName={ownName} discussed={discussed} peerDiscussed={peerDiscussed} onDiscussed={markDiscussed}/>}
          {active.section === 'summary' && conversation >= 0 && <button type="button" className="wd-deep-discuss" onClick={() => go(conversation)}>انتقل إلى سؤال الحوار <ArrowLeft size={16}/></button>}
          {active.kind === 'incompatibility' && <small className="wd-deep-condition"><CircleAlert size={15}/> تعارض مع شرط أساسي · يستحق نقاشًا واضحًا بينكما</small>}
        </article>
      </div> : view === 'contents' ? <div className="wd-deep-index"><h3 ref={heading} tabIndex={-1}>محاور تحليلكما</h3><p className="wd-deep-index-lead">{count.format(findings.length)} نقاط مشتركة{discussed.size > 0 && ` · تحدثتما عن ${count.format([...discussed].filter(key => findings.some(item => key.startsWith(item.id + ':'))).length)} من أسئلتها`}.</p><div className="wd-deep-index-grid">{findings.map((item, position) => {
        const ItemIcon = findingKinds[item.kind].icon;
        const startsSection = findings[position - 1]?.section !== item.section;
        return <button key={item.id} type="button" data-kind={item.kind} onClick={() => go(position)}><span className="wd-deep-index-icon"><ItemIcon size={17}/></span><span>{startsSection && <small>{deepSections[item.section]}</small>}<b>{item.title}</b></span><ArrowLeft size={17}/></button>;
      })}</div></div>
      : view === 'method' ? <div className="wd-deep-method"><h3 ref={heading} tabIndex={-1}>كيف نقرأ إجاباتكما؟</h3><section><p>{deepMethodCopy}</p></section><section><h4>المرجع البحثي وحدوده</h4><p>{deepResearchCopy}</p><a href={deepResearchUrl} target="_blank" rel="noreferrer">Joel وآخرون · PNAS · 2020</a></section><section><h4>مشاركتكما، باختياركما</h4><p>يعرض التقرير النقاط التي وافقتما عليها. سحب المشاركة لا يحذف النسخ التي سبق حفظها.</p></section></div>
      : <p className="wd-deep-note">لم تتفقا على مشاركة نقاط. بقيت الإجابات خاصة بكل طرف.</p>}
    </div>
    <div className="wd-deep-navigation">
      {view === 'reading' && active ? <>
        <div className="wd-deep-next-row"><button type="button" className="wd-deep-back" disabled={position===0} onClick={()=>go(findings.indexOf(sequence[position-1]))} aria-label="النقطة السابقة"><ArrowRight size={20}/></button><button type="button" className="wd-deep-next" onClick={()=>next?go(findings.indexOf(next)):switchView('contents')}><span>{next ? (next.section===active.section?'النقطة التالية':`التالي · ${deepSections[next.section]}`) : 'استعراض كل المحاور'}</span><ArrowLeft size={19}/></button></div>
      </> : view !== 'reading' && <button type="button" className="wd-deep-return" onClick={()=>switchView('reading')}><X size={17}/> العودة إلى آخر نقطة</button>}
    </div>
  </div>;
}
