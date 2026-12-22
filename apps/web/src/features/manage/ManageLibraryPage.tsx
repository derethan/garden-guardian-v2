import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Copy, Dna, Layers, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  PHENO_VERDICTS,
  RUN_STATUSES,
  cleanGeneticProfile,
  formatPhenoCode,
  resolveInheritedGeneticProfile,
  suggestNextPhenoCode,
  suggestNextPhenoNumber,
  suggestPhenoPrefix,
  type Cultivar,
  type GeneticProfile,
  type GrowRun,
  type PhenoVerdict,
  type Phenotype,
  type RunStatus,
} from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import {
  GeneticProfileEditor,
  GeneticProfileSummary,
  countSetProfileFields,
} from '../../components/genetics/GeneticProfileEditor';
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
  Textarea,
  verdictTone,
} from '../../components/ui/primitives';

type TabKey = 'cultivars' | 'phenotypes' | 'runs';
type PhenoCreateMode = 'single' | 'batch';

const SEED_PACK_PRESETS = [3, 5, 10, 12, 20] as const;

function parseTabParam(raw: string | null): TabKey {
  if (raw === 'phenotypes' || raw === 'runs' || raw === 'cultivars') {
    return raw;
  }
  return 'cultivars';
}

export function ManageLibraryPage() {
  const { repository, mode } = useRepository();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const tab = parseTabParam(searchParams.get('tab'));
  const focusId = searchParams.get('focus') || '';

  function setTab(nextTab: TabKey) {
    const next = new URLSearchParams(searchParams);
    next.set('tab', nextTab);
    next.delete('focus');
    setSearchParams(next, { replace: true });
  }

  useEffect(() => {
    if (!focusId) return;
    const el = document.getElementById(`library-item-${focusId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [focusId, tab]);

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

  // Cultivar modal state
  const [cultivarModal, setCultivarModal] = useState<{ open: boolean; editing: Cultivar | null }>({
    open: false,
    editing: null,
  });
  const [cTemplateId, setCTemplateId] = useState('');
  const [cName, setCName] = useState('');
  const [cBreeder, setCBreeder] = useState('');
  const [cLineage, setCLineage] = useState('');
  const [cNotes, setCNotes] = useState('');
  const [cProfile, setCProfile] = useState<GeneticProfile>({});

  // Phenotype modal state
  const [phenoModal, setPhenoModal] = useState<{ open: boolean; editing: Phenotype | null }>({
    open: false,
    editing: null,
  });
  const [pMode, setPMode] = useState<PhenoCreateMode>('single');
  const [pTemplateKey, setPTemplateKey] = useState('');
  const [pCultivarId, setPCultivarId] = useState('');
  const [pCode, setPCode] = useState('');
  const [pBatchPrefix, setPBatchPrefix] = useState('PH-');
  const [pBatchStart, setPBatchStart] = useState('1');
  const [pBatchCount, setPBatchCount] = useState('10');
  const [pVerdict, setPVerdict] = useState<PhenoVerdict>('evaluating');
  const [pNotes, setPNotes] = useState('');
  const [pProfile, setPProfile] = useState<GeneticProfile>({});

  // Grow Run modal state
  const [runModal, setRunModal] = useState<{ open: boolean; editing: GrowRun | null }>({
    open: false,
    editing: null,
  });
  const [rName, setRName] = useState('');
  const [rStatus, setRStatus] = useState<RunStatus>('active');
  const [rNotes, setRNotes] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  function getCultivarCodes(cultivarId: string): string[] {
    return phenotypes.filter((p) => p.cultivarId === cultivarId).map((p) => p.code);
  }

  function applyCultivarSuggestions(cultivarId: string, updateSingleCode: boolean) {
    const cultivar = cultivars.find((c) => c.id === cultivarId);
    const existingCodes = getCultivarCodes(cultivarId);
    const prefix = suggestPhenoPrefix(cultivar?.name ?? '', existingCodes);
    const nextNum = suggestNextPhenoNumber(prefix, existingCodes);
    setPBatchPrefix(prefix);
    setPBatchStart(String(nextNum));
    if (updateSingleCode) {
      setPCode(formatPhenoCode(prefix, nextNum, 2));
    }
  }

  function openCultivar(editing: Cultivar | null, basedOn?: Cultivar) {
    const source = editing ?? basedOn ?? null;
    setCTemplateId(!editing && basedOn ? basedOn.id : '');
    setCName(editing ? editing.name : basedOn ? `${basedOn.name} (Copy)` : '');
    setCBreeder(source?.breeder ?? '');
    setCLineage(source?.lineageNotes ?? '');
    setCNotes(source?.notes ?? '');
    setCProfile(source?.geneticProfile ? { ...source.geneticProfile } : {});
    setFormErrors({});
    setCultivarModal({ open: true, editing });
  }

  function handleSelectCultivarTemplate(templateId: string) {
    setCTemplateId(templateId);
    setFormErrors({});
    if (!templateId) {
      setCName('');
      setCBreeder('');
      setCLineage('');
      setCNotes('');
      setCProfile({});
      return;
    }
    const source = cultivars.find((c) => c.id === templateId);
    if (!source) return;
    setCName(`${source.name} (Copy)`);
    setCBreeder(source.breeder ?? '');
    setCLineage(source.lineageNotes ?? '');
    setCNotes(source.notes ?? '');
    setCProfile(source.geneticProfile ? { ...source.geneticProfile } : {});
  }

  function openPheno(
    editing: Phenotype | null,
    options?: {
      cultivarId?: string;
      mode?: PhenoCreateMode;
      basedOnPheno?: Phenotype;
    },
  ) {
    const basedOn = options?.basedOnPheno;
    const targetCultivarId =
      editing?.cultivarId ?? basedOn?.cultivarId ?? options?.cultivarId ?? cultivars[0]?.id ?? '';
    const existingCodes = getCultivarCodes(targetCultivarId);
    const cultivar = cultivars.find((c) => c.id === targetCultivarId);
    const suggestedPrefix = suggestPhenoPrefix(cultivar?.name ?? '', existingCodes);
    const suggestedStart = suggestNextPhenoNumber(suggestedPrefix, existingCodes);

    setPMode(editing ? 'single' : (options?.mode ?? 'single'));
    setPTemplateKey(!editing && basedOn ? `pheno:${basedOn.id}` : '');
    setPCultivarId(targetCultivarId);
    setPBatchPrefix(suggestedPrefix);
    setPBatchStart(String(suggestedStart));
    setPBatchCount('10');

    if (editing) {
      setPCode(editing.code);
      setPVerdict(editing.verdict);
      setPNotes(editing.notes ?? '');
      setPProfile(editing.geneticProfile ? { ...editing.geneticProfile } : {});
    } else if (basedOn) {
      setPCode(suggestNextPhenoCode(basedOn.code, existingCodes));
      setPVerdict(basedOn.verdict);
      setPNotes(basedOn.notes ?? '');
      setPProfile(basedOn.geneticProfile ? { ...basedOn.geneticProfile } : {});
    } else {
      setPCode(targetCultivarId ? formatPhenoCode(suggestedPrefix, suggestedStart, 2) : '');
      setPVerdict('evaluating');
      setPNotes('');
      setPProfile({});
    }

    setFormErrors({});
    setPhenoModal({ open: true, editing });
  }

  function handleSelectPhenoTemplate(templateKey: string) {
    setPTemplateKey(templateKey);
    setFormErrors({});
    if (!templateKey) {
      setPVerdict('evaluating');
      setPNotes('');
      return;
    }
    if (templateKey === '__cultivar__') {
      const cultivar = cultivars.find((c) => c.id === (pCultivarId || cultivars[0]?.id));
      if (!cultivar) return;
      const parts = [
        cultivar.breeder ? `Breeder: ${cultivar.breeder}` : null,
        cultivar.lineageNotes ? `Lineage: ${cultivar.lineageNotes}` : null,
        cultivar.notes || null,
      ].filter(Boolean);
      setPNotes(parts.join(' · '));
      return;
    }
    if (templateKey.startsWith('pheno:')) {
      const sourceId = templateKey.slice('pheno:'.length);
      const source = phenotypes.find((p) => p.id === sourceId);
      if (!source) return;
      const existingCodes = getCultivarCodes(source.cultivarId);
      const cultivar = cultivars.find((c) => c.id === source.cultivarId);
      const prefix = suggestPhenoPrefix(cultivar?.name ?? '', existingCodes);
      const nextNum = suggestNextPhenoNumber(prefix, existingCodes);
      setPCultivarId(source.cultivarId);
      setPCode(suggestNextPhenoCode(source.code, existingCodes));
      setPBatchPrefix(prefix);
      setPBatchStart(String(nextNum));
      setPVerdict(source.verdict);
      setPNotes(source.notes ?? '');
    }
  }

  function openRun(editing: GrowRun | null) {
    setRName(editing?.name ?? '');
    setRStatus(editing?.status ?? 'active');
    setRNotes(editing?.notes ?? '');
    setFormErrors({});
    setRunModal({ open: true, editing });
  }

  const parsedBatchStart = Number.parseInt(pBatchStart, 10);
  const parsedBatchCount = Number.parseInt(pBatchCount, 10);
  const effectivePhenoCultivarId = pCultivarId || cultivars[0]?.id || '';

  const batchPreview = useMemo(() => {
    const cleanPrefix = pBatchPrefix.trim();
    if (
      !cleanPrefix ||
      !Number.isInteger(parsedBatchStart) ||
      parsedBatchStart < 1 ||
      !Number.isInteger(parsedBatchCount) ||
      parsedBatchCount < 1 ||
      parsedBatchCount > 50
    ) {
      return { codes: [] as string[], conflicts: [] as string[] };
    }
    const codes = Array.from({ length: parsedBatchCount }, (_, idx) =>
      formatPhenoCode(cleanPrefix, parsedBatchStart + idx, 2),
    );
    const existingSet = new Set(
      phenotypes
        .filter((p) => p.cultivarId === effectivePhenoCultivarId)
        .map((p) => p.code.toLowerCase()),
    );
    const conflicts = codes.filter((c) => existingSet.has(c.toLowerCase()));
    return { codes, conflicts };
  }, [pBatchPrefix, parsedBatchStart, parsedBatchCount, phenotypes, effectivePhenoCultivarId]);

  const saveCultivar = useMutation({
    mutationFn: () => {
      const payload = {
        name: cName.trim(),
        breeder: cBreeder.trim() || null,
        lineageNotes: cLineage.trim() || null,
        notes: cNotes.trim() || null,
        geneticProfile: cleanGeneticProfile(cProfile),
      };
      return cultivarModal.editing
        ? repository.updateCultivar(cultivarModal.editing.id, payload)
        : repository.createCultivar(payload);
    },
    onSuccess: () => {
      setCultivarModal({ open: false, editing: null });
      queryClient.invalidateQueries({ queryKey: ['cultivars'] });
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      queryClient.invalidateQueries({ queryKey: ['plant'] });
      queryClient.invalidateQueries({ queryKey: ['phenoComparison'] });
      toast.success('Cultivar saved');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Save failed'),
  });

  const deleteCultivar = useMutation({
    mutationFn: (id: string) => repository.deleteCultivar(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cultivars'] });
      queryClient.invalidateQueries({ queryKey: ['phenotypes'] });
      toast.success('Cultivar deleted');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Delete failed'),
  });

  const savePheno = useMutation({
    mutationFn: async () => {
      if (phenoModal.editing) {
        return repository.updatePhenotype(phenoModal.editing.id, {
          code: pCode.trim(),
          verdict: pVerdict,
          notes: pNotes.trim() || null,
          geneticProfile: cleanGeneticProfile(pProfile),
        });
      }
      if (pMode === 'batch') {
        return repository.batchCreatePhenotypes({
          cultivarId: effectivePhenoCultivarId,
          prefix: pBatchPrefix.trim(),
          startNumber: parsedBatchStart,
          count: parsedBatchCount,
          padLength: 2,
          verdict: pVerdict,
          notes: pNotes.trim() || null,
        });
      }
      return repository.createPhenotype({
        cultivarId: effectivePhenoCultivarId,
        code: pCode.trim(),
        verdict: pVerdict,
        notes: pNotes.trim() || null,
        geneticProfile: cleanGeneticProfile(pProfile),
      });
    },
    onSuccess: (result) => {
      setPhenoModal({ open: false, editing: null });
      queryClient.invalidateQueries({ queryKey: ['phenotypes'] });
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      queryClient.invalidateQueries({ queryKey: ['plant'] });
      queryClient.invalidateQueries({ queryKey: ['phenoComparison'] });
      if (Array.isArray(result)) {
        toast.success(`Created ${result.length} phenotype${result.length === 1 ? '' : 's'}`);
      } else {
        toast.success('Phenotype saved');
      }
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Save failed'),
  });

  const deletePheno = useMutation({
    mutationFn: (id: string) => repository.deletePhenotype(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['phenotypes'] });
      queryClient.invalidateQueries({ queryKey: ['phenoComparison'] });
      toast.success('Phenotype deleted');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Delete failed'),
  });

  const saveRun = useMutation({
    mutationFn: () => {
      const payload = {
        name: rName.trim(),
        status: rStatus,
        notes: rNotes.trim() || null,
      };
      return runModal.editing
        ? repository.updateGrowRun(runModal.editing.id, payload)
        : repository.createGrowRun(payload);
    },
    onSuccess: () => {
      setRunModal({ open: false, editing: null });
      queryClient.invalidateQueries({ queryKey: ['growRuns'] });
      toast.success('Grow run saved');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Save failed'),
  });

  const deleteRun = useMutation({
    mutationFn: (id: string) => repository.deleteGrowRun(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['growRuns'] });
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      toast.success('Grow run deleted');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Delete failed'),
  });

  const selectedPhenoCultivar = cultivars.find((c) => c.id === effectivePhenoCultivarId);

  const tabMeta: Record<
    TabKey,
    { subtitle: string; sectionTitle: string; countLabel: string; newLabel: string }
  > = {
    cultivars: {
      subtitle: 'Catalog your strains, breeders, and parent lineage notes.',
      sectionTitle: 'Cultivars & Strains',
      countLabel: `${cultivars.length} ${cultivars.length === 1 ? 'strain' : 'strains'}`,
      newLabel: 'New Cultivar',
    },
    phenotypes: {
      subtitle: 'Track individual seed expressions, keeper verdicts, and batch seed packs.',
      sectionTitle: 'Phenotypes',
      countLabel: `${phenotypes.length} ${phenotypes.length === 1 ? 'phenotype' : 'phenotypes'}`,
      newLabel: 'New Phenotype',
    },
    runs: {
      subtitle: 'Organize plants into seasonal harvest cycles for side-by-side comparison.',
      sectionTitle: 'Grow Runs',
      countLabel: `${runs.length} ${runs.length === 1 ? 'run' : 'runs'}`,
      newLabel: 'New Grow Run',
    },
  };
  const currentMeta = tabMeta[tab];

  return (
    <div className="space-y-5">
      {/* Page Title & Dynamic Context Subtitle */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-fg">Genetics Vault</h1>
        <p className="text-xs text-fg-muted">{currentMeta.subtitle}</p>
      </div>

      {/* 3 Section Toggles */}
      <div role="tablist" aria-label="Genetics Vault sections" className="grid grid-cols-3 gap-2">
        <Button
          size="sm"
          role="tab"
          aria-selected={tab === 'cultivars'}
          variant={tab === 'cultivars' ? 'primary' : 'secondary'}
          onClick={() => setTab('cultivars')}
        >
          <Dna className="h-4 w-4" />
          Cultivars ({cultivars.length})
        </Button>
        <Button
          size="sm"
          role="tab"
          aria-selected={tab === 'phenotypes'}
          variant={tab === 'phenotypes' ? 'primary' : 'secondary'}
          onClick={() => setTab('phenotypes')}
        >
          <Sparkles className="h-4 w-4" />
          Phenotypes ({phenotypes.length})
        </Button>
        <Button
          size="sm"
          role="tab"
          aria-selected={tab === 'runs'}
          variant={tab === 'runs' ? 'primary' : 'secondary'}
          onClick={() => setTab('runs')}
        >
          <Calendar className="h-4 w-4" />
          Grow Runs ({runs.length})
        </Button>
      </div>

      {/* Section-Specific Action Bar directly above listed items */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-4">
        <div className="flex items-baseline gap-2">
          <h2 className="text-sm font-semibold text-fg">{currentMeta.sectionTitle}</h2>
          <span className="text-xs text-fg-muted">{currentMeta.countLabel}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tab === 'phenotypes' && cultivars.length > 0 ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => openPheno(null, { mode: 'batch' })}
            >
              <Layers className="h-4 w-4" />
              Seed Pack Batch
            </Button>
          ) : null}
          <Button
            size="sm"
            onClick={() => {
              if (tab === 'cultivars') openCultivar(null);
              else if (tab === 'phenotypes') openPheno(null, { mode: 'single' });
              else openRun(null);
            }}
          >
            <Plus className="h-4 w-4" />
            {currentMeta.newLabel}
          </Button>
        </div>
      </div>

      {tab === 'cultivars' ? (
        cultivars.length === 0 ? (
          <EmptyState
            icon={<Dna className="h-6 w-6" />}
            title="No cultivars in your vault yet"
            description="Add your first strain with optional breeder and seed-pack baselines to inherit down to phenotypes and clones."
            action={
              <Button size="sm" onClick={() => openCultivar(null)}>
                <Plus className="h-4 w-4" />
                New Cultivar
              </Button>
            }
          />
        ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {cultivars.map((c) => {
            const phenoCount = phenotypes.filter((p) => p.cultivarId === c.id).length;
            return (
              <Card
                key={c.id}
                id={`library-item-${c.id}`}
                className={`flex flex-col justify-between gap-3 ${
                  focusId === c.id ? 'border-brand ring-2 ring-brand/40' : ''
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-bold text-fg">{c.name}</h2>
                      {c.breeder ? <p className="text-xs text-brand-text">{c.breeder}</p> : null}
                    </div>
                    <div className="flex gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        aria-label={`Duplicate cultivar ${c.name}`}
                        title="Duplicate cultivar"
                        onClick={() => openCultivar(null, c)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        aria-label={`Edit cultivar ${c.name}`}
                        title="Edit cultivar"
                        onClick={() => openCultivar(c)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-rose-700 dark:text-rose-300"
                        aria-label={`Delete cultivar ${c.name}`}
                        title="Delete cultivar"
                        onClick={() => {
                          if (window.confirm(`Delete cultivar "${c.name}"?`)) {
                            deleteCultivar.mutate(c.id);
                          }
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                  {c.lineageNotes ? <p className="text-xs text-fg-muted">{c.lineageNotes}</p> : null}
                  {c.notes ? <p className="text-xs text-fg-muted/80">{c.notes}</p> : null}
                  {c.geneticProfile ? (
                    <div className="pt-1.5">
                      <GeneticProfileSummary profile={c.geneticProfile} compact />
                    </div>
                  ) : null}
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-fg-muted">
                    {phenoCount} phenotype{phenoCount === 1 ? '' : 's'}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="min-h-8 px-2.5 text-[11px]"
                    onClick={() => openPheno(null, { cultivarId: c.id, mode: 'batch' })}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Add Phenos
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
        )
      ) : null}

      {tab === 'phenotypes' ? (
        phenotypes.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="h-6 w-6" />}
            title="No phenotypes tracked yet"
            description={
              cultivars.length > 0
                ? 'Create an individual phenotype or batch-generate numbered codes for a full seed pack.'
                : 'Add a cultivar first, then create individual or batch phenotypes for each seed expression.'
            }
            action={
              cultivars.length > 0 ? (
                <>
                  <Button size="sm" onClick={() => openPheno(null, { mode: 'single' })}>
                    <Plus className="h-4 w-4" />
                    New Phenotype
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => openPheno(null, { mode: 'batch' })}
                  >
                    <Layers className="h-4 w-4" />
                    Seed Pack Batch
                  </Button>
                </>
              ) : (
                <Button size="sm" onClick={() => setTab('cultivars')}>
                  <Dna className="h-4 w-4" />
                  Go to Cultivars
                </Button>
              )
            }
          />
        ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {phenotypes.map((p) => {
            const cult = cultivars.find((c) => c.id === p.cultivarId);
            const overrideCount = countSetProfileFields(p.geneticProfile);
            const resolved = resolveInheritedGeneticProfile([
              { source: 'cultivar', profile: cult?.geneticProfile ?? null },
              { source: 'phenotype', profile: p.geneticProfile ?? null },
            ]);
            return (
              <Card
                key={p.id}
                id={`library-item-${p.id}`}
                className={`flex items-start justify-between gap-3 ${
                  focusId === p.id ? 'border-brand ring-2 ring-brand/40' : ''
                }`}
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-base font-bold text-fg">{p.code}</span>
                    <Badge tone={verdictTone(p.verdict)}>{p.verdict}</Badge>
                    {overrideCount > 0 ? (
                      <Badge tone="emerald">
                        {overrideCount} {overrideCount === 1 ? 'override' : 'overrides'}
                      </Badge>
                    ) : null}
                  </div>
                  <div className="text-xs text-brand-text">{cult?.name ?? 'Unknown Cultivar'}</div>
                  {p.notes ? <p className="text-xs text-fg-muted">{p.notes}</p> : null}
                  {resolved.effective ? (
                    <div className="pt-0.5">
                      <GeneticProfileSummary
                        profile={resolved.effective}
                        sources={resolved.sources}
                        compact
                      />
                    </div>
                  ) : null}
                </div>
                <div className="flex gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    aria-label={`Duplicate phenotype ${p.code}`}
                    title="Duplicate phenotype with next code"
                    onClick={() => openPheno(null, { basedOnPheno: p, mode: 'single' })}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    aria-label={`Edit phenotype ${p.code}`}
                    title="Edit phenotype"
                    onClick={() => openPheno(p)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-rose-700 dark:text-rose-300"
                    aria-label={`Delete phenotype ${p.code}`}
                    title="Delete phenotype"
                    onClick={() => {
                      if (window.confirm(`Delete phenotype "${p.code}"?`)) {
                        deletePheno.mutate(p.id);
                      }
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
        )
      ) : null}

      {tab === 'runs' ? (
        runs.length === 0 ? (
          <EmptyState
            icon={<Calendar className="h-6 w-6" />}
            title="No grow runs yet"
            description="Group plants into seasonal or cycle-based grow runs to compare yields and scores side-by-side."
            action={
              <Button size="sm" onClick={() => openRun(null)}>
                <Plus className="h-4 w-4" />
                New Grow Run
              </Button>
            }
          />
        ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {runs.map((r) => (
            <Card key={r.id} className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h2 className="font-bold text-fg">{r.name}</h2>
                  <Badge tone={r.status === 'active' ? 'emerald' : 'neutral'}>{r.status}</Badge>
                </div>
                <div className="text-xs text-fg-muted">
                  Started {new Date(r.startedAt).toLocaleDateString()}
                </div>
                {r.notes ? <p className="text-xs text-fg-muted">{r.notes}</p> : null}
              </div>
              <div className="flex gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  aria-label={`Edit grow run ${r.name}`}
                  title="Edit grow run"
                  onClick={() => openRun(r)}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-rose-700 dark:text-rose-300"
                  aria-label={`Delete grow run ${r.name}`}
                  title="Delete grow run"
                  onClick={() => {
                    if (window.confirm(`Delete grow run "${r.name}"? Plants will stay intact.`)) {
                      deleteRun.mutate(r.id);
                    }
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
        )
      ) : null}

      {/* Cultivar Modal */}
      <ModalDialog
        open={cultivarModal.open}
        onClose={() => setCultivarModal({ open: false, editing: null })}
        title={cultivarModal.editing ? 'Edit Cultivar' : 'New Cultivar'}
        subtitle="Fields marked with * are required"
        variant="center"
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!cName.trim()) {
              setFormErrors({ cName: 'Enter a strain / cultivar name.' });
              return;
            }
            setFormErrors({});
            saveCultivar.mutate();
          }}
          className="space-y-3"
        >
          {formErrors.cName ? <FormAlert tone="error" message={formErrors.cName} /> : null}
          {!cultivarModal.editing && cultivars.length > 0 ? (
            <FormField
              label="Copy details from existing cultivar"
              htmlFor="cultivar-template"
              helperText="Optional: pre-fill breeder, lineage, and notes from an existing cultivar."
            >
              <Select
                id="cultivar-template"
                value={cTemplateId}
                onChange={(e) => handleSelectCultivarTemplate(e.target.value)}
              >
                <option value="">Start blank</option>
                {cultivars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.breeder ? ` (${c.breeder})` : ''}
                  </option>
                ))}
              </Select>
            </FormField>
          ) : null}
          <FormField label="Cultivar / Strain Name" htmlFor="cultivar-name" required error={formErrors.cName}>
            <Input
              id="cultivar-name"
              name="name"
              required
              error={Boolean(formErrors.cName)}
              value={cName}
              onChange={(e) => {
                setCName(e.target.value);
                setFormErrors({});
              }}
              placeholder="Blue Dream F2"
            />
          </FormField>
          <FormField label="Breeder / Source" htmlFor="cultivar-breeder">
            <Input
              id="cultivar-breeder"
              name="breeder"
              value={cBreeder}
              onChange={(e) => setCBreeder(e.target.value)}
            />
          </FormField>
          <FormField label="Genetic Lineage" htmlFor="cultivar-lineage">
            <Input
              id="cultivar-lineage"
              name="lineageNotes"
              value={cLineage}
              onChange={(e) => setCLineage(e.target.value)}
              placeholder="Parent A x Parent B"
            />
          </FormField>
          <FormField label="Notes" htmlFor="cultivar-notes">
            <Textarea
              id="cultivar-notes"
              name="notes"
              rows={2}
              value={cNotes}
              onChange={(e) => setCNotes(e.target.value)}
            />
          </FormField>
          <GeneticProfileEditor
            key={`cultivar-${cultivarModal.editing?.id ?? 'new'}-${cTemplateId}`}
            mode="baseline"
            value={cProfile}
            onChange={setCProfile}
          />
          <Button type="submit" className="w-full" disabled={saveCultivar.isPending}>
            Save Cultivar
          </Button>
        </form>
      </ModalDialog>

      {/* Phenotype Modal */}
      <ModalDialog
        open={phenoModal.open}
        onClose={() => setPhenoModal({ open: false, editing: null })}
        title={
          phenoModal.editing
            ? 'Edit Phenotype'
            : pMode === 'batch'
              ? 'Batch Create Phenotypes (Seed Pack)'
              : 'New Phenotype'
        }
        subtitle={
          !phenoModal.editing && pMode === 'batch'
            ? 'Generate numbered phenotypes for each seed started from a cultivar'
            : 'Fields marked with * are required'
        }
        variant="center"
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const next: Record<string, string> = {};
            if (!phenoModal.editing && !effectivePhenoCultivarId) {
              next.pCultivarId = 'Create a cultivar first before adding a phenotype.';
            }
            if (phenoModal.editing || pMode === 'single') {
              if (!pCode.trim()) next.pCode = 'Enter a short phenotype code (e.g. BD-04).';
            } else {
              if (!pBatchPrefix.trim()) {
                next.pBatchPrefix = 'Enter a code prefix (e.g. BD-).';
              }
              if (!Number.isInteger(parsedBatchStart) || parsedBatchStart < 1) {
                next.pBatchStart = 'Start # must be 1 or higher.';
              }
              if (!Number.isInteger(parsedBatchCount) || parsedBatchCount < 1 || parsedBatchCount > 50) {
                next.pBatchCount = 'Enter between 1 and 50 seeds.';
              }
              if (batchPreview.conflicts.length > 0) {
                next.pBatchConflict = `These codes already exist for this cultivar: ${batchPreview.conflicts.slice(0, 5).join(', ')}`;
              }
            }
            if (Object.keys(next).length > 0) {
              setFormErrors(next);
              return;
            }
            setFormErrors({});
            savePheno.mutate();
          }}
          className="space-y-3"
        >
          {Object.keys(formErrors).length > 0 ? (
            <FormAlert
              tone="error"
              message={formErrors.pBatchConflict || 'Please complete the required fields below.'}
            />
          ) : null}

          {!phenoModal.editing ? (
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Creation mode">
              <Button
                type="button"
                size="sm"
                variant={pMode === 'single' ? 'primary' : 'secondary'}
                aria-pressed={pMode === 'single'}
                onClick={() => {
                  setPMode('single');
                  setFormErrors({});
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Single Phenotype
              </Button>
              <Button
                type="button"
                size="sm"
                variant={pMode === 'batch' ? 'primary' : 'secondary'}
                aria-pressed={pMode === 'batch'}
                onClick={() => {
                  setPMode('batch');
                  setFormErrors({});
                }}
              >
                <Layers className="h-3.5 w-3.5" />
                Seed Pack (Batch)
              </Button>
            </div>
          ) : null}

          {!phenoModal.editing ? (
            <FormField label="Cultivar" htmlFor="pheno-cultivar" required error={formErrors.pCultivarId}>
              <Select
                id="pheno-cultivar"
                name="cultivarId"
                error={Boolean(formErrors.pCultivarId)}
                value={effectivePhenoCultivarId}
                onChange={(e) => {
                  const nextCultivarId = e.target.value;
                  setPCultivarId(nextCultivarId);
                  setFormErrors((prev) => ({ ...prev, pCultivarId: '', pBatchConflict: '' }));
                  applyCultivarSuggestions(nextCultivarId, pMode === 'single');
                }}
              >
                {cultivars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </FormField>
          ) : null}

          {!phenoModal.editing && (phenotypes.length > 0 || selectedPhenoCultivar) ? (
            <FormField
              label="Copy details from"
              htmlFor="pheno-template"
              helperText="Optional: pre-fill verdict and notes from an existing phenotype or cultivar."
            >
              <Select
                id="pheno-template"
                value={pTemplateKey}
                onChange={(e) => handleSelectPhenoTemplate(e.target.value)}
              >
                <option value="">None (start fresh)</option>
                {selectedPhenoCultivar ? (
                  <optgroup label="Selected Cultivar">
                    <option value="__cultivar__">
                      Copy cultivar details ({selectedPhenoCultivar.name})
                    </option>
                  </optgroup>
                ) : null}
                {phenotypes.length > 0 ? (
                  <optgroup label="Existing Phenotypes">
                    {phenotypes.map((p) => {
                      const cult = cultivars.find((c) => c.id === p.cultivarId);
                      return (
                        <option key={p.id} value={`pheno:${p.id}`}>
                          {p.code} — {cult?.name ?? 'Unknown Cultivar'}
                        </option>
                      );
                    })}
                  </optgroup>
                ) : null}
              </Select>
            </FormField>
          ) : null}

          {phenoModal.editing || pMode === 'single' ? (
            <div className="grid grid-cols-2 gap-2">
              <FormField label="Pheno Code" htmlFor="pheno-code" required error={formErrors.pCode}>
                <Input
                  id="pheno-code"
                  name="code"
                  required
                  autoCorrect="off"
                  spellCheck={false}
                  error={Boolean(formErrors.pCode)}
                  value={pCode}
                  onChange={(e) => {
                    setPCode(e.target.value);
                    setFormErrors((prev) => ({ ...prev, pCode: '' }));
                  }}
                  placeholder="BD-04"
                />
              </FormField>
              <FormField label="Verdict" htmlFor="pheno-verdict">
                <Select
                  id="pheno-verdict"
                  name="verdict"
                  value={pVerdict}
                  onChange={(e) => setPVerdict(e.target.value as PhenoVerdict)}
                >
                  {PHENO_VERDICTS.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <FormField
                  label="Code Prefix"
                  htmlFor="pheno-batch-prefix"
                  required
                  error={formErrors.pBatchPrefix}
                >
                  <Input
                    id="pheno-batch-prefix"
                    name="prefix"
                    required
                    autoCorrect="off"
                    spellCheck={false}
                    error={Boolean(formErrors.pBatchPrefix)}
                    value={pBatchPrefix}
                    onChange={(e) => {
                      setPBatchPrefix(e.target.value);
                      setFormErrors((prev) => ({ ...prev, pBatchPrefix: '', pBatchConflict: '' }));
                    }}
                    placeholder="BD-"
                  />
                </FormField>
                <FormField
                  label="Start #"
                  htmlFor="pheno-batch-start"
                  required
                  error={formErrors.pBatchStart}
                >
                  <Input
                    id="pheno-batch-start"
                    name="startNumber"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={99999}
                    required
                    error={Boolean(formErrors.pBatchStart)}
                    value={pBatchStart}
                    onChange={(e) => {
                      setPBatchStart(e.target.value);
                      setFormErrors((prev) => ({ ...prev, pBatchStart: '', pBatchConflict: '' }));
                    }}
                  />
                </FormField>
                <FormField
                  label="Seeds"
                  htmlFor="pheno-batch-count"
                  required
                  error={formErrors.pBatchCount}
                >
                  <Input
                    id="pheno-batch-count"
                    name="count"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={50}
                    required
                    error={Boolean(formErrors.pBatchCount)}
                    value={pBatchCount}
                    onChange={(e) => {
                      setPBatchCount(e.target.value);
                      setFormErrors((prev) => ({ ...prev, pBatchCount: '', pBatchConflict: '' }));
                    }}
                  />
                </FormField>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-fg-muted">Pack size:</span>
                {SEED_PACK_PRESETS.map((size) => (
                  <Button
                    key={size}
                    type="button"
                    size="sm"
                    variant={parsedBatchCount === size ? 'primary' : 'secondary'}
                    className="min-h-7 px-2.5 text-[11px]"
                    onClick={() => {
                      setPBatchCount(String(size));
                      setFormErrors((prev) => ({ ...prev, pBatchCount: '', pBatchConflict: '' }));
                    }}
                  >
                    {size}
                  </Button>
                ))}
              </div>

              {batchPreview.codes.length > 0 ? (
                <div
                  role="status"
                  className="rounded-xl border border-border-subtle bg-surface-elevated/60 px-3 py-2 text-xs text-fg-muted"
                >
                  Will create{' '}
                  <strong className="text-fg">
                    {batchPreview.codes.length} phenotype{batchPreview.codes.length === 1 ? '' : 's'}
                  </strong>
                  :{' '}
                  <span className="font-mono text-fg">
                    {batchPreview.codes.length <= 5
                      ? batchPreview.codes.join(', ')
                      : `${batchPreview.codes.slice(0, 3).join(', ')} … ${batchPreview.codes[batchPreview.codes.length - 1]}`}
                  </span>
                </div>
              ) : null}

              {batchPreview.conflicts.length > 0 ? (
                <FormAlert
                  tone="warning"
                  message={`Code conflict: ${batchPreview.conflicts.slice(0, 5).join(', ')} already exist for this cultivar. Adjust Start # or Prefix.`}
                />
              ) : null}

              <FormField label="Initial Verdict" htmlFor="pheno-batch-verdict">
                <Select
                  id="pheno-batch-verdict"
                  name="verdict"
                  value={pVerdict}
                  onChange={(e) => setPVerdict(e.target.value as PhenoVerdict)}
                >
                  {PHENO_VERDICTS.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>
          )}

          <FormField
            label={!phenoModal.editing && pMode === 'batch' ? 'Shared Summary Notes' : 'Summary Notes'}
            htmlFor="pheno-notes"
          >
            <Textarea
              id="pheno-notes"
              name="notes"
              rows={2}
              value={pNotes}
              onChange={(e) => setPNotes(e.target.value)}
              placeholder={
                !phenoModal.editing && pMode === 'batch'
                  ? 'e.g. 10-pack feminized seeds popped Dec 2026'
                  : undefined
              }
            />
          </FormField>

          {phenoModal.editing || pMode === 'single' ? (
            <GeneticProfileEditor
              key={`pheno-${phenoModal.editing?.id ?? 'new'}-${effectivePhenoCultivarId}`}
              mode="override"
              value={pProfile}
              onChange={setPProfile}
              inherited={selectedPhenoCultivar?.geneticProfile}
            />
          ) : null}

          <Button type="submit" className="w-full" disabled={savePheno.isPending}>
            {phenoModal.editing
              ? 'Save Phenotype'
              : pMode === 'batch'
                ? `Create ${Number.isInteger(parsedBatchCount) && parsedBatchCount > 0 ? parsedBatchCount : ''} Phenotype${parsedBatchCount === 1 ? '' : 's'}`
                : 'Save Phenotype'}
          </Button>
        </form>
      </ModalDialog>

      {/* Grow Run Modal */}
      <ModalDialog
        open={runModal.open}
        onClose={() => setRunModal({ open: false, editing: null })}
        title={runModal.editing ? 'Edit Grow Run' : 'New Grow Run'}
        subtitle="Fields marked with * are required"
        variant="center"
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!rName.trim()) {
              setFormErrors({ rName: 'Enter a grow run name (e.g. Winter 2026 Hunt).' });
              return;
            }
            setFormErrors({});
            saveRun.mutate();
          }}
          className="space-y-3"
        >
          {formErrors.rName ? <FormAlert tone="error" message={formErrors.rName} /> : null}
          <FormField label="Run Name" htmlFor="run-name" required error={formErrors.rName}>
            <Input
              id="run-name"
              name="name"
              required
              error={Boolean(formErrors.rName)}
              value={rName}
              onChange={(e) => {
                setRName(e.target.value);
                setFormErrors({});
              }}
              placeholder="Winter 2026 Hunt"
            />
          </FormField>
          <FormField label="Status" htmlFor="run-status">
            <Select
              id="run-status"
              name="status"
              value={rStatus}
              onChange={(e) => setRStatus(e.target.value as RunStatus)}
            >
              {RUN_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Notes" htmlFor="run-notes">
            <Textarea
              id="run-notes"
              name="notes"
              rows={2}
              value={rNotes}
              onChange={(e) => setRNotes(e.target.value)}
            />
          </FormField>
          <Button type="submit" className="w-full" disabled={saveRun.isPending}>
            Save Grow Run
          </Button>
        </form>
      </ModalDialog>
    </div>
  );
}
