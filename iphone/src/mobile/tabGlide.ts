import { flushSync } from 'react-dom';
import './tabGlide.css';

/*
 * Tab glide: the header and the tab bar are never touched; only the new tab's content moves.
 * It slides in a short way from the side its icon sits on and comes up from faint, so the
 * switch reads as a push without anything laid over the screen. Tabs run right to left, so
 * a tab further left arrives from the left.
 *
 * Nothing is drawn on top of the app (no copy of the old screen, no paper sheet, no cover
 * behind the header). Those layers depended on how the engine stacks fixed elements against
 * the page, and in WebKit on iPhone they covered the header and tab bar and slid the whole
 * screen. Moving only the live content's own children has no such dependency.
 */
const duration = 320, ease = 'cubic-bezier(.32,.72,0,1)', travel = .22;
let committing = false;
let running: (() => void) | undefined;

/** True while the glide is replacing the screen: the change must happen at once, with no exit or entrance of its own. */
export const tabGlideCommitting = () => committing;

const pageSelector = ':scope > .screen-content, :scope > .flow-body, :scope > .cm-view';
const currentPage = () =>
  document.querySelector<HTMLElement>('.phone-app main')?.querySelector<HTMLElement>(pageSelector) ?? null;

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

  // Set before the new tab renders, so nothing in the header or tab bar transitions into it.
  root.dataset.nfTabGlide = '';
  committing = true;
  try { flushSync(navigate); } finally { committing = false; }
  const page = currentPage();
  if (!page || page === before) { delete root.dataset.nfTabGlide; return; }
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
  const saved = shell.style.overflowX;
  // In a right-to-left page, content pushed off the left edge widens the page; clip it instead.
  shell.style.overflowX = 'clip';

  // Everything in the page but its header moves; the header is left exactly as it is.
  const body = (element: HTMLElement) => [...element.children].filter((child): child is HTMLElement =>
    child instanceof HTMLElement && child.tagName !== 'HEADER');
  const arrive = [{ transform: `translateX(${side * window.innerWidth * travel}px)`, opacity: .2 }, { transform: 'none', opacity: 1 }];
  const timing = { duration, easing: ease };
  const motion: Animation[] = [];
  const track = (animation: Animation) => { mine.add(animation); motion.push(animation); };
  for (const child of body(page)) track(child.animate(arrive, timing));
  // Content the tab adds while it slides joins the slide where it has got to.
  const added = new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) {
      if (!(node instanceof HTMLElement) || node.tagName === 'HEADER') continue;
      const joined = node.animate(arrive, timing);
      if (motion[0]) joined.currentTime = motion[0].currentTime;
      track(joined);
    }
  });
  added.observe(page, { childList: true });
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    if (running === end) running = undefined;
    cancelAnimationFrame(settling);
    motion.forEach(animation => animation.cancel());
    shell.style.overflowX = saved;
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
  if (!motion.length) { end(); return; }
  void Promise.all(motion.map(animation => animation.finished)).then(end, () => {});
}
