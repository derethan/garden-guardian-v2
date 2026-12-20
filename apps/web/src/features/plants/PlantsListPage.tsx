import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Dna, Plus, QrCode, Search, Sprout } from 'lucide-react';
import { toast } from 'sonner';
import {
  PLANT_ROLES,
  PLANT_SEXES,
  PLANT_STAGES,
  computeFloweringDays,
  type PlantRole,
  type PlantSex,
  type PlantStage,
  type PlantStatus,
} from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { GrowRunSelect } from '../../components/ui/GrowRunSelect';
import { ModalDialog } from '../../components/ui/ModalDialog';
import {
  Badge,
  Button,
  Card,
  FormAlert,
  FormField,
  Input,
  Select,
  stageTone,
  verdictTone,
} from '../../components/ui/primitives';

type GeneticsMode = 'existing' | 'new';

interface PlantFormErrors {
  displayName?: string;
  phenotypeId?: string;
  newCultivarName?: string;
  newPhenoCode?: string;
  zoneId?: string;
}

function deriveCultivarFromPlantName(rawName: string): string {
  return rawName
    .trim()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/#\s*\d+\b/g, ' ')
    .replace(/[-–—]\s*(mother|mom|clone|cut|seed|backup)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function derivePhenoCodeFromCultivar(cultivarName: string, plantDisplayName = ''): string {
  const cleanCultivar = cultivarName.trim();
  if (!cleanCultivar) return '';

  const numMatch =
    cleanCultivar.match(/#\s*(\d{1,3})\b/) ?? plantDisplayName.match(/#\s*(\d{1,3})\b/);
  const numPart = numMatch?.[1] ? numMatch[1].padStart(2, '0') : '01';

  const words = cleanCultivar
    .replace(/#\s*\d+\b/g, ' ')
    .split(/\s+/)
    .filter((w) => /[A-Za-z0-9]/.test(w));

  let prefix = '';
  if (words.length >= 2) {
    prefix = words
      .slice(0, 3)
      .map((w) => w.replace(/[^A-Za-z0-9]/g, '')[0] ?? '')
      .join('');
  } else {
    prefix = (words[0] ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, 3);
  }

  return `${prefix.toUpperCase() || 'PH'}-${numPart}`;
}

export function PlantsListPage() {
  const { repository, mode } = useRepository();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const zoneFilter = searchParams.get('zoneId') || '';
  const [statusFilter, setStatusFilter] = useState<PlantStatus | ''>('active');
  const [search, setSearch] = useState('');

  const { data: zones = [] } = useQuery({
    queryKey: ['zones', mode],
    queryFn: () => repository.listZones(),
  });
  const { data: cultivars = [] } = useQuery({
    queryKey: ['cultivars', mode],
    queryFn: () => repository.listCultivars(),
  });
  const { data: phenotypes = [] } = useQuery({
    queryKey: ['phenotypes', mode],
    queryFn: () => repository.listPhenotypes(),
  });
  const { data: runs = [] } = useQuery({
    queryKey: ['growRuns', mode],
    queryFn: () => repository.listGrowRuns(),
  });

  const { data: plants = [], isLoading } = useQuery({
    queryKey: ['plants', { zoneFilter, statusFilter, search }, mode],
    queryFn: () =>
      repository.listPlants({
        zoneId: zoneFilter || undefined,
        status: statusFilter || undefined,
        search: search.trim() || undefined,
      }),
  });

  // Create Plant Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [geneticsMode, setGeneticsMode] = useState<GeneticsMode>('existing');
  const [displayName, setDisplayName] = useState('');
  const [phenotypeId, setPhenotypeId] = useState('');
  const [newCultivarName, setNewCultivarName] = useState('');
  const [newPhenoCode, setNewPhenoCode] = useState('');
  const [cultivarTouched, setCultivarTouched] = useState(false);
  const [phenoCodeTouched, setPhenoCodeTouched] = useState(false);
  const [zoneId, setZoneId] = useState('');
  const [runId, setRunId] = useState('');
  const [stage, setStage] = useState<PlantStage>('veg');
  const [role, setRole] = useState<PlantRole>('hunt');
  const [sex, setSex] = useState<PlantSex>('unknown');
  const [errors, setErrors] = useState<PlantFormErrors>({});

  // Default to "new" genetics mode automatically if no phenotypes exist yet
  useEffect(() => {
    if (createOpen) {
      setErrors({});
      setCultivarTouched(false);
      setPhenoCodeTouched(false);
      setGeneticsMode(phenotypes.length > 0 ? 'existing' : 'new');
      if (phenotypes.length > 0 && !phenotypeId) {
        setPhenotypeId(phenotypes[0]!.id);
      }
      if (zones.length > 0 && !zoneId) {
        setZoneId(zoneFilter || zones[0]!.id);
      }
    }
  }, [createOpen, phenotypes.length, zones.length]);

  function handleDisplayNameChange(nextName: string) {
    setDisplayName(nextName);
    clearError('displayName');

    if (geneticsMode === 'new') {
      const effectiveCultivar = cultivarTouched
        ? newCultivarName
        : deriveCultivarFromPlantName(nextName);
      if (!cultivarTouched) {
        setNewCultivarName(effectiveCultivar);
        if (effectiveCultivar) clearError('newCultivarName');
      }
      if (!phenoCodeTouched) {
        const nextCode = derivePhenoCodeFromCultivar(effectiveCultivar, nextName);
        setNewPhenoCode(nextCode);
        if (nextCode) clearError('newPhenoCode');
      }
    }
  }

  function handleCultivarNameChange(nextCultivar: string) {
    setNewCultivarName(nextCultivar);
    setCultivarTouched(nextCultivar.trim().length > 0);
    clearError('newCultivarName');

    if (!phenoCodeTouched) {
      const nextCode = derivePhenoCodeFromCultivar(nextCultivar, displayName);
      setNewPhenoCode(nextCode);
      if (nextCode) clearError('newPhenoCode');
    }
  }

  function clearError(field: keyof PlantFormErrors) {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  const createPlantMutation = useMutation({
    mutationFn: async () => {
      let targetPhenoId = phenotypeId;

      if (geneticsMode === 'new') {
        const trimmedCultivar = newCultivarName.trim();
        const existingCultivar = cultivars.find(
          (c) => c.name.toLowerCase() === trimmedCultivar.toLowerCase(),
        );
        const cult =
          existingCultivar ?? (await repository.createCultivar({ name: trimmedCultivar }));
        const ph = await repository.createPhenotype({
          cultivarId: cult.id,
          code: newPhenoCode.trim(),
          verdict: 'evaluating',
        });
        targetPhenoId = ph.id;
      }

      return repository.createPlant({
        displayName: displayName.trim(),
        phenotypeId: targetPhenoId,
        zoneId: zoneId || zones[0]?.id || '',
        runId: runId || null,
        originType: 'seed',
        stage,
        role,
        sex,
        status: 'active',
      });
    },
    onSuccess: () => {
      setCreateOpen(false);
      setDisplayName('');
      setNewCultivarName('');
      setNewPhenoCode('');
      setCultivarTouched(false);
      setPhenoCodeTouched(false);
      setErrors({});
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      queryClient.invalidateQueries({ queryKey: ['zones'] });
      queryClient.invalidateQueries({ queryKey: ['cultivars'] });
      queryClient.invalidateQueries({ queryKey: ['phenotypes'] });
      toast.success('Plant added');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to create plant'),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const nextErrors: PlantFormErrors = {};

    if (!displayName.trim()) {
      nextErrors.displayName = 'Enter a display name for this plant (e.g. Blue Dream #1).';
    }

    const effectiveZoneId = zoneId || zones[0]?.id || '';
    if (!effectiveZoneId) {
      nextErrors.zoneId = 'Select a grow zone (create one on the Zones page first if needed).';
    }

    if (geneticsMode === 'existing') {
      if (!phenotypeId) {
        nextErrors.phenotypeId = 'Select an existing phenotype or switch to "New Strain / Pheno".';
      }
    } else {
      if (!newCultivarName.trim()) {
        nextErrors.newCultivarName = 'Enter a strain / cultivar name (e.g. Blue Dream).';
      }
      if (!newPhenoCode.trim()) {
        nextErrors.newPhenoCode = 'Enter a short phenotype code (e.g. BD-01).';
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    createPlantMutation.mutate();
  }

  const hasErrors = Object.keys(errors).length > 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-fg">Plants</h1>
          <p className="text-xs text-fg-muted">
            Seed plants, mothers, and multi-generation clones across your zones
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/manage">
            <Button size="sm" variant="secondary">
              Genetics &amp; Runs
            </Button>
          </Link>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Plant
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-muted" />
          <Input
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search plant, pheno, cultivar, tag..."
          />
        </div>

        <Select
          value={zoneFilter}
          onChange={(e) => {
            const next = new URLSearchParams(searchParams);
            if (e.target.value) next.set('zoneId', e.target.value);
            else next.delete('zoneId');
            setSearchParams(next);
          }}
        >
          <option value="">All Zones</option>
          {zones.map((z) => (
            <option key={z.id} value={z.id}>
              {z.name} ({z.activePlantCount})
            </option>
          ))}
        </Select>

        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as PlantStatus | '')}
        >
          <option value="active">Active Plants</option>
          <option value="">All Statuses</option>
          <option value="harvested">Harvested</option>
          <option value="culled">Culled</option>
          <option value="archived">Archived</option>
        </Select>
      </div>

      {isLoading ? (
        <Card className="h-32 animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {plants.map((plant) => {
            const flowerDays = plant.stage === 'flower' ? computeFloweringDays(plant) : null;
            return (
              <Card key={plant.id} className="flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={stageTone(plant.stage)}>
                        {plant.stage}
                        {flowerDays !== null ? ` D${flowerDays}` : ''}
                      </Badge>
                      <Badge tone={verdictTone(plant.phenotypeVerdict)}>
                        {plant.phenotypeVerdict}
                      </Badge>
                      <Badge>Gen {plant.generation}</Badge>
                    </div>
                    {plant.activeTagCode ? (
                      <Link
                        to={`/t/${encodeURIComponent(plant.activeTagCode)}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
                      >
                        <QrCode className="h-3 w-3" />
                        {plant.activeTagCode}
                      </Link>
                    ) : null}
                  </div>

                  <Link
                    to={`/plants/${plant.id}`}
                    className="block text-base font-bold text-fg hover:text-emerald-300"
                  >
                    {plant.displayName}
                  </Link>
                  <p className="text-xs text-fg-muted">
                    {plant.cultivarName} · <span className="font-mono">{plant.phenotypeCode}</span>{' '}
                    · {plant.zoneName}
                    {plant.runName ? ` · ${plant.runName}` : ''}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-border-subtle pt-2.5 text-xs">
                  <span className="capitalize text-fg-muted">
                    {plant.originType} · {plant.role} · {plant.sex}
                  </span>
                  <Link
                    to={`/plants/${plant.id}`}
                    className="font-medium text-emerald-400 hover:underline"
                  >
                    Open →
                  </Link>
                </div>
              </Card>
            );
          })}
          {plants.length === 0 ? (
            <Card className="col-span-full py-10 text-center text-sm text-fg-muted">
              <Sprout className="mx-auto mb-2 h-6 w-6 text-emerald-500/60" />
              No plants match your current filter.
            </Card>
          ) : null}
        </div>
      )}

      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add New Plant"
        subtitle="Fields marked with * are required"
      >
        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          {hasErrors ? (
            <FormAlert
              tone="error"
              title="Missing required fields"
              message="Please complete the highlighted fields below before creating this plant."
            />
          ) : null}

          {/* Section 1: Plant Name & Zone */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField
              label="Plant Display Name"
              required
              error={errors.displayName}
              helperText="Friendly name shown on cards & QR scans (auto-fills new strain/code below)."
            >
              <Input
                error={Boolean(errors.displayName)}
                value={displayName}
                onChange={(e) => handleDisplayNameChange(e.target.value)}
                placeholder="e.g., Blue Dream #1 (Mother)"
              />
            </FormField>

            <FormField
              label="Grow Zone"
              required
              error={errors.zoneId}
              helperText="Tent or room where this plant lives now."
            >
              <Select
                error={Boolean(errors.zoneId)}
                value={zoneId || zones[0]?.id || ''}
                onChange={(e) => {
                  setZoneId(e.target.value);
                  clearError('zoneId');
                }}
              >
                {zones.length === 0 ? <option value="">No zones available</option> : null}
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name} ({z.spaceName})
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          {/* Section 2: Genetics */}
          <div className="space-y-3 rounded-2xl border border-border-subtle bg-bg/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                <Dna className="h-4 w-4 text-emerald-400" />
                <span>
                  Genetics (Strain &amp; Phenotype) <span className="text-rose-400">*</span>
                </span>
              </div>
              <div className="inline-flex rounded-lg border border-border-subtle bg-surface p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setGeneticsMode('existing');
                    clearError('newCultivarName');
                    clearError('newPhenoCode');
                  }}
                  className={`rounded-md px-2.5 py-1 font-medium transition cursor-pointer ${
                    geneticsMode === 'existing'
                      ? 'bg-emerald-500 text-emerald-950'
                      : 'text-fg-muted hover:text-fg'
                  }`}
                >
                  Existing ({phenotypes.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGeneticsMode('new');
                    clearError('phenotypeId');
                    const effectiveCultivar =
                      !cultivarTouched && !newCultivarName.trim()
                        ? deriveCultivarFromPlantName(displayName)
                        : newCultivarName;
                    if (!cultivarTouched && !newCultivarName.trim() && effectiveCultivar) {
                      setNewCultivarName(effectiveCultivar);
                    }
                    if (!phenoCodeTouched && !newPhenoCode.trim() && effectiveCultivar) {
                      setNewPhenoCode(derivePhenoCodeFromCultivar(effectiveCultivar, displayName));
                    }
                  }}
                  className={`rounded-md px-2.5 py-1 font-medium transition cursor-pointer ${
                    geneticsMode === 'new'
                      ? 'bg-emerald-500 text-emerald-950'
                      : 'text-fg-muted hover:text-fg'
                  }`}
                >
                  New Strain / Pheno
                </button>
              </div>
            </div>

            {geneticsMode === 'existing' ? (
              phenotypes.length === 0 ? (
                <FormAlert
                  tone="info"
                  message='You have not saved any phenotypes yet. Switch to "New Strain / Pheno" to register your first strain and phenotype code.'
                />
              ) : (
                <FormField
                  label="Select Existing Phenotype"
                  required
                  error={errors.phenotypeId}
                  helperText="Clones and backup plants of the same seed should share one phenotype."
                >
                  <Select
                    error={Boolean(errors.phenotypeId)}
                    value={phenotypeId}
                    onChange={(e) => {
                      setPhenotypeId(e.target.value);
                      clearError('phenotypeId');
                    }}
                  >
                    <option value="">Choose a phenotype…</option>
                    {phenotypes.map((ph) => {
                      const cult = cultivars.find((c) => c.id === ph.cultivarId);
                      return (
                        <option key={ph.id} value={ph.id}>
                          {cult?.name ?? 'Cultivar'} — {ph.code}
                        </option>
                      );
                    })}
                  </Select>
                </FormField>
              )
            ) : (
              <div className="space-y-3">
                <p className="text-[11px] text-fg-muted">
                  Auto-filled from your Plant Display Name while untouched — edit either field
                  anytime to customize.
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <FormField
                    label="Strain / Cultivar Name"
                    required
                    error={errors.newCultivarName}
                    helperText="Reuses an existing strain if the name matches."
                  >
                    <Input
                      list="existing-cultivars-list"
                      error={Boolean(errors.newCultivarName)}
                      value={newCultivarName}
                      onChange={(e) => handleCultivarNameChange(e.target.value)}
                      placeholder="e.g., Blue Dream"
                    />
                    <datalist id="existing-cultivars-list">
                      {cultivars.map((c) => (
                        <option key={c.id} value={c.name} />
                      ))}
                    </datalist>
                  </FormField>

                  <FormField
                    label="Phenotype Code"
                    required
                    error={errors.newPhenoCode}
                    helperText="Short unique label (e.g. BD-01, M1)."
                  >
                    <Input
                      error={Boolean(errors.newPhenoCode)}
                      value={newPhenoCode}
                      onChange={(e) => {
                        setNewPhenoCode(e.target.value);
                        setPhenoCodeTouched(e.target.value.trim().length > 0);
                        clearError('newPhenoCode');
                      }}
                      placeholder="e.g., BD-01"
                    />
                  </FormField>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <FormField label="Stage">
              <Select
                className="capitalize"
                value={stage}
                onChange={(e) => setStage(e.target.value as PlantStage)}
              >
                {PLANT_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Role">
              <Select
                className="capitalize"
                value={role}
                onChange={(e) => setRole(e.target.value as PlantRole)}
              >
                {PLANT_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Sex">
              <Select
                className="capitalize"
                value={sex}
                onChange={(e) => setSex(e.target.value as PlantSex)}
              >
                {PLANT_SEXES.map((sx) => (
                  <option key={sx} value={sx}>
                    {sx}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <FormField
            label="Grow Run"
            helperText="Optional — group plants together for harvest-cycle comparison."
          >
            <GrowRunSelect runs={runs} value={runId} onChange={setRunId} />
          </FormField>

          <div className="flex justify-end gap-2 border-t border-border-subtle pt-3">
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createPlantMutation.isPending}>
              {createPlantMutation.isPending ? 'Creating…' : 'Create Plant'}
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
