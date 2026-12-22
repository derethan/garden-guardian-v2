import { useState } from 'react';
import { ChevronDown, ChevronRight, ExternalLink, Plus, RotateCcw, Sparkles } from 'lucide-react';
import {
  DEFAULT_AROMA_TAGS,
  GENETIC_LEANS,
  GENETIC_PROFILE_KEYS,
  SEED_TYPES,
  TRAIT_LEVELS,
  cleanGeneticProfile,
  type GeneticLean,
  type GeneticProfile,
  type GeneticProfileSource,
  type SeedType,
  type TraitLevel,
} from '@gg/shared';
import { Badge, Button, Input, Select } from '../ui/primitives';

export function formatSeedType(value: SeedType): string {
  switch (value) {
    case 'feminized':
      return 'Feminized';
    case 'regular':
      return 'Regular';
    case 'autoflower':
      return 'Autoflower';
    case 'clone_only':
      return 'Clone-Only';
  }
}

export function formatGeneticLean(value: GeneticLean): string {
  switch (value) {
    case 'indica':
      return 'Indica';
    case 'indica_dominant':
      return 'Indica-Dom';
    case 'hybrid':
      return 'Hybrid';
    case 'sativa_dominant':
      return 'Sativa-Dom';
    case 'sativa':
      return 'Sativa';
  }
}

export function formatTraitLevel(value: TraitLevel): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function formatFlowerWindow(min?: number | null, max?: number | null): string | null {
  if (min != null && max != null) {
    return min === max ? `${min}d` : `${min}–${max}d`;
  }
  if (min != null) return `${min}d+`;
  if (max != null) return `≤${max}d`;
  return null;
}

export function countSetProfileFields(profile?: GeneticProfile | null): number {
  const cleaned = cleanGeneticProfile(profile);
  if (!cleaned) return 0;
  let count = 0;
  for (const key of GENETIC_PROFILE_KEYS) {
    const val = cleaned[key];
    if (val !== undefined && val !== null) count += 1;
  }
  return count;
}

function sourceTooltip(source?: GeneticProfileSource): string | undefined {
  switch (source) {
    case 'cultivar':
      return 'Inherited from cultivar seed-pack baseline';
    case 'phenotype':
      return 'Overridden on phenotype';
    case 'ancestor':
      return 'Inherited from parent plant override';
    case 'plant':
      return 'Overridden on this plant';
    default:
      return undefined;
  }
}

function isSafeHttpUrl(raw?: string | null): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function GeneticProfileSummary({
  profile,
  sources,
  compact = false,
}: {
  profile?: GeneticProfile | null;
  sources?: Partial<Record<keyof GeneticProfile, GeneticProfileSource>>;
  compact?: boolean;
}) {
  const cleaned = cleanGeneticProfile(profile);
  if (!cleaned) return null;

  const flowerWindow = formatFlowerWindow(cleaned.floweringDaysMin, cleaned.floweringDaysMax);
  const flowerSource = sources?.floweringDaysMin ?? sources?.floweringDaysMax;
  const hasAnyOverride =
    sources &&
    Object.values(sources).some((s) => s === 'phenotype' || s === 'ancestor' || s === 'plant');

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {cleaned.seedType ? (
          <Badge
            tone={sources?.seedType === 'plant' || sources?.seedType === 'phenotype' ? 'emerald' : 'neutral'}
            title={sourceTooltip(sources?.seedType)}
          >
            {formatSeedType(cleaned.seedType)}
          </Badge>
        ) : null}
        {cleaned.geneticLean ? (
          <Badge
            tone={
              sources?.geneticLean === 'plant' || sources?.geneticLean === 'phenotype'
                ? 'emerald'
                : 'violet'
            }
            title={sourceTooltip(sources?.geneticLean)}
          >
            {formatGeneticLean(cleaned.geneticLean)}
          </Badge>
        ) : null}
        {flowerWindow ? (
          <Badge
            tone={flowerSource === 'plant' || flowerSource === 'phenotype' ? 'emerald' : 'sky'}
            title={sourceTooltip(flowerSource)}
          >
            Flower: {flowerWindow}
          </Badge>
        ) : null}
        {!compact && cleaned.vegDaysTarget ? (
          <Badge tone="neutral" title={sourceTooltip(sources?.vegDaysTarget)}>
            Veg: {cleaned.vegDaysTarget}d
          </Badge>
        ) : null}
        {!compact && cleaned.rootingDaysTarget ? (
          <Badge tone="neutral" title={sourceTooltip(sources?.rootingDaysTarget)}>
            Root: {cleaned.rootingDaysTarget}d
          </Badge>
        ) : null}
        {cleaned.stretchLevel ? (
          <Badge tone="amber" title={sourceTooltip(sources?.stretchLevel)}>
            Stretch: {formatTraitLevel(cleaned.stretchLevel)}
          </Badge>
        ) : null}
        {cleaned.yieldPotential || cleaned.expectedYieldText ? (
          <Badge
            tone="emerald"
            title={sourceTooltip(sources?.yieldPotential ?? sources?.expectedYieldText)}
          >
            Yield:{' '}
            {cleaned.expectedYieldText ||
              (cleaned.yieldPotential ? formatTraitLevel(cleaned.yieldPotential) : '')}
          </Badge>
        ) : null}
        {cleaned.thcRange ? (
          <Badge tone="neutral" title={sourceTooltip(sources?.thcRange)}>
            THC {cleaned.thcRange}
          </Badge>
        ) : null}
        {!compact && cleaned.cbdRange ? (
          <Badge tone="neutral" title={sourceTooltip(sources?.cbdRange)}>
            CBD {cleaned.cbdRange}
          </Badge>
        ) : null}
        {!compact && isSafeHttpUrl(cleaned.breederUrl) ? (
          <a
            href={cleaned.breederUrl!}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-text hover:underline"
          >
            Breeder Info
            <ExternalLink className="h-3 w-3" />
          </a>
        ) : null}
      </div>

      {!compact && cleaned.expectedAromas && cleaned.expectedAromas.length > 0 ? (
        <div
          className="flex flex-wrap items-center gap-1 text-[11px] text-fg-muted"
          title={sourceTooltip(sources?.expectedAromas)}
        >
          <span>Expected terps:</span>
          {cleaned.expectedAromas.map((tag) => (
            <span
              key={tag}
              className="rounded-md border border-border-subtle bg-surface-elevated px-1.5 py-0.5 text-[10px] text-fg"
            >
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      {!compact && hasAnyOverride ? (
        <p className="text-[10px] text-fg-muted">
          Hover any badge to see whether it is inherited from the cultivar baseline or overridden.
        </p>
      ) : null}
    </div>
  );
}

interface GeneticProfileEditorProps {
  value: GeneticProfile;
  onChange: (next: GeneticProfile) => void;
  inherited?: GeneticProfile | null;
  mode: 'baseline' | 'override';
  defaultOpen?: boolean;
}

export function GeneticProfileEditor({
  value,
  onChange,
  inherited,
  mode,
  defaultOpen = false,
}: GeneticProfileEditorProps) {
  const setCount = countSetProfileFields(value);
  const [open, setOpen] = useState(defaultOpen || setCount > 0);
  const [customAroma, setCustomAroma] = useState('');

  function setField<K extends keyof GeneticProfile>(key: K, nextVal: GeneticProfile[K]) {
    onChange({
      ...value,
      [key]: nextVal,
    });
  }

  function parseOptionalInt(raw: string): number | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }

  const currentAromas = value.expectedAromas ?? [];

  function toggleAroma(tag: string) {
    const next = currentAromas.includes(tag)
      ? currentAromas.filter((t) => t !== tag)
      : [...currentAromas, tag];
    setField('expectedAromas', next.length > 0 ? next : null);
  }

  function addCustomAroma() {
    const clean = customAroma.trim();
    if (!clean) return;
    if (!currentAromas.includes(clean)) {
      setField('expectedAromas', [...currentAromas, clean]);
    }
    setCustomAroma('');
  }

  const allAromaTags = Array.from(
    new Set([...DEFAULT_AROMA_TAGS, ...(inherited?.expectedAromas ?? []), ...currentAromas]),
  );

  return (
    <div className="rounded-xl border border-border-subtle bg-bg/60">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs font-semibold text-fg cursor-pointer"
      >
        <span className="flex items-center gap-1.5">
          {open ? (
            <ChevronDown className="h-4 w-4 text-fg-muted" />
          ) : (
            <ChevronRight className="h-4 w-4 text-fg-muted" />
          )}
          <Sparkles className="h-3.5 w-3.5 text-brand-text" />
          <span>
            {mode === 'baseline'
              ? 'Seed-Pack / Breeder Baseline (Optional)'
              : 'Trait Overrides (Optional)'}
          </span>
        </span>
        {setCount > 0 ? (
          <Badge tone="emerald">
            {setCount} {mode === 'baseline' ? 'set' : setCount === 1 ? 'override' : 'overrides'}
          </Badge>
        ) : (
          <span className="text-[11px] font-normal text-fg-muted">
            {mode === 'baseline' ? 'Inherited by phenos & clones' : 'Inheriting all defaults'}
          </span>
        )}
      </button>

      {open ? (
        <div className="space-y-3 border-t border-border-subtle px-3 py-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-fg-muted">
              {mode === 'baseline'
                ? 'Optional breeder specs from the seed pack. Phenotypes and child clones inherit these automatically unless overridden.'
                : 'Leave any field blank to inherit from the parent cultivar/lineage. Only set fields you want to override.'}
            </p>
            {setCount > 0 ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="min-h-7 shrink-0 px-2 text-[11px]"
                onClick={() => onChange({})}
              >
                <RotateCcw className="h-3 w-3" />
                {mode === 'baseline' ? 'Clear' : 'Reset'}
              </Button>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-fg-muted">Seed Type</label>
              <Select
                className="min-h-9 rounded-lg px-2.5 py-1.5 text-xs"
                value={value.seedType ?? ''}
                onChange={(e) =>
                  setField('seedType', (e.target.value || null) as SeedType | null)
                }
              >
                <option value="">
                  {mode === 'override' && inherited?.seedType
                    ? `Inherit (${formatSeedType(inherited.seedType)})`
                    : 'Not set'}
                </option>
                {SEED_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {formatSeedType(st)}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-fg-muted">Genetic Lean</label>
              <Select
                className="min-h-9 rounded-lg px-2.5 py-1.5 text-xs"
                value={value.geneticLean ?? ''}
                onChange={(e) =>
                  setField('geneticLean', (e.target.value || null) as GeneticLean | null)
                }
              >
                <option value="">
                  {mode === 'override' && inherited?.geneticLean
                    ? `Inherit (${formatGeneticLean(inherited.geneticLean)})`
                    : 'Not set'}
                </option>
                {GENETIC_LEANS.map((gl) => (
                  <option key={gl} value={gl}>
                    {formatGeneticLean(gl)}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-fg-muted">Stretch</label>
              <Select
                className="min-h-9 rounded-lg px-2.5 py-1.5 text-xs"
                value={value.stretchLevel ?? ''}
                onChange={(e) =>
                  setField('stretchLevel', (e.target.value || null) as TraitLevel | null)
                }
              >
                <option value="">
                  {mode === 'override' && inherited?.stretchLevel
                    ? `Inherit (${formatTraitLevel(inherited.stretchLevel)})`
                    : 'Not set'}
                </option>
                {TRAIT_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {formatTraitLevel(lvl)}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-fg-muted">Yield Potential</label>
              <Select
                className="min-h-9 rounded-lg px-2.5 py-1.5 text-xs"
                value={value.yieldPotential ?? ''}
                onChange={(e) =>
                  setField('yieldPotential', (e.target.value || null) as TraitLevel | null)
                }
              >
                <option value="">
                  {mode === 'override' && inherited?.yieldPotential
                    ? `Inherit (${formatTraitLevel(inherited.yieldPotential)})`
                    : 'Not set'}
                </option>
                {TRAIT_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {formatTraitLevel(lvl)}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {/* Timeline Targets */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-fg-muted">Flower Min (d)</label>
              <Input
                type="number"
                min={1}
                max={365}
                className="min-h-9 rounded-lg px-2.5 py-1.5 text-xs"
                value={value.floweringDaysMin ?? ''}
                onChange={(e) => setField('floweringDaysMin', parseOptionalInt(e.target.value))}
                placeholder={
                  mode === 'override' && inherited?.floweringDaysMin
                    ? `${inherited.floweringDaysMin}`
                    : 'e.g. 56'
                }
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-fg-muted">Flower Max (d)</label>
              <Input
                type="number"
                min={1}
                max={365}
                className="min-h-9 rounded-lg px-2.5 py-1.5 text-xs"
                value={value.floweringDaysMax ?? ''}
                onChange={(e) => setField('floweringDaysMax', parseOptionalInt(e.target.value))}
                placeholder={
                  mode === 'override' && inherited?.floweringDaysMax
                    ? `${inherited.floweringDaysMax}`
                    : 'e.g. 63'
                }
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-fg-muted">Veg Target (d)</label>
              <Input
                type="number"
                min={1}
                max={365}
                className="min-h-9 rounded-lg px-2.5 py-1.5 text-xs"
                value={value.vegDaysTarget ?? ''}
                onChange={(e) => setField('vegDaysTarget', parseOptionalInt(e.target.value))}
                placeholder={
                  mode === 'override' && inherited?.vegDaysTarget
                    ? `${inherited.vegDaysTarget}`
                    : 'e.g. 28'
                }
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-fg-muted">Rooting (d)</label>
              <Input
                type="number"
                min={1}
                max={120}
                className="min-h-9 rounded-lg px-2.5 py-1.5 text-xs"
                value={value.rootingDaysTarget ?? ''}
                onChange={(e) => setField('rootingDaysTarget', parseOptionalInt(e.target.value))}
                placeholder={
                  mode === 'override' && inherited?.rootingDaysTarget
                    ? `${inherited.rootingDaysTarget}`
                    : 'e.g. 10'
                }
              />
            </div>
          </div>

          {/* Potency & Yield Note */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-fg-muted">THC Range</label>
              <Input
                className="min-h-9 rounded-lg px-2.5 py-1.5 text-xs"
                value={value.thcRange ?? ''}
                onChange={(e) => setField('thcRange', e.target.value || null)}
                placeholder={
                  mode === 'override' && inherited?.thcRange
                    ? `Inherit (${inherited.thcRange})`
                    : 'e.g. 20–24%'
                }
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-fg-muted">CBD Range</label>
              <Input
                className="min-h-9 rounded-lg px-2.5 py-1.5 text-xs"
                value={value.cbdRange ?? ''}
                onChange={(e) => setField('cbdRange', e.target.value || null)}
                placeholder={
                  mode === 'override' && inherited?.cbdRange
                    ? `Inherit (${inherited.cbdRange})`
                    : 'e.g. < 1%'
                }
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-fg-muted">Expected Yield</label>
              <Input
                className="min-h-9 rounded-lg px-2.5 py-1.5 text-xs"
                value={value.expectedYieldText ?? ''}
                onChange={(e) => setField('expectedYieldText', e.target.value || null)}
                placeholder={
                  mode === 'override' && inherited?.expectedYieldText
                    ? `Inherit (${inherited.expectedYieldText})`
                    : 'e.g. 500 g/m²'
                }
              />
            </div>
          </div>

          {/* Expected Aromas */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-medium text-fg-muted">
              Expected Aromas / Terps
              {mode === 'override' && inherited?.expectedAromas?.length && currentAromas.length === 0
                ? ` (Inheriting: ${inherited.expectedAromas.join(', ')})`
                : ''}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {allAromaTags.map((tag) => {
                const selected = currentAromas.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleAroma(tag)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition cursor-pointer ${
                      selected
                        ? 'border-brand bg-brand-subtle text-brand-text'
                        : 'border-border-subtle bg-surface text-fg-muted hover:text-fg'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-1.5">
              <Input
                className="min-h-8 rounded-lg px-2.5 py-1 text-xs"
                value={customAroma}
                onChange={(e) => setCustomAroma(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomAroma();
                  }
                }}
                placeholder="Add custom aroma..."
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="min-h-8 px-2.5"
                onClick={addCustomAroma}
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </Button>
            </div>
          </div>

          {/* Breeder Reference URL */}
          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-fg-muted">
              Breeder / Seed Pack URL
            </label>
            <Input
              type="url"
              className="min-h-9 rounded-lg px-2.5 py-1.5 text-xs"
              value={value.breederUrl ?? ''}
              onChange={(e) => setField('breederUrl', e.target.value || null)}
              placeholder={
                mode === 'override' && inherited?.breederUrl
                  ? inherited.breederUrl
                  : 'https://...'
              }
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
