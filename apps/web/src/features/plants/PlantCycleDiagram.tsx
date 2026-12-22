import { useMemo, useState } from 'react';
import {
  Activity,
  Maximize2,
  Minimize2,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import {
  computeGrowthProjection,
  type EventType,
  type PlantEvent,
  type PlantSummary,
} from '@gg/shared';
import { cn, formatRelativeTime } from '../../lib/cn';
import {
  formatEventLabel,
  getEventLane,
  type SensorSeriesOverlay,
  type TimelineEventLane,
} from '../../lib/timelinePrefs';
import { Badge, Button } from '../../components/ui/primitives';

type LaneFilter = 'all' | TimelineEventLane;

interface PlantCycleDiagramProps {
  plant: PlantSummary;
  events: PlantEvent[];
  sensorSeries?: SensorSeriesOverlay[];
  onEditEvent: (ev: PlantEvent) => void;
  onDeleteEvent: (eventId: string) => void;
}

const LANE_CONFIG: Array<{
  key: TimelineEventLane;
  label: string;
  y: number;
}> = [
  { key: 'watering_feeding', label: 'Water & Feed', y: 78 },
  { key: 'care_lifecycle', label: 'Care & Moves', y: 122 },
  { key: 'notes_issues', label: 'Notes & Issues', y: 166 },
];

const STAGE_BAND_FILLS: Record<string, string> = {
  germination: 'rgba(14, 165, 233, 0.14)',
  clone: 'rgba(14, 165, 233, 0.14)',
  veg: 'rgba(24, 134, 36, 0.14)',
  flower: 'rgba(139, 92, 246, 0.15)',
  dry: 'rgba(245, 158, 11, 0.15)',
  cure: 'rgba(245, 158, 11, 0.15)',
};

function eventColor(eventType: EventType): string {
  switch (eventType) {
    case 'water':
      return '#38bdf8'; // sky-400
    case 'feed':
      return 'var(--color-brand-text)';
    case 'defoliate_train':
      return '#22c55e';
    case 'ipm_spray':
      return '#f59e0b';
    case 'move_zone':
    case 'stage_change':
      return '#a78bfa'; // violet-400
    case 'clone_taken':
      return '#0ea5e9';
    case 'issue':
      return '#f43f5e'; // rose-500
    case 'photo':
      return '#38bdf8';
    case 'note':
      return 'var(--color-fg-muted)';
  }
}

function eventBadgeTone(
  eventType: EventType,
): 'neutral' | 'emerald' | 'amber' | 'sky' | 'rose' | 'violet' {
  switch (eventType) {
    case 'water':
    case 'photo':
    case 'clone_taken':
      return 'sky';
    case 'feed':
    case 'defoliate_train':
      return 'emerald';
    case 'ipm_spray':
      return 'amber';
    case 'issue':
      return 'rose';
    case 'move_zone':
    case 'stage_change':
      return 'violet';
    default:
      return 'neutral';
  }
}

const MS_PER_DAY = 86_400_000;

export function PlantCycleDiagram({
  plant,
  events,
  sensorSeries = [],
  onEditEvent,
  onDeleteEvent,
}: PlantCycleDiagramProps) {
  const [laneFilter, setLaneFilter] = useState<LaneFilter>('all');
  const [expanded, setExpanded] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  const projection = useMemo(() => computeGrowthProjection(plant), [plant]);

  const filteredEvents = useMemo(() => {
    if (laneFilter === 'all') return events;
    return events.filter((ev) => getEventLane(ev.eventType) === laneFilter);
  }, [events, laneFilter]);

  const selectedEvent = useMemo(
    () => events.find((ev) => ev.id === selectedEventId) ?? null,
    [events, selectedEventId],
  );

  // Compute timeline domain covering start -> max(projectedEnd, latestEvent)
  const { domainStartMs, domainEndMs } = useMemo(() => {
    let minMs = projection.cycleStartMs;
    let maxMs = projection.projectedEndMs;
    for (const ev of events) {
      const ts = Date.parse(ev.occurredAt);
      if (!Number.isNaN(ts)) {
        if (ts < minMs) minMs = ts;
        if (ts > maxMs) maxMs = ts;
      }
    }
    const padMs = Math.max(MS_PER_DAY, (maxMs - minMs) * 0.04);
    return {
      domainStartMs: minMs,
      domainEndMs: maxMs + padMs,
    };
  }, [projection, events]);

  const svgWidth = expanded ? 1040 : 720;
  const svgHeight = 228;
  const leftPad = 104;
  const rightPad = 20;
  const plotWidth = svgWidth - leftPad - rightPad;
  const domainSpan = Math.max(MS_PER_DAY, domainEndMs - domainStartMs);

  const toX = (tsMs: number) =>
    leftPad + Math.min(1, Math.max(0, (tsMs - domainStartMs) / domainSpan)) * plotWidth;

  // Build clean day ticks along bottom axis
  const totalDays = Math.max(1, Math.ceil((domainEndMs - domainStartMs) / MS_PER_DAY));
  const tickStep = totalDays <= 21 ? 3 : totalDays <= 56 ? 7 : totalDays <= 112 ? 14 : 28;
  const dayTicks: Array<{ day: number; x: number; label: string }> = [];
  for (let d = 0; d <= totalDays; d += tickStep) {
    const ts = domainStartMs + d * MS_PER_DAY;
    dayTicks.push({
      day: d,
      x: toX(ts),
      label: `D${d}`,
    });
  }

  // Position event markers with slight vertical jitter when multiple events fall on the same X bucket
  const positionedEvents = useMemo(() => {
    const bucketCounts = new Map<string, number>();
    return [...filteredEvents]
      .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt))
      .map((ev) => {
        const ts = Date.parse(ev.occurredAt);
        const lane = getEventLane(ev.eventType);
        const laneCfg = LANE_CONFIG.find((l) => l.key === lane) ?? LANE_CONFIG[0]!;
        const x = toX(ts);
        const bucketKey = `${lane}:${Math.round(x / 10)}`;
        const count = bucketCounts.get(bucketKey) ?? 0;
        bucketCounts.set(bucketKey, count + 1);
        const offsetPattern = [0, -10, 10, -18, 18];
        const dy = offsetPattern[count % offsetPattern.length] ?? 0;
        const dayNum = Math.max(0, Math.floor((ts - projection.cycleStartMs) / MS_PER_DAY));
        return {
          ev,
          x,
          y: laneCfg.y + dy,
          dayNum,
          color: eventColor(ev.eventType),
        };
      });
  }, [filteredEvents, domainStartMs, domainSpan, plotWidth, projection.cycleStartMs]);

  const nowX = toX(projection.nowMs);

  return (
    <div className="space-y-3">
      {/* Filter & Zoom Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'all', label: `All (${events.length})` },
              {
                key: 'watering_feeding',
                label: `Water & Feed (${events.filter((e) => getEventLane(e.eventType) === 'watering_feeding').length})`,
              },
              {
                key: 'care_lifecycle',
                label: `Care & Moves (${events.filter((e) => getEventLane(e.eventType) === 'care_lifecycle').length})`,
              },
              {
                key: 'notes_issues',
                label: `Notes & Issues (${events.filter((e) => getEventLane(e.eventType) === 'notes_issues').length})`,
              },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setLaneFilter(f.key)}
              className={cn(
                'rounded-lg border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer',
                laneFilter === f.key
                  ? 'border-brand-border bg-brand-subtle text-brand-text'
                  : 'border-border-subtle bg-bg text-fg-muted hover:text-fg',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        <Button
          size="sm"
          variant="ghost"
          className="min-h-7 px-2 text-[11px]"
          onClick={() => setExpanded((v) => !v)}
          title={expanded ? 'Fit diagram to container' : 'Expand diagram horizontally'}
        >
          {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          {expanded ? 'Fit' : 'Expand'}
        </Button>
      </div>

      {/* Scrollable SVG Cycle Diagram */}
      <div className="overflow-x-auto rounded-xl border border-border-subtle bg-input-bg p-2">
        <svg
          role="img"
          aria-label={`Growth cycle diagram for ${plant.displayName}`}
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className={cn('block h-auto', expanded ? 'min-w-[960px] w-full' : 'min-w-[540px] w-full')}
        >
          {/* Layer 1: Growth Phase Background Bands & Top Ribbon */}
          {projection.phases.map((phase) => {
            const x1 = toX(phase.startMs);
            const x2 = toX(phase.endMs);
            const w = Math.max(2, x2 - x1);
            const fill = STAGE_BAND_FILLS[phase.stage] ?? 'rgba(148,163,184,0.12)';
            return (
              <g key={`band-${phase.stage}-${phase.startMs}`}>
                <rect x={x1} y={12} width={w} height={184} fill={fill} rx={4} />
                <rect
                  x={x1}
                  y={12}
                  width={w}
                  height={24}
                  fill={fill}
                  stroke="var(--color-border-subtle)"
                  strokeWidth={0.75}
                  rx={4}
                />
                {w > 34 ? (
                  <text
                    x={x1 + w / 2}
                    y={28}
                    textAnchor="middle"
                    fill="var(--color-fg)"
                    fontSize={10}
                    fontWeight={600}
                  >
                    {phase.label}
                    {phase.isProjected ? ' (proj)' : ''}
                  </text>
                ) : null}
              </g>
            );
          })}

          {/* Expected Harvest Window Highlight */}
          {projection.harvestWindow ? (() => {
            const hw = projection.harvestWindow;
            const openEnded = !hw.isEstimatedFromVeg && projection.nowMs > hw.maxMs;
            const endMs = openEnded ? projection.nowMs : hw.maxMs;
            return (
              <g>
                <rect
                  x={toX(hw.minMs)}
                  y={36}
                  width={Math.max(4, toX(endMs) - toX(hw.minMs))}
                  height={160}
                  fill="rgba(245, 158, 11, 0.16)"
                  stroke="#f59e0b"
                  strokeDasharray="3 3"
                  strokeWidth={1}
                />
                {openEnded ? (
                  <line
                    x1={toX(hw.maxMs)}
                    y1={36}
                    x2={toX(hw.maxMs)}
                    y2={196}
                    stroke="#f59e0b"
                    strokeDasharray="2 3"
                    strokeWidth={1}
                    opacity={0.55}
                  />
                ) : null}
              </g>
            );
          })() : null}

          {/* Horizontal Swimlane Dividers & Labels */}
          {LANE_CONFIG.map((lane) => (
            <g key={lane.key}>
              <line
                x1={leftPad}
                y1={lane.y}
                x2={svgWidth - rightPad}
                y2={lane.y}
                stroke="var(--color-border-subtle)"
                strokeWidth={1}
                strokeDasharray="2 4"
                opacity={0.75}
              />
              <text
                x={leftPad - 10}
                y={lane.y + 3}
                textAnchor="end"
                fill="var(--color-fg-muted)"
                fontSize={10}
                fontWeight={500}
              >
                {lane.label}
              </text>
            </g>
          ))}

          {/* Layer 2: Reserved Environmental Sensor Overlay Layer (Temp / RH / VPD) */}
          {sensorSeries.length > 0 ? (
            <g aria-label="Environmental sensor overlays">
              {sensorSeries.map((series) => {
                if (series.points.length < 2) return null;
                const vals = series.points.map((p) => p.value);
                const minVal = series.minExpected ?? Math.min(...vals);
                const maxVal = series.maxExpected ?? Math.max(...vals);
                const range = Math.max(0.01, maxVal - minVal);
                const polyPoints = series.points
                  .map((pt) => {
                    const px = toX(pt.timestampMs);
                    const norm = Math.min(1, Math.max(0, (pt.value - minVal) / range));
                    const py = 186 - norm * 136;
                    return `${px.toFixed(1)},${py.toFixed(1)}`;
                  })
                  .join(' ');
                return (
                  <polyline
                    key={series.id}
                    points={polyPoints}
                    fill="none"
                    stroke={series.color}
                    strokeWidth={1.75}
                    opacity={0.55}
                  />
                );
              })}
            </g>
          ) : null}

          {/* Vertical Today Marker */}
          <g>
            <line
              x1={nowX}
              y1={36}
              x2={nowX}
              y2={198}
              stroke="var(--color-brand-text)"
              strokeWidth={1.5}
              strokeDasharray="4 3"
            />
            <text
              x={nowX}
              y={212}
              textAnchor="middle"
              fill="var(--color-brand-text)"
              fontSize={9}
              fontWeight={700}
            >
              Today
            </text>
          </g>

          {/* Bottom Day Axis Ticks */}
          {dayTicks.map((tick) => (
            <g key={tick.day}>
              <line
                x1={tick.x}
                y1={196}
                x2={tick.x}
                y2={201}
                stroke="var(--color-border-subtle)"
                strokeWidth={1}
              />
              {Math.abs(tick.x - nowX) > 22 ? (
                <text
                  x={tick.x}
                  y={214}
                  textAnchor="middle"
                  fill="var(--color-fg-muted)"
                  fontSize={9}
                >
                  {tick.label}
                </text>
              ) : null}
            </g>
          ))}

          {/* Layer 3: Categorized Event Markers (distinct shapes + colors for accessibility) */}
          {positionedEvents.map(({ ev, x, y, dayNum, color }) => {
            const isSelected = selectedEventId === ev.id;
            const label = `${formatEventLabel(ev.eventType)} — Day ${dayNum}`;

            return (
              <g
                key={ev.id}
                role="button"
                tabIndex={0}
                aria-label={label}
                onClick={() => setSelectedEventId(isSelected ? null : ev.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedEventId(isSelected ? null : ev.id);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                <title>
                  {label}
                  {ev.feedPresetSnapshot ? ` (${ev.feedPresetSnapshot.name})` : ''}
                  {ev.notes ? `: ${ev.notes}` : ''}
                </title>
                {isSelected ? (
                  <circle
                    cx={x}
                    cy={y}
                    r={11}
                    fill="none"
                    stroke="var(--color-fg)"
                    strokeWidth={1.5}
                    opacity={0.85}
                  />
                ) : null}

                {ev.eventType === 'issue' ? (
                  /* Triangle marker for Plant Issues */
                  <polygon
                    points={`${x},${y - 7} ${x - 7},${y + 6} ${x + 7},${y + 6}`}
                    fill={color}
                    stroke="var(--color-surface)"
                    strokeWidth={1.5}
                  />
                ) : ev.eventType === 'feed' ? (
                  /* Diamond marker for Feedings */
                  <polygon
                    points={`${x},${y - 6.5} ${x + 6.5},${y} ${x},${y + 6.5} ${x - 6.5},${y}`}
                    fill={color}
                    stroke="var(--color-surface)"
                    strokeWidth={1.5}
                  />
                ) : ev.eventType === 'water' ? (
                  /* Circle marker for Waterings */
                  <circle
                    cx={x}
                    cy={y}
                    r={5.5}
                    fill={color}
                    stroke="var(--color-surface)"
                    strokeWidth={1.5}
                  />
                ) : (
                  /* Rounded square for Care, Moves, Notes, Photos */
                  <rect
                    x={x - 5}
                    y={y - 5}
                    width={10}
                    height={10}
                    rx={2.5}
                    fill={color}
                    stroke="var(--color-surface)"
                    strokeWidth={1.5}
                  />
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legend + Future Sensor Overlay Readiness Note */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-fg-muted">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-sky-400" />
            Water
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rotate-45 bg-brand-text" />
            Feed
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-[3px] bg-violet-400" />
            Care / Stage
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-0 w-0 border-r-[5px] border-b-[9px] border-l-[5px] border-r-transparent border-b-rose-500 border-l-transparent" />
            Issue
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-[3px] bg-fg-muted" />
            Note / Photo
          </span>
        </div>

        <span className="inline-flex items-center gap-1 text-[10px] text-fg-muted/80">
          <Activity className="h-3 w-3" />
          Environmental sensor overlay ready
        </span>
      </div>

      {/* Interactive Event Inspector Panel */}
      {selectedEvent ? (
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-brand-border bg-brand-subtle/40 px-3.5 py-3 text-xs">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={eventBadgeTone(selectedEvent.eventType)}>
                {formatEventLabel(selectedEvent.eventType)}
              </Badge>
              <span className="font-mono text-[11px] font-semibold text-fg">
                Day{' '}
                {Math.max(
                  0,
                  Math.floor(
                    (Date.parse(selectedEvent.occurredAt) - projection.cycleStartMs) / MS_PER_DAY,
                  ),
                )}
              </span>
              <span className="text-fg-muted">
                {new Date(selectedEvent.occurredAt).toLocaleString()} (
                {formatRelativeTime(selectedEvent.occurredAt)})
              </span>
            </div>
            {selectedEvent.feedPresetSnapshot ? (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <Badge tone="emerald">{selectedEvent.feedPresetSnapshot.name}</Badge>
                {selectedEvent.feedPresetSnapshot.targetPh != null ? (
                  <span className="text-[11px] text-fg-muted">
                    pH {selectedEvent.feedPresetSnapshot.targetPh}
                  </span>
                ) : null}
                {selectedEvent.feedPresetSnapshot.targetEc != null ? (
                  <span className="text-[11px] text-fg-muted">
                    EC {selectedEvent.feedPresetSnapshot.targetEc} mS/cm
                  </span>
                ) : null}
              </div>
            ) : null}
            {selectedEvent.toStage ? (
              <Badge tone="violet">Stage → {selectedEvent.toStage}</Badge>
            ) : null}
            {selectedEvent.notes ? <p className="text-fg">{selectedEvent.notes}</p> : null}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Button
              size="sm"
              variant="secondary"
              className="min-h-8 px-2.5 text-xs"
              onClick={() => onEditEvent(selectedEvent)}
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 text-rose-700 dark:text-rose-300"
              aria-label="Delete selected event"
              onClick={() => {
                onDeleteEvent(selectedEvent.id);
                setSelectedEventId(null);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              aria-label="Close inspector"
              onClick={() => setSelectedEventId(null)}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-center text-[11px] text-fg-muted">
          Tap or click any marker on the diagram to inspect details, edit, or delete.
        </p>
      )}
    </div>
  );
}
