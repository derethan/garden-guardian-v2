import { describe, expect, it } from 'vitest';
import {
  computeSheetDragProgress,
  isInteractiveScrollTarget,
  shouldDismissSheet,
} from '../sheetSwipe';

describe('sheetSwipe gesture helpers', () => {
  it('never dismisses on upward or zero drag', () => {
    expect(shouldDismissSheet({ deltaY: 0, velocityY: 0, sheetHeight: 500 })).toBe(false);
    expect(shouldDismissSheet({ deltaY: -40, velocityY: -1, sheetHeight: 500 })).toBe(false);
  });

  it('dismisses on sustained downward drag past threshold', () => {
    expect(shouldDismissSheet({ deltaY: 110, velocityY: 0.1, sheetHeight: 500 })).toBe(true);
    // Shorter sheets dismiss earlier (28% of 300px = 84px)
    expect(shouldDismissSheet({ deltaY: 85, velocityY: 0.05, sheetHeight: 300 })).toBe(true);
    expect(shouldDismissSheet({ deltaY: 40, velocityY: 0.05, sheetHeight: 500 })).toBe(false);
  });

  it('dismisses on quick downward flick even before full distance threshold', () => {
    expect(shouldDismissSheet({ deltaY: 45, velocityY: 0.7, sheetHeight: 600 })).toBe(true);
    // Too tiny a tap/jitter shouldn't dismiss even with high velocity
    expect(shouldDismissSheet({ deltaY: 18, velocityY: 1.2, sheetHeight: 600 })).toBe(false);
  });

  it('clamps drag progress cleanly between 0 and 1', () => {
    expect(computeSheetDragProgress(-10, 400)).toBe(0);
    expect(computeSheetDragProgress(200, 400)).toBe(0.5);
    expect(computeSheetDragProgress(900, 400)).toBe(1);
    expect(computeSheetDragProgress(100, 0)).toBe(0);
  });

  it('identifies form controls and opted-out elements as interactive targets', () => {
    expect(isInteractiveScrollTarget({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true);
    expect(isInteractiveScrollTarget({ tagName: 'TEXTAREA' } as unknown as EventTarget)).toBe(true);
    expect(isInteractiveScrollTarget({ tagName: 'SELECT' } as unknown as EventTarget)).toBe(true);
    expect(
      isInteractiveScrollTarget({
        tagName: 'DIV',
        closest: (sel: string) => (sel === '[data-no-sheet-drag]' ? {} : null),
      } as unknown as EventTarget),
    ).toBe(true);
    expect(
      isInteractiveScrollTarget({
        tagName: 'DIV',
        closest: () => null,
      } as unknown as EventTarget),
    ).toBe(false);
  });
});
