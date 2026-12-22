import { useMemo } from 'react';
import { Calendar, Flame, Sparkles, TrendingUp } from 'lucide-react';
import { computeGrowthProjection, type PlantSummary } from '@gg/shared';
import { Badge, Button, Card } from '../../components/ui/primitives';

interface PlantGrowthProgressionCardProps {
  plant: PlantSummary;
  onConfigureTargets?: () => void;
}

const PHASE_FILL_CLASSES: Record<string, { active: string; completed: string; upcoming: string }> = {
  germination: {
    active: 'bg-sky-500/80',
    completed: 'bg-sky-500/65',
    upcoming: 'bg-sky-500/15',
  },
  clone: {
    active: 'bg-sky-500/80',
    completed: 'bg-sky-500/65',
    upcoming: 'bg-sky-500/15',
  },
  veg: {
    active: 'bg-brand',
    completed: 'bg-brand/75',
    upcoming: 'bg-brand/15',
  },
  flower: {
    active: 'bg-violet-500',
    completed: 'bg-violet-500/75',
    upcoming: 'bg-violet-500/15',
  },
  dry: {
    active: 'bg-amber-500',
    completed: 'bg-amber-500/75',
    upcoming: 'bg-amber-500/20',
  },
  cure: {
    active: 'bg-amber-500',
    completed: 'bg-amber-500/75',
    upcoming: 'bg-amber-500/20',
  },
};

function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function PlantGrowthProgressionCard({
  plant,
  onConfigureTargets,
}: PlantGrowthProgressionCardProps) {
  const projection = useMemo(() => computeGrowthProjection(plant), [plant]);

  const totalSpanMs = Math.max(1, projection.projectedEndMs - projection.cycleStartMs);
  const nowPct = Math.min(
    100,
    Math.max(0, ((projection.nowMs - projection.cycleStartMs) / totalSpanMs) * 100),
  );

  const harvestWindow = projection.harvestWindow;
  const pastWindowDays = harvestWindow?.pastWindowDays ?? 0;
  const inHarvestWindow = Boolean(harvestWindow?.inWindow);
  const isHarvestableNow =
    Boolean(harvestWindow && !harvestWindow.isEstimatedFromVeg) &&
    (inHarvestWindow || pastWindowDays > 0);

  const harvestWindowLeftPct = harvestWindow
    ? Math.min(
        100,
        Math.max(0, ((harvestWindow.minMs - projection.cycleStartMs) / totalSpanMs) * 100),
      )
    : null;
  const harvestGuideMaxPct = harvestWindow
    ? Math.min(
        100,
        Math.max(0, ((harvestWindow.maxMs - projection.cycleStartMs) / totalSpanMs) * 100),
      )
    : null;
  // Once harvest onset is reached and the plant isn't harvested yet, tie the window end to Today
  const harvestEffectiveEndMs = harvestWindow
    ? isHarvestableNow
      ? Math.max(harvestWindow.maxMs, projection.nowMs)
      : harvestWindow.maxMs
    : null;
  const harvestWindowRightPct =
    harvestEffectiveEndMs != null
      ? Math.min(
          100,
          Math.max(0, ((harvestEffectiveEndMs - projection.cycleStartMs) / totalSpanMs) * 100),
        )
      : null;
  const clampedNowPct = Math.min(99.2, Math.max(0.8, nowPct));

  const flowerSource =
    plant.geneticProfileSources?.floweringDaysMin ??
    plant.geneticProfileSources?.floweringDaysMax ??
    plant.geneticProfileSources?.vegDaysTarget ??
    plant.geneticProfileSources?.rootingDaysTarget;

  return (
    <Card className="space-y-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <TrendingUp className="h-4 w-4 text-brand-text" />
            <h2 className="text-sm font-semibold text-fg">Growth Progression</h2>
            {isHarvestableNow ? (
              <Badge tone="amber">
                {pastWindowDays > 0 ? `Harvestable · +${pastWindowDays}d` : 'Harvestable'}
              </Badge>
            ) : projection.currentPhaseProgressPct != null ? (
              <Badge tone="emerald">{projection.currentPhaseProgressPct}% of stage target</Badge>
            ) : null}
          </div>
          <p className="text-xs font-medium text-fg-muted">{projection.headline}</p>
        </div>

        {!projection.hasBreederTargets && onConfigureTargets ? (
          <Button
            size="sm"
            variant="ghost"
            className="min-h-7 px-2 text-[11px] text-brand-text"
            onClick={onConfigureTargets}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Set Breeder Targets
          </Button>
        ) : flowerSource ? (
          <span className="text-[11px] text-fg-muted">
            Targets from{' '}
            <strong className="font-medium text-fg">
              {flowerSource === 'cultivar'
                ? plant.cultivarName
                : flowerSource === 'phenotype'
                  ? plant.phenotypeCode
                  : flowerSource === 'ancestor'
                    ? 'parent plant'
                    : 'plant override'}
            </strong>
          </span>
        ) : null}
      </div>

      {/* Multi-Phase Lifecycle Progress Bar */}
      <div className="space-y-1.5">
        <div className="relative">
          <div className="relative h-7 overflow-hidden rounded-xl border border-border-subtle bg-input-bg">
            <div className="flex h-full w-full">
              {projection.phases.map((phase) => {
                const widthPct = Math.max(
                  5,
                  ((phase.endMs - phase.startMs) / totalSpanMs) * 100,
                );
                const palette = PHASE_FILL_CLASSES[phase.stage] ?? PHASE_FILL_CLASSES.veg!;
                const elapsedInPhasePct =
                  phase.status === 'completed'
                    ? 100
                    : phase.status === 'current'
                      ? Math.min(
                          100,
                          Math.max(
                            6,
                            ((projection.nowMs - phase.startMs) /
                              Math.max(1, phase.endMs - phase.startMs)) *
                              100,
                          ),
                        )
                      : 0;

                return (
                  <div
                    key={`${phase.stage}-${phase.startMs}`}
                    style={{ width: `${widthPct}%` }}
                    className="relative flex h-full items-center justify-center border-r border-bg/40 last:border-r-0"
                    title={`${phase.label}${phase.elapsedDays != null ? ` (${phase.elapsedDays}d)` : ''}`}
                  >
                    {/* Upcoming/projected track */}
                    <div className={`absolute inset-0 ${palette.upcoming}`} />
                    {/* Completed/elapsed fill */}
                    {elapsedInPhasePct > 0 ? (
                      <div
                        style={{ width: `${elapsedInPhasePct}%` }}
                        className={`absolute inset-y-0 left-0 ${
                          phase.status === 'completed' ? palette.completed : palette.active
                        }`}
                      />
                    ) : null}
                    <span className="relative z-10 truncate px-1.5 text-[10px] font-semibold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
                      {phase.label}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Harvestable / Expected Harvest Window Band (extends to Today once open until harvested) */}
            {harvestWindow && harvestWindowLeftPct != null && harvestWindowRightPct != null ? (
              <div
                aria-label={isHarvestableNow ? 'Harvestable window' : 'Expected harvest window'}
                title={
                  isHarvestableNow
                    ? `Harvestable since ${formatShortDate(harvestWindow.minDateIso)} (breeder guide: ${formatShortDate(harvestWindow.minDateIso)} – ${formatShortDate(harvestWindow.maxDateIso)})`
                    : `Expected harvest window: ${formatShortDate(harvestWindow.minDateIso)} – ${formatShortDate(harvestWindow.maxDateIso)}`
                }
                style={{
                  left: `${harvestWindowLeftPct}%`,
                  width: `${Math.max(2, harvestWindowRightPct - harvestWindowLeftPct)}%`,
                  backgroundImage:
                    'repeating-linear-gradient(-45deg, rgba(245, 158, 11, 0.42) 0px, rgba(245, 158, 11, 0.42) 4px, rgba(245, 158, 11, 0.14) 4px, rgba(245, 158, 11, 0.14) 8px)',
                }}
                className={
                  isHarvestableNow && pastWindowDays > 0
                    ? 'pointer-events-none absolute inset-y-0 z-10 border-l-2 border-amber-400'
                    : 'pointer-events-none absolute inset-y-0 z-10 border-x-2 border-amber-400'
                }
              />
            ) : null}

            {/* Subtle reference tick at the breeder's typical upper guide when Today extends past it */}
            {pastWindowDays > 0 && harvestGuideMaxPct != null && harvestWindow ? (
              <div
                aria-hidden="true"
                title={`Breeder upper guide: ${formatShortDate(harvestWindow.maxDateIso)}`}
                style={{ left: `${harvestGuideMaxPct}%` }}
                className="pointer-events-none absolute inset-y-0 z-10 border-l border-dashed border-amber-300/80"
              />
            ) : null}
          </div>

          {/* Today Indicator Pin (rendered outside overflow-hidden so 100% right edge is always visible) */}
          <div
            aria-label="Today"
            style={{ left: `${clampedNowPct}%` }}
            className="pointer-events-none absolute -top-1 -bottom-0.5 z-20 flex -translate-x-1/2 flex-col items-center"
          >
            <span className="h-2 w-2 rounded-full border border-surface bg-fg shadow-xs" />
            <span className="w-0.5 flex-1 bg-fg shadow-[0_0_4px_rgba(0,0,0,0.45)]" />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-fg-muted">
          <span>Day 0 ({formatShortDate(plant.startedAt)})</span>
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full bg-fg" />
              Today (Day {projection.totalAgeDays})
            </span>
            {harvestWindow ? (
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-2 w-2 rounded-sm border border-amber-400 bg-amber-400/40" />
                {isHarvestableNow ? 'Harvestable' : 'Harvest Window'}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Forecast KPI Chips */}
      <div className="grid grid-cols-2 gap-2 pt-0.5 sm:grid-cols-3">
        <div className="rounded-xl border border-border-subtle bg-bg/60 px-3 py-2 text-xs">
          <div className="text-[11px] text-fg-muted">Lifecycle Age</div>
          <div className="mt-0.5 font-semibold tabular-nums text-fg">
            Day {projection.totalAgeDays}
          </div>
        </div>

        {projection.targetFlipDateIso ? (
          <div className="rounded-xl border border-border-subtle bg-bg/60 px-3 py-2 text-xs">
            <div className="flex items-center gap-1 text-[11px] text-fg-muted">
              <Calendar className="h-3 w-3 text-brand-text" />
              Target Flip
            </div>
            <div className="mt-0.5 font-semibold text-fg">
              {formatShortDate(projection.targetFlipDateIso)}
            </div>
          </div>
        ) : null}

        {harvestWindow ? (
          <div className="rounded-xl border border-border-subtle bg-bg/60 px-3 py-2 text-xs">
            <div className="flex items-center gap-1 text-[11px] text-fg-muted">
              <Flame className="h-3 w-3 text-amber-500" />
              {isHarvestableNow
                ? 'Harvestable Since'
                : harvestWindow.isEstimatedFromVeg
                  ? 'Est. Harvest Window'
                  : 'Harvest Window'}
            </div>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5 font-semibold text-fg">
              {isHarvestableNow ? (
                <>
                  <span>{formatShortDate(harvestWindow.minDateIso)} – Present</span>
                  {pastWindowDays > 0 ? (
                    <span className="text-[11px] font-normal text-fg-muted">
                      (guide ended {formatShortDate(harvestWindow.maxDateIso)})
                    </span>
                  ) : null}
                </>
              ) : (
                <span>
                  {formatShortDate(harvestWindow.minDateIso)}
                  {harvestWindow.minDateIso !== harvestWindow.maxDateIso
                    ? ` – ${formatShortDate(harvestWindow.maxDateIso)}`
                    : ''}
                </span>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
