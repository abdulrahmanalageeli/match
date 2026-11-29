import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { X } from '../BrandIcons';
import { SheetGrabber } from '../ui/SheetGrabber';

export function Sheet({
  title,
  onClose,
  children,
  className,
  dismissDisabled = false,
  swipeToDismiss = false,
  localBack = false,
  closeLabel = 'إغلاق',
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  dismissDisabled?: boolean;
  swipeToDismiss?: boolean;
  localBack?: boolean;
  closeLabel?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const exit = useRef<Animation | null>(null);
  const close = useRef(onClose);
  useLayoutEffect(() => { close.current = onClose; }, [onClose]);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => { exit.current?.cancel(); dialog.close(); };
  }, []);
  function dismiss() {
    const dialog = ref.current;
    if (dismissDisabled || exit.current) return;
    if (!dialog?.animate || document.hidden || document.documentElement.dataset.nfMotion === 'reduced' ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      close.current();
      return;
    }
    const current = getComputedStyle(dialog);
    const clipPath = current.clipPath;
    dialog.style.setProperty('--nf-sheet-exit-veil', getComputedStyle(dialog, '::backdrop').opacity);
    const animation = dialog.animate([
      { opacity: current.opacity, transform: current.transform, filter: current.filter, clipPath },
      { opacity: 0, transform: dialog.classList.contains('dr-filter-sheet') ? 'translateY(34px) scale(.995)' : 'translateY(16px) scale(.975)', filter: 'blur(2px)', clipPath },
    ], { duration: 210, easing: 'cubic-bezier(.4,0,.7,.2)', fill: 'forwards' });
    exit.current = animation;
    dialog.dataset.dismissing = '';
    animation.onfinish = () => {
      delete dialog.dataset.dismissing;
      exit.current = null;
      if (dialog.open && dialog.isConnected) close.current();
    };
  }
  return (
    <dialog
      ref={ref}
      dir="rtl"
      aria-label={title}
      className={className ? `cm-sheet ${className}` : "cm-sheet"}
      data-wd-scroll=""
      data-nf-back-scope={localBack || undefined}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        dismiss();
      }}
      onClose={event => {
        const dialog = event.currentTarget;
        if (dialog.open || !dialog.isConnected) return;
        // A second platform close request can finish the dialog during our exit.
        if (dismissDisabled) { dialog.showModal(); return; }
        if (exit.current) exit.current.onfinish = null;
        exit.current?.cancel();
        exit.current = null;
        close.current();
      }}
    >
      {swipeToDismiss && !dismissDisabled && <SheetGrabber onDismiss={() => { if (!exit.current) close.current(); }}/>}
      <header>
        <h2>{title}</h2>
        <button type="button" className="icon-btn" data-nf-back={localBack ? 'local' : undefined} onClick={dismiss} disabled={dismissDisabled} aria-label={closeLabel}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
