import type { EventType } from '@gg/shared';

export type TimelineViewMode = 'diagram' | 'list';

export type TimelineEventLane = 'watering_feeding' | 'care_lifecycle' | 'notes_issues';

export const TIMELINE_VIEW_STORAGE_KEY = 'gg_v2_timeline_view';

/**
 * Forward-compatible sensor telemetry series interface so future environmental
 * data (Temp, RH, VPD, PPFD) can be overlaid directly onto PlantCycleDiagram.
 */
export interface SensorSeriesOverlay {
  id: string;
  label: string;
  unit: string;
  color: string;
  minExpected?: number;
  maxExpected?: number;
  points: Array<{ timestampMs: number; value: number }>;
}

export function readStoredTimelineView(
  storage?: Pick<Storage, 'getItem'> | null,
): TimelineViewMode {
  try {
    const store = storage === undefined ? window.localStorage : storage;
    const raw = store?.getItem(TIMELINE_VIEW_STORAGE_KEY);
    return raw === 'list' || raw === 'diagram' ? raw : 'diagram';
  } catch {
    return 'diagram';
  }
}

export function writeStoredTimelineView(
  mode: TimelineViewMode,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  try {
    const store = storage === undefined ? window.localStorage : storage;
    store?.setItem(TIMELINE_VIEW_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions)
  }
}

export function getEventLane(eventType: EventType): TimelineEventLane {
  switch (eventType) {
    case 'water':
    case 'feed':
      return 'watering_feeding';
    case 'defoliate_train':
    case 'ipm_spray':
    case 'move_zone':
    case 'stage_change':
    case 'clone_taken':
      return 'care_lifecycle';
    case 'issue':
    case 'note':
    case 'photo':
      return 'notes_issues';
  }
}

export function formatEventLabel(eventType: EventType): string {
  switch (eventType) {
    case 'water':
      return 'Water';
    case 'feed':
      return 'Feed';
    case 'defoliate_train':
      return 'Defoliate / Train';
    case 'ipm_spray':
      return 'IPM Spray';
    case 'move_zone':
      return 'Move Zone';
    case 'stage_change':
      return 'Stage Change';
    case 'clone_taken':
      return 'Clone Taken';
    case 'issue':
      return 'Plant Issue';
    case 'note':
      return 'Note';
    case 'photo':
      return 'Photo';
  }
}
