import { useEffect, useRef } from 'react';
import './fitHalves.css';

/**
 * «النصفان»: the reciprocal preference fit drawn as two halves of a ring that close
 * around the emblem as both sides agree. Same number as the score; no new claim.
 * `pending` and `locked` keep the shape without inventing a value.
 */
export function FitHalves({ percentage, state = 'score', size = 40 }: { percentage?: number | null; state?: 'score' | 'pending' | 'locked'; size?: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const pct = state === 'score' && typeof percentage === 'number' ? Math.max(0, Math.min(100, percentage)) : 0;
  const stroke = size >= 60 ? 6 : 3.4;
  const r = size / 2 - stroke / 2 - .5, c = size / 2, half = Math.PI * r;
  const right = `M ${c} ${c - r} A ${r} ${r} 0 0 1 ${c} ${c + r}`;
  const left = `M ${c} ${c - r} A ${r} ${r} 0 0 0 ${c} ${c + r}`;
  // Draw the halves in when the mark first scrolls into view.
  useEffect(() => {
    const node = ref.current;
    if (!node || state !== 'score' || typeof IntersectionObserver === 'undefined') { node?.setAttribute('data-drawn', ''); return; }
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      node.setAttribute('data-drawn', '');
      observer.disconnect();
    }, { threshold: .4 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [state]);
  return <svg ref={ref} className="wd-fit-halves" data-state={state} width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" focusable="false"
    style={{ '--wd-half': `${half}px`, '--wd-fill': `${half * pct / 100}px` } as React.CSSProperties}>
    <path className="wd-fit-track" d={right} strokeWidth={stroke}/>
    <path className="wd-fit-track" d={left} strokeWidth={stroke}/>
    {state === 'score' && <>
      <path className="wd-fit-half" data-side="right" d={right} strokeWidth={stroke}/>
      <path className="wd-fit-half" data-side="left" d={left} strokeWidth={stroke}/>
    </>}
    <image className="wd-fit-emblem" href="/brand/wudayn-emblem-v2.png" x={c - size * .21} y={c - size * .21} width={size * .42} height={size * .42}/>
  </svg>;
}
