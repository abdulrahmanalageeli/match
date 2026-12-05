import { useLayoutEffect, useRef, type RefObject } from 'react';
import { placeDiscoveryPortrait } from '../session';

// Read the same authorized (possibly blurred) image the ordinary portrait
// would display. Never mount its pixels in the capture-visible DOM.
async function thumbnail(url: string, max: number, signal: AbortSignal, crop?: { aspect: number; focus: number }, overlay?: Overlay) {
  // Use the already-authorized blob URL (or bundled asset) directly. Fetching
  // it into a second Blob copied the bitmap payload before every decode.
  if (signal.aborted) throw Error('Portrait request cancelled');
  const img = new Image();
  img.decoding = 'async';
  img.crossOrigin = 'anonymous';
  const cancel = () => img.removeAttribute('src');
  signal.addEventListener('abort', cancel, { once: true });
  try {
    img.src = url;
    await img.decode();
    if (signal.aborted) throw Error('Portrait request cancelled');
    const { naturalWidth, naturalHeight } = img;
    // AVFoundation centers aspect-fill images. Crop still photos at the same
    // focal point as their HTML counterparts before handing them to UIKit.
    const width = crop ? Math.min(naturalWidth, naturalHeight * crop.aspect) : naturalWidth;
    const height = crop ? Math.min(naturalHeight, naturalWidth / crop.aspect) : naturalHeight;
    // Words painted onto the photo need the screen's full resolution even when the photo is smaller:
    // the photo may be enlarged, the letters must not be.
    const scale = Math.min(overlay ? max : Math.min(max, Math.max(width, height)), NATIVE_PORTRAIT_MAX) / Math.max(width, height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw Error('Portrait unavailable');
    context.imageSmoothingQuality = 'high';
    context.drawImage(img, (naturalWidth - width) / 2, (naturalHeight - height) * (crop?.focus ?? .5),
      width, height, 0, 0, canvas.width, canvas.height);
    overlay?.paint(context, canvas.width, canvas.height);
    const jpeg = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('Portrait unavailable')), 'image/jpeg', overlay ? .95 : .88);
    });
    if (signal.aborted) throw Error('Portrait request cancelled');
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string).split(',')[1]);
      reader.onerror = () => reject(Error('Portrait unavailable'));
      reader.readAsDataURL(jpeg);
    });
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}

// Encode at the size UIKit actually draws (CSS size x screen scale), so a
// Pro Max card is not upscaled from a 640px bitmap. Capped to bound bridge
// payloads and memory.
// A photo carrying painted words is drawn at the exact screen size (up to 3x), so the letters stay sharp.
// MarriageBridgeController's DiscoveryFrameDecode drops any frame wider or taller than 1024px,
// leaving an empty card. Every bitmap handed to the native layer stays within it.
export const NATIVE_PORTRAIT_MAX = 1024;
function portraitPixels(width: number, height: number, compact: boolean, words = false) {
  const scale = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  const needed = Math.ceil(Math.max(width, height) * scale);
  if (words) return Math.min(NATIVE_PORTRAIT_MAX, Math.max(640, needed));
  return compact ? Math.min(240, Math.max(192, needed)) : Math.min(NATIVE_PORTRAIT_MAX, Math.max(640, needed));
}

// Scrolling a card out and back used to decode, redraw and JPEG-encode the
// same portrait again. Keep the most recent encodings in memory only; they are
// never attached to the DOM, and are dropped whenever capture protection hides
// portraits.
const encoded = new Map<string, Promise<string>>();
const encodedLimit = 20;
function cachedThumbnail(url: string, max: number, signal: AbortSignal, crop?: { aspect: number; focus: number }, overlay?: Overlay) {
  const key = [url, max, crop ? crop.aspect.toFixed(3) : '-', crop ? crop.focus.toFixed(3) : '-', overlay?.key ?? '-'].join('|');
  const hit = encoded.get(key);
  if (hit) {
    encoded.delete(key);
    encoded.set(key, hit);
    return hit;
  }
  // Encode independently of this card's request so a quick flick past a
  // portrait does not discard work another mount can reuse.
  const work = thumbnail(url, max, new AbortController().signal, crop, overlay);
  encoded.set(key, work);
  work.catch(() => { if (encoded.get(key) === work) encoded.delete(key); });
  while (encoded.size > encodedLimit) encoded.delete(encoded.keys().next().value as string);
  return work.then(result => {
    if (signal.aborted) throw Error('Portrait request cancelled');
    return result;
  });
}
if (typeof window !== 'undefined') window.addEventListener('wudayn:privacy-covered', () => encoded.clear());

// Keep at most a short strip on either side of the viewport warm during a flick.
const preloadDistance = 240;
const covers = '.mi-tabbar, .wd-tier-change, [role="alertdialog"], .mp-navigation, .mp-sections';
// Native portraits sit above the page and cannot slide with the tab glide, so they wait for it.
function visibleCoverRects() {
  const root = document.documentElement;
  const scope = root.dataset.captureScope;
  if ((scope !== 'discovery' && scope !== 'member-profile') || document.hidden ||
      root.matches('[data-portrait-pending],[data-capture-pending],[data-capture-hidden],[data-capture-native-hidden],[data-nf-tab-glide]') ||
      document.querySelector('dialog[open],[aria-modal="true"]:not([hidden])') ||
      (window.visualViewport?.scale ?? 1) !== 1) return null;
  const rects: DOMRect[] = [];
  let footer: DOMRect | undefined;
  for (const cover of document.querySelectorAll(covers)) {
    const rect = cover.getBoundingClientRect();
    rects.push(rect);
    if (cover.matches('.mi-tabbar')) footer = rect;
  }
  return { scope, rects, footer };
}

type CoverGeometry = ReturnType<typeof visibleCoverRects>;
function placement(node: HTMLElement, compact: boolean, covers: CoverGeometry) {
  if (!covers) return;
  const rect = node.getBoundingClientRect();
  if (!rect.width || !rect.height || rect.bottom <= -preloadDistance || rect.top >= innerHeight + preloadDistance ||
      rect.right <= 0 || rect.left >= innerWidth) return;
  const cutouts: number[][] = [];
  function exclude(r: DOMRect) {
    if (r.width && r.height && r.left < rect.right && r.right > rect.left && r.top < rect.bottom && r.bottom > rect.top)
      cutouts.push([r.x, r.y, r.width, r.height]);
  }
  // UIKit clips the entire portrait plane at the dock during scrolling.
  // Only occluders that move relative to a portrait need a per-image mask.
  covers.rects.forEach(rect => { if (rect !== covers.footer) exclude(rect); });
  node.closest('.dr-row-avatar')?.querySelectorAll('.wd-member-badge,.dr-online-dot')
    .forEach(cover => exclude(cover.getBoundingClientRect()));
  node.closest('.df-feed[data-spotlight] .df-recommendation:not(.dr-compact)')?.querySelectorAll('.df-member-heading .wd-member-badge,.df-portrait-fit')
    .forEach(cover => exclude(cover.getBoundingClientRect()));
  const photoNumber = node.parentElement?.querySelector('.pg-photo-number');
  if (photoNumber) exclude(photoNumber.getBoundingClientRect());
  const centerX = Math.max(0, (Math.max(0, rect.left) + Math.min(innerWidth, rect.right)) / 2);
  const centerY = Math.max(0, (Math.max(0, rect.top) + Math.min(innerHeight, rect.bottom)) / 2);
  const profile = covers.scope === 'member-profile';
  const card = node.closest(profile ? '.mp-profile' : '.df-recommendation,.dr-person-row');
  if (!card) return;
  if (rect.bottom > 0 && rect.top < innerHeight) {
    const underChrome = covers.rects.some(r => centerX >= r.left && centerX < r.right && centerY >= r.top && centerY < r.bottom);
    if (!underChrome && !card.contains(document.elementFromPoint(centerX, centerY))) return;
  }
  const radius = profile ? parseFloat(getComputedStyle(node).borderTopLeftRadius) || 0 : compact ? rect.width / 2 : parseFloat(getComputedStyle(node).borderTopLeftRadius) || 12;
  return { scrollOrigin: [window.scrollX, window.scrollY], box: [rect.x, rect.y, rect.width, rect.height], radius,
    footerHeight: covers.footer?.height ?? 0, cutouts };
}

// Share observers across visible cards. A settled feed has no animation loop.
type Update = (covers: CoverGeometry) => void;
const visible = new Map<HTMLElement, Update>();
const motions = new Set<Animation>();
let frame = 0;
let stopWatching: (() => void) | undefined;
function tick() {
  frame = 0;
  const coverRects = visibleCoverRects();
  visible.forEach(update => update(coverRects));
  for (const animation of motions) {
    if (animation.playState !== 'running' && !animation.pending) motions.delete(animation);
  }
  if (motions.size) schedule();
}
function schedule() { if (visible.size && !frame) frame = requestAnimationFrame(tick); }
function watch(node: HTMLElement, update: Update) {
  visible.set(node, update);
  if (!stopWatching) {
    // Follow actual transitions of portrait ancestors and occluding bars.
    // Decorative animations elsewhere in the feed never arm a frame loop.
    const moving = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element) || !(target.matches(covers) || [...visible.keys()].some(anchor => target.contains(anchor)))) return;
      for (const animation of target.getAnimations()) {
        if (animation.effect?.getTiming().iterations !== Infinity) motions.add(animation);
      }
      schedule();
    };
    const layout = new ResizeObserver(schedule);
    layout.observe(document.body);
    const changes = new MutationObserver(schedule);
    changes.observe(document.documentElement, {subtree: true, childList: true, attributes: true,
      attributeFilter: ['class','open','hidden','style','data-capture-scope','data-capture-hidden','data-capture-native-hidden','data-capture-pending','data-portrait-pending','data-nf-tab-glide']});
    document.addEventListener('scroll', schedule, true);
    document.addEventListener('transitionrun', moving);
    document.addEventListener('animationstart', moving);
    document.addEventListener('transitionend', moving);
    document.addEventListener('animationend', moving);
    window.visualViewport?.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('scroll', schedule);
    stopWatching = () => {
      layout.disconnect(); changes.disconnect();
      motions.clear();
      cancelAnimationFrame(frame);
      frame = 0;
      document.removeEventListener('scroll', schedule, true);
      document.removeEventListener('transitionrun', moving);
      document.removeEventListener('animationstart', moving);
      document.removeEventListener('transitionend', moving);
      document.removeEventListener('animationend', moving);
      window.visualViewport?.removeEventListener('resize', schedule);
      window.visualViewport?.removeEventListener('scroll', schedule);
    };
  }
  schedule();
}
function unwatch(node: HTMLElement) {
  visible.delete(node);
  if (!visible.size) { stopWatching?.(); stopWatching = undefined; }
}

// The visible label uses the same protected native surface as a portrait.
// Only the redaction and the label's layout occupy the capturable WebView.
/** Eased opacity steps for the cinematic shade; the page uses the same curve. */
const cinematic = [0, .19, .34, .47, .565, .65, .73, .802, .861, .91, .95, .98, 1];

type Overlay = { key: string; paint: (ctx: CanvasRenderingContext2D, width: number, height: number) => void };

/**
 * UIKit draws the protected photo above the page, so words laid over it in HTML are hidden on
 * iPhone. For the recommendation spotlight, the name and facts set on the photograph are painted
 * into the protected bitmap itself, at the positions, fonts and colours the page gives them.
 * The membership seal and score mark stay in HTML and are cut out of the photo instead.
 */
/** The first layer of a computed text-shadow, e.g. "rgba(0, 0, 0, 0.35) 0px 1px 12px". */
export function parseShadow(value: string) {
  if (!value || value === 'none') return;
  const first = value.split(/,(?![^(]*\))/)[0];
  const color = first.match(/(rgba?|hsla?)\([^)]*\)|#[0-9a-f]{3,8}/i)?.[0];
  const [x = 0, y = 0, blur = 0] = (first.replace(color ?? '', '').match(/-?[\d.]+px/g) ?? []).map(parseFloat);
  return color ? { color, x, y, blur } : undefined;
}

async function spotlightOverlay(node: HTMLElement): Promise<Overlay | undefined> {
  const card = node.closest<HTMLElement>('.df-feed[data-spotlight] .df-recommendation:not(.dr-compact)');
  const identity = card?.querySelector<HTMLElement>('.df-portrait-identity');
  if (!card || !identity) return;
  const box = node.getBoundingClientRect();
  if (!box.width || !box.height) return;
  type Run = { text: string; font: string; color: string; shadow: string; x: number; y: number };
  const runs: Run[] = [];
  const inside = (rect: DOMRect) => rect.left >= box.left - 1 && rect.right <= box.right + 1 && rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1;
  // Word by word, so wrapped lines and Arabic mixed with digits land exactly where the page sets them.
  for (const scope of [identity, card.querySelector<HTMLElement>('.df-luna-reason-line')]) {
    if (!scope) continue;
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    for (let text = walker.nextNode() as Text | null; text; text = walker.nextNode() as Text | null) {
      const parent = text.parentElement;
      if (!parent || parent.closest('.wd-member-badge,.df-portrait-fit')) continue;
      const style = getComputedStyle(parent);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      const font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(' ');
      for (const word of text.data.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(text, word.index!);
        range.setEnd(text, word.index! + word[0].length);
        const rects = [...range.getClientRects()].filter(rect => rect.width && rect.height);
        if (!rects.length) continue;
        const right = Math.max(...rects.map(r => r.right)), rect = rects[0];
        const whole = new DOMRect(Math.min(...rects.map(r => r.left)), rect.top, right - Math.min(...rects.map(r => r.left)), rect.height);
        if (!inside(whole)) continue;
        runs.push({ text: word[0], font, color: style.color, shadow: style.textShadow, x: right - box.left, y: rect.top + rect.height / 2 - box.top });
      }
    }
  }
  // Separators between facts are drawn by CSS and have no text node of their own.
  identity.querySelectorAll<HTMLElement>('.df-identity-meta > span + span').forEach(span => {
    const style = getComputedStyle(span, '::before');
    const content = style.content.replace(/^["']|["']$/g, '');
    if (!content || content === 'none') return;
    // In RTL the separator opens the span on its right, after its inline-start margin.
    const rect = span.getBoundingClientRect();
    const margin = parseFloat(style.marginInlineStart) || 0;
    runs.push({ text: content, font: [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(' '), color: style.color,
      shadow: 'none', x: rect.right - margin - box.left, y: rect.top + rect.height / 2 - box.top });
  });
  if (!runs.length) return;
  await Promise.all([...new Set(runs.map(run => run.font))].map(font => document.fonts.load(font).catch(() => undefined)));
  return {
    key: JSON.stringify([Math.round(box.width), Math.round(box.height), runs.map(run => [run.text, run.font, run.color, Math.round(run.x), Math.round(run.y)])]),
    paint(ctx, width, height) {
      const sx = width / box.width, sy = height / box.height;
      // The fade ends in the card's own wine, so the photo runs on into the panel that holds the button.
      // Cinematic shade: a neutral dark that eases in from 30% down the photo (the same curve as the
      // page), turning to the card's wine only at the very bottom, where the button continues it.
      const top = Math.round(.3 * height), band = height - top;
      const shade = ctx.createLinearGradient(0, top, 0, height);
      cinematic.forEach((alpha, index) => shade.addColorStop(index / (cinematic.length - 1), `rgba(16,6,10,${(alpha * .78).toFixed(3)})`));
      ctx.fillStyle = shade;
      ctx.fillRect(0, top, width, band + 1);
      const wine = ctx.createLinearGradient(0, top, 0, height);
      wine.addColorStop(.82, 'rgba(42,12,24,0)');
      wine.addColorStop(1, 'rgb(42,12,24)');
      ctx.fillStyle = wine;
      ctx.fillRect(0, top, width, band + 1);
      ctx.save();
      ctx.scale(sx, sy);
      ctx.textBaseline = 'middle';
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      for (const run of runs) {
        ctx.font = run.font;
        ctx.fillStyle = run.color;
        // The page's own text-shadow, at the bitmap's scale (canvas shadows ignore the transform).
        const shadow = parseShadow(run.shadow);
        ctx.shadowColor = shadow ? shadow.color : 'transparent';
        ctx.shadowBlur = shadow ? shadow.blur * sx : 0;
        ctx.shadowOffsetX = shadow ? shadow.x * sx : 0;
        ctx.shadowOffsetY = shadow ? shadow.y * sy : 0;
        ctx.fillText(run.text, run.x, run.y);
      }
      ctx.restore();
    }
  };
}

async function nameImage(node: HTMLElement, text: string, width: number, height: number) {
  const style = getComputedStyle(node);
  const font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(' ');
  await document.fonts.load(font, text);
  const canvas = document.createElement('canvas');
  const scale = Math.min(2, 640 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Name unavailable');
  ctx.scale(scale, scale);
  ctx.fillStyle = style.getPropertyValue('--paper').trim() || '#fdfdfd';
  ctx.fillRect(0, 0, width, height);
  ctx.font = font;
  ctx.fillStyle = style.color;
  ctx.direction = style.direction === 'rtl' ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, height / 2, width);
  return canvas.toDataURL('image/jpeg', .94).split(',')[1];
}

function useProtectedItem(anchor: RefObject<HTMLSpanElement | null>, src: string | undefined,
  text: string | undefined, compact: boolean, illustrated: boolean) {
  useLayoutEffect(() => {
    const node = anchor.current;
    if (!node || (!src && !text)) return;
    const id = crypto.randomUUID();
    delete node.dataset.portraitState;
    let request: AbortController | undefined;
    let placed = false, busy = false, disposed = false, failed = false, last = '';
    let activation = 0;
    let bitmap: string | undefined;
    const remove = () => {
      request?.abort();
      request = undefined;
      bitmap = undefined;
      if (placed || busy) void placeDiscoveryPortrait({ id });
      placed = false;
      delete node.dataset.portraitState;
      last = '';
      failed = false;
    };
    const update: Update = (coverRects) => {
      const geometry = placement(node, compact, coverRects);
      if (!geometry) { if (request || placed) remove(); return; }
      if (busy || failed) return;
      // The native views scroll with the outer UIScrollView. Only content-space
      // movement and changes to the mask relative to the portrait need a call.
      const [x, y, width, height] = geometry.box;
      const signature = JSON.stringify([x + window.scrollX, y + window.scrollY, width, height, geometry.footerHeight,
        geometry.cutouts.map(([left, top, w, h]) => [left - x, top - y, w, h])]);
      if (placed && signature === last) return;
      const current = request ??= new AbortController();
      busy = true;
      void (async () => {
        if (!placed && !bitmap) {
          const position = getComputedStyle(node).objectPosition.split(' ')[1];
          const focus = position?.endsWith('%') ? parseFloat(position) / 100 : .5;
          const crop = illustrated ? undefined : { aspect: width / height, focus };
          const image = text ? await nameImage(node, text, width, height)
            : src && await (async () => {
              const overlay = compact ? undefined : await spotlightOverlay(node);
              return cachedThumbnail(src, portraitPixels(width, height, compact, Boolean(overlay)), current.signal, crop, overlay);
            })();
          if (disposed || current.signal.aborted) return;
          bitmap = image;
          // Measure again on the next shared frame after asynchronous encoding.
          return;
        }
        if (disposed || current.signal.aborted) return;
        const attemptedAt = activation;
        const result = await placeDiscoveryPortrait({ id, ...geometry, image: placed ? undefined : bitmap });
        if (disposed || current.signal.aborted) return;
        placed = result.placed;
        last = signature;
        node.dataset.portraitState = placed ? 'ready' : 'unavailable';
        if (placed) bitmap = undefined;
        else failed = activation === attemptedAt;
      })().catch(() => {
        if (!current.signal.aborted) {
          failed = true;
          node.dataset.portraitState = 'unavailable';
        }
      })
        .finally(() => { busy = false; if (!disposed) schedule(); });
    };
    const resume = () => {
      // UIKit may reject placement while locked or recording, even with a
      // visible document. Its foreground signal permits a fresh placement.
      activation++;
      if (failed) {
        failed = false;
        delete node.dataset.portraitState;
      }
      schedule();
    };
    const visibility = () => { if (document.hidden) remove(); else resume(); };
    const observer = new IntersectionObserver(entries => {
      if (disposed) return;
      if (entries[entries.length - 1].isIntersecting) {
        watch(node, update);
      } else {
        unwatch(node);
        remove();
      }
    }, { rootMargin: preloadDistance + 'px 0px' });
    observer.observe(node);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('wudayn:privacy-covered', remove);
    window.addEventListener('wudayn:privacy-visible', resume);
    return () => {
      disposed = true;
      observer.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('wudayn:privacy-covered', remove);
      window.removeEventListener('wudayn:privacy-visible', resume);
      unwatch(node);
      remove();
    };
  }, [anchor, src, text, compact, illustrated]);
}

export function ProtectedProfileName({ name }: { name: string }) {
  const anchor = useRef<HTMLSpanElement>(null);
  useProtectedItem(anchor, undefined, name, false, false);
  return <span ref={anchor} className="wd-private-name" role="img" aria-label={name}><span aria-hidden="true">{name}</span></span>;
}

export function DiscoveryPhoto({ src, name, compact = false, illustrated = false, observe }: { src?: string; name: string; compact?: boolean; illustrated?: boolean; observe?: (node: HTMLElement | null) => void }) {
  const anchor = useRef<HTMLSpanElement>(null);
  useProtectedItem(anchor, src, undefined, compact, illustrated);
  return <span data-access-checked-portrait="" ref={node => { anchor.current = node; observe?.(node); }} className={'wd-private-portrait' + (compact ? ' wd-private-portrait--small' : '')}
    role="img" aria-label={`الصورة الشخصية لـ ${name}`}/>;
}
