import './LogoHero.css';
import { useEffect, useState, type CSSProperties } from 'react';

export type LogoHeroSize = 'hero' | 'large' | 'medium' | 'small';

/** The first appearance in a session plays the join; later steps only morph size (View Transitions). */
let joined = false;

/**
 * The Wudayn emblem, built from its two halves so they can meet: the man's half
 * on the left and the woman's half on the right, exactly where they sit in the logo.
 * Positions are percentages of the 768px master (wudayn-heart-v2.png).
 */
export function LogoHero({ size, lean }: { size: LogoHeroSize; lean?: 'man' | 'woman' | '' }) {
  const [intro] = useState(() => !joined);
  useEffect(() => { joined = true; }, []);
  return <span className="wd-logo-hero" data-size={size} data-intro={intro || undefined} data-lean={lean || undefined} aria-hidden="true"
    style={{ '--wd-logo-mask': 'url("/brand/registration/logo-full.webp")' } as CSSProperties}>
    <img className="wd-logo-him" src="/brand/registration/logo-him.webp" alt="" width="208" height="353" draggable={false}/>
    <img className="wd-logo-her" src="/brand/registration/logo-her.webp" alt="" width="239" height="312" draggable={false}/>
    <i className="wd-logo-shine"/>
  </span>;
}
