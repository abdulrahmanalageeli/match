import { useEffect, useRef, useState, type CSSProperties } from 'react';

export type LogoHeroSize = 'hero' | 'large' | 'medium' | 'small';

/** The first appearance in a session plays the join; later steps only morph size (View Transitions). */
let joined = false;
/** When the last step was completed; the logo on the next screen answers it. */
let lastPass = -Infinity;
const passEvent = 'wd-logo-pass';

/** Call when a registration step is completed; the logo's halves press together and glow once. */
export function logoStepPassed() {
  lastPass = performance.now();
  window.dispatchEvent(new Event(passEvent));
}

/**
 * The Wudayn emblem, built from its two halves so they can meet: the man's half
 * on the left and the woman's half on the right, exactly where they sit in the logo.
 * Positions are percentages of the 768px master (wudayn-heart-v2.png).
 */
export function LogoHero({ size, lean }: { size: LogoHeroSize; lean?: 'man' | 'woman' | '' }) {
  const [intro] = useState(() => !joined);
  const node = useRef<HTMLSpanElement>(null);
  useEffect(() => { joined = true; }, []);
  // The emblem listens: it brightens while the member writes, and answers each completed step.
  useEffect(() => {
    const logo = node.current;
    if (!logo) return;
    let typing = 0, pass = 0, settle = 0;
    const celebrate = () => {
      window.clearTimeout(pass); window.clearTimeout(settle);
      delete logo.dataset.pass;
      // Let the push land first so the press is seen on the new screen.
      pass = window.setTimeout(() => { void logo.offsetWidth; logo.dataset.pass = ''; settle = window.setTimeout(() => delete logo.dataset.pass, 900); }, 220);
    };
    const onInput = (event: Event) => {
      const field = event.target as Element | null;
      if (!field?.matches?.('input:not([type=checkbox]):not([type=radio]), textarea') || !field.closest('.nf-intake')) return;
      logo.dataset.typing = '';
      window.clearTimeout(typing);
      typing = window.setTimeout(() => delete logo.dataset.typing, 900);
    };
    if (performance.now() - lastPass < 700) celebrate();
    window.addEventListener(passEvent, celebrate);
    document.addEventListener('input', onInput, true);
    return () => {
      window.removeEventListener(passEvent, celebrate); document.removeEventListener('input', onInput, true);
      window.clearTimeout(typing); window.clearTimeout(pass); window.clearTimeout(settle);
    };
  }, []);
  return <span ref={node} className="wd-logo-hero" data-size={size} data-intro={intro || undefined} data-lean={lean || undefined} aria-hidden="true"
    style={{ '--wd-logo-mask': 'url("/brand/registration/logo-full.webp")' } as CSSProperties}>
    <img className="wd-logo-him" src="/brand/registration/logo-him.webp" alt="" width="208" height="353" draggable={false}/>
    <img className="wd-logo-her" src="/brand/registration/logo-her.webp" alt="" width="239" height="312" draggable={false}/>
    <i className="wd-logo-shine"/>
  </span>;
}
