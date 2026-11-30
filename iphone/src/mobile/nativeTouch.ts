import { Capacitor } from '@capacitor/core';

const pressable = 'button, a[href], summary, [role="button"], [role="tab"], [role="radio"], [role="checkbox"], [role="switch"], [role="option"], [data-wd-pressable]';
const selectable = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [data-wd-selectable], .mi-contact';
const movementTolerance = 10;

/** WKWebView draws the press. The browser still owns activation, scrolling, and multi-touch. */
export function initializeNativeTouch(nativeIOS = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios') {
  if (!nativeIOS) return () => {};
  const root = document.documentElement;
  const listeners = new AbortController();
  const capture = { capture: true, signal: listeners.signal };
  const passive = { ...capture, passive: true };
  let active: { control: Element; pointer: number; x: number; y: number } | undefined;
  let canceled: Element | undefined;
  root.setAttribute('data-wd-native-touch', '');
  // The interface never zooms like a page: no pinch or double-tap zoom in the app shell.
  const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  const viewportContent = viewport?.content;
  if (viewport && viewportContent && !/maximum-scale/.test(viewportContent)) viewport.content = `${viewportContent}, maximum-scale=1, user-scalable=no`;
  const blockPinch = (event: Event) => event.preventDefault();
  for (const type of ['gesturestart', 'gesturechange'] as const) document.addEventListener(type, blockPinch, { signal: listeners.signal, passive: false });

  function finish(cancel = false) {
    if (!active) return;
    active.control.removeAttribute('data-wd-pressed');
    if (cancel) canceled = active.control;
    active = undefined;
  }

  document.addEventListener('pointerdown', event => {
    const touch = event.pointerType === 'touch' || event.pointerType === 'pen';
    root.dataset.wdInput = touch ? 'touch' : 'pointer';
    if (!event.isPrimary) { finish(true); return; }
    finish();
    canceled = undefined;
    if (!touch || event.button !== 0 || !(event.target instanceof Element) || event.target.closest(selectable)) return;
    const control = event.target.closest(pressable);
    if (!control || control.matches(':disabled, [aria-disabled="true"]')) return;
    control.setAttribute('data-wd-pressed', '');
    active = { control, pointer: event.pointerId, x: event.clientX, y: event.clientY };
  }, passive);

  function checkTravel(event: PointerEvent) {
    if (active?.pointer === event.pointerId && Math.hypot(event.clientX - active.x, event.clientY - active.y) >= movementTolerance) finish(true);
  }
  document.addEventListener('pointermove', checkTravel, passive);
  document.addEventListener('pointerup', event => {
    checkTravel(event);
    if (active?.pointer === event.pointerId) {
      const moved = event.clientX !== active.x || event.clientY !== active.y;
      finish(moved && !active.control.contains(document.elementFromPoint(event.clientX, event.clientY)));
    }
  }, passive);
  document.addEventListener('pointercancel', event => {
    if (active?.pointer === event.pointerId) finish(true);
  }, passive);
  document.addEventListener('lostpointercapture', event => {
    if (active?.pointer === event.pointerId) finish(true);
  }, passive);
  document.addEventListener('scroll', event => {
    if (active && event.target instanceof Node && event.target.contains(active.control)) finish(true);
  }, passive);

  document.addEventListener('click', event => {
    // VoiceOver, the keyboard and programmatic restoration can activate without a pointer.
    if (event.detail === 0) {
      if (event.isTrusted && root.dataset.wdInput === 'touch') delete root.dataset.wdInput;
      return;
    }
    if (!canceled || !(event.target instanceof Node) || !canceled.contains(event.target)) return;
    canceled = undefined;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, capture);
  document.addEventListener('keydown', event => {
    if (event.metaKey || event.altKey || event.ctrlKey) return;
    root.dataset.wdInput = 'keyboard';
    canceled = undefined;
    finish();
  }, passive);
  document.addEventListener('contextmenu', event => {
    if (event.defaultPrevented || !(event.target instanceof Element) || event.target.closest(selectable)) return;
    if (event.target.closest(pressable + ', img')) event.preventDefault();
  }, capture);
  document.addEventListener('dragstart', event => {
    if (!(event.target instanceof Element) || event.target.closest(selectable + ', [draggable="true"]')) return;
    if (event.target.closest('img, a[href]')) event.preventDefault();
  }, capture);
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish(true); }, passive);
  window.addEventListener('blur', () => finish(true), passive);
  return () => {
    listeners.abort();
    finish();
    root.removeAttribute('data-wd-native-touch');
    if (viewport && viewportContent !== undefined) viewport.content = viewportContent;
    delete root.dataset.wdInput;
  };
}
