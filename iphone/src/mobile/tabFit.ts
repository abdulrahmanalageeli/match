import { flushSync } from 'react-dom';
import './tabFit.css';

/* The emblem's two figures, cut along the same line as the two pieces of the screen. */
const figures = [['him', '/brand/wudayn-fit-him.webp'], ['her', '/brand/wudayn-fit-her.webp']] as const;
const properties = ['size', 'edge-x', 'edge-y', 'left-width', 'right-x', 'left-travel', 'right-travel']
  .map(name => '--nf-fit-' + name);
let decoded = false, preparing = false, committing = false, hurried = -1e4, latest = 0;
let running: { transition: ViewTransition; supersede: () => void } | undefined;
let clearFigures: (() => void) | undefined;

/** True while the fit is replacing the screen: the change must happen at once, with no exit or entrance of its own. */
export const tabFitCommitting = () => committing;

/** Decodes the figures ahead of the first tap, so the first fit is as smooth as the rest. */
export function prepareTabFit() {
  if (preparing || typeof Image === 'undefined') return;
  preparing = true;
  void Promise.all(figures.map(([, source]) => {
    const image = new Image();
    image.src = source;
    return image.decode();
  })).then(() => { decoded = true; }, () => { preparing = false; });
}

/**
 * Opens a bottom tab with the fit: the two pieces meet over the tab being opened, so a
 * tab on the left closes on the left, the middle one in the middle, and so on.
 * Falls back to the usual change when motion is reduced or the device cannot do it.
 *
 * The page is covered by two snapshots only while the pieces close. A tap in that time
 * ends the fit at once and is delivered where it landed, so the motion never makes anyone
 * wait. The snapshots are of a tab's own screen, and they are dropped the moment the app
 * is covered or leaves the foreground.
 */
export function fitTabSwitch(tab: HTMLElement, navigate: () => void, reduced: boolean) {
  const root = document.documentElement, bar = tab.closest<HTMLElement>('.mi-tabbar');
  if (running) {
    // Moving faster than the motion: drop it, and any screen it had not opened yet.
    running.supersede();
    navigate();
    return;
  }
  if (performance.now() - hurried < 500 || !decoded || !bar || reduced || !document.startViewTransition ||
      document.hidden || root.matches('[data-nf-motion="reduced"],[data-capture-hidden],[data-capture-native-hidden]') ||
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
  // The pieces start just off screen: his reaches barely past the seam, hers a fifth of the emblem.
  const values = [size, seam - size / 2, middle - size * 3.5, seam - size / 2 + 1, seam + size / 2 - 1,
    seam + size * .02 + 2, window.innerWidth - seam + size * .2 + 2];
  clearFigures?.();
  const fit = ++latest;
  properties.forEach((name, index) => root.style.setProperty(name, values[index] + 'px'));
  root.dataset.nfTabFit = '';

  const layer = document.createElement('div');
  layer.className = 'nf-tab-fit-figures';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = `left:${seam - size / 2}px;top:${middle - size / 2}px;width:${size}px;height:${size}px`;
  for (const [side, source] of figures) {
    const image = new Image();
    image.src = source; image.alt = ''; image.draggable = false; image.dataset.side = side;
    layer.append(image);
  }
  let superseded = false, skipped = false;
  const transition = document.startViewTransition(() => {
    if (superseded) return;
    committing = true;
    try { flushSync(navigate); } finally { committing = false; }
    document.body.append(layer);
  });
  const skip = () => { skipped = true; transition.skipTransition(); };
  running = { transition, supersede: () => { superseded = true; skip(); } };
  void transition.ready.catch(() => {}); // A second tap can skip this one before it starts.

  // While the two snapshots are on screen nothing under them can be hit, so a tap lands on
  // the page itself. End the fit and hand the tap to whatever is under the finger.
  const deliver = (x: number, y: number, tries: number) => {
    const hit = document.elementFromPoint(x, y);
    if (hit && hit !== root) hit.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y }));
    else if (tries > 0) requestAnimationFrame(() => deliver(x, y, tries - 1));
  };
  const forward = (event: MouseEvent) => {
    if (event.target !== root || !event.isTrusted) return;
    skip();
    hurried = performance.now(); // Someone in a hurry gets the usual change for the next taps.
    const { clientX, clientY } = event;
    requestAnimationFrame(() => deliver(clientX, clientY, 4));
  };
  const covered = () => { if (document.hidden) skip(); };
  root.addEventListener('click', forward, true);
  document.addEventListener('visibilitychange', covered);
  window.addEventListener('pagehide', skip);
  window.addEventListener('wudayn:privacy-covered', skip);

  let leaving = 0;
  const clear = () => {
    window.clearTimeout(leaving);
    layer.remove();
    if (clearFigures === clear) clearFigures = undefined;
    if (fit !== latest) return;
    delete root.dataset.nfTabFit;
    properties.forEach(name => root.style.removeProperty(name));
  };
  clearFigures = clear;
  const handBack = () => {
    root.removeEventListener('click', forward, true);
    document.removeEventListener('visibilitychange', covered);
    window.removeEventListener('pagehide', skip);
    window.removeEventListener('wudayn:privacy-covered', skip);
    running = undefined;
    if (skipped || superseded || document.hidden || !layer.isConnected) { clear(); return; }
    // The pieces are closed and the page is live again. The figures dissolve on their own.
    layer.dataset.leaving = '';
    leaving = window.setTimeout(clear, 220);
  };
  void transition.finished.then(handBack, handBack);
}
