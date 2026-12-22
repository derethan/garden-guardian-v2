import { describe, expect, it } from 'vitest';
import {
  TIMELINE_VIEW_STORAGE_KEY,
  formatEventLabel,
  getEventLane,
  readStoredTimelineView,
  writeStoredTimelineView,
} from '../timelinePrefs';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('timelinePrefs', () => {
  it('defaults to diagram when storage is empty or invalid', () => {
    const empty = createMemoryStorage();
    expect(readStoredTimelineView(empty)).toBe('diagram');

    const invalid = createMemoryStorage({ [TIMELINE_VIEW_STORAGE_KEY]: 'invalid-mode' });
    expect(readStoredTimelineView(invalid)).toBe('diagram');
  });

  it('persists and restores diagram and list modes', () => {
    const store = createMemoryStorage();
    writeStoredTimelineView('list', store);
    expect(readStoredTimelineView(store)).toBe('list');

    writeStoredTimelineView('diagram', store);
    expect(readStoredTimelineView(store)).toBe('diagram');
  });

  it('handles storage errors safely without throwing', () => {
    const broken = {
      getItem: () => {
        throw new Error('QuotaExceeded');
      },
      setItem: () => {
        throw new Error('QuotaExceeded');
      },
    };
    expect(readStoredTimelineView(broken)).toBe('diagram');
    expect(() => writeStoredTimelineView('list', broken)).not.toThrow();
  });

  it('maps event types to the expected diagram swimlanes and labels', () => {
    expect(getEventLane('water')).toBe('watering_feeding');
    expect(getEventLane('feed')).toBe('watering_feeding');
    expect(getEventLane('defoliate_train')).toBe('care_lifecycle');
    expect(getEventLane('ipm_spray')).toBe('care_lifecycle');
    expect(getEventLane('move_zone')).toBe('care_lifecycle');
    expect(getEventLane('stage_change')).toBe('care_lifecycle');
    expect(getEventLane('clone_taken')).toBe('care_lifecycle');
    expect(getEventLane('issue')).toBe('notes_issues');
    expect(getEventLane('note')).toBe('notes_issues');
    expect(getEventLane('photo')).toBe('notes_issues');

    expect(formatEventLabel('issue')).toBe('Plant Issue');
    expect(formatEventLabel('defoliate_train')).toBe('Defoliate / Train');
  });
});
