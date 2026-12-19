import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, QrCode, Search, Sprout } from 'lucide-react';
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
import { ModalDialog } from '../../components/ui/ModalDialog';
import {
  Badge,
  Button,
  Card,
  Input,
  Select,
  stageTone,
  verdictTone,
} from '../../components/ui/primitives';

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
  const [displayName, setDisplayName] = useState('');
  const [phenotypeId, setPhenotypeId] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [runId, setRunId] = useState('');
  const [stage, setStage] = useState<PlantStage>('germination');
  const [role, setRole] = useState<PlantRole>('hunt');
  const [sex, setSex] = useState<PlantSex>('unknown');

  // Quick Create Cultivar/Phenotype inline
  const [newCultivarName, setNewCultivarName] = useState('');
  const [newPhenoCode, setNewPhenoCode] = useState('');

  const createPlantMutation = useMutation({
    mutationFn: async () => {
      let targetPhenoId = phenotypeId || phenotypes[0]?.id;
      if (newCultivarName.trim() && newPhenoCode.trim()) {
        const cult = await repository.createCultivar({ name: newCultivarName.trim() });
        const ph = await repository.createPhenotype({
          cultivarId: cult.id,
          code: newPhenoCode.trim(),
          verdict: 'evaluating',
        });
        targetPhenoId = ph.id;
      }
      if (!targetPhenoId) throw new Error('Select or create a phenotype');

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
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      queryClient.invalidateQueries({ queryKey: ['zones'] });
      queryClient.invalidateQueries({ queryKey: ['cultivars'] });
      queryClient.invalidateQueries({ queryKey: ['phenotypes'] });
      toast.success('Plant added');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to create plant'),
  });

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

      <ModalDialog open={createOpen} onClose={() => setCreateOpen(false)} title="Add New Plant">
        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Plant Display Name</label>
            <Input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g., Blue Dream #6"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-muted">Existing Phenotype</label>
              <Select
                value={phenotypeId || phenotypes[0]?.id || ''}
                onChange={(e) => setPhenotypeId(e.target.value)}
              >
                {phenotypes.map((ph) => {
                  const cult = cultivars.find((c) => c.id === ph.cultivarId);
                  return (
                    <option key={ph.id} value={ph.id}>
                      {cult?.name ?? 'Cultivar'} — {ph.code}
                    </option>
                  );
                })}
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-muted">Zone</label>
              <Select
                value={zoneId || zones[0]?.id || ''}
                onChange={(e) => setZoneId(e.target.value)}
              >
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="rounded-xl border border-border-subtle bg-bg p-3 space-y-2">
            <div className="text-[11px] font-medium text-fg-muted">
              Or create a new Cultivar + Phenotype code inline (optional):
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input
                value={newCultivarName}
                onChange={(e) => setNewCultivarName(e.target.value)}
                placeholder="New Cultivar Name"
              />
              <Input
                value={newPhenoCode}
                onChange={(e) => setNewPhenoCode(e.target.value)}
                placeholder="Pheno Code (e.g. GG-01)"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-muted">Stage</label>
              <Select value={stage} onChange={(e) => setStage(e.target.value as PlantStage)}>
                {PLANT_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-muted">Role</label>
              <Select value={role} onChange={(e) => setRole(e.target.value as PlantRole)}>
                {PLANT_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-muted">Sex</label>
              <Select value={sex} onChange={(e) => setSex(e.target.value as PlantSex)}>
                {PLANT_SEXES.map((sx) => (
                  <option key={sx} value={sx}>
                    {sx}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Grow Run (optional)</label>
            <Select value={runId} onChange={(e) => setRunId(e.target.value)}>
              <option value="">None</option>
              {runs.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
          </div>

          <Button
            className="w-full"
            disabled={!displayName.trim() || createPlantMutation.isPending}
            onClick={() => createPlantMutation.mutate()}
          >
            Create Plant
          </Button>
        </div>
      </ModalDialog>
    </div>
  );
}
