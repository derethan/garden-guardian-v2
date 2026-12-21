import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../lib/cn';
import { isInteractiveScrollTarget, shouldDismissSheet } from '../../lib/sheetSwipe';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  variant?: 'sheet' | 'center';
  className?: string;
}

const MOBILE_SHEET_MEDIA = '(max-width: 639px)';

export function ModalDialog({
  open,
  onClose,
  title,
  subtitle,
  children,
  variant = 'sheet',
  className,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const pressedOutsideRef = useRef(false);
  const dismissTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    if (open && !dialog.open) {
      dialog.style.transform = '';
      dialog.style.transition = '';
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.style.transform = '';
      dialog.style.transition = '';
      dialog.close();
    }
  }, [open]);

  // Mobile swipe-down-to-close for bottom sheets (works in Android/iOS browser & installed PWA)
  useEffect(() => {
    if (variant !== 'sheet') return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    let active = false;
    let lockedAxis: 'y' | 'x' | null = null;
    let startedInHeader = false;
    let startX = 0;
    let startY = 0;
    let lastY = 0;
    let lastTime = 0;
    let velocityY = 0;
    let currentDeltaY = 0;

    const isMobileSheetViewport = () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia(MOBILE_SHEET_MEDIA).matches;

    const resetInlineStyles = () => {
      dialog.style.transform = '';
      dialog.style.transition = '';
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (!dialog.open || !isMobileSheetViewport() || e.touches.length !== 1) return;
      const touch = e.touches[0]!;
      const target = e.target as Node | null;
      startedInHeader = Boolean(headerRef.current && target && headerRef.current.contains(target));

      if (!startedInHeader) {
        if (isInteractiveScrollTarget(e.target)) return;
        const body = bodyRef.current;
        if (body && body.scrollTop > 0) return;
      }

      active = true;
      lockedAxis = null;
      startX = touch.clientX;
      startY = touch.clientY;
      lastY = touch.clientY;
      lastTime = performance.now();
      velocityY = 0;
      currentDeltaY = 0;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!active || e.touches.length !== 1) return;
      const touch = e.touches[0]!;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      if (lockedAxis === null) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        // Require predominantly downward movement to engage sheet drag
        if (dy > 0 && dy > Math.abs(dx)) {
          const body = bodyRef.current;
          if (!startedInHeader && body && body.scrollTop > 0) {
            active = false;
            return;
          }
          lockedAxis = 'y';
          dialog.style.transition = 'none';
        } else {
          lockedAxis = 'x';
          active = false;
          return;
        }
      }

      if (lockedAxis === 'y') {
        // Prevent iOS Safari / Android Chrome pull-to-refresh while dragging the sheet
        if (e.cancelable) e.preventDefault();

        const now = performance.now();
        const dt = now - lastTime;
        if (dt > 0) {
          velocityY = (touch.clientY - lastY) / dt;
        }
        lastY = touch.clientY;
        lastTime = now;

        currentDeltaY = Math.max(0, dy);
        dialog.style.transform = `translate3d(0, ${currentDeltaY}px, 0)`;
      }
    };

    const finishDrag = () => {
      if (!active) return;
      active = false;

      if (lockedAxis !== 'y') {
        resetInlineStyles();
        return;
      }

      const sheetHeight = dialog.getBoundingClientRect().height;
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (shouldDismissSheet({ deltaY: currentDeltaY, velocityY, sheetHeight })) {
        if (reducedMotion) {
          resetInlineStyles();
          dialog.close();
        } else {
          dialog.style.transition = 'transform 180ms cubic-bezier(0.32, 0.72, 0, 1)';
          dialog.style.transform = 'translate3d(0, 100%, 0)';
          dismissTimerRef.current = window.setTimeout(() => {
            dismissTimerRef.current = null;
            resetInlineStyles();
            if (dialog.open) dialog.close();
          }, 185);
        }
      } else {
        dialog.style.transition = reducedMotion
          ? 'none'
          : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)';
        dialog.style.transform = 'translate3d(0, 0, 0)';
        dismissTimerRef.current = window.setTimeout(() => {
          dismissTimerRef.current = null;
          resetInlineStyles();
        }, 210);
      }
    };

    dialog.addEventListener('touchstart', handleTouchStart, { passive: true });
    dialog.addEventListener('touchmove', handleTouchMove, { passive: false });
    dialog.addEventListener('touchend', finishDrag, { passive: true });
    dialog.addEventListener('touchcancel', finishDrag, { passive: true });

    return () => {
      dialog.removeEventListener('touchstart', handleTouchStart);
      dialog.removeEventListener('touchmove', handleTouchMove);
      dialog.removeEventListener('touchend', finishDrag);
      dialog.removeEventListener('touchcancel', finishDrag);
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
    };
  }, [variant]);

  // Fallback light-dismiss for browsers without native closedby="any" (e.g. Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      pressedOutsideRef.current = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutsideRef.current && isOutside(e)) {
        dialog.close();
      }
      pressedOutsideRef.current = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = '';
          dialogRef.current.style.transform = '';
          dialogRef.current.style.transition = '';
        }
        onClose();
      }}
      className={cn(
        'border border-border-subtle bg-surface text-fg shadow-2xl dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_24px_48px_-12px_rgba(0,0,0,0.85)] outline-none',
        variant === 'sheet'
          ? 'mx-auto mt-auto mb-0 w-full max-w-2xl rounded-t-2xl max-h-[90dvh] sm:m-auto sm:w-[calc(100%-2rem)] sm:rounded-2xl'
          : 'm-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl max-h-[88dvh]',
        className,
      )}
    >
      <div
        ref={headerRef}
        className={cn(
          'border-b border-border-subtle px-5 pb-4',
          variant === 'sheet' ? 'touch-none pt-2.5 sm:touch-auto sm:pt-4' : 'pt-4',
        )}
      >
        {variant === 'sheet' ? (
          <div aria-hidden="true" className="mb-2.5 flex justify-center sm:hidden">
            <span className="h-1 w-10 rounded-full bg-fg-muted/40" />
          </div>
        ) : null}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 id={titleId} className="truncate text-lg font-semibold text-fg">
              {title}
            </h1>
            {subtitle ? <p className="mt-0.5 text-xs text-fg-muted">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-surface-elevated text-fg-muted hover:text-fg cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div
        ref={bodyRef}
        className={cn(
          'overflow-y-auto overscroll-contain px-5 py-4',
          variant === 'sheet' ? 'pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-4' : '',
        )}
      >
        {children}
      </div>
    </dialog>
  );
}
