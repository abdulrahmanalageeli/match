import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Check, LockKeyhole } from '../BrandIcons';
import { arabicNumber } from './draft';
import { prefersReducedMotion } from './SignupBasicsSlides';
import './journeyPreview.css';

export type JourneyStage = { key: string; label: string; note: string; minutes: number };

/**
 * The threshold between the basics and the questions Wudayn matches on.
 * One ring, one arc per remaining stage sized by its time, drawn in order while
 * the total counts up: the member sees what is left, how long, and why it counts.
 */
export function JourneyPreview({ stages, onStart, onBack }: { stages: JourneyStage[]; onStart: () => void; onBack: () => void }) {
  const total = stages.reduce((sum, stage) => sum + stage.minutes, 0);
  const count = useRef<HTMLElement>(null);
  const [leaving, setLeaving] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    button.current?.focus({ preventScroll: true });
    if (prefersReducedMotion() || !count.current) return;
    // Counts up by writing the number directly, so the screen never re-renders per frame.
    const node = count.current;
    node.textContent = arabicNumber(0);
    // The total counts up while the ring draws, then settles.
    const start = performance.now() + 380, duration = 1500;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      node.textContent = arabicNumber(Math.round(total * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); node.textContent = arabicNumber(total); };
  }, [total]);

  function start() {
    if (leaving) return;
    if (prefersReducedMotion()) { onStart(); return; }
    setLeaving(true);
    window.setTimeout(onStart, 260);
  }

  // One arc per stage, separated by a small gap, starting at the top and running clockwise.
  const radius = 92, circumference = 2 * Math.PI * radius, gap = 7;
  let offset = 0;
  const arcs = stages.map((stage, index) => {
    const length = Math.max(4, (stage.minutes / total) * circumference - gap);
    const arc = { stage, index, length, offset };
    offset += (stage.minutes / total) * circumference;
    return arc;
  });

  // Rendered on the body so no animated ancestor can trap its fixed layer.
  return createPortal(<section className="wd-journey phone-app" data-leaving={leaving || undefined} role="dialog" aria-modal="true" aria-labelledby="wd-journey-title">
    <header className="wd-journey-bar">
      <button type="button" className="wd-journey-back" onClick={onBack} aria-label="رجوع إلى الأساسيات"><ArrowLeft size={20} aria-hidden="true"/></button>
    </header>

    <div className="wd-journey-body">
      <p className="wd-journey-done"><span><Check size={13} aria-hidden="true"/></span>اكتملت الأساسيات</p>
      <h1 id="wd-journey-title">الحين نتعرّف عليك صدق</h1>
      <p className="wd-journey-lead">الإجابات الجاية هي اللي نحسب منها توافقك. كل ما كانت أدق، كانت ترشيحاتك أقرب لك.</p>

      <div className="wd-journey-ring" role="img" aria-label={`الوقت المتوقع حوالي ${arabicNumber(total)} دقيقة`}>
        <svg viewBox="0 0 220 220" aria-hidden="true">
          <circle className="wd-journey-track" cx="110" cy="110" r={radius}/>
          {arcs.map(({ stage, index, length, offset: start }) => <circle key={stage.key} className="wd-journey-arc" cx="110" cy="110" r={radius}
            data-tone={index}
            style={{ '--wd-len': length, '--wd-gap': circumference - length, '--wd-start': -start, '--wd-i': index } as CSSProperties}/>)}
        </svg>
        <div className="wd-journey-total" aria-hidden="true">
          <strong ref={count}>{arabicNumber(total)}</strong>
          <span>دقيقة تقريبًا</span>
        </div>
      </div>

      <ol className="wd-journey-stages">
        {stages.map((stage, index) => <li key={stage.key} data-tone={index} style={{ '--wd-i': index } as CSSProperties}>
          <i aria-hidden="true"/>
          <span><strong>{stage.label}</strong><small>{stage.note}</small></span>
          <b>{arabicNumber(stage.minutes)} د</b>
        </li>)}
      </ol>
    </div>

    <footer className="wd-journey-actions">
      <p><LockKeyhole size={14} aria-hidden="true"/>نحفظ كل إجابة أول بأول، وتقدر تكمل متى ما رجعت.</p>
      <button ref={button} type="button" className="f-primary" onClick={start}>يلا نبدأ</button>
    </footer>
  </section>, document.body);
}
