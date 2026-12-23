import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Clock,
  Crown,
  Droplets,
  FlaskConical,
  Leaf,
  MoveRight,
  Plus,
  QrCode,
  Scissors,
  ShieldAlert,
  Sparkles,
  StickyNote,
  Unlink,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  PLANT_STAGES,
  computeDaysToRoot,
  computeFloweringDays,
  type EventType,
  type PlantStage,
  type PlantSummary,
} from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { formatRelativeTime, toLocalDatetimeInputValue } from '../../lib/cn';
import {
  Badge,
  Button,
  Card,
  Input,
  Select,
  Textarea,
  getGenerationVisuals,
  roleTone,
  stageTone,
  verdictTone,
} from '../../components/ui/primitives';
import { TakeClonesWizard } from './TakeClonesWizard';
import { PhotoCaptureButton } from '../photos/PhotoCaptureButton';

type ActiveActionPanel =
  | null
  | 'feed'
  | 'move_zone'
  | 'stage_change'
  | 'note'
  | 'issue'
  | 'defoliate_train'
  | 'ipm_spray';

export function TagResolverPage() {
  const { tagCode = '' } = useParams();
  const { repository, mode } = useRepository();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { data: resolution, isLoading } = useQuery({
    queryKey: ['tagResolve', tagCode, mode],
    queryFn: () => repository.resolveTag(tagCode),
    enabled: Boolean(tagCode),
  });

  const { data: presets = [] } = useQuery({
    queryKey: ['feedPresets', mode],
    queryFn: () => repository.listFeedPresets(false),
  });
  const { data: zones = [] } = useQuery({
    queryKey: ['zones', mode],
    queryFn: () => repository.listZones(),
  });
  const { data: allPlants = [] } = useQuery({
    queryKey: ['plants', 'active', mode],
    queryFn: () => repository.listPlants({ status: 'active' }),
  });
  const { data: cultivars = [] } = useQuery({
    queryKey: ['cultivars', mode],
    queryFn: () => repository.listCultivars(),
  });
  const { data: phenotypes = [] } = useQuery({
    queryKey: ['phenotypes', mode],
    queryFn: () => repository.listPhenotypes(),
  });

  const [activePanel, setActivePanel] = useState<ActiveActionPanel>(null);
  const [noteText, setNoteText] = useState('');
  const [showTimeOverride, setShowTimeOverride] = useState(false);
  const [customTimeLocal, setCustomTimeLocal] = useState(() => toLocalDatetimeInputValue());
  const [cloneWizardOpen, setCloneWizardOpen] = useState(false);
  const [cloneMother, setCloneMother] = useState<PlantSummary | null>(null);
  const [showReleasePrompt, setShowReleasePrompt] = useState(false);

  // Unassigned tag state
  const [unassignedTab, setUnassignedTab] = useState<'assign' | 'create' | 'clone'>('assign');
  const [plantSearch, setPlantSearch] = useState('');
  const [newPlantName, setNewPlantName] = useState('');
  const [newPhenotypeId, setNewPhenotypeId] = useState('');
  const [newZoneId, setNewZoneId] = useState('');

  const plant = resolution?.plant ?? null;

  function getOccurredAtIso(): string | undefined {
    if (!showTimeOverride || !customTimeLocal) return undefined;
    const parsed = new Date(customTimeLocal);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
  }

  const logEventMutation = useMutation({
    mutationFn: (payload: {
      eventType: EventType;
      feedPresetId?: string | null;
      toZoneId?: string | null;
      toStage?: PlantStage | null;
      notes?: string | null;
    }) => {
      if (!plant) throw new Error('No plant bound to tag');
      return repository.createPlantEvent({
        plantInstanceId: plant.id,
        eventType: payload.eventType,
        feedPresetId: payload.feedPresetId,
        toZoneId: payload.toZoneId,
        toStage: payload.toStage,
        notes: payload.notes,
        occurredAt: getOccurredAtIso(),
      });
    },
    onSuccess: (createdEvent, vars) => {
      queryClient.invalidateQueries({ queryKey: ['tagResolve', tagCode] });
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      queryClient.invalidateQueries({ queryKey: ['zones'] });
      queryClient.invalidateQueries({ queryKey: ['events', plant?.id] });

      setActivePanel(null);
      setNoteText('');

      if (vars.eventType === 'stage_change' && (vars.toStage === 'dry' || vars.toStage === 'cure')) {
        setShowReleasePrompt(true);
      }

      toast.success(`Logged ${vars.eventType.replace('_', ' ')} for ${plant?.displayName}`, {
        action: {
          label: 'Undo',
          onClick: () => {
            void repository.deletePlantEvent(createdEvent.id).then(() => {
              queryClient.invalidateQueries({ queryKey: ['events', plant?.id] });
              queryClient.invalidateQueries({ queryKey: ['zones'] });
              toast.message('Event undone');
            });
          },
        },
      });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to log action');
    },
  });

  const assignMutation = useMutation({
    mutationFn: (plantInstanceId: string) =>
      repository.assignTag(tagCode, { plantInstanceId, forceReassign: false }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tagResolve', tagCode] });
      queryClient.invalidateQueries({ queryKey: ['tags'] });
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      toast.success(`Assigned ${tagCode.toUpperCase()}`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to assign tag'),
  });

  const releaseMutation = useMutation({
    mutationFn: () => repository.releaseTag(tagCode),
    onSuccess: () => {
      setShowReleasePrompt(false);
      queryClient.invalidateQueries({ queryKey: ['tagResolve', tagCode] });
      queryClient.invalidateQueries({ queryKey: ['tags'] });
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      toast.success(`Released ${tagCode.toUpperCase()} back to the unassigned pool`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to release tag'),
  });

  const createAndBindMutation = useMutation({
    mutationFn: () =>
      repository.createPlant({
        displayName: newPlantName.trim(),
        phenotypeId: newPhenotypeId || phenotypes[0]?.id || '',
        zoneId: newZoneId || zones[0]?.id || '',
        originType: 'seed',
        stage: 'germination',
        role: 'hunt',
        sex: 'unknown',
        status: 'active',
        tagCode: tagCode.toUpperCase(),
      }),
    onSuccess: () => {
      setNewPlantName('');
      queryClient.invalidateQueries({ queryKey: ['tagResolve', tagCode] });
      queryClient.invalidateQueries({ queryKey: ['tags'] });
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      queryClient.invalidateQueries({ queryKey: ['zones'] });
      toast.success(`Created plant and bound ${tagCode.toUpperCase()}`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to create plant'),
  });

  if (isLoading || !resolution) {
    return (
      <div className="space-y-4">
        <Card className="animate-pulse py-10 text-center text-sm text-fg-muted">
          Resolving QR tag <span className="font-mono">{tagCode.toUpperCase()}</span>…
        </Card>
      </div>
    );
  }

  // --- ASSIGNED TAG: 1-TAP QUICK-ACTION SHEET ---
  if (resolution.status === 'assigned' && plant) {
    const flowerDays = computeFloweringDays(plant);
    const rootDays = computeDaysToRoot(plant);

    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Card className="space-y-3 border-brand-border">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="emerald" className="font-mono">
                  <QrCode className="h-3 w-3" />
                  {resolution.tag.tagCode}
                </Badge>
                <Badge tone={stageTone(plant.stage)}>
                  {plant.stage}
                  {plant.stage === 'flower' && flowerDays !== null ? ` Day ${flowerDays}` : ''}
                </Badge>
                <Badge tone={roleTone(plant.role)}>
                  {plant.role === 'mother' ? <Crown className="h-3 w-3" /> : null}
                  {plant.role}
                </Badge>
                <Badge tone={getGenerationVisuals(plant.generation).badgeTone}>
                  {getGenerationVisuals(plant.generation).label}
                </Badge>
                <Badge
                  tone={verdictTone(plant.phenotypeVerdict)}
                  title={`Phenotype verdict: ${plant.phenotypeVerdict}`}
                >
                  {plant.phenotypeVerdict}
                </Badge>
              </div>
              <h1 className="mt-2 truncate text-xl font-bold text-fg">{plant.displayName}</h1>
              <p className="text-xs text-fg-muted">
                {plant.cultivarName} · <span className="font-mono">{plant.phenotypeCode}</span> · Gen{' '}
                {plant.generation} · {plant.zoneName}
                {rootDays !== null ? ` · Rooted in ${rootDays}d` : ''}
              </p>
            </div>
            <Link
              to={`/plants/${plant.id}`}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-border-subtle bg-surface-elevated px-3 py-2 text-xs font-medium text-fg hover:border-brand-border"
            >
              Details
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {showReleasePrompt ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs">
              <span className="text-amber-900 dark:text-amber-200">
                Plant moved to harvest/dry. Release <strong>{resolution.tag.tagCode}</strong> for reuse?
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => releaseMutation.mutate()}
                  disabled={releaseMutation.isPending}
                >
                  <Unlink className="h-3.5 w-3.5" />
                  Release QR Tag
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setShowReleasePrompt(false)}>
                  Keep
                </Button>
              </div>
            </div>
          ) : null}

          {/* 1-Tap Quick Actions Grid */}
          <div className="grid grid-cols-2 gap-2.5 pt-1 sm:grid-cols-3">
            <Button
              size="lg"
              disabled={logEventMutation.isPending}
              onClick={() => logEventMutation.mutate({ eventType: 'water' })}
            >
              <Droplets className="h-4 w-4" />
              Water
            </Button>

            <Button
              size="lg"
              variant={activePanel === 'feed' ? 'primary' : 'secondary'}
              onClick={() => setActivePanel(activePanel === 'feed' ? null : 'feed')}
            >
              <FlaskConical className="h-4 w-4 text-brand-text" />
              Feed
            </Button>

            <Button
              size="lg"
              variant="secondary"
              onClick={() => {
                setCloneMother(plant);
                setCloneWizardOpen(true);
              }}
            >
              <Scissors className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              Take Clones
            </Button>

            <Button
              variant={activePanel === 'defoliate_train' ? 'primary' : 'secondary'}
              onClick={() =>
                setActivePanel(activePanel === 'defoliate_train' ? null : 'defoliate_train')
              }
            >
              <Leaf className="h-4 w-4 text-brand-text" />
              Defoliate/Train
            </Button>

            <Button
              variant={activePanel === 'ipm_spray' ? 'primary' : 'secondary'}
              onClick={() => setActivePanel(activePanel === 'ipm_spray' ? null : 'ipm_spray')}
            >
              <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-300" />
              IPM / Spray
            </Button>

            <Button
              variant={activePanel === 'move_zone' ? 'primary' : 'secondary'}
              onClick={() => setActivePanel(activePanel === 'move_zone' ? null : 'move_zone')}
            >
              <MoveRight className="h-4 w-4 text-violet-600 dark:text-violet-300" />
              Move Zone
            </Button>

            <Button
              variant={activePanel === 'stage_change' ? 'primary' : 'secondary'}
              onClick={() => setActivePanel(activePanel === 'stage_change' ? null : 'stage_change')}
            >
              <Sparkles className="h-4 w-4 text-violet-600 dark:text-violet-300" />
              Stage Change
            </Button>

            <Button
              variant={activePanel === 'note' ? 'primary' : 'secondary'}
              onClick={() => setActivePanel(activePanel === 'note' ? null : 'note')}
            >
              <StickyNote className="h-4 w-4 text-fg-muted" />
              Quick Note
            </Button>

            <Button
              variant={activePanel === 'issue' ? 'danger' : 'secondary'}
              onClick={() => setActivePanel(activePanel === 'issue' ? null : 'issue')}
            >
              <ShieldAlert className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              Log Issue
            </Button>

            <PhotoCaptureButton plantInstanceId={plant.id} label="Photo" />
          </div>

          {/* Expandable Action Sub-Panels */}
          {activePanel === 'feed' ? (
            <div className="space-y-2.5 rounded-xl border border-border-subtle bg-bg p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-fg">Select Saved Feed Preset (1 Tap)</span>
                <Link to="/presets" className="text-[11px] text-brand-text hover:underline">
                  Manage
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-2">
                {presets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={logEventMutation.isPending}
                    onClick={() =>
                      logEventMutation.mutate({
                        eventType: 'feed',
                        feedPresetId: preset.id,
                        notes: noteText.trim() || null,
                      })
                    }
                    className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface px-3.5 py-2.5 text-left transition hover:border-brand-border cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-fg">{preset.name}</div>
                      {preset.description ? (
                        <div className="truncate text-xs text-fg-muted">{preset.description}</div>
                      ) : null}
                    </div>
                    <div className="ml-2 shrink-0 text-right font-mono text-[11px] text-brand-text">
                      {preset.targetPh != null ? `pH ${preset.targetPh}` : ''}
                      {preset.targetEc != null ? ` · EC ${preset.targetEc}` : ''}
                    </div>
                  </button>
                ))}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    logEventMutation.mutate({
                      eventType: 'feed',
                      notes: noteText.trim() || 'Custom feed',
                    })
                  }
                >
                  Log Custom Feed Without Preset
                </Button>
              </div>
            </div>
          ) : null}

          {activePanel === 'move_zone' ? (
            <div className="space-y-2 rounded-xl border border-border-subtle bg-bg p-3.5">
              <div className="text-xs font-semibold text-fg">Move to Zone</div>
              <div className="grid grid-cols-2 gap-2">
                {zones.map((z) => (
                  <Button
                    key={z.id}
                    size="sm"
                    variant={z.id === plant.zoneId ? 'outline' : 'secondary'}
                    disabled={z.id === plant.zoneId || logEventMutation.isPending}
                    onClick={() =>
                      logEventMutation.mutate({ eventType: 'move_zone', toZoneId: z.id })
                    }
                  >
                    {z.name}
                    {z.id === plant.zoneId ? ' (Current)' : ''}
                  </Button>
                ))}
              </div>
            </div>
          ) : null}

          {activePanel === 'stage_change' ? (
            <div className="space-y-2 rounded-xl border border-border-subtle bg-bg p-3.5">
              <div className="text-xs font-semibold text-fg">
                Change Stage (auto-stamps Rooted / Flipped / Harvested dates)
              </div>
              <div className="grid grid-cols-3 gap-2">
                {PLANT_STAGES.map((st) => (
                  <Button
                    key={st}
                    size="sm"
                    variant={st === plant.stage ? 'outline' : 'secondary'}
                    disabled={st === plant.stage || logEventMutation.isPending}
                    onClick={() =>
                      logEventMutation.mutate({ eventType: 'stage_change', toStage: st })
                    }
                    className="capitalize"
                  >
                    {st}
                  </Button>
                ))}
              </div>
            </div>
          ) : null}

          {activePanel === 'note' ||
          activePanel === 'issue' ||
          activePanel === 'defoliate_train' ||
          activePanel === 'ipm_spray' ? (
            <div className="space-y-2.5 rounded-xl border border-border-subtle bg-bg p-3.5">
              <div className="text-xs font-semibold capitalize text-fg">
                {activePanel === 'issue' ? 'Plant Issue / Alert' : `${activePanel.replace('_', ' ')} Note`}
              </div>
              <Textarea
                rows={2}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder={
                  activePanel === 'issue'
                    ? 'Describe deficiency, tip burn, heat stress, or pest sighting...'
                    : 'Optional quick note...'
                }
              />
              <Button
                size="sm"
                variant={activePanel === 'issue' ? 'danger' : 'primary'}
                className="w-full"
                disabled={logEventMutation.isPending}
                onClick={() =>
                  logEventMutation.mutate({
                    eventType: activePanel,
                    notes: noteText.trim() || null,
                  })
                }
              >
                Save {activePanel === 'issue' ? 'Plant Issue' : activePanel.replace('_', ' ')} (NOW)
              </Button>
            </div>
          ) : null}

          {/* Unobtrusive Collapsible Back-Date Override */}
          <div className="border-t border-border-subtle pt-3">
            <button
              type="button"
              onClick={() => setShowTimeOverride((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs text-fg-muted hover:text-fg cursor-pointer"
            >
              <Clock className="h-3.5 w-3.5" />
              {showTimeOverride
                ? 'Logging with custom back-dated time (click to reset to NOW)'
                : 'Time defaults to NOW — tap to back-date'}
            </button>
            {showTimeOverride ? (
              <div className="mt-2">
                <Input
                  type="datetime-local"
                  value={customTimeLocal}
                  onChange={(e) => setCustomTimeLocal(e.target.value)}
                />
              </div>
            ) : null}
          </div>
        </Card>

        <div className="flex items-center justify-between px-1 text-xs text-fg-muted">
          <span>Assigned {formatRelativeTime(resolution.activeAssignment?.assignedAt)}</span>
          <button
            type="button"
            onClick={() => releaseMutation.mutate()}
            className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-300 hover:underline cursor-pointer"
          >
            <Unlink className="h-3.5 w-3.5" />
            Release QR Tag
          </button>
        </div>

        {cloneMother ? (
          <TakeClonesWizard
            open={cloneWizardOpen}
            onClose={() => {
              setCloneWizardOpen(false);
              setCloneMother(null);
            }}
            motherPlant={cloneMother}
          />
        ) : null}
      </div>
    );
  }

  // --- UNASSIGNED TAG: INLINE RESOLUTION SCREEN ---
  const filteredPlants = allPlants.filter((p) => {
    if (!plantSearch.trim()) return true;
    const q = plantSearch.toLowerCase();
    return (
      p.displayName.toLowerCase().includes(q) ||
      p.phenotypeCode.toLowerCase().includes(q) ||
      p.cultivarName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Card className="space-y-4 border-amber-300 dark:border-amber-500/30">
        <div>
          <Badge tone="amber" className="font-mono">
            <QrCode className="h-3 w-3" />
            {resolution.tag.tagCode} · Unassigned
          </Badge>
          <h1 className="mt-2 text-xl font-bold text-fg">Ready to Bind QR Stake</h1>
          <p className="text-xs text-fg-muted">
            Assign this physical stake to an existing plant, start a new plant, or take clones from a
            mother.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <Button
            size="sm"
            variant={unassignedTab === 'assign' ? 'primary' : 'secondary'}
            onClick={() => setUnassignedTab('assign')}
          >
            Existing Plant
          </Button>
          <Button
            size="sm"
            variant={unassignedTab === 'create' ? 'primary' : 'secondary'}
            onClick={() => setUnassignedTab('create')}
          >
            <Plus className="h-3.5 w-3.5" />
            New Plant
          </Button>
          <Button
            size="sm"
            variant={unassignedTab === 'clone' ? 'primary' : 'secondary'}
            onClick={() => setUnassignedTab('clone')}
          >
            <Scissors className="h-3.5 w-3.5" />
            Clone Mother
          </Button>
        </div>

        {unassignedTab === 'assign' ? (
          <div className="space-y-3">
            <Input
              value={plantSearch}
              onChange={(e) => setPlantSearch(e.target.value)}
              placeholder="Search active plants by name, pheno, or cultivar..."
            />
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {filteredPlants.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={assignMutation.isPending}
                  onClick={() => assignMutation.mutate(p.id)}
                  className="flex w-full items-center justify-between rounded-xl border border-border-subtle bg-bg px-3.5 py-2.5 text-left transition hover:border-brand-border cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-fg">{p.displayName}</div>
                    <div className="text-xs text-fg-muted">
                      {p.cultivarName} · {p.phenotypeCode} · {p.zoneName}
                    </div>
                  </div>
                  <Badge tone={stageTone(p.stage)}>{p.stage}</Badge>
                </button>
              ))}
              {filteredPlants.length === 0 ? (
                <p className="py-4 text-center text-xs text-fg-muted">No matching active plants.</p>
              ) : null}
            </div>
          </div>
        ) : null}

        {unassignedTab === 'create' ? (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-fg-muted">Plant Display Name</label>
              <Input
                value={newPlantName}
                onChange={(e) => setNewPlantName(e.target.value)}
                placeholder="e.g., Blue Dream #6"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-fg-muted">Phenotype</label>
                <Select
                  value={newPhenotypeId || phenotypes[0]?.id || ''}
                  onChange={(e) => setNewPhenotypeId(e.target.value)}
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
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-fg-muted">Zone</label>
                <Select
                  value={newZoneId || zones[0]?.id || ''}
                  onChange={(e) => setNewZoneId(e.target.value)}
                >
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <Button
              className="w-full"
              disabled={!newPlantName.trim() || createAndBindMutation.isPending}
              onClick={() => createAndBindMutation.mutate()}
            >
              Create Plant &amp; Bind {resolution.tag.tagCode}
            </Button>
          </div>
        ) : null}

        {unassignedTab === 'clone' ? (
          <div className="space-y-2">
            <p className="text-xs text-fg-muted">
              Choose a Mother / donor plant to spawn clones and bind{' '}
              <strong className="font-mono">{resolution.tag.tagCode}</strong> to the first cut:
            </p>
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {allPlants.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setCloneMother(p);
                    setCloneWizardOpen(true);
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-border-subtle bg-bg px-3.5 py-2.5 text-left transition hover:border-brand-border cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-semibold text-fg">{p.displayName}</div>
                    <div className="text-xs text-fg-muted">
                      Gen {p.generation} · {p.phenotypeCode} · {p.zoneName}
                    </div>
                  </div>
                  <Badge tone="sky">Take Clones</Badge>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {resolution.history.length > 0 ? (
          <div className="border-t border-border-subtle pt-3">
            <div className="mb-1.5 text-xs font-medium text-fg-muted">
              Previous Assignment History ({resolution.history.length})
            </div>
            <div className="space-y-1 text-xs text-fg-muted">
              {resolution.history.slice(0, 4).map((h) => (
                <div key={h.id} className="flex justify-between">
                  <span>{h.plantDisplayName}</span>
                  <span>Released {formatRelativeTime(h.unassignedAt)}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </Card>

      {cloneMother ? (
        <TakeClonesWizard
          open={cloneWizardOpen}
          onClose={() => {
            setCloneWizardOpen(false);
            setCloneMother(null);
            queryClient.invalidateQueries({ queryKey: ['tagResolve', tagCode] });
          }}
          motherPlant={cloneMother}
          initialTagCode={resolution.tag.tagCode}
        />
      ) : null}
    </div>
  );
}
