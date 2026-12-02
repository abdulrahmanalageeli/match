import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { X } from "../BrandIcons";
import { MotionPressButton } from '../motion/Reanimated';
import { getDevicePreferences } from '../settings/preferences';
import './message-focus.css';

type FocusLayout = { left: number; top: number; width: number; bubbleWidth: number; bubbleHeight: number; menuMaxHeight: number; lift: number };
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

/** Keep media and quoted-message controls inert. Only the permitted message body supports selection. */
function bubbleSnapshot(anchor: HTMLElement, selectableText?: string) {
  const clone = anchor.cloneNode(true) as HTMLElement;
  clone.removeAttribute('data-composed');
  clone.removeAttribute('data-message-focus-source');
  const images = anchor.querySelectorAll('img');
  clone.querySelectorAll('img').forEach((image, index) => {
    const original = images[index];
    const canvas = document.createElement('canvas');
    canvas.className = 'cm-message-focus-image';
    if (original?.complete && original.naturalWidth) {
      canvas.width = original.naturalWidth; canvas.height = original.naturalHeight;
      try { canvas.getContext('2d')?.drawImage(original, 0, 0); }
      catch { /* Keep a neutral snapshot; never open or refetch a private photo. */ }
    } else {
      const rect = original?.getBoundingClientRect();
      canvas.width = Math.max(1, rect?.width ?? 180); canvas.height = Math.max(1, rect?.height ?? 120);
    }
    image.replaceWith(canvas);
  });
  clone.querySelectorAll('audio,video,source,track,iframe,dialog').forEach(node => node.remove());
  for (const node of [clone, ...clone.querySelectorAll<HTMLElement>('*')]) {
    node.removeAttribute('id'); node.removeAttribute('autofocus');
    node.removeAttribute('aria-describedby'); node.removeAttribute('aria-labelledby');
    if (node.matches('button,a,input,select,textarea,[tabindex]')) node.setAttribute('tabindex', '-1');
  }
  const body = clone.querySelector<HTMLElement>(':scope > [data-wd-message-text="available"]');
  if (body && selectableText !== undefined) {
    body.textContent = selectableText;
    body.setAttribute('data-wd-selectable', '');
    for (const sibling of Array.from(clone.children)) {
      if (sibling instanceof HTMLElement && sibling !== body) sibling.inert = true;
    }
  } else {
    clone.inert = true;
    clone.setAttribute('aria-hidden', 'true');
  }
  clone.style.width = '100%'; clone.style.maxWidth = 'none'; clone.style.margin = '0';
  return clone;
}

export function MessageFocus({ anchor, label, self, selectableText, reactions, children, onClose }: {
  anchor: HTMLElement | null; label: string; self: boolean; selectableText?: string; reactions?: ReactNode; children: ReactNode; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null), preview = useRef<HTMLDivElement>(null);
  const menuContent = useRef<HTMLDivElement>(null), reactionBar = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number | undefined>(undefined), backdropPress = useRef(false);
  const close = useRef(onClose); close.current = onClose;
  const [closing, setClosing] = useState(false);
  const [layout, setLayout] = useState<FocusLayout | null>(null);

  useLayoutEffect(() => {
    const node = dialog.current, host = preview.current, menu = menuContent.current;
    if (!node || !host || !menu || !anchor?.isConnected) { close.current(); return; }
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const clone = bubbleSnapshot(anchor, selectableText);
    host.replaceChildren(clone);
    const bar = reactionBar.current;
    const place = () => {
      const viewport = window.visualViewport;
      const offsetLeft = viewport?.offsetLeft ?? 0, offsetTop = viewport?.offsetTop ?? 0;
      const viewportWidth = viewport?.width ?? window.innerWidth, viewportHeight = viewport?.height ?? window.innerHeight;
      const rect = anchor.getBoundingClientRect();
      const chat = anchor.closest('.cm-chat')?.getBoundingClientRect();
      const insets = getComputedStyle(node);
      const minX = Math.max(offsetLeft, chat?.left ?? offsetLeft) + parseFloat(insets.paddingLeft);
      const maxX = Math.min(offsetLeft + viewportWidth, chat?.right ?? offsetLeft + viewportWidth) - parseFloat(insets.paddingRight);
      const minY = offsetTop + parseFloat(insets.paddingTop);
      const maxY = offsetTop + viewportHeight - parseFloat(insets.paddingBottom);
      const width = Math.min(Math.max(0, maxX - minX), Math.max(bar?.offsetWidth ?? 0, menu.offsetWidth, rect.width));
      const left = clamp(self ? rect.right - width : rect.left, minX, maxX - width);
      // iOS keeps the held message in place and slides the whole group only as far as the screen requires.
      const gap = 8, barHeight = bar ? bar.offsetHeight + gap : 0;
      const available = Math.max(1, maxY - minY);
      const menuMaxHeight = Math.max(44, available - barHeight - gap - Math.min(rect.height, 68));
      const menuHeight = Math.min(menu.offsetHeight + 2, menuMaxHeight);
      const bubbleHeight = Math.min(rect.height, Math.max(1, available - barHeight - gap - menuHeight));
      const totalHeight = barHeight + bubbleHeight + gap + menuHeight;
      const top = clamp(rect.top - barHeight, minY, maxY - totalHeight);
      setLayout({ left, top, width, bubbleWidth: Math.min(width, rect.width), bubbleHeight, menuMaxHeight,
        lift: clamp(rect.top - (top + barHeight), -120, 120) });
    };
    node.showModal();
    place();
    anchor.setAttribute('data-message-focus-source', '');
    const resize = new ResizeObserver(place);
    resize.observe(menu);
    if (bar) resize.observe(bar);
    resize.observe(anchor);
    window.addEventListener('resize', place);
    window.visualViewport?.addEventListener('resize', place);
    window.visualViewport?.addEventListener('scroll', place);
    return () => {
      window.clearTimeout(closeTimer.current);
      resize.disconnect();
      window.removeEventListener('resize', place);
      window.visualViewport?.removeEventListener('resize', place);
      window.visualViewport?.removeEventListener('scroll', place);
      anchor.removeAttribute('data-message-focus-source');
      clone.remove();
      node.close();
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [anchor, self, selectableText]);

  function dismiss() {
    if (closing) return;
    if (getDevicePreferences().reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { close.current(); return; }
    setClosing(true);
    closeTimer.current = window.setTimeout(() => close.current(), 160);
  }

  return <dialog ref={dialog} className="cm-message-focus" dir="rtl" aria-label="خيارات الرسالة" data-closing={closing || undefined}
    onCancel={event => { event.preventDefault(); dismiss(); }}
    onPointerDown={event => { backdropPress.current = event.target === event.currentTarget; }}
    onPointerCancel={() => { backdropPress.current = false; }}
    onClick={event => { if (event.target === event.currentTarget && backdropPress.current) dismiss(); backdropPress.current = false; }}>
    <div className="cm-message-focus-stage" data-side={self ? 'right' : 'left'}
      data-ready={layout ? '' : undefined} style={{ left: layout?.left, top: layout?.top, width: layout?.width ?? 288,
        '--cm-focus-lift': `${layout?.lift ?? 0}px` } as CSSProperties}>
      {reactions && <div ref={reactionBar} className="cm-message-focus-reactions">{reactions}</div>}
      <div ref={preview} className="cm-message-focus-snapshot" data-wd-scroll="" role={selectableText === undefined ? 'img' : undefined}
        aria-label={selectableText === undefined ? label : undefined} style={{ width: layout?.bubbleWidth, maxHeight: layout?.bubbleHeight }}/>
      <div className="cm-message-focus-tools" style={{ maxHeight: layout?.menuMaxHeight }}>
        <div ref={menuContent} className="cm-message-focus-commands">
          {children}
          <MotionPressButton className="cm-message-focus-dismiss" onClick={dismiss}><span>إغلاق</span><X size={17} aria-hidden="true"/></MotionPressButton>
        </div>
      </div>
    </div>
  </dialog>;
}
