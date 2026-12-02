import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, CircleAlert, Download, HeartHandshake, ListFilter, LockKeyhole, MessageCircle, Sparkles, X, type LucideIcon } from '../BrandIcons';
import { deepSections, type DeepSnapshot, type DeepSection } from './deepCompatibilityModel';
import { reportReadings, deepMethodCopy, deepResearchCopy, deepResearchUrl } from './deepReportDocument';

// Two perspectives meeting: decorative paths never encode a score or prediction.
const paths: Record<DeepSection, [string, string]> = {
  summary: ['M24 88C82 14 112 14 170 88S258 162 316 88', 'M24 88C82 162 112 162 170 88S258 14 316 88'],
  strengths: ['M24 108C96 108 96 48 170 48S244 108 316 108', 'M24 128C96 128 96 68 170 68S244 128 316 128'],
  differences: ['M24 88C88 88 106 30 170 30S258 88 316 88', 'M24 88C88 88 106 146 170 146S258 88 316 88'],
  patterns: ['M24 118C90 118 88 20 170 88S250 156 316 58', 'M24 58C90 58 88 156 170 88S250 20 316 118'],
  expectations: ['M24 110C92 110 100 52 170 52S248 110 316 110', 'M24 66C92 66 100 124 170 124S248 66 316 66'],
  friction: ['M24 98C78 98 90 46 132 46S168 130 210 130S270 78 316 78', 'M24 78C78 78 90 130 132 130S168 46 210 46S270 98 316 98'],
  conversation: ['M24 114C96 114 104 38 170 38S244 114 316 114', 'M24 62C96 62 104 138 170 138S244 62 316 62'],
  conclusion: ['M24 88C92 12 126 22 170 88S248 164 316 88', 'M24 88C92 164 126 154 170 88S248 12 316 88'],
};
const findingKinds: Record<DeepSnapshot['findings'][number]['kind'], { label: string; icon: LucideIcon }> = {
  strength: { label: 'نقطة تجمعكما', icon: HeartHandshake },
  manageable: { label: 'مساحة للحوار', icon: MessageCircle },
  incompatibility: { label: 'يحتاج قرارًا واضحًا', icon: CircleAlert },
  uncertain: { label: 'مساحة للاستكشاف', icon: Sparkles },
};
const count = new Intl.NumberFormat('ar-SA');

function FindingBody({ paragraphs, section, ownSide, peerName }: { paragraphs: string[]; section: DeepSection; ownSide: string; peerName: string }) {
  const lead = paragraphs.findIndex(paragraph => !paragraph.trimEnd().endsWith('؟'));
  return <div className="wd-deep-finding-body">
    {paragraphs.map((paragraph, index) => {
      const portrait = section === 'patterns' && paragraph.match(/^(إليك|إلى [^:\n]{1,70}|لكلٍّ منكما|الطرف [أب])[:：]\s*([\s\S]+)/);
      if (portrait) {
        const label = portrait[1].startsWith('الطرف ') ? (portrait[1]===ownSide ? 'إليك' : 'إلى '+peerName) : portrait[1];
        const mine = label === 'إليك' || label === 'لكلٍّ منكما';
        return <p className="wd-deep-portrait" data-side={mine ? 'own' : 'peer'} key={index}><strong><b aria-hidden="true">{mine ? 'أ' : (peerName.trim().charAt(0) || 'و')}</b>{label}</strong>{portrait[2]}</p>;
      }
      const outlook = section === 'conclusion' && paragraph.match(/^(فرصة بينكما|ما قد يصعب|من الآن)[:：]\s*([\s\S]+)/);
      if (outlook) return <p className="wd-deep-outlook-point" key={index}>
        <strong data-tone={outlook[1] === 'فرصة بينكما' ? 'positive' : undefined}>{outlook[1]}</strong>{outlook[2]}
      </p>;
      const discussion = paragraph.trimEnd().endsWith('؟');
      if (discussion) {
        // A long reading that ends in a question keeps its prose; only the closing question becomes the prompt card.
        const split = paragraph.length > 170 ? paragraph.trimEnd().match(/^([\s\S]*[.؛!:])\s+([^.؛!:]+؟)$/) : null;
        const prompt = <p key={index} className="wd-deep-discussion-prompt">
          <span className="wd-deep-prompt-icon" aria-hidden="true"><MessageCircle size={16}/></span><span><small>سؤال بينكما</small>{split ? split[2] : paragraph}</span>
        </p>;
        return split ? <Fragment key={index}><p className={index === lead || lead < 0 ? 'wd-deep-takeaway' : undefined}>{split[1]}</p>{prompt}</Fragment> : prompt;
      }

      const emphasis = index === lead && section !== 'conversation';
      return <p key={index} className={emphasis ? 'wd-deep-takeaway' : undefined}>
        {emphasis ? paragraph.split(/(«[^»]+»)/).map((phrase, part) =>
          part % 2 ? <strong key={part}>{phrase}</strong> : phrase) : paragraph}
      </p>;
    })}
  </div>;
}

function HeroThreads({ section }: { section: DeepSection }) {
  const ref = useRef<SVGSVGElement>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return <svg ref={ref} className="wd-deep-hero-threads" data-paused={!visible || undefined} viewBox="0 0 340 176" preserveAspectRatio="none" fill="none" aria-hidden="true" key={section}>
    {paths[section].map((path, index) => <g key={index}>
      <path className="wd-deep-thread" d={path} stroke={index ? '#e9b7c6' : '#f3d3df'} strokeWidth="1.6" strokeLinecap="round" pathLength="100" opacity=".55"/>
      <path className="wd-deep-thread-light" d={path} stroke="#fff" strokeWidth="2.2" strokeLinecap="round" pathLength="100" strokeDasharray="4 96" opacity=".8" style={{animationDelay:`${index * -4}s`}}/>
    </g>)}
  </svg>;
}

export function DeepReport({ snapshot, peerName, save, saving }: {
  snapshot: Pick<DeepSnapshot, 'requestedByMe' | 'findings'>; peerName: string; save?(): void; saving?: boolean;
}) {
  const [selected, setSelected] = useState<string>();
  const [view, setView] = useState<'reading' | 'contents' | 'method'>('reading');
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const scroller = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const activeChapter = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);
  const pointer = useRef<{x:number;y:number} | null>(null);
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
  const sections = Object.entries(deepSections).filter(([section]) => findings.some(item => item.section === section));
  const FindingIcon = active ? findingKinds[active.kind].icon : Sparkles;
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
    if (!moved.current) return;
    const frame = requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
    moved.current = false;
    return () => cancelAnimationFrame(frame);
  }, [active?.id, view]);
  useEffect(() => {
    const chip = activeChapter.current;
    const chapters = chip?.parentElement;
    if (!chip || !chapters || chapters.scrollWidth <= chapters.clientWidth) return;
    const button = chip.getBoundingClientRect();
    const rail = chapters.getBoundingClientRect();
    // Keep chapter movement inside the rail. Scrolling ancestors can shift the RTL sheet mid-transition.
    chapters.scrollBy({ left: button.left + button.width / 2 - rail.left - rail.width / 2 });
  }, [active?.id, view]);
  function go(next: number) {
    if (!findings[next]) return;
    setDirection(next < index ? 'back' : 'forward');
    moved.current = true;
    setSelected(findings[next].id);
    setView('reading');
  }
  function switchView(target: typeof view) {
    moved.current = true;
    setView(target);
  }
  return <div className="wd-deep-experience" data-section={active?.section} data-view={view}>
    <div className="wd-deep-toolbar">
      <span><LockKeyhole size={13}/> خاص بكما</span>
      <div className="wd-deep-tools">
        <button type="button" aria-pressed={view==='contents'} onClick={()=>switchView(view==='contents'?'reading':'contents')}><ListFilter size={16}/> المحاور</button>
        <button type="button" aria-pressed={view==='method'} onClick={()=>switchView(view==='method'?'reading':'method')}><BookOpen size={16}/> المنهجية</button>
        {save && <button type="button" disabled={saving || !findings.length} onClick={save} aria-label={saving?'جارٍ الحفظ…':'حفظ التقرير'} title="حفظ التقرير"><Download size={17}/></button>}
      </div>
    </div>
    {view==='reading' && active && <nav className="wd-deep-section-nav" aria-label="محاور التحليل">
      {sections.map(([section, label]) => <button type="button" key={section} ref={active.section === section ? activeChapter : undefined} aria-current={active.section === section ? 'page' : undefined} onClick={() => go(findings.findIndex(item => item.section === section))}>{label}</button>)}
    </nav>}
    <div className="wd-deep-story-scroll" ref={scroller}>
      {view === 'reading' && active ? <div className="wd-deep-story" data-direction={direction} key={active.id}>
        <article className="wd-deep-story-copy" data-kind={active.kind} aria-labelledby={`deep-finding-${active.id}`} onTouchStart={event => {
          const t = event.touches[0];
          pointer.current = event.touches.length === 1 && (window.visualViewport?.scale ?? 1) <= 1
            ? { x: t.clientX, y: t.clientY } : null;
        }} onTouchEnd={event => {
          const start=pointer.current; pointer.current=null; if (!start) return;
          if (event.touches.length || event.changedTouches.length !== 1 || (window.visualViewport?.scale ?? 1) > 1) return;
          const t=event.changedTouches[0], dx=t.clientX-start.x, dy=t.clientY-start.y;
          if(Math.abs(dx)>65 && Math.abs(dx)>Math.abs(dy)*1.5) go(findings.indexOf(sequence[position+(dx>0?1:-1)]));
        }} onTouchCancel={() => { pointer.current=null; }}>
          <header className="wd-deep-hero" data-opens={opensChapter || undefined}>
            <HeroThreads section={active.section}/>
            <div className="wd-deep-finding-meta">
              <span><FindingIcon size={14}/>{findingKinds[active.kind].label}</span>
              <span aria-live="polite">{count.format(position + 1)} من {count.format(sequence.length)}</span>
            </div>
            <h3 id={`deep-finding-${active.id}`} ref={heading} tabIndex={-1}>{active.title}</h3>
            <div className="wd-deep-couple" aria-label={`قراءة مشتركة بينك وبين ${peerName}`}>
              <span><b aria-hidden="true">أ</b><small>أنت</small></span>
              <span className="wd-deep-couple-mark" aria-hidden="true"><img src="/brand/wudayn-emblem-v2.png" alt="" width="22" height="22"/></span>
              <span><b aria-hidden="true">{peerName.trim().charAt(0) || 'و'}</b><small>{peerName}</small></span>
            </div>
          </header>
          {active.body.length > 0 && <FindingBody paragraphs={active.body} section={active.section} ownSide={snapshot.requestedByMe?'الطرف أ':'الطرف ب'} peerName={peerName}/>}
          {active.section === 'summary' && conversation >= 0 && <button type="button" className="wd-deep-discuss" onClick={() => go(conversation)}>انتقل إلى سؤال الحوار <ArrowLeft size={16}/></button>}
          {active.kind === 'incompatibility' && <small className="wd-deep-condition"><CircleAlert size={15}/> تعارض مع شرط أساسي · يستحق نقاشًا واضحًا بينكما</small>}
        </article>
      </div> : view === 'contents' ? <div className="wd-deep-index"><h3 ref={heading} tabIndex={-1}>محاور تحليلكما</h3><p className="wd-deep-index-lead">{count.format(findings.length)} نقاط مشتركة.</p><div className="wd-deep-index-grid">{findings.map((item, position) => {
        const ItemIcon = findingKinds[item.kind].icon;
        const startsSection = findings[position - 1]?.section !== item.section;
        return <button key={item.id} type="button" data-kind={item.kind} onClick={() => go(position)}><span className="wd-deep-index-icon"><ItemIcon size={17}/></span><span>{startsSection && <small>{deepSections[item.section]}</small>}<b>{item.title}</b></span><ArrowLeft size={17}/></button>;
      })}</div></div>
      : view === 'method' ? <div className="wd-deep-method"><h3 ref={heading} tabIndex={-1}>كيف نقرأ إجاباتكما؟</h3><section><p>{deepMethodCopy}</p></section><section><h4>المرجع البحثي وحدوده</h4><p>{deepResearchCopy}</p><a href={deepResearchUrl} target="_blank" rel="noreferrer">Joel وآخرون · PNAS · 2020</a></section><section><h4>مشاركتكما، باختياركما</h4><p>يعرض التقرير النقاط التي وافقتما عليها. سحب المشاركة لا يحذف النسخ التي سبق حفظها.</p></section></div>
      : <p className="wd-deep-note">لم تتفقا على مشاركة نقاط. بقيت الإجابات خاصة بكل طرف.</p>}
    </div>
    <div className="wd-deep-navigation">
      {view === 'reading' && active ? <>
        <div className="wd-deep-progress" aria-hidden="true">{sequence.map((item, i) => <span key={item.id} data-done={i < position || undefined} data-current={i === position || undefined}/>)}</div>
        <div className="wd-deep-next-row"><button type="button" className="wd-deep-back" disabled={position===0} onClick={()=>go(findings.indexOf(sequence[position-1]))} aria-label="النقطة السابقة"><ArrowRight size={20}/></button><button type="button" className="wd-deep-next" onClick={()=>next?go(findings.indexOf(next)):switchView('contents')}><span>{next ? (next.section===active.section?'النقطة التالية':`التالي · ${deepSections[next.section]}`) : 'استعراض كل المحاور'}</span><ArrowLeft size={19}/></button></div>
      </> : view !== 'reading' && <button type="button" className="wd-deep-return" onClick={()=>switchView('reading')}><X size={17}/> العودة إلى آخر نقطة</button>}
    </div>
  </div>;
}
