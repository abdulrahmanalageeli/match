import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { X } from '../BrandIcons';
import { feedback } from '../feedback/haptics';
import { useCapturePrivacy } from '../privacy/CapturePrivacy';
import './photo-viewer.css';

export type ViewerPhoto = { id: string; src: string; alt: string; caption?: string };
type Size = { w: number; h: number };
type Zoom = { s: number; x: number; y: number };
type Mode = 'idle' | 'pending' | 'pan' | 'page' | 'dismiss' | 'pinch';

const GAP = 18, MAX_ZOOM = 4, DOUBLE_TAP_ZOOM = 2.5;
const digits = new Intl.NumberFormat('ar-SA');
const reducedMotion = () => document.documentElement.dataset.nfMotion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
// Past an edge the photo follows the finger at a fraction of the distance, the way iOS lists do.
const rubber = (v: number, limit: number) => Math.abs(v) <= limit ? v : Math.sign(v) * (limit + (Math.abs(v) - limit) * .28);

function fit(size: Size | undefined, stage: Size): Size {
  if (!size || !size.w || !size.h) return stage;
  const scale = Math.min(stage.w / size.w, stage.h / size.h);
  return { w: size.w * scale, h: size.h * scale };
}

/** Run one transform/opacity transition on an element and call back once, even if transitionend never fires. */
function animate(el: HTMLElement | null, styles: Partial<CSSStyleDeclaration>, ms: number, ease = 'var(--pv-ease)', done?: () => void) {
  if (!el) { done?.(); return; }
  const props = Object.keys(styles).map(k => k.replace(/[A-Z]/g, c => '-' + c.toLowerCase()));
  el.style.transition = ms ? props.map(p => `${p} ${ms}ms ${ease}`).join(',') : 'none';
  Object.assign(el.style, styles);
  let finished = false;
  const finish = () => { if (finished) return; finished = true; el.removeEventListener('transitionend', onEnd); el.style.transition = ''; done?.(); };
  const onEnd = (event: TransitionEvent) => { if (event.target === el) finish(); };
  if (!ms) { finish(); return; }
  el.addEventListener('transitionend', onEnd);
  window.setTimeout(finish, ms + 80);
}

/** The photo's colours as a soft field: a tiny drawing scaled up, so no blur filter is ever computed. */
function Ambient({ src }: { src: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    void img.decode().then(() => {
      const el = canvas.current, ctx = el?.getContext('2d');
      if (!live || !el || !ctx) return;
      ctx.clearRect(0, 0, el.width, el.height);
      ctx.drawImage(img, 0, 0, el.width, el.height);
      el.dataset.drawn = '';
    }).catch(() => {});
    return () => { live = false; };
  }, [src]);
  return <canvas ref={canvas} width={12} height={16}/>;
}

/**
 * Full-screen photo viewer: opens out of the photo that was tapped and returns into it, pinch and
 * double-tap to zoom, swipe between photos, drag down to close. Gestures write transforms straight
 * to the DOM so nothing re-renders while a finger moves. Long-press saving is suppressed.
 */
export function PhotoViewer({ photos, startId, origin, protect = false, title, onClose }: {
  photos: ViewerPhoto[]; startId: string; origin?: (id: string) => HTMLElement | null;
  protect?: boolean; title?: ReactNode; onClose: () => void;
}) {
  const startIndex = Math.max(0, photos.findIndex(p => p.id === startId));
  const [index, setIndex] = useState(startIndex);
  const [sizes, setSizes] = useState<Record<string, Size>>({});
  const [stage, setStage] = useState<Size>({ w: innerWidth, h: innerHeight });
  const [chrome, setChrome] = useState(true);
  const [ready, setReady] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null), stageEl = useRef<HTMLDivElement>(null), track = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null), current = useRef<HTMLDivElement>(null), closeButton = useRef<HTMLButtonElement>(null);
  const zoom = useRef<Zoom>({ s: 1, x: 0, y: 0 });
  const gesture = useRef<{ mode: Mode; x: number; y: number; t: number; zoom: Zoom; dist: number; mid: { x: number; y: number }; last: { x: number; y: number; t: number }[] }>({ mode: 'idle', x: 0, y: 0, t: 0, zoom: { s: 1, x: 0, y: 0 }, dist: 0, mid: { x: 0, y: 0 }, last: [] });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const lastTap = useRef<{ x: number; y: number; t: number } | null>(null);
  const tapTimer = useRef<number>(undefined);
  const closing = useRef(false), busy = useRef(false);
  const photo = photos[index];
  const rtl = true;
  useCapturePrivacy(protect ? 'profile' : null);

  // A photo that is no longer available (access changed, gallery reloaded, app hidden) closes the viewer at once.
  const viewing = useRef(photo?.id);
  const [hint] = useState(() => { try { return !localStorage.getItem('wudayn:photo-viewer-hint'); } catch { return false; } });
  useEffect(() => { try { localStorage.setItem('wudayn:photo-viewer-hint', '1'); } catch { /* storage is optional */ } }, []);

  const measure = useCallback(() => {
    const rect = stageEl.current?.getBoundingClientRect();
    if (rect && rect.width && rect.height) setStage(s => s.w === rect.width && s.h === rect.height ? s : { w: rect.width, h: rect.height });
  }, []);
  useLayoutEffect(() => { measure(); addEventListener('resize', measure); return () => removeEventListener('resize', measure); }, [measure]);

  const learn = useCallback((id: string, img: HTMLImageElement | null) => {
    if (!img?.naturalWidth) return;
    setSizes(s => s[id] ? s : { ...s, [id]: { w: img.naturalWidth, h: img.naturalHeight } });
  }, []);

  const applyZoom = useCallback((ms = 0) => {
    const { s, x, y } = zoom.current;
    const value = `translate3d(${x}px,${y}px,0) scale(${s})`;
    if (ms) animate(current.current, { transform: value }, ms);
    else if (current.current) { current.current.style.transition = 'none'; current.current.style.transform = value; }
  }, []);

  const bounds = useCallback((s: number) => {
    const f = fit(sizes[photo?.id ?? ''], stage);
    return { x: Math.max(0, (f.w * s - stage.w) / 2), y: Math.max(0, (f.h * s - stage.h) / 2) };
  }, [sizes, photo?.id, stage]);

  // Where the tapped thumbnail sits, expressed as a transform and clip of the fitted photo.
  const originPose = useCallback((id: string) => {
    const el = origin?.(id);
    if (!el || !stageEl.current) return null;
    const o = el.getBoundingClientRect(), st = stageEl.current.getBoundingClientRect();
    if (!o.width || o.bottom < 0 || o.top > innerHeight) return null;
    const f = fit(sizes[id], { w: st.width, h: st.height });
    const scale = Math.max(o.width / f.w, o.height / f.h);
    const dx = o.left + o.width / 2 - (st.left + st.width / 2), dy = o.top + o.height / 2 - (st.top + st.height / 2);
    const ix = Math.max(0, (f.w - o.width / scale) / 2), iy = Math.max(0, (f.h - o.height / scale) / 2);
    const radius = parseFloat(getComputedStyle(el).borderRadius) || 12;
    return { el, transform: `translate3d(${dx}px,${dy}px,0) scale(${scale})`, clip: `inset(${iy}px ${ix}px round ${radius / scale}px)` };
  }, [origin, sizes]);

  // Open: wait for the photo's size, then grow it out of its thumbnail.
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (!el.open) el.showModal();
    closeButton.current?.focus({ preventScroll: true });
    let live = true;
    const probe = new Image();
    probe.decoding = 'async';
    probe.src = photos[startIndex]?.src ?? '';
    // A photo already on screen is in memory: open on the next frame without waiting to decode.
    if (probe.complete && probe.naturalWidth) {
      setSizes(s => ({ ...s, [photos[startIndex].id]: { w: probe.naturalWidth, h: probe.naturalHeight } }));
      setReady(true);
      return () => { live = false; };
    }
    const wait = Promise.race([probe.decode().catch(() => {}), new Promise(r => setTimeout(r, 260))]);
    void wait.then(() => {
      if (!live) return;
      if (probe.naturalWidth) setSizes(s => ({ ...s, [photos[startIndex].id]: { w: probe.naturalWidth, h: probe.naturalHeight } }));
      setReady(true);
    });
    return () => { live = false; };
    // Only on mount: later photo changes are handled by paging.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    if (!ready) return;
    const img = current.current?.querySelector('img');
    const pose = !reducedMotion() && photo ? originPose(photo.id) : null;
    animate(backdrop.current, { opacity: '1' }, reducedMotion() ? 120 : 320, 'ease-out');
    if (pose && img && current.current) {
      pose.el.dataset.pvHidden = '';
      current.current.style.transition = 'none';
      current.current.style.transform = pose.transform;
      img.style.transition = 'none';
      img.style.clipPath = pose.clip;
      current.current.getBoundingClientRect();
      animate(current.current, { transform: 'translate3d(0,0,0) scale(1)' }, 420);
      animate(img, { clipPath: 'inset(0px 0px round 0px)' }, 420);
      window.setTimeout(() => { delete pose.el.dataset.pvHidden; }, 440);
    } else if (current.current) {
      current.current.style.opacity = '0';
      current.current.style.transform = 'scale(.94)';
      current.current.getBoundingClientRect();
      animate(current.current, { opacity: '1', transform: 'translate3d(0,0,0) scale(1)' }, reducedMotion() ? 120 : 300);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const finishClose = useCallback(() => {
    const el = dialog.current;
    if (el?.open) el.close();
    onClose();
  }, [onClose]);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    window.clearTimeout(tapTimer.current);
    setChrome(false);
    const img = current.current?.querySelector('img');
    const pose = !reducedMotion() && photo && zoom.current.s <= 1.02 ? originPose(photo.id) : null;
    animate(backdrop.current, { opacity: '0' }, reducedMotion() ? 120 : 300, 'ease-out');
    if (pose && img) {
      pose.el.dataset.pvHidden = '';
      animate(img, { clipPath: pose.clip }, 340);
      animate(current.current, { transform: pose.transform }, 340, 'var(--pv-ease)', () => { delete pose.el.dataset.pvHidden; finishClose(); });
    } else animate(current.current, { opacity: '0', transform: `${current.current?.style.transform || ''} scale(.92)` }, reducedMotion() ? 120 : 220, 'ease-in', finishClose);
  }, [photo, originPose, finishClose]);

  useLayoutEffect(() => {
    const at = photos.findIndex(p => p.id === viewing.current);
    if (at < 0) { closing.current = true; finishClose(); }
    else if (at !== index) setIndex(at);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photos]);

  // After a page change, the new current slide sits at zero with the track reset in the same frame.
  const shownIndex = useRef(index);
  useLayoutEffect(() => {
    viewing.current = photos[index]?.id;
    if (shownIndex.current === index) return;
    shownIndex.current = index;
    zoom.current = { s: 1, x: 0, y: 0 };
    if (track.current) { track.current.style.transition = 'none'; track.current.style.transform = 'translate3d(0,0,0)'; }
    applyZoom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const page = useCallback((offset: number) => {
    const next = index + offset;
    if (busy.current || !photos[next]) { animate(track.current, { transform: 'translate3d(0,0,0)' }, 320); return; }
    busy.current = true;
    const direction = rtl ? -1 : 1;
    feedback('selection');
    animate(track.current, { transform: `translate3d(${-offset * direction * (stage.w + GAP)}px,0,0)` }, reducedMotion() ? 0 : 320, 'var(--pv-ease)', () => {
      busy.current = false;
      setIndex(next);
    });
  }, [index, photos, stage.w, rtl]);

  const settle = useCallback((ms = 320) => {
    const z = zoom.current;
    if (z.s < 1) z.s = 1;
    if (z.s > MAX_ZOOM) z.s = MAX_ZOOM;
    const b = bounds(z.s);
    z.x = clamp(z.x, -b.x, b.x); z.y = clamp(z.y, -b.y, b.y);
    if (z.s === 1) { z.x = 0; z.y = 0; }
    applyZoom(ms);
  }, [bounds, applyZoom]);

  const toggleZoom = useCallback((px: number, py: number) => {
    const rect = stageEl.current!.getBoundingClientRect();
    const cx = px - (rect.left + rect.width / 2), cy = py - (rect.top + rect.height / 2);
    const z = zoom.current;
    if (z.s > 1.02) zoom.current = { s: 1, x: 0, y: 0 };
    else zoom.current = { s: DOUBLE_TAP_ZOOM, x: cx * (1 - DOUBLE_TAP_ZOOM), y: cy * (1 - DOUBLE_TAP_ZOOM) };
    settle(300);
    feedback('selection');
  }, [settle]);

  function velocity() {
    const list = gesture.current.last;
    if (list.length < 2) return { x: 0, y: 0 };
    const a = list[0], b = list[list.length - 1], dt = Math.max(1, b.t - a.t);
    return { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt };
  }

  function down(event: ReactPointerEvent<HTMLDivElement>) {
    if (closing.current || busy.current || !ready) return;
    stageEl.current?.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const g = gesture.current;
    if (pointers.current.size === 1) {
      Object.assign(g, { mode: 'pending', x: event.clientX, y: event.clientY, t: performance.now(), zoom: { ...zoom.current }, last: [{ x: event.clientX, y: event.clientY, t: performance.now() }] });
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      if (g.mode === 'page') animate(track.current, { transform: 'translate3d(0,0,0)' }, 200);
      if (g.mode === 'dismiss') { animate(backdrop.current, { opacity: '1' }, 200); setChrome(true); }
      Object.assign(g, { mode: 'pinch', dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, zoom: { ...zoom.current } });
      window.clearTimeout(tapTimer.current); lastTap.current = null;
    }
  }

  function move(event: ReactPointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId) || closing.current) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const g = gesture.current, rect = stageEl.current!.getBoundingClientRect();
    const now = performance.now();
    g.last.push({ x: event.clientX, y: event.clientY, t: now });
    while (g.last.length > 2 && now - g.last[0].t > 90) g.last.shift();
    if (g.mode === 'pinch' && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      let s = g.zoom.s * dist / g.dist;
      s = s < 1 ? 1 - (1 - s) * .45 : s > MAX_ZOOM ? MAX_ZOOM + (s - MAX_ZOOM) * .3 : s;
      const px = (g.mid.x - cx - g.zoom.x) / g.zoom.s, py = (g.mid.y - cy - g.zoom.y) / g.zoom.s;
      zoom.current = { s, x: mid.x - cx - px * s, y: mid.y - cy - py * s };
      applyZoom();
      return;
    }
    const dx = event.clientX - g.x, dy = event.clientY - g.y;
    if (g.mode === 'pending') {
      if (Math.hypot(dx, dy) < 8) return;
      window.clearTimeout(tapTimer.current);
      g.mode = zoom.current.s > 1.02 ? 'pan' : Math.abs(dx) > Math.abs(dy) ? 'page' : 'dismiss';
      if (g.mode === 'dismiss') setChrome(false);
    }
    if (g.mode === 'pan') {
      const b = bounds(zoom.current.s);
      zoom.current = { ...zoom.current, x: rubber(g.zoom.x + dx, b.x), y: rubber(g.zoom.y + dy, b.y) };
      applyZoom();
    } else if (g.mode === 'page') {
      const direction = rtl ? -1 : 1;
      const target = index + (dx * direction < 0 ? 1 : -1);
      const offset = photos[target] ? dx : dx * .3;
      if (track.current) { track.current.style.transition = 'none'; track.current.style.transform = `translate3d(${offset}px,0,0)`; }
    } else if (g.mode === 'dismiss') {
      const pull = Math.min(Math.abs(dy) / 1100, .28);
      zoom.current = { s: 1 - pull, x: dx * .55, y: dy };
      applyZoom();
      if (backdrop.current) { backdrop.current.style.transition = 'none'; backdrop.current.style.opacity = String(1 - Math.min(Math.abs(dy) / 320, .9)); }
    }
  }

  function up(event: ReactPointerEvent<HTMLDivElement>) {
    if (!pointers.current.delete(event.pointerId)) return;
    const g = gesture.current;
    if (g.mode === 'pinch') {
      if (pointers.current.size === 0) { g.mode = 'idle'; settle(); }
      else if (pointers.current.size === 1) {
        // Continue as a pan with the finger that stayed down.
        const [rest] = [...pointers.current.values()];
        const next: Mode = zoom.current.s > 1.02 ? 'pan' : 'idle';
        Object.assign(g, { mode: next, x: rest.x, y: rest.y, zoom: { ...zoom.current }, last: [] });
        if (next === 'idle') settle();
      }
      return;
    }
    if (pointers.current.size) return;
    const dx = event.clientX - g.x, dy = event.clientY - g.y, v = velocity();
    const mode = g.mode;
    g.mode = 'idle';
    if (event.type === 'pointercancel') {
      if (mode === 'page') animate(track.current, { transform: 'translate3d(0,0,0)' }, 280);
      if (mode === 'dismiss') { zoom.current = { s: 1, x: 0, y: 0 }; applyZoom(300); animate(backdrop.current, { opacity: '1' }, 300); setChrome(true); }
      if (mode === 'pan') settle();
      return;
    }
    if (mode === 'pending') {
      const now = performance.now(), prev = lastTap.current;
      if (prev && now - prev.t < 300 && Math.hypot(prev.x - event.clientX, prev.y - event.clientY) < 34) {
        lastTap.current = null; window.clearTimeout(tapTimer.current);
        toggleZoom(event.clientX, event.clientY);
      } else {
        lastTap.current = { x: event.clientX, y: event.clientY, t: now };
        window.clearTimeout(tapTimer.current);
        tapTimer.current = window.setTimeout(() => setChrome(c => !c), 300);
      }
    } else if (mode === 'pan') {
      // A short glide in the direction of the flick, then rest inside the photo.
      zoom.current = { ...zoom.current, x: zoom.current.x + v.x * 120, y: zoom.current.y + v.y * 120 };
      settle(420);
    } else if (mode === 'page') {
      const direction = rtl ? -1 : 1;
      const offset = dx * direction < 0 ? 1 : -1;
      if ((Math.abs(dx) > stage.w * .26 || Math.abs(v.x) > .45) && Math.sign(v.x || dx) === Math.sign(dx)) page(offset);
      else animate(track.current, { transform: 'translate3d(0,0,0)' }, 300);
    } else if (mode === 'dismiss') {
      if (Math.abs(dy) > 110 || Math.abs(v.y) > .55) close();
      else { zoom.current = { s: 1, x: 0, y: 0 }; applyZoom(320); animate(backdrop.current, { opacity: '1' }, 300); setChrome(true); }
    }
  }

  useEffect(() => () => window.clearTimeout(tapTimer.current), []);

  function key(event: ReactKeyboardEvent) {
    if (event.key === 'ArrowLeft') { event.preventDefault(); page(rtl ? 1 : -1); }
    else if (event.key === 'ArrowRight') { event.preventDefault(); page(rtl ? -1 : 1); }
  }

  const slides = [index - 1, index, index + 1].filter(i => photos[i]);
  const ambient = photo?.src;
  return <dialog ref={dialog} className="pv-viewer" aria-label="عرض الصور" data-chrome={chrome || undefined} data-ready={ready || undefined}
    data-profile-capture-guard={protect || undefined}
    onCancel={event => { event.preventDefault(); close(); }} onKeyDown={key} onContextMenu={event => event.preventDefault()}>
    <div ref={backdrop} className="pv-backdrop" aria-hidden="true">{ambient && <Ambient src={ambient}/>}</div>
    <div ref={stageEl} className="pv-stage" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div ref={track} className="pv-track">
        {slides.map(i => {
          const item = photos[i], f = fit(sizes[item.id], stage), offset = (i - index) * (rtl ? -1 : 1);
          return <div key={item.id} className="pv-slide" style={{ transform: `translate3d(${offset * (stage.w + GAP)}px,0,0)` }} aria-hidden={i !== index || undefined}>
            <div ref={i === index ? current : undefined} className="pv-zoom" style={i === index && !ready ? { opacity: 0 } : undefined}>
              <img src={item.src} alt={item.alt} draggable={false} style={{ width: f.w, height: f.h }}
                ref={img => { if (img?.complete) learn(item.id, img); }} onLoad={event => learn(item.id, event.currentTarget)}/>
            </div>
          </div>;
        })}
      </div>
    </div>
    <header className="pv-top">
      <span className="pv-title">{title}</span>
      {photos.length > 1 && <span className="pv-count" aria-live="polite">{digits.format(index + 1)} من {digits.format(photos.length)}</span>}
      <button ref={closeButton} type="button" className="pv-close" onClick={close} aria-label="إغلاق الصورة"><X size={20}/></button>
    </header>
    <div className={photo?.caption ? 'pv-caption-dock' : undefined}>
      {photo?.caption && <p className="pv-caption" dir="auto">{photo.caption}</p>}
      {photos.length > 1 && <nav className="pv-strip" aria-label="الصور">
        {photos.map((item, i) => <button key={item.id} type="button" aria-current={i === index || undefined} aria-label={item.caption ? `الصورة ${digits.format(i + 1)}، ${item.caption}` : `الصورة ${digits.format(i + 1)}`}
          onClick={() => { if (i !== index && !busy.current) { feedback('selection'); setIndex(i); } }}>
          <img src={item.src} alt="" draggable={false}/>
        </button>)}
      </nav>}
      {hint && ready && <p className="pv-hint" aria-hidden="true">اضغط مرتين للتكبير · اسحب للأسفل للإغلاق</p>}
    </div>
  </dialog>;
}
