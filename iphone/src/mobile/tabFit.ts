import { flushSync } from 'react-dom';
import './tabFit.css';

/* The emblem's two figures, cut along the same line as the two pieces of the screen. */
const emblemHalves = [['him', '/brand/wudayn-fit-him.webp'], ['her', '/brand/wudayn-fit-her.webp']] as const;
let decoded = false, preparing = false, committing = false;
let running: (() => void) | undefined;

/** True while the fit is replacing the screen: the change must happen at once, with no exit or entrance of its own. */
export const tabFitCommitting = () => committing;

/** Decodes the figures ahead of the first tap, so the first fit is as smooth as the rest. */
export function prepareTabFit() {
  if (preparing || typeof Image === 'undefined') return;
  preparing = true;
  void Promise.all(emblemHalves.map(([, source]) => {
    const image = new Image();
    image.src = source;
    return image.decode();
  })).then(() => { decoded = true; }, () => { preparing = false; });
}

const close = 440, ease = 'cubic-bezier(.45,0,.15,1)';
const pageSelector = ':scope > .screen-content, :scope > .flow-body, :scope > .cm-view';
const currentPage = () => {
  const main = document.querySelector<HTMLElement>('.phone-app main');
  return main?.querySelector<HTMLElement>(pageSelector) ?? null;
};

/* A still, inert copy of a page at its current place on screen, for the duration of the fit.
   It sits beside the page in an element with the page shell's classes, so every style that
   applies to the page applies to the copy too. */
function copyOf(page: HTMLElement, z: number, background: string) {
  const box = page.getBoundingClientRect();
  const shell = page.parentElement!;
  // A plain element with the shell's classes: a second <main> would answer the app's own
  // queries for the page while the fit plays.
  const layer = document.createElement('div');
  layer.className = shell.className;
  layer.classList.add('nf-tab-fit-layer');
  layer.setAttribute('aria-hidden', 'true');
  layer.inert = true;
  layer.style.zIndex = String(z);
  const copy = page.cloneNode(true) as HTMLElement;
  copy.classList.add('nf-tab-fit-page');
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
  return { layer, copy, box };
}

/* Cuts an element along the seam. Coordinates are the screen's, shifted into the element's box. */
function cut(element: HTMLElement, box: DOMRect, side: 'left' | 'right', seam: number, size: number, middle: number) {
  const x = seam - size / 2 - box.left, y = middle - size * 3.5 - box.top;
  const block = side === 'left' ? `${x + 1}px 100%` : `${Math.max(1, box.width - x - size + 1)}px 100%`;
  const blockAt = side === 'left' ? '0 0' : `${x + size - 1}px 0`;
  const values = {
    image: `linear-gradient(#000 0 0), var(--nf-fit-${side})`,
    size: `${block}, ${size}px ${size * 7}px`,
    position: `${blockAt}, ${x}px ${y}px`,
    repeat: 'no-repeat',
  };
  for (const [name, value] of Object.entries(values)) {
    element.style.setProperty('-webkit-mask-' + name, value);
    element.style.setProperty('mask-' + name, value);
  }
}
const uncut = (element: HTMLElement) => {
  for (const name of ['image', 'size', 'position', 'repeat']) {
    element.style.removeProperty('-webkit-mask-' + name);
    element.style.removeProperty('mask-' + name);
  }
};

/**
 * Opens a bottom tab with the fit: the new screen arrives as two halves that slide in from
 * both sides and lock along the emblem's seam over the tab being opened, so a tab on the
 * left meets on the left, the middle one in the middle, and so on.
 * The usual change stays for reduced motion and anywhere the fit cannot run cleanly.
 * Touching the screen while it plays ends it at once, so it never makes anyone wait.
 */
export function fitTabSwitch(tab: HTMLElement, navigate: () => void, reduced: boolean) {
  running?.();
  const root = document.documentElement, bar = tab.closest<HTMLElement>('.mi-tabbar');
  const before = currentPage();
  const masks = typeof CSS !== 'undefined' && (CSS.supports('mask-image', 'linear-gradient(#000 0 0)') ||
    CSS.supports('-webkit-mask-image', 'linear-gradient(#000 0 0)'));
  if (!decoded || !masks || !bar || !before?.animate || reduced || document.hidden ||
      root.matches('[data-nf-motion="reduced"],[data-capture-hidden],[data-capture-native-hidden]') ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    navigate();
    return;
  }
  const frame = bar.getBoundingClientRect(), target = tab.getBoundingClientRect();
  const centre = frame.left + frame.width / 2;
  const size = Math.round(Math.min(frame.width, 460) * .4);
  const seam = Math.round(centre + (target.left + target.width / 2 - centre) * .6);
  const middle = Math.round(window.innerHeight * .44);
  // The shaped edges are seven emblems tall; a taller window than that keeps the usual change.
  if (Math.max(middle, window.innerHeight - middle) > size * 3.5) { navigate(); return; }
  const background = getComputedStyle(document.body).backgroundColor;

  // The old screen stays behind, dimmed, while the two halves of the new one close over it.
  const old = copyOf(before, 1, background);
  committing = true;
  try { flushSync(navigate); } finally { committing = false; }
  // A screen still loading its code keeps the old one up for a moment; the fit waits for it.
  let page = currentPage();
  if (!page) { old.layer.remove(); return; }
  // Entrance animations would play twice, once in each half; the halves arrive settled.
  const settleEntrances = (page: HTMLElement) => {
    for (const animation of page.getAnimations({ subtree: true })) {
      if (animation instanceof CSSAnimation && animation.effect?.getTiming().iterations === 1) animation.finish();
    }
  };
  // A tab often fills in from its cache, or swaps its first screen, a frame or two after it
  // mounts. The old screen stays up while the new one is hidden, and the halves are cut once
  // it has stopped changing, so both halves always show the same, finished screen.
  root.dataset.nfTabFit = '';
  let changed = true, frames = 0, waiting = 0;
  const changes = new MutationObserver(() => { changed = true; });
  const watch = (next: HTMLElement) => {
    changes.disconnect();
    page = next;
    page.style.visibility = 'hidden';
    changes.observe(page, { subtree: true, childList: true, characterData: true, attributes: true });
    changed = true;
  };
  if (page !== before) watch(page);
  const abandon = () => {
    cancelAnimationFrame(waiting);
    changes.disconnect();
    if (page && page !== before) page.style.visibility = '';
    old.layer.remove();
    delete root.dataset.nfTabFit;
    if (running === abandon) running = undefined;
  };
  running = abandon;
  const quiet = () => {
    if (running !== abandon) return;
    const now = currentPage();
    if (document.hidden || !now) { abandon(); return; }
    if (now === before) {
      // Still the old screen: give a lazily loaded tab up to a third of a second, then let it be.
      if (++frames > 20) { abandon(); return; }
      waiting = requestAnimationFrame(quiet);
      return;
    }
    if (now !== page) { watch(now); frames = 0; }
    if ((changed || frames < 1) && frames < 9) { changed = false; frames++; waiting = requestAnimationFrame(quiet); return; }
    changes.disconnect();
    now.style.visibility = '';
    settleEntrances(now);
    play(now, old, { root, seam, size, middle, background });
  };
  waiting = requestAnimationFrame(quiet);
}

type Geometry = { root: HTMLElement; seam: number; size: number; middle: number; background: string };
function play(page: HTMLElement, old: ReturnType<typeof copyOf>, { root, seam, size, middle, background }: Geometry) {
  const box = page.getBoundingClientRect();
  const hers = copyOf(page, 3, background);
  const saved = { position: page.style.position, zIndex: page.style.zIndex, background: page.style.background };
  Object.assign(page.style, { position: 'relative', zIndex: '2', background });
  // In a right-to-left page, content pushed off the left edge widens the page; clip it instead.
  const shell = page.parentElement!, shellOverflow = shell.style.overflowX;
  shell.style.overflowX = 'clip';
  cut(page, box, 'left', seam, size, middle);
  cut(hers.copy, box, 'right', seam, size, middle);

  // His half reaches barely past the seam; hers bulges a tenth of the emblem to its left.
  const hisTravel = seam + size * .02 + 2, herTravel = window.innerWidth - seam + size * .1 + 2;
  const timing = { duration: close, easing: ease };
  // A clipped layer: a fixed element moving off screen would otherwise widen the page.
  const stage = document.createElement('div');
  stage.className = 'nf-tab-fit-layer';
  stage.setAttribute('aria-hidden', 'true');
  stage.inert = true;
  stage.style.zIndex = '40';
  const figures = document.createElement('div');
  figures.className = 'nf-tab-fit-figures';
  figures.style.cssText = `left:${seam - size / 2}px;top:${middle - size / 2}px;width:${size}px;height:${size}px`;
  stage.append(figures);
  const motion: Animation[] = [
    old.copy.animate([{ opacity: 1, transform: 'none' }, { opacity: .3, transform: 'scale(.985)' }], { ...timing, fill: 'forwards' }),
    page.animate([{ transform: `translateX(${-hisTravel}px)` }, { transform: 'none' }], timing),
    hers.copy.animate([{ transform: `translateX(${herTravel}px)` }, { transform: 'none' }], timing),
  ];
  for (const [side, source] of emblemHalves) {
    const image = new Image();
    image.src = source; image.alt = ''; image.draggable = false; image.dataset.side = side;
    figures.append(image);
    motion.push(image.animate([{ transform: `translateX(${side === 'him' ? -hisTravel : herTravel}px)` }, { transform: 'none' }], timing));
  }
  document.body.append(stage);

  let leaving: Animation | undefined, done = false, settled = false;
  const settle = () => {
    if (settled) return;
    settled = true;
    // The halves have locked: the copies go and the live page is whole again.
    old.layer.remove(); hers.layer.remove();
    uncut(page);
    Object.assign(page.style, saved);
    shell.style.overflowX = shellOverflow;
    delete root.dataset.nfTabFit;
  };
  const end = () => {
    if (done) return;
    done = true;
    if (running === end) running = undefined;
    motion.forEach(animation => animation.cancel());
    leaving?.cancel();
    stage.remove();
    settle();
    replaced.disconnect();
    root.removeEventListener('pointerdown', end, true);
    document.removeEventListener('visibilitychange', covered);
    window.removeEventListener('pagehide', end);
    window.removeEventListener('wudayn:privacy-covered', end);
  };
  const covered = () => { if (document.hidden) end(); };
  // A page replaced while the halves move would leave a copy of a screen that is gone.
  const replaced = new MutationObserver(() => { if (!page.isConnected) end(); });
  replaced.observe(shell, { childList: true });
  running = end;
  root.addEventListener('pointerdown', end, true);
  document.addEventListener('visibilitychange', covered);
  window.addEventListener('pagehide', end);
  window.addEventListener('wudayn:privacy-covered', end);
  void motion[1].finished.then(() => {
    if (done) return;
    settle();
    // The emblem stays whole for a breath, then dissolves over the live page.
    leaving = figures.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(1.06)' }],
      { duration: 200, delay: 60, easing: 'cubic-bezier(.3,0,.4,1)', fill: 'forwards' });
    void leaving.finished.then(end, () => {});
  }, () => {});
}
