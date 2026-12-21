export interface SheetSwipeMetrics {
  /** Positive downward drag distance in pixels */
  deltaY: number;
  /** Downward release velocity in pixels per millisecond */
  velocityY: number;
  /** Total rendered height of the sheet in pixels */
  sheetHeight: number;
}

const MIN_DISMISS_DISTANCE_PX = 100;
const DISMISS_HEIGHT_RATIO = 0.28;
const FLICK_MIN_DISTANCE_PX = 36;
const FLICK_MIN_VELOCITY_PX_MS = 0.55;

/**
 * Determines whether releasing a downward swipe should dismiss a mobile bottom sheet.
 * Dismisses on either a sustained drag (>= 28% of sheet height, capped at 100px min)
 * or a deliberate downward flick (>= 36px at >= 0.55 px/ms).
 */
export function shouldDismissSheet({
  deltaY,
  velocityY,
  sheetHeight,
}: SheetSwipeMetrics): boolean {
  if (deltaY <= 0) return false;
  const distanceThreshold =
    sheetHeight > 0
      ? Math.min(MIN_DISMISS_DISTANCE_PX, Math.max(72, sheetHeight * DISMISS_HEIGHT_RATIO))
      : MIN_DISMISS_DISTANCE_PX;

  if (deltaY >= distanceThreshold) return true;
  if (deltaY >= FLICK_MIN_DISTANCE_PX && velocityY >= FLICK_MIN_VELOCITY_PX_MS) {
    return true;
  }
  return false;
}

/**
 * Computes damped backdrop opacity multiplier (1 = fully open, 0.2 = dragged away)
 * while the user is actively pulling the sheet downward.
 */
export function computeSheetDragProgress(deltaY: number, sheetHeight: number): number {
  if (deltaY <= 0 || sheetHeight <= 0) return 0;
  return Math.min(1, deltaY / sheetHeight);
}

const INTERACTIVE_TAG_NAMES = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'OPTION']);

export function isInteractiveScrollTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as HTMLElement).tagName !== 'string') return false;
  const el = target as HTMLElement;
  if (INTERACTIVE_TAG_NAMES.has(el.tagName)) return true;
  if (typeof el.closest === 'function' && el.closest('[data-no-sheet-drag]')) {
    return true;
  }
  return false;
}
