import { flushSync } from 'react-dom';
import './tabGlide.css';

/*
 * Tab glide: the header and the tab bar do not move at all; only what lies between them
 * does. The new tab's content slides in from the side its icon sits on, on its own sheet of
 * paper with a soft shadow on its leading edge, while the old content drifts a little the
 * other way and fades back. Tabs run right to left, so a tab further left arrives from the
 * left. The live new page is what moves; the old page is a still copy.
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
  // Read everything from the live page first, while its layout is still clean: reading after
  // the copy is in the document forces a full layout of both, once per element.
  const box = page.getBoundingClientRect();
  const sources = page.querySelectorAll('*'), keep: [number, number, number][] = [], drawings: [number, HTMLCanvasElement][] = [];
  for (let index = 0; index < sources.length; index++) {
    const source = sources[index];
    if (source.scrollLeft || source.scrollTop) keep.push([index, source.scrollLeft, source.scrollTop]);
    if (source instanceof HTMLCanvasElement && source.width && source.height) drawings.push([index, source]);
  }
  const shell = page.parentElement!;
  const layer = document.createElement('div');
  layer.className = shell.className;
  layer.classList.add('nf-tab-glide-layer');
  layer.setAttribute('aria-hidden', 'true');
  layer.inert = true;
  layer.style.zIndex = '1';
  const copy = page.cloneNode(true) as HTMLElement;
  // Matched element by element with the page, before media is taken out of the copy.
  const targets = keep.length || drawings.length ? copy.querySelectorAll('*') : null;
  copy.classList.add('nf-tab-glide-page');
  for (const element of [copy, ...copy.querySelectorAll<HTMLElement>('[id]')]) element.removeAttribute('id');
  for (const element of copy.querySelectorAll('video,audio,iframe')) element.remove();
  Object.assign(copy.style, { left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', background });
  layer.append(copy);
  shell.after(layer);
  // Horizontal rails and inner lists keep their scroll position; canvases keep their drawing.
  if (targets && targets.length === sources.length) {
    for (const [index, left, top] of keep) { targets[index].scrollLeft = left; targets[index].scrollTop = top; }
    for (const [index, source] of drawings) {
      const target = targets[index];
      if (target instanceof HTMLCanvasElement) try { target.getContext('2d')?.drawImage(source, 0, 0); } catch { /* A tainted canvas stays blank. */ }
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
  // The paper the screens sit on: the first opaque background from the page shell outwards.
  let background = 'rgb(255, 255, 255)';
  for (let element: Element | null = before.parentElement; element; element = element.parentElement) {
    const colour = getComputedStyle(element).backgroundColor;
    if (colour && colour !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(colour)) { background = colour; break; }
  }

  const old = copyOf(before, background);
  // Set before the new tab renders, so nothing in the header or tab bar transitions into it.
  root.dataset.nfTabGlide = '';
  committing = true;
  try { flushSync(navigate); } finally { committing = false; }
  const page = currentPage();
  if (!page || page === before) { old.layer.remove(); delete root.dataset.nfTabGlide; return; }
  // The page's own entrances (fades, rises) would fight the slide: it arrives settled.
  const mine = new Set<Animation>();
  // The document's list of running animations, not a walk of the whole page: its cost follows
  // how many animations run, not how big the tab is.
  const settleEntrances = () => {
    for (const animation of document.getAnimations()) {
      if (mine.has(animation)) continue;
      const target = (animation.effect as KeyframeEffect | null)?.target;
      if (!target || !page.contains(target)) continue;
      const timing = animation.effect?.getComputedTiming();
      if (timing && Number.isFinite(timing.endTime) && (timing.endTime as number) < 4000) animation.finish();
    }
  };
  settleEntrances();
  // Tabs that fill in a little later start their entrances later; keep them settled throughout.
  // A sweep forces a style pass, so it runs once more on the first frame and then only on a frame
  // after new content has appeared in the tab, not on every frame of the slide.
  let settling = 0, frame = 0, grew = false;
  const keepSettled = () => {
    if (running !== end) return;
    frame++;
    if (grew || frame === 1) { grew = false; settleEntrances(); }
    settling = requestAnimationFrame(keepSettled);
  };
  settling = requestAnimationFrame(keepSettled);
  const growth = new MutationObserver(() => { grew = true; });
  growth.observe(page, { childList: true, subtree: true });
  const shell = page.parentElement!;
  const saved = { position: page.style.position, zIndex: page.style.zIndex, overflow: shell.style.overflowX };
  Object.assign(page.style, { position: 'relative', zIndex: '3' });
  // In a right-to-left page, content pushed off the left edge widens the page; clip it instead.
  shell.style.overflowX = 'clip';

  const header = (element: HTMLElement) => element.querySelector<HTMLElement>(':scope > header');
  const body = (element: HTMLElement) => [...element.children].filter((child): child is HTMLElement =>
    child instanceof HTMLElement && child.tagName !== 'HEADER');
  const newHeader = header(page), oldHeader = header(old.copy);
  const top = Math.max(0, newHeader?.getBoundingClientRect().bottom ?? 0);
  const width = window.innerWidth;

  // The paper the new content arrives on: from under the header to the bottom of the screen.
  const sheet = document.createElement('div');
  sheet.className = 'nf-tab-glide-sheet';
  sheet.setAttribute('aria-hidden', 'true');
  sheet.dataset.from = side < 0 ? 'left' : 'right';
  Object.assign(sheet.style, { top: top + 'px', background });
  shell.after(sheet);
  // Behind the still header, plain paper: nothing of the old screen shows through it.
  const cap = document.createElement('div');
  cap.className = 'nf-tab-glide-cap';
  cap.setAttribute('aria-hidden', 'true');
  Object.assign(cap.style, { height: top + 'px', background });
  sheet.after(cap);

  const timing = { duration, easing: ease };
  const arrive = [{ transform: `translateX(${side * width}px)` }, { transform: 'none' }];
  const motion: Animation[] = [sheet.animate(arrive, timing)];
  const track = (animation: Animation) => { mine.add(animation); motion.push(animation); };
  for (const child of body(page)) track(child.animate(arrive, timing));
  for (const child of body(old.copy)) motion.push(child.animate(
    [{ transform: 'none', opacity: 1 }, { transform: `translateX(${-side * width * .3}px)`, opacity: .5 }],
    { ...timing, fill: 'forwards' }));
  // Content the tab adds while it slides joins the slide where it has got to.
  const added = new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) {
      if (!(node instanceof HTMLElement) || node.tagName === 'HEADER') continue;
      const joined = node.animate(arrive, timing);
      joined.currentTime = motion[0].currentTime;
      track(joined);
    }
  });
  added.observe(page, { childList: true });
  // The header stays exactly as it is: the old one is hidden at once under the new one.
  if (oldHeader) oldHeader.style.visibility = 'hidden';
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    if (running === end) running = undefined;
    cancelAnimationFrame(settling);
    motion.forEach(animation => animation.cancel());
    old.layer.remove();
    sheet.remove();
    cap.remove();
    Object.assign(page.style, { position: saved.position, zIndex: saved.zIndex });
    shell.style.overflowX = saved.overflow;
    delete root.dataset.nfTabGlide;
    replaced.disconnect();
    added.disconnect();
    growth.disconnect();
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
  void Promise.all(motion.map(animation => animation.finished)).then(end, () => {});
}
