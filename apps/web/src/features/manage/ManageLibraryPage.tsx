import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Dna, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  PHENO_VERDICTS,
  RUN_STATUSES,
  type Cultivar,
  type GrowRun,
  type PhenoVerdict,
  type Phenotype,
  type RunStatus,
} from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { ModalDialog } from '../../components/ui/ModalDialog';
import {
  Badge,
  Button,
  Card,
  Input,
  Select,
  Textarea,
  verdictTone,
} from '../../components/ui/primitives';

type TabKey = 'cultivars' | 'phenotypes' | 'runs';

export function ManageLibraryPage() {
  const { repository, mode } = useRepository();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabKey>('cultivars');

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
  const [cName, setCName] = useState('');
  const [cBreeder, setCBreeder] = useState('');
  const [cLineage, setCLineage] = useState('');
  const [cNotes, setCNotes] = useState('');

  // Phenotype modal state
  const [phenoModal, setPhenoModal] = useState<{ open: boolean; editing: Phenotype | null }>({
    open: false,
    editing: null,
  });
  const [pCultivarId, setPCultivarId] = useState('');
  const [pCode, setPCode] = useState('');
  const [pVerdict, setPVerdict] = useState<PhenoVerdict>('evaluating');
  const [pNotes, setPNotes] = useState('');

  // Grow Run modal state
  const [runModal, setRunModal] = useState<{ open: boolean; editing: GrowRun | null }>({
    open: false,
    editing: null,
  });
  const [rName, setRName] = useState('');
  const [rStatus, setRStatus] = useState<RunStatus>('active');
  const [rNotes, setRNotes] = useState('');

  function openCultivar(editing: Cultivar | null) {
    setCName(editing?.name ?? '');
    setCBreeder(editing?.breeder ?? '');
    setCLineage(editing?.lineageNotes ?? '');
    setCNotes(editing?.notes ?? '');
    setCultivarModal({ open: true, editing });
  }

  function openPheno(editing: Phenotype | null) {
    setPCultivarId(editing?.cultivarId ?? cultivars[0]?.id ?? '');
    setPCode(editing?.code ?? '');
    setPVerdict(editing?.verdict ?? 'evaluating');
    setPNotes(editing?.notes ?? '');
    setPhenoModal({ open: true, editing });
  }

  function openRun(editing: GrowRun | null) {
    setRName(editing?.name ?? '');
    setRStatus(editing?.status ?? 'active');
    setRNotes(editing?.notes ?? '');
    setRunModal({ open: true, editing });
  }

  const saveCultivar = useMutation({
    mutationFn: () => {
      const payload = {
        name: cName.trim(),
        breeder: cBreeder.trim() || null,
        lineageNotes: cLineage.trim() || null,
        notes: cNotes.trim() || null,
      };
      return cultivarModal.editing
        ? repository.updateCultivar(cultivarModal.editing.id, payload)
        : repository.createCultivar(payload);
    },
    onSuccess: () => {
      setCultivarModal({ open: false, editing: null });
      queryClient.invalidateQueries({ queryKey: ['cultivars'] });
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
    mutationFn: () =>
      phenoModal.editing
        ? repository.updatePhenotype(phenoModal.editing.id, {
            code: pCode.trim(),
            verdict: pVerdict,
            notes: pNotes.trim() || null,
          })
        : repository.createPhenotype({
            cultivarId: pCultivarId || cultivars[0]?.id || '',
            code: pCode.trim(),
            verdict: pVerdict,
            notes: pNotes.trim() || null,
          }),
    onSuccess: () => {
      setPhenoModal({ open: false, editing: null });
      queryClient.invalidateQueries({ queryKey: ['phenotypes'] });
      queryClient.invalidateQueries({ queryKey: ['phenoComparison'] });
      toast.success('Phenotype saved');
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-fg">Genetics &amp; Runs Library</h1>
          <p className="text-xs text-fg-muted">
            Full Create, Edit, and Delete management for Cultivars, Phenotypes, and Grow Runs
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => {
            if (tab === 'cultivars') openCultivar(null);
            else if (tab === 'phenotypes') openPheno(null);
            else openRun(null);
          }}
        >
          <Plus className="h-4 w-4" />
          New {tab === 'cultivars' ? 'Cultivar' : tab === 'phenotypes' ? 'Phenotype' : 'Grow Run'}
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Button
          size="sm"
          variant={tab === 'cultivars' ? 'primary' : 'secondary'}
          onClick={() => setTab('cultivars')}
        >
          <Dna className="h-4 w-4" />
          Cultivars ({cultivars.length})
        </Button>
        <Button
          size="sm"
          variant={tab === 'phenotypes' ? 'primary' : 'secondary'}
          onClick={() => setTab('phenotypes')}
        >
          <Sparkles className="h-4 w-4" />
          Phenotypes ({phenotypes.length})
        </Button>
        <Button
          size="sm"
          variant={tab === 'runs' ? 'primary' : 'secondary'}
          onClick={() => setTab('runs')}
        >
          <Calendar className="h-4 w-4" />
          Grow Runs ({runs.length})
        </Button>
      </div>

      {tab === 'cultivars' ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {cultivars.map((c) => (
            <Card key={c.id} className="flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-bold text-fg">{c.name}</h2>
                    {c.breeder ? <p className="text-xs text-emerald-300">{c.breeder}</p> : null}
                  </div>
                  <div className="flex gap-1">
                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openCultivar(c)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-rose-300"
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
              </div>
              <div className="text-[11px] text-fg-muted">
                {phenotypes.filter((p) => p.cultivarId === c.id).length} phenotype(s)
              </div>
            </Card>
          ))}
        </div>
      ) : null}

      {tab === 'phenotypes' ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {phenotypes.map((p) => {
            const cult = cultivars.find((c) => c.id === p.cultivarId);
            return (
              <Card key={p.id} className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-base font-bold text-fg">{p.code}</span>
                    <Badge tone={verdictTone(p.verdict)}>{p.verdict}</Badge>
                  </div>
                  <div className="text-xs text-emerald-300">{cult?.name ?? 'Unknown Cultivar'}</div>
                  {p.notes ? <p className="text-xs text-fg-muted">{p.notes}</p> : null}
                </div>
                <div className="flex gap-1">
                  <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openPheno(p)}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-rose-300"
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
      ) : null}

      {tab === 'runs' ? (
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
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openRun(r)}>
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-rose-300"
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
      ) : null}

      {/* Cultivar Modal */}
      <ModalDialog
        open={cultivarModal.open}
        onClose={() => setCultivarModal({ open: false, editing: null })}
        title={cultivarModal.editing ? 'Edit Cultivar' : 'New Cultivar'}
        variant="center"
      >
        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Name</label>
            <Input value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Blue Dream F2" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Breeder / Source</label>
            <Input value={cBreeder} onChange={(e) => setCBreeder(e.target.value)} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Genetic Lineage</label>
            <Input value={cLineage} onChange={(e) => setCLineage(e.target.value)} placeholder="Parent A x Parent B" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Notes</label>
            <Textarea rows={2} value={cNotes} onChange={(e) => setCNotes(e.target.value)} />
          </div>
          <Button className="w-full" disabled={!cName.trim() || saveCultivar.isPending} onClick={() => saveCultivar.mutate()}>
            Save Cultivar
          </Button>
        </div>
      </ModalDialog>

      {/* Phenotype Modal */}
      <ModalDialog
        open={phenoModal.open}
        onClose={() => setPhenoModal({ open: false, editing: null })}
        title={phenoModal.editing ? 'Edit Phenotype' : 'New Phenotype'}
        variant="center"
      >
        <div className="space-y-3">
          {!phenoModal.editing ? (
            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-muted">Cultivar</label>
              <Select value={pCultivarId} onChange={(e) => setPCultivarId(e.target.value)}>
                {cultivars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-muted">Pheno Code</label>
              <Input value={pCode} onChange={(e) => setPCode(e.target.value)} placeholder="BD-04" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-muted">Verdict</label>
              <Select value={pVerdict} onChange={(e) => setPVerdict(e.target.value as PhenoVerdict)}>
                {PHENO_VERDICTS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Summary Notes</label>
            <Textarea rows={2} value={pNotes} onChange={(e) => setPNotes(e.target.value)} />
          </div>
          <Button className="w-full" disabled={!pCode.trim() || savePheno.isPending} onClick={() => savePheno.mutate()}>
            Save Phenotype
          </Button>
        </div>
      </ModalDialog>

      {/* Grow Run Modal */}
      <ModalDialog
        open={runModal.open}
        onClose={() => setRunModal({ open: false, editing: null })}
        title={runModal.editing ? 'Edit Grow Run' : 'New Grow Run'}
        variant="center"
      >
        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Run Name</label>
            <Input value={rName} onChange={(e) => setRName(e.target.value)} placeholder="Winter 2026 Hunt" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Status</label>
            <Select value={rStatus} onChange={(e) => setRStatus(e.target.value as RunStatus)}>
              {RUN_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Notes</label>
            <Textarea rows={2} value={rNotes} onChange={(e) => setRNotes(e.target.value)} />
          </div>
          <Button className="w-full" disabled={!rName.trim() || saveRun.isPending} onClick={() => saveRun.mutate()}>
            Save Grow Run
          </Button>
        </div>
      </ModalDialog>
    </div>
  );
}
