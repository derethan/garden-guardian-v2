import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Check,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Sprout,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  BOTANICAL_AROMA_TAGS,
  DEFAULT_AROMA_TAGS,
  PHENO_VERDICTS,
  computeDaysToRoot,
  computeFloweringDays,
  type PhenoVerdict,
  type PlantSummary,
} from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { formatFlowerWindow } from '../../components/genetics/GeneticProfileEditor';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Textarea,
  verdictTone,
} from '../../components/ui/primitives';
import { PhotoCaptureButton } from '../photos/PhotoCaptureButton';

interface PhenoEvaluationFormProps {
  plant: PlantSummary;
}

function RatingRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (val: number | null) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-1.5">
      <span className="text-sm text-fg">{label}</span>
      <div className="flex items-center gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => {
          const active = value === n;
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(active ? null : n)}
              className={`flex h-9 w-9 items-center justify-center rounded-xl border text-xs font-bold transition cursor-pointer ${
                active
                  ? 'border-brand bg-brand text-brand-fg'
                  : 'border-border-subtle bg-bg text-fg-muted hover:border-brand-border hover:text-fg'
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TraitScoreBar({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="space-y-1.5 py-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-fg">{label}</span>
        <span className={value != null ? 'font-mono font-semibold text-fg' : 'text-fg-muted'}>
          {value != null ? `${value} / 5` : 'Not rated'}
        </span>
      </div>
      <div className="grid grid-cols-5 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((step) => (
          <span
            key={step}
            className={`h-2 rounded-full transition ${
              value != null && step <= value
                ? 'bg-brand shadow-[0_0_8px_rgba(24,134,36,0.25)]'
                : 'bg-surface-elevated'
            }`}
          />
        ))}
      </div>
    </div>
  );
}

export function PhenoEvaluationForm({ plant }: PhenoEvaluationFormProps) {
  const { repository, mode, demoDataset } = useRepository();
  const queryClient = useQueryClient();

  const { data: evaluation, isLoading } = useQuery({
    queryKey: ['evaluation', plant.id, mode],
    queryFn: () => repository.getPlantEvaluation(plant.id),
  });

  const [isEditing, setIsEditing] = useState(false);

  const [rootingSpeed, setRootingSpeed] = useState<number | null>(null);
  const [vigor, setVigor] = useState<number | null>(null);
  const [structureStretch, setStructureStretch] = useState<number | null>(null);
  const [pestMoldResistance, setPestMoldResistance] = useState<number | null>(null);
  const [dryYieldGrams, setDryYieldGrams] = useState('');
  const [trichomesBagAppeal, setTrichomesBagAppeal] = useState<number | null>(null);
  const [aromaScore, setAromaScore] = useState<number | null>(null);
  const [aromaTags, setAromaTags] = useState<string[]>([]);
  const [customTag, setCustomTag] = useState('');
  const [smokeEffect, setSmokeEffect] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [verdictLocked, setVerdictLocked] = useState<boolean>(
    () => plant.phenotypeVerdict !== 'evaluating',
  );

  function hydrateFormFromEvaluation() {
    setRootingSpeed(evaluation?.rootingSpeed ?? null);
    setVigor(evaluation?.vigor ?? null);
    setStructureStretch(evaluation?.structureStretch ?? null);
    setPestMoldResistance(evaluation?.pestMoldResistance ?? null);
    setDryYieldGrams(evaluation?.dryYieldGrams != null ? String(evaluation.dryYieldGrams) : '');
    setTrichomesBagAppeal(evaluation?.trichomesBagAppeal ?? null);
    setAromaScore(evaluation?.aromaScore ?? null);
    setAromaTags(evaluation?.aromaTags ?? []);
    setSmokeEffect(evaluation?.smokeEffect ?? null);
    setNotes(evaluation?.notes ?? '');
    setCustomTag('');
  }

  useEffect(() => {
    setVerdictLocked(plant.phenotypeVerdict !== 'evaluating');
  }, [plant.id, plant.phenotypeVerdict]);

  useEffect(() => {
    hydrateFormFromEvaluation();
  }, [evaluation]);

  useEffect(() => {
    setIsEditing(false);
  }, [plant.id]);

  const saveMutation = useMutation({
    mutationFn: () =>
      repository.upsertPlantEvaluation(plant.id, {
        rootingSpeed,
        vigor,
        structureStretch,
        pestMoldResistance,
        dryYieldGrams: dryYieldGrams.trim() ? Number(dryYieldGrams) : null,
        trichomesBagAppeal,
        aromaScore,
        aromaTags,
        smokeEffect,
        notes: notes.trim() || null,
      }),
    onSuccess: () => {
      setIsEditing(false);
      queryClient.invalidateQueries({ queryKey: ['evaluation', plant.id] });
      queryClient.invalidateQueries({ queryKey: ['phenoComparison'] });
      toast.success('Phenotype evaluation saved');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to save evaluation'),
  });

  const verdictMutation = useMutation({
    mutationFn: async (verdict: PhenoVerdict) => {
      await repository.updatePhenotype(plant.phenotypeId, { verdict });
      let autoCulled = false;
      if (verdict === 'cull' && plant.status !== 'culled') {
        await repository.updatePlant(plant.id, { status: 'culled' });
        autoCulled = true;
      }
      return { verdict, autoCulled };
    },
    onSuccess: ({ verdict, autoCulled }) => {
      setVerdictLocked(true);
      queryClient.invalidateQueries({ queryKey: ['plant', plant.id] });
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      queryClient.invalidateQueries({ queryKey: ['zones'] });
      queryClient.invalidateQueries({ queryKey: ['phenotypes'] });
      queryClient.invalidateQueries({ queryKey: ['phenoComparison'] });
      toast.success(
        autoCulled
          ? `Phenotype ${plant.phenotypeCode} marked as cull — plant status set to culled`
          : `Phenotype ${plant.phenotypeCode} marked as ${verdict}`,
      );
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to update verdict'),
  });

  const clearEvalMutation = useMutation({
    mutationFn: () => repository.deletePlantEvaluation(plant.id),
    onSuccess: () => {
      setIsEditing(false);
      setRootingSpeed(null);
      setVigor(null);
      setStructureStretch(null);
      setPestMoldResistance(null);
      setDryYieldGrams('');
      setTrichomesBagAppeal(null);
      setAromaScore(null);
      setAromaTags([]);
      setSmokeEffect(null);
      setNotes('');
      queryClient.invalidateQueries({ queryKey: ['evaluation', plant.id] });
      queryClient.invalidateQueries({ queryKey: ['phenoComparison'] });
      toast.success('Evaluation cleared');
    },
  });

  const presetTags =
    mode === 'demo' && demoDataset === 'botanical' ? BOTANICAL_AROMA_TAGS : DEFAULT_AROMA_TAGS;
  const allDisplayTags = Array.from(new Set([...presetTags, ...aromaTags]));

  function toggleTag(tag: string) {
    setAromaTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  }

  function addCustomTag() {
    const clean = customTag.trim();
    if (!clean) return;
    if (!aromaTags.includes(clean)) {
      setAromaTags((prev) => [...prev, clean]);
    }
    setCustomTag('');
  }

  const rootDays = computeDaysToRoot(plant);
  const flowerDays = computeFloweringDays(plant);
  const baseline = plant.effectiveGeneticProfile;
  const flowerTarget = formatFlowerWindow(baseline?.floweringDaysMin, baseline?.floweringDaysMax);

  const scoreSummary = useMemo(() => {
    if (!evaluation) return { avg: null as number | null, ratedCount: 0, totalCount: 6 };
    const fields = [
      ...(plant.originType === 'clone' || evaluation.rootingSpeed != null
        ? [evaluation.rootingSpeed]
        : []),
      evaluation.vigor,
      evaluation.structureStretch,
      evaluation.pestMoldResistance,
      evaluation.trichomesBagAppeal,
      evaluation.aromaScore,
      evaluation.smokeEffect,
    ];
    const rated = fields.filter((v): v is number => v != null);
    const avg =
      rated.length > 0
        ? Math.round((rated.reduce((sum, n) => sum + n, 0) / rated.length) * 10) / 10
        : null;
    return { avg, ratedCount: rated.length, totalCount: fields.length };
  }, [evaluation, plant.originType]);

  const expectedAromaSet = useMemo(
    () => new Set((baseline?.expectedAromas ?? []).map((t) => t.toLowerCase())),
    [baseline?.expectedAromas],
  );
  const hasMatchedExpectedAroma = Boolean(
    evaluation?.aromaTags.some((t) => expectedAromaSet.has(t.toLowerCase())),
  );

  return (
    <div className="space-y-4">
      {/* Phenotype Verdict Card (always accessible with Lock/Unlock protection) */}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-brand-text" />
            <span className="text-sm font-semibold text-fg">
              Phenotype Verdict ({plant.phenotypeCode})
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {rootDays !== null ? <Badge tone="sky">Rooted: {rootDays}d</Badge> : null}
            {flowerDays !== null ? <Badge tone="violet">Flower: {flowerDays}d</Badge> : null}
            <Button
              size="sm"
              variant="ghost"
              className="min-h-8 px-2 text-xs"
              aria-label={verdictLocked ? 'Unlock phenotype verdict' : 'Lock phenotype verdict'}
              title={verdictLocked ? 'Unlock to change verdict' : 'Lock verdict'}
              onClick={() => setVerdictLocked((prev) => !prev)}
            >
              {verdictLocked ? (
                <>
                  <Lock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Unlock</span>
                </>
              ) : (
                <>
                  <LockOpen className="h-3.5 w-3.5 text-brand-text" />
                  <span>Lock</span>
                </>
              )}
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {PHENO_VERDICTS.map((v) => {
            const isSelected = plant.phenotypeVerdict === v;
            return (
              <Button
                key={v}
                size="sm"
                variant={isSelected ? (v === 'cull' ? 'danger' : 'primary') : 'secondary'}
                className="capitalize"
                disabled={verdictLocked || verdictMutation.isPending}
                onClick={() => verdictMutation.mutate(v)}
              >
                {v}
              </Button>
            );
          })}
        </div>
        {verdictLocked ? (
          <p className="flex items-center gap-1.5 text-[11px] text-fg-muted">
            <Lock className="h-3 w-3 shrink-0" />
            <span>
              Verdict locked to prevent accidental changes. Tap <strong>Unlock</strong> to change
              it.
            </span>
          </p>
        ) : (
          <p className="flex items-start gap-1.5 rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-1.5 text-[11px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/25 dark:text-amber-200/90">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              Verdict applies to phenotype{' '}
              <strong className="font-mono">{plant.phenotypeCode}</strong> genetics across all
              clones. To designate an individual plant as a <strong>Mother</strong>, use the{' '}
              <strong>Role</strong> selector above. Selecting <strong>Cull</strong> also marks this
              plant&apos;s status as culled.
            </span>
          </p>
        )}
      </Card>

      {isLoading ? (
        <Card className="h-44 animate-pulse" />
      ) : !evaluation && !isEditing ? (
        <EmptyState
          icon={<Award className="h-6 w-6" />}
          title="No evaluation recorded yet"
          description="Score grow traits, dry yield, aroma notes, and smoke/effect to build a clean scorecard for future review and phenotype comparison."
          action={
            <Button
              size="sm"
              onClick={() => {
                hydrateFormFromEvaluation();
                setIsEditing(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Start Evaluation
            </Button>
          }
        />
      ) : evaluation && !isEditing ? (
        /* Review-First Pheno Scorecard */
        <div className="space-y-4">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl border border-brand-border bg-brand-subtle text-brand-text">
                  <span className="font-mono text-lg leading-none font-bold">
                    {scoreSummary.avg != null ? scoreSummary.avg.toFixed(1) : '—'}
                  </span>
                  <span className="mt-0.5 text-[10px] font-medium opacity-80">/ 5.0</span>
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-fg">Pheno Scorecard</h2>
                    <Badge tone={verdictTone(plant.phenotypeVerdict)}>
                      {plant.phenotypeVerdict}
                    </Badge>
                  </div>
                  <p className="text-xs text-fg-muted">
                    {scoreSummary.ratedCount} of {scoreSummary.totalCount} traits rated · Updated{' '}
                    {new Date(evaluation.updatedAt).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <PhotoCaptureButton
                  plantInstanceId={plant.id}
                  caption="Cured / Harvest evaluation photo"
                  label="Cure Photo"
                  size="sm"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    hydrateFormFromEvaluation();
                    setIsEditing(true);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit Evaluation
                </Button>
              </div>
            </div>

            {/* Key Harvest & Lifecycle KPI Strip (with Breeder Baseline Targets) */}
            <div className="grid grid-cols-2 gap-2.5 border-t border-border-subtle pt-3 sm:grid-cols-4">
              <div className="rounded-xl border border-border-subtle bg-bg/60 px-3 py-2">
                <div className="text-[11px] text-fg-muted">Dry Yield</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-fg">
                  {evaluation.dryYieldGrams != null ? `${evaluation.dryYieldGrams} g` : '—'}
                </div>
                {baseline?.expectedYieldText ? (
                  <div className="truncate text-[10px] text-fg-muted">
                    Target: {baseline.expectedYieldText}
                  </div>
                ) : null}
              </div>

              <div className="rounded-xl border border-border-subtle bg-bg/60 px-3 py-2">
                <div className="text-[11px] text-fg-muted">Flower Time</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-fg">
                  {flowerDays != null ? `${flowerDays}d` : '—'}
                </div>
                {flowerTarget ? (
                  <div className="text-[10px] text-fg-muted">Target: {flowerTarget}</div>
                ) : null}
              </div>

              <div className="rounded-xl border border-border-subtle bg-bg/60 px-3 py-2">
                <div className="text-[11px] text-fg-muted">Rooting Time</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-fg">
                  {rootDays != null ? `${rootDays}d` : '—'}
                </div>
                {baseline?.rootingDaysTarget ? (
                  <div className="text-[10px] text-fg-muted">
                    Target: {baseline.rootingDaysTarget}d
                  </div>
                ) : null}
              </div>

              <div className="rounded-xl border border-border-subtle bg-bg/60 px-3 py-2">
                <div className="text-[11px] text-fg-muted">Aroma Profile</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-fg">
                  {evaluation.aromaTags.length > 0 ? `${evaluation.aromaTags.length} notes` : '—'}
                </div>
                <Link
                  to="/compare"
                  className="inline-flex items-center gap-0.5 text-[10px] font-medium text-brand-text hover:underline"
                >
                  Compare phenos
                  <ArrowRight className="h-2.5 w-2.5" />
                </Link>
              </div>
            </div>
          </Card>

          {/* Visual Trait Breakdown */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-fg">
                <Sprout className="h-4 w-4 text-brand-text" />
                Grow Traits
              </h3>
              <div className="divide-y divide-border-subtle/50">
                {plant.originType === 'clone' || evaluation.rootingSpeed != null ? (
                  <TraitScoreBar label="Rooting Speed" value={evaluation.rootingSpeed} />
                ) : null}
                <TraitScoreBar label="Vigor" value={evaluation.vigor} />
                <TraitScoreBar label="Structure & Stretch" value={evaluation.structureStretch} />
                <TraitScoreBar
                  label="Pest & Mold Resistance"
                  value={evaluation.pestMoldResistance}
                />
              </div>
            </Card>

            <Card className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-fg">
                <Star className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                Harvest &amp; Cure Traits
              </h3>
              <div className="divide-y divide-border-subtle/50">
                <TraitScoreBar
                  label="Trichomes / Bag Appeal"
                  value={evaluation.trichomesBagAppeal}
                />
                <TraitScoreBar label="Aroma / Terpenes" value={evaluation.aromaScore} />
                <TraitScoreBar label="Smoke / Effect / Flavor" value={evaluation.smokeEffect} />
              </div>
            </Card>
          </div>

          {/* Aroma Profile & Tasting Notes */}
          {evaluation.aromaTags.length > 0 || evaluation.notes ? (
            <Card className="space-y-3">
              {evaluation.aromaTags.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold text-fg">
                      <Sparkles className="h-4 w-4 text-brand-text" />
                      Observed Aromas &amp; Terpenes
                    </h3>
                    {hasMatchedExpectedAroma ? (
                      <span className="text-[11px] text-fg-muted">
                        Green tags match breeder baseline
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {evaluation.aromaTags.map((tag) => {
                      const matchesBreeder = expectedAromaSet.has(tag.toLowerCase());
                      return (
                        <Badge
                          key={tag}
                          tone={matchesBreeder ? 'emerald' : 'neutral'}
                          title={
                            matchesBreeder
                              ? 'Matches expected breeder aroma baseline'
                              : undefined
                          }
                        >
                          {matchesBreeder ? <Check className="h-3 w-3" /> : null}
                          {tag}
                        </Badge>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {evaluation.notes ? (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                    Grower &amp; Tasting Notes
                  </h3>
                  <blockquote className="rounded-xl border border-border-subtle border-l-2 border-l-brand bg-bg/60 px-3.5 py-2.5 text-sm whitespace-pre-wrap text-fg">
                    {evaluation.notes}
                  </blockquote>
                </div>
              ) : null}
            </Card>
          ) : null}
        </div>
      ) : (
        /* Interactive Evaluation Editor */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold text-fg">
              {evaluation ? 'Editing Evaluation' : 'New Evaluation'}
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                hydrateFormFromEvaluation();
                setIsEditing(false);
              }}
            >
              <X className="h-4 w-4" />
              Cancel
            </Button>
          </div>

          {/* Grow Traits */}
          <Card className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-fg">Grow Traits (1–5)</h3>
              <span className="text-[11px] text-fg-muted">Partial saves supported anytime</span>
            </div>
            <div className="divide-y divide-border-subtle/60">
              {plant.originType === 'clone' ? (
                <RatingRow label="Rooting Speed" value={rootingSpeed} onChange={setRootingSpeed} />
              ) : null}
              <RatingRow label="Vigor" value={vigor} onChange={setVigor} />
              <RatingRow
                label="Structure & Stretch"
                value={structureStretch}
                onChange={setStructureStretch}
              />
              <RatingRow
                label="Pest & Mold Resistance"
                value={pestMoldResistance}
                onChange={setPestMoldResistance}
              />
            </div>
          </Card>

          {/* Harvest & Cure Traits */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-fg">
                <Star className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                Harvest &amp; Cure Traits
              </h3>
              <PhotoCaptureButton
                plantInstanceId={plant.id}
                caption="Cured / Harvest evaluation photo"
                label="Add Cure Photo"
                size="sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-muted">Dry Yield (grams)</label>
              <Input
                type="number"
                step="0.5"
                min="0"
                value={dryYieldGrams}
                onChange={(e) => setDryYieldGrams(e.target.value)}
                placeholder="e.g., 118.5"
              />
            </div>

            <div className="divide-y divide-border-subtle/60">
              <RatingRow
                label="Trichomes / Bag Appeal"
                value={trichomesBagAppeal}
                onChange={setTrichomesBagAppeal}
              />
              <RatingRow label="Aroma / Terpenes" value={aromaScore} onChange={setAromaScore} />
              <RatingRow
                label="Smoke / Effect / Flavor"
                value={smokeEffect}
                onChange={setSmokeEffect}
              />
            </div>

            <div className="space-y-2 pt-1">
              <label className="text-xs font-medium text-fg-muted">Aroma / Terpene Tags</label>
              <div className="flex flex-wrap gap-1.5">
                {allDisplayTags.map((tag) => {
                  const selected = aromaTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                        selected
                          ? 'border-brand bg-brand-subtle text-brand-text'
                          : 'border-border-subtle bg-bg text-fg-muted hover:text-fg'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <Input
                  value={customTag}
                  onChange={(e) => setCustomTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomTag();
                    }
                  }}
                  placeholder="Add custom aroma note..."
                />
                <Button variant="secondary" size="sm" onClick={addCustomTag}>
                  <Plus className="h-4 w-4" />
                  Add
                </Button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-muted">Evaluation Notes</label>
              <Textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Growth quirks, terpene expression, keeper rationale..."
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                {evaluation ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-rose-700 dark:text-rose-300"
                    disabled={clearEvalMutation.isPending}
                    onClick={() => {
                      if (window.confirm('Clear all evaluation scores for this plant?')) {
                        clearEvalMutation.mutate();
                      }
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear
                  </Button>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    hydrateFormFromEvaluation();
                    setIsEditing(false);
                  }}
                >
                  Cancel
                </Button>
                <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
                  <Save className="h-4 w-4" />
                  {saveMutation.isPending ? 'Saving…' : 'Save Evaluation'}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
