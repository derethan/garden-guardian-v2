import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronRight,
  Crown,
  Dna,
  Flower2,
  LayoutGrid,
  List,
  Plus,
  QrCode,
  Scissors,
  Search,
  Shield,
  Sparkles,
  Sprout,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  PLANT_ROLES,
  PLANT_SEXES,
  PLANT_STAGES,
  computeFloweringDays,
  formatPhenoCode,
  suggestNextPhenoNumber,
  suggestPhenoPrefix,
  type PlantRole,
  type PlantSex,
  type PlantStage,
  type PlantStatus,
} from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { cn } from '../../lib/cn';
import {
  PLANTS_VIEW_STORAGE_KEY,
  PLANT_QUICK_CATEGORIES,
  countPlantsByCategory,
  isValidPlantCategory,
  matchesPlantCategory,
  readStoredPlantsView,
  writeStoredPlantsView,
  type PlantQuickCategory,
  type PlantsViewMode,
} from '../../lib/plantsViewPrefs';
import { GrowRunSelect } from '../../components/ui/GrowRunSelect';
import { ModalDialog } from '../../components/ui/ModalDialog';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormAlert,
  FormField,
  Input,
  Select,
  stageTone,
  verdictTone,
} from '../../components/ui/primitives';

const NEW_OPTION = '__new__';

interface PlantFormErrors {
  displayName?: string;
  cultivarId?: string;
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
  const rawCategory = searchParams.get('category');
  const categoryFilter: PlantQuickCategory = isValidPlantCategory(rawCategory)
    ? rawCategory
    : 'all';
  const [statusFilter, setStatusFilter] = useState<PlantStatus | ''>('active');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<PlantsViewMode>(() => readStoredPlantsView());

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== PLANTS_VIEW_STORAGE_KEY) return;
      setViewMode(readStoredPlantsView());
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  function handleChangeViewMode(next: PlantsViewMode) {
    setViewMode(next);
    writeStoredPlantsView(next);
  }

  function handleSelectCategory(nextCategory: PlantQuickCategory) {
    const next = new URLSearchParams(searchParams);
    if (nextCategory === 'all') next.delete('category');
    else next.set('category', nextCategory);
    setSearchParams(next, { replace: true });
  }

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

  const categoryCounts = useMemo(() => countPlantsByCategory(plants), [plants]);
  const filteredPlants = useMemo(
    () => plants.filter((plant) => matchesPlantCategory(plant, categoryFilter)),
    [plants, categoryFilter],
  );
  const hasActiveFilters =
    categoryFilter !== 'all' ||
    Boolean(zoneFilter) ||
    Boolean(search.trim()) ||
    statusFilter !== 'active';

  function handleResetFilters() {
    setSearch('');
    setStatusFilter('active');
    const next = new URLSearchParams(searchParams);
    next.delete('zoneId');
    next.delete('category');
    setSearchParams(next, { replace: true });
  }

  // Create Plant Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [selectedCultivarId, setSelectedCultivarId] = useState('');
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

  const isNewCultivar = selectedCultivarId === NEW_OPTION || cultivars.length === 0;
  const isNewPhenotype = isNewCultivar || phenotypeId === NEW_OPTION;

  const selectedCultivar = useMemo(
    () => (isNewCultivar ? null : cultivars.find((c) => c.id === selectedCultivarId) ?? null),
    [cultivars, isNewCultivar, selectedCultivarId],
  );

  const cultivarPhenotypes = useMemo(
    () => (selectedCultivar ? phenotypes.filter((p) => p.cultivarId === selectedCultivar.id) : []),
    [phenotypes, selectedCultivar],
  );

  function suggestCodeForExistingCultivar(cultivarId: string): string {
    const cult = cultivars.find((c) => c.id === cultivarId);
    const existingCodes = phenotypes.filter((p) => p.cultivarId === cultivarId).map((p) => p.code);
    const prefix = suggestPhenoPrefix(cult?.name ?? '', existingCodes);
    const nextNum = suggestNextPhenoNumber(prefix, existingCodes);
    return formatPhenoCode(prefix, nextNum, 2);
  }

  // Initialize modal defaults when opening
  useEffect(() => {
    if (createOpen) {
      setErrors({});
      setCultivarTouched(false);
      setPhenoCodeTouched(false);
      if (cultivars.length > 0) {
        const defaultCultivarId =
          selectedCultivarId &&
          selectedCultivarId !== NEW_OPTION &&
          cultivars.some((c) => c.id === selectedCultivarId)
            ? selectedCultivarId
            : cultivars[0]!.id;
        setSelectedCultivarId(defaultCultivarId);
        const phenosForCultivar = phenotypes.filter((p) => p.cultivarId === defaultCultivarId);
        if (phenosForCultivar.length > 0) {
          setPhenotypeId(phenosForCultivar[0]!.id);
          setNewPhenoCode('');
        } else {
          setPhenotypeId(NEW_OPTION);
          setNewPhenoCode(suggestCodeForExistingCultivar(defaultCultivarId));
        }
      } else {
        setSelectedCultivarId(NEW_OPTION);
        setPhenotypeId(NEW_OPTION);
      }
      if (zones.length > 0 && !zoneId) {
        setZoneId(zoneFilter || zones[0]!.id);
      }
    }
  }, [createOpen, cultivars.length, phenotypes.length, zones.length]);

  function handleSelectCultivar(nextCultivarId: string) {
    setSelectedCultivarId(nextCultivarId);
    clearError('cultivarId');
    clearError('phenotypeId');
    clearError('newCultivarName');
    clearError('newPhenoCode');

    if (nextCultivarId === NEW_OPTION) {
      setPhenotypeId(NEW_OPTION);
      const effectiveCultivar =
        !cultivarTouched && !newCultivarName.trim()
          ? deriveCultivarFromPlantName(displayName)
          : newCultivarName;
      if (!cultivarTouched && !newCultivarName.trim() && effectiveCultivar) {
        setNewCultivarName(effectiveCultivar);
      }
      if (!phenoCodeTouched) {
        setNewPhenoCode(
          effectiveCultivar ? derivePhenoCodeFromCultivar(effectiveCultivar, displayName) : '',
        );
      }
      return;
    }

    const matchingPhenos = phenotypes.filter((p) => p.cultivarId === nextCultivarId);
    if (matchingPhenos.length > 0) {
      setPhenotypeId(matchingPhenos[0]!.id);
      setPhenoCodeTouched(false);
    } else {
      setPhenotypeId(NEW_OPTION);
      setPhenoCodeTouched(false);
      setNewPhenoCode(suggestCodeForExistingCultivar(nextCultivarId));
    }
  }

  function handleSelectPhenotype(nextPhenoId: string) {
    setPhenotypeId(nextPhenoId);
    clearError('phenotypeId');
    clearError('newPhenoCode');
    if (nextPhenoId === NEW_OPTION && !isNewCultivar && selectedCultivarId) {
      setPhenoCodeTouched(false);
      setNewPhenoCode(suggestCodeForExistingCultivar(selectedCultivarId));
    }
  }

  function handleDisplayNameChange(nextName: string) {
    setDisplayName(nextName);
    clearError('displayName');

    if (isNewCultivar) {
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

      if (isNewCultivar) {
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
      } else if (isNewPhenotype) {
        const ph = await repository.createPhenotype({
          cultivarId: selectedCultivarId,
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

    if (isNewCultivar) {
      if (!newCultivarName.trim()) {
        nextErrors.newCultivarName = 'Enter a strain / cultivar name (e.g. White Widow x Big Bud).';
      }
      if (!newPhenoCode.trim()) {
        nextErrors.newPhenoCode = 'Enter a short phenotype code (e.g. WWB-01).';
      }
    } else {
      if (!selectedCultivarId) {
        nextErrors.cultivarId = 'Select a cultivar or choose "+ New Cultivar".';
      }
      if (isNewPhenotype) {
        const trimmedCode = newPhenoCode.trim();
        if (!trimmedCode) {
          nextErrors.newPhenoCode = 'Enter a short phenotype code (e.g. WWB-05).';
        } else if (
          cultivarPhenotypes.some((p) => p.code.toLowerCase() === trimmedCode.toLowerCase())
        ) {
          nextErrors.newPhenoCode = `"${trimmedCode}" already exists for ${selectedCultivar?.name ?? 'this cultivar'}. Select it above or enter a different code.`;
        }
      } else if (!phenotypeId) {
        nextErrors.phenotypeId = 'Select a phenotype or choose "+ New Phenotype".';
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
            Quick-filter mothers, production runs, pheno hunts, and clones across your zones
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/manage?tab=cultivars">
            <Button size="sm" variant="secondary">
              <Dna className="h-3.5 w-3.5 text-brand-text" />
              Strains
            </Button>
          </Link>
          <Link to="/manage?tab=phenotypes">
            <Button size="sm" variant="secondary">
              <Sparkles className="h-3.5 w-3.5 text-brand-text" />
              Phenos
            </Button>
          </Link>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Plant
          </Button>
        </div>
      </div>

      {/* 1-Tap Quick Category Tabs */}
      <div
        role="tablist"
        aria-label="Filter plants by category"
        className="flex flex-wrap items-center gap-2 pt-0.5"
      >
        {PLANT_QUICK_CATEGORIES.map(({ key, label }) => {
          const active = categoryFilter === key;
          const count = categoryCounts[key];
          const Icon =
            key === 'all'
              ? Sprout
              : key === 'mothers'
                ? Crown
                : key === 'production'
                  ? Flower2
                  : key === 'hunt'
                    ? Sparkles
                    : key === 'clones'
                      ? Scissors
                      : Shield;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleSelectCategory(active && key !== 'all' ? 'all' : key)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer',
                active
                  ? 'border-brand-border bg-brand-subtle text-brand-text shadow-xs'
                  : 'border-border-subtle bg-surface text-fg-muted hover:border-fg-muted/40 hover:text-fg',
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{label}</span>
              <span
                className={cn(
                  'rounded-md px-1.5 py-0.5 text-[10px] leading-none font-semibold tabular-nums',
                  active
                    ? 'bg-brand/20 text-brand-text'
                    : 'bg-surface-elevated text-fg-muted',
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search, Dropdown Filters & Persistent View Density Toggle */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-[1.5fr_1fr_1fr]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-muted" />
            <Input
              className="pr-8 pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search plants, strains, tags..."
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-0.5 text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <Select
            aria-label="Filter by zone"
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
            aria-label="Filter by status"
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

        <div
          role="group"
          aria-label="Plant list layout"
          className="inline-flex shrink-0 self-end rounded-xl border border-border-subtle bg-input-bg p-1 sm:self-auto dark:shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)]"
        >
          <button
            type="button"
            aria-pressed={viewMode === 'cards'}
            aria-label="Card view"
            title="Card view"
            onClick={() => handleChangeViewMode('cards')}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition cursor-pointer',
              viewMode === 'cards'
                ? 'bg-brand text-brand-fg shadow-xs'
                : 'text-fg-muted hover:bg-surface-elevated hover:text-fg',
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sm:hidden lg:inline">Cards</span>
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'compact'}
            aria-label="Condensed 1-line view"
            title="Condensed 1-line view"
            onClick={() => handleChangeViewMode('compact')}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition cursor-pointer',
              viewMode === 'compact'
                ? 'bg-brand text-brand-fg shadow-xs'
                : 'text-fg-muted hover:bg-surface-elevated hover:text-fg',
            )}
          >
            <List className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sm:hidden lg:inline">Compact</span>
          </button>
        </div>
      </div>

      {/* Results count & quick filter reset */}
      {!isLoading ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-fg-muted">
          <span>
            Showing <strong className="font-semibold text-fg">{filteredPlants.length}</strong>
            {categoryFilter !== 'all' ? ` of ${plants.length}` : ''}{' '}
            {statusFilter || 'total'} {filteredPlants.length === 1 ? 'plant' : 'plants'}
          </span>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 font-medium text-brand-text hover:underline cursor-pointer"
            >
              <X className="h-3 w-3" />
              Reset filters
            </button>
          ) : null}
        </div>
      ) : null}

      {isLoading ? (
        <Card className="h-32 animate-pulse" />
      ) : filteredPlants.length === 0 ? (
        <EmptyState
          icon={<Sprout className="h-6 w-6" />}
          title={hasActiveFilters ? 'No matching plants' : 'No active plants yet'}
          description={
            hasActiveFilters
              ? 'Try clearing your search or switching category/status filters.'
              : 'Add your first seed, mother, or clone to start tracking stages, photos, and pheno scores.'
          }
          action={
            hasActiveFilters ? (
              <Button size="sm" variant="secondary" onClick={handleResetFilters}>
                Reset Filters
              </Button>
            ) : (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                Add Plant
              </Button>
            )
          }
        />
      ) : viewMode === 'compact' ? (
        /* 1-Line Condensed View */
        <Card className="divide-y divide-border-subtle overflow-hidden p-0">
          {filteredPlants.map((plant) => {
            const flowerDays = plant.stage === 'flower' ? computeFloweringDays(plant) : null;
            return (
              <div
                key={plant.id}
                className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 transition hover:bg-surface-elevated/60"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <Badge tone={stageTone(plant.stage)} className="shrink-0 px-2 py-0.5 text-[11px]">
                    {plant.stage}
                    {flowerDays !== null ? ` D${flowerDays}` : ''}
                  </Badge>
                  <Link
                    to={`/plants/${plant.id}`}
                    className="truncate text-sm font-semibold text-fg hover:text-brand-text"
                  >
                    {plant.displayName}
                  </Link>
                  <span className="hidden min-w-0 items-center gap-1.5 truncate text-xs text-fg-muted sm:inline-flex">
                    <span aria-hidden="true">·</span>
                    <Link
                      to={`/manage?tab=cultivars&focus=${encodeURIComponent(plant.cultivarId)}`}
                      className="truncate hover:text-brand-text hover:underline"
                      title={`View strain: ${plant.cultivarName}`}
                    >
                      {plant.cultivarName}
                    </Link>
                    <span aria-hidden="true">·</span>
                    <Link
                      to={`/manage?tab=phenotypes&focus=${encodeURIComponent(plant.phenotypeId)}`}
                      className="shrink-0 font-mono hover:text-brand-text hover:underline"
                      title={`View phenotype: ${plant.phenotypeCode}`}
                    >
                      {plant.phenotypeCode}
                    </Link>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{plant.zoneName}</span>
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Badge
                    title={`Role: ${plant.role}`}
                    className="hidden px-2 py-0.5 text-[11px] md:inline-flex"
                  >
                    {plant.role}
                  </Badge>
                  <Badge
                    title={`Phenotype verdict: ${plant.phenotypeVerdict}`}
                    tone={verdictTone(plant.phenotypeVerdict)}
                    className="hidden px-2 py-0.5 text-[11px] lg:inline-flex"
                  >
                    {plant.phenotypeVerdict}
                  </Badge>
                  {plant.activeTagCode ? (
                    <Link
                      to={`/t/${encodeURIComponent(plant.activeTagCode)}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-brand-border bg-brand-subtle px-2 py-0.5 font-mono text-[11px] font-semibold text-brand-text hover:bg-brand/20"
                    >
                      <QrCode className="h-3 w-3" />
                      {plant.activeTagCode}
                    </Link>
                  ) : null}
                  <Link
                    to={`/plants/${plant.id}`}
                    aria-label={`Open ${plant.displayName}`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-fg-muted hover:bg-surface-elevated hover:text-brand-text"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            );
          })}
        </Card>
      ) : (
        /* Card Grid View */
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {filteredPlants.map((plant) => {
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
                        className="inline-flex items-center gap-1 rounded-lg border border-brand-border bg-brand-subtle px-2 py-0.5 font-mono text-[11px] font-semibold text-brand-text hover:bg-brand/20"
                      >
                        <QrCode className="h-3 w-3" />
                        {plant.activeTagCode}
                      </Link>
                    ) : null}
                  </div>

                  <Link
                    to={`/plants/${plant.id}`}
                    className="block text-base font-bold text-fg hover:text-brand-text"
                  >
                    {plant.displayName}
                  </Link>
                  <p className="text-xs text-fg-muted">
                    <Link
                      to={`/manage?tab=cultivars&focus=${encodeURIComponent(plant.cultivarId)}`}
                      className="hover:text-brand-text hover:underline"
                      title={`View strain: ${plant.cultivarName}`}
                    >
                      {plant.cultivarName}
                    </Link>{' '}
                    ·{' '}
                    <Link
                      to={`/manage?tab=phenotypes&focus=${encodeURIComponent(plant.phenotypeId)}`}
                      className="font-mono hover:text-brand-text hover:underline"
                      title={`View phenotype: ${plant.phenotypeCode}`}
                    >
                      {plant.phenotypeCode}
                    </Link>{' '}
                    · {plant.zoneName}
                    {plant.runName ? (
                      <>
                        {' '}
                        ·{' '}
                        <Link
                          to="/manage?tab=runs"
                          className="hover:text-brand-text hover:underline"
                        >
                          {plant.runName}
                        </Link>
                      </>
                    ) : null}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-border-subtle pt-2.5 text-xs">
                  <span className="capitalize text-fg-muted">
                    {plant.originType} · {plant.role} · {plant.sex}
                  </span>
                  <Link
                    to={`/plants/${plant.id}`}
                    className="font-medium text-brand-text hover:underline"
                  >
                    Open →
                  </Link>
                </div>
              </Card>
            );
          })}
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
            <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
              <Dna className="h-4 w-4 text-brand-text" />
              <span>
                Genetics (Cultivar &amp; Phenotype){' '}
                <span className="text-rose-600 dark:text-rose-400">*</span>
              </span>
            </div>

            {/* Step 1: Cultivar */}
            <FormField
              label={
                isNewCultivar && cultivars.length > 0
                  ? 'New Cultivar / Strain Name'
                  : 'Cultivar / Strain'
              }
              htmlFor={isNewCultivar ? 'plant-new-cultivar' : 'plant-cultivar'}
              required
              error={isNewCultivar ? errors.newCultivarName : errors.cultivarId}
              helperText={
                isNewCultivar
                  ? 'Auto-filled from Display Name while untouched. Reuses an existing cultivar if the name matches.'
                  : undefined
              }
            >
              <div className="flex items-center gap-2">
                {isNewCultivar ? (
                  <Input
                    id="plant-new-cultivar"
                    name="newCultivarName"
                    required
                    className="flex-1"
                    error={Boolean(errors.newCultivarName)}
                    value={newCultivarName}
                    onChange={(e) => handleCultivarNameChange(e.target.value)}
                    placeholder="e.g., White Widow x Big Bud"
                  />
                ) : (
                  <Select
                    id="plant-cultivar"
                    name="cultivarId"
                    className="flex-1"
                    error={Boolean(errors.cultivarId)}
                    value={selectedCultivarId}
                    onChange={(e) => handleSelectCultivar(e.target.value)}
                  >
                    {cultivars.map((c) => {
                      const count = phenotypes.filter((p) => p.cultivarId === c.id).length;
                      return (
                        <option key={c.id} value={c.id}>
                          {c.name} ({count} {count === 1 ? 'pheno' : 'phenos'})
                        </option>
                      );
                    })}
                  </Select>
                )}
                {cultivars.length > 0 ? (
                  <Button
                    type="button"
                    size="icon"
                    variant="secondary"
                    className="shrink-0"
                    aria-label={isNewCultivar ? 'Select existing cultivar' : 'Create new cultivar'}
                    title={isNewCultivar ? 'Back to existing cultivars' : 'Create new cultivar'}
                    onClick={() => {
                      if (isNewCultivar) {
                        handleSelectCultivar(cultivars[0]!.id);
                      } else {
                        handleSelectCultivar(NEW_OPTION);
                      }
                    }}
                  >
                    {isNewCultivar ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  </Button>
                ) : null}
              </div>
            </FormField>

            {/* Step 2: Phenotype (scoped to selected cultivar) */}
            <FormField
              label={
                isNewCultivar
                  ? 'Initial Phenotype Code'
                  : isNewPhenotype
                    ? `New Phenotype Code${selectedCultivar ? ` for ${selectedCultivar.name}` : ''}`
                    : `Phenotype${selectedCultivar ? ` for ${selectedCultivar.name}` : ''}`
              }
              htmlFor={isNewPhenotype ? 'plant-new-pheno-code' : 'plant-phenotype'}
              required
              error={isNewPhenotype ? errors.newPhenoCode : errors.phenotypeId}
              helperText={
                isNewPhenotype
                  ? !isNewCultivar && cultivarPhenotypes.length === 0
                    ? 'No phenotypes yet for this cultivar — enter the first phenotype code.'
                    : 'Short unique label for this seed/phenotype (e.g. WWB-01).'
                  : 'Each seed from a pack should get its own phenotype; clones share their mother’s phenotype.'
              }
            >
              <div className="flex items-center gap-2">
                {isNewPhenotype ? (
                  <Input
                    id="plant-new-pheno-code"
                    name="newPhenoCode"
                    required
                    className="flex-1"
                    autoCorrect="off"
                    spellCheck={false}
                    error={Boolean(errors.newPhenoCode)}
                    value={newPhenoCode}
                    onChange={(e) => {
                      setNewPhenoCode(e.target.value);
                      setPhenoCodeTouched(e.target.value.trim().length > 0);
                      clearError('newPhenoCode');
                    }}
                    placeholder="e.g., WWB-01"
                  />
                ) : (
                  <Select
                    id="plant-phenotype"
                    name="phenotypeId"
                    className="flex-1"
                    error={Boolean(errors.phenotypeId)}
                    value={phenotypeId}
                    onChange={(e) => handleSelectPhenotype(e.target.value)}
                  >
                    {cultivarPhenotypes.map((ph) => (
                      <option key={ph.id} value={ph.id}>
                        {ph.code} ({ph.verdict})
                      </option>
                    ))}
                  </Select>
                )}
                {!isNewCultivar && cultivarPhenotypes.length > 0 ? (
                  <Button
                    type="button"
                    size="icon"
                    variant="secondary"
                    className="shrink-0"
                    aria-label={isNewPhenotype ? 'Select existing phenotype' : 'Create new phenotype'}
                    title={isNewPhenotype ? 'Back to existing phenotypes' : 'Create new phenotype'}
                    onClick={() => {
                      if (isNewPhenotype) {
                        handleSelectPhenotype(cultivarPhenotypes[0]!.id);
                      } else {
                        handleSelectPhenotype(NEW_OPTION);
                      }
                    }}
                  >
                    {isNewPhenotype ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  </Button>
                ) : null}
              </div>
            </FormField>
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
