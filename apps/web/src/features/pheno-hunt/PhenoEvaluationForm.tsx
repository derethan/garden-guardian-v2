import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Plus, Save, Star, Trash2 } from 'lucide-react';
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
import { Badge, Button, Card, Input, Textarea, verdictTone } from '../../components/ui/primitives';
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

export function PhenoEvaluationForm({ plant }: PhenoEvaluationFormProps) {
  const { repository, mode, demoDataset } = useRepository();
  const queryClient = useQueryClient();

  const { data: evaluation } = useQuery({
    queryKey: ['evaluation', plant.id, mode],
    queryFn: () => repository.getPlantEvaluation(plant.id),
  });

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

  useEffect(() => {
    if (!evaluation) return;
    setRootingSpeed(evaluation.rootingSpeed);
    setVigor(evaluation.vigor);
    setStructureStretch(evaluation.structureStretch);
    setPestMoldResistance(evaluation.pestMoldResistance);
    setDryYieldGrams(evaluation.dryYieldGrams != null ? String(evaluation.dryYieldGrams) : '');
    setTrichomesBagAppeal(evaluation.trichomesBagAppeal);
    setAromaScore(evaluation.aromaScore);
    setAromaTags(evaluation.aromaTags);
    setSmokeEffect(evaluation.smokeEffect);
    setNotes(evaluation.notes ?? '');
  }, [evaluation]);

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
      queryClient.invalidateQueries({ queryKey: ['evaluation', plant.id] });
      queryClient.invalidateQueries({ queryKey: ['phenoComparison'] });
      toast.success('Phenotype evaluation saved');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to save evaluation'),
  });

  const verdictMutation = useMutation({
    mutationFn: (verdict: PhenoVerdict) =>
      repository.updatePhenotype(plant.phenotypeId, { verdict }),
    onSuccess: (_res, verdict) => {
      queryClient.invalidateQueries({ queryKey: ['plant', plant.id] });
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      queryClient.invalidateQueries({ queryKey: ['phenoComparison'] });
      toast.success(`Phenotype ${plant.phenotypeCode} marked as ${verdict}`);
    },
  });

  const clearEvalMutation = useMutation({
    mutationFn: () => repository.deletePlantEvaluation(plant.id),
    onSuccess: () => {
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

  return (
    <div className="space-y-4">
      {/* Auto-Computed Lifecycle Metrics & Phenotype Verdict */}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-brand-text" />
            <span className="text-sm font-semibold text-fg">
              Phenotype Verdict ({plant.phenotypeCode})
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {rootDays !== null ? <Badge tone="sky">Rooted: {rootDays}d</Badge> : null}
            {flowerDays !== null ? <Badge tone="violet">Flower: {flowerDays}d</Badge> : null}
          </div>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {PHENO_VERDICTS.map((v) => (
            <Button
              key={v}
              size="sm"
              variant={plant.phenotypeVerdict === v ? 'primary' : 'secondary'}
              className="capitalize"
              disabled={verdictMutation.isPending}
              onClick={() => verdictMutation.mutate(v)}
            >
              {v}
            </Button>
          ))}
        </div>
      </Card>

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
          <RatingRow label="Smoke / Effect / Flavor" value={smokeEffect} onChange={setSmokeEffect} />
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

        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-2">
            <Badge tone={verdictTone(plant.phenotypeVerdict)}>{plant.phenotypeVerdict}</Badge>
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
          <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
            <Save className="h-4 w-4" />
            {saveMutation.isPending ? 'Saving…' : 'Save Evaluation'}
          </Button>
        </div>
      </Card>
    </div>
  );
}
