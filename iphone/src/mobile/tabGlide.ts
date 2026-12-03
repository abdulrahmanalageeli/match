import { flushSync } from 'react-dom';
import './tabGlide.css';

/*
 * Tab glide: the new tab slides in from the side its icon sits on, and the old one eases
 * back a little the other way and dims. Tabs run right to left, so a tab further left
 * arrives from the left. The live new page is what moves; the old page is a still copy.
 */
const duration = 360, ease = 'cubic-bezier(.32,.72,0,1)';
let committing = false;
let running: (() => void) | undefined;

/** True while the glide is replacing the screen: the change must happen at once, with no exit or entrance of its own. */
export const tabGlideCommitting = () => committing;

const pageSelector = ':scope > .screen-content, :scope > .flow-body, :scope > .cm-view';
const currentPage = () =>
  document.querySelector<HTMLElement>('.phone-app main')?.querySelector<HTMLElement>(pageSelector) ?? null;

/* A still, inert copy of a page at its current place on screen. It sits beside the page in
   an element with the page shell's classes, so every style that applies to the page applies
   to the copy too. A plain element, so the app's own queries for <main> never find it. */
function copyOf(page: HTMLElement, background: string) {
  const box = page.getBoundingClientRect();
  const shell = page.parentElement!;
  const layer = document.createElement('div');
  layer.className = shell.className;
  layer.classList.add('nf-tab-glide-layer');
  layer.setAttribute('aria-hidden', 'true');
  layer.inert = true;
  layer.style.zIndex = '1';
  const copy = page.cloneNode(true) as HTMLElement;
  copy.classList.add('nf-tab-glide-page');
  for (const element of [copy, ...copy.querySelectorAll<HTMLElement>('[id]')]) element.removeAttribute('id');
  for (const element of copy.querySelectorAll('video,audio,iframe')) element.remove();
  Object.assign(copy.style, { left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', background });
  layer.append(copy);
  shell.after(layer);
  // Horizontal rails and inner lists keep their scroll position; canvases keep their drawing.
  const from = page.querySelectorAll('*'), to = copy.querySelectorAll('*');
  for (let index = 0; index < from.length && index < to.length; index++) {
    const source = from[index], target = to[index];
    if (source.scrollLeft || source.scrollTop) { target.scrollLeft = source.scrollLeft; target.scrollTop = source.scrollTop; }
    if (source instanceof HTMLCanvasElement && target instanceof HTMLCanvasElement && source.width && source.height) {
      try { target.getContext('2d')?.drawImage(source, 0, 0); } catch { /* A tainted canvas stays blank. */ }
    }
  }
  return { layer, copy };
}

/**
 * Opens a bottom tab with the glide. The usual change stays for reduced motion and anywhere
 * the glide cannot run cleanly. Any touch while it plays ends it at once, so it never makes
 * anyone wait.
 */
export function glideTabSwitch(tab: HTMLElement, navigate: () => void, reduced: boolean) {
  running?.();
  const root = document.documentElement, bar = tab.closest<HTMLElement>('.mi-tabbar');
  const current = bar?.querySelector<HTMLElement>('[aria-current="page"]');
  const before = currentPage();
  const clips = typeof CSS !== 'undefined' && CSS.supports('overflow-x', 'clip');
  if (!clips || !bar || !current || current === tab || !before?.animate || reduced || document.hidden ||
      root.matches('[data-nf-motion="reduced"],[data-capture-hidden],[data-capture-native-hidden]') ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    navigate();
    return;
  }
  const centre = (element: HTMLElement) => { const box = element.getBoundingClientRect(); return box.left + box.width / 2; };
  // -1: the new tab arrives from the left; 1: from the right.
  const side = centre(tab) < centre(current) ? -1 : 1;
  const background = getComputedStyle(document.body).backgroundColor;

  const old = copyOf(before, background);
  committing = true;
  try { flushSync(navigate); } finally { committing = false; }
  const page = currentPage();
  if (!page || page === before) { old.layer.remove(); return; }
  // Entrance animations inside the page would fight the slide; it arrives settled.
  for (const animation of page.getAnimations({ subtree: true })) {
    if (animation instanceof CSSAnimation && animation.effect?.getTiming().iterations === 1) animation.finish();
  }
  const shell = page.parentElement!;
  const saved = { position: page.style.position, zIndex: page.style.zIndex, background: page.style.background, overflow: shell.style.overflowX };
  Object.assign(page.style, { position: 'relative', zIndex: '2', background });
  // In a right-to-left page, content pushed off the left edge widens the page; clip it instead.
  shell.style.overflowX = 'clip';
  root.dataset.nfTabGlide = '';

  const timing = { duration, easing: ease };
  const motion = [
    page.animate([{ transform: `translateX(${side * 100}%)` }, { transform: 'none' }], timing),
    old.copy.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${-side * 22}%)`, opacity: .35 }], { ...timing, fill: 'forwards' }),
  ];
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    if (running === end) running = undefined;
    motion.forEach(animation => animation.cancel());
    old.layer.remove();
    Object.assign(page.style, { position: saved.position, zIndex: saved.zIndex, background: saved.background });
    shell.style.overflowX = saved.overflow;
    delete root.dataset.nfTabGlide;
    replaced.disconnect();
    root.removeEventListener('pointerdown', end, true);
    document.removeEventListener('visibilitychange', covered);
    window.removeEventListener('pagehide', end);
    window.removeEventListener('wudayn:privacy-covered', end);
  };
  const covered = () => { if (document.hidden) end(); };
  // A page replaced mid-glide (a tab swapping its first screen) simply ends it.
  const replaced = new MutationObserver(() => { if (!page.isConnected) end(); });
  replaced.observe(shell, { childList: true });
  running = end;
  root.addEventListener('pointerdown', end, true);
  document.addEventListener('visibilitychange', covered);
  window.addEventListener('pagehide', end);
  window.addEventListener('wudayn:privacy-covered', end);
  void motion[0].finished.then(end, () => {});
}
