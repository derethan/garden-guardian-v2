import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Award,
  Calendar,
  Check,
  Clock,
  Crown,
  Droplets,
  GitBranch,
  List,
  MapPin,
  Pencil,
  Plus,
  QrCode,
  Scissors,
  Sprout,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  PLANT_ROLES,
  PLANT_SEXES,
  PLANT_STAGES,
  PLANT_STATUSES,
  cleanGeneticProfile,
  computeDaysToRoot,
  computeFloweringDays,
  formatPhenoCode,
  suggestNextPhenoNumber,
  suggestPhenoPrefix,
  type EventType,
  type GeneticProfile,
  type PlantEvent,
  type PlantRole,
  type PlantSex,
  type PlantStage,
  type PlantStatus,
} from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { cn, formatRelativeTime, toLocalDatetimeInputValue } from '../../lib/cn';
import {
  TIMELINE_VIEW_STORAGE_KEY,
  formatEventLabel,
  readStoredTimelineView,
  writeStoredTimelineView,
  type TimelineViewMode,
} from '../../lib/timelinePrefs';
import {
  GeneticProfileEditor,
  GeneticProfileSummary,
  countSetProfileFields,
} from '../../components/genetics/GeneticProfileEditor';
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
  Textarea,
  getGenerationVisuals,
  roleTone,
  stageTone,
  verdictTone,
} from '../../components/ui/primitives';
import { TakeClonesWizard } from '../qr-tags/TakeClonesWizard';
import { PhotoCaptureButton } from '../photos/PhotoCaptureButton';
import { PhotoGallery } from '../photos/PhotoGallery';
import { PhenoEvaluationForm } from '../pheno-hunt/PhenoEvaluationForm';
import { LineageTreeView } from '../pheno-hunt/LineageTreeView';
import { PlantGrowthProgressionCard } from './PlantGrowthProgressionCard';
import { PlantCycleDiagram } from './PlantCycleDiagram';

type DetailTab = 'timeline' | 'evaluation' | 'lineage';

const NEW_OPTION = '__new__';

function toLocalDateInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function fromLocalDateInputValue(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parts = trimmed.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [year, month, day] = parts as [number, number, number];
  // Use local noon to avoid timezone day-shift when displaying locale dates
  const d = new Date(year, month - 1, day, 12, 0, 0, 0);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function PlantDetailPage() {
  const { plantId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { repository, mode } = useRepository();
  const queryClient = useQueryClient();

  const initialTab = (searchParams.get('tab') as DetailTab | null) ?? 'timeline';
  const [activeTab, setActiveTab] = useState<DetailTab>(
    initialTab === 'evaluation' || initialTab === 'lineage' ? initialTab : 'timeline',
  );
  const [cloneOpen, setCloneOpen] = useState(false);

  // Delete Plant modal (with optional unused phenotype/cultivar cleanup)
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteUnusedPheno, setDeleteUnusedPheno] = useState(false);
  const [deleteUnusedCultivar, setDeleteUnusedCultivar] = useState(false);

  // Edit Plant modal
  const [editPlantOpen, setEditPlantOpen] = useState(false);
  const [inlineRenaming, setInlineRenaming] = useState(false);
  const [inlineName, setInlineName] = useState('');
  const [editName, setEditName] = useState('');
  const [editCultivarId, setEditCultivarId] = useState('');
  const [editPhenotypeId, setEditPhenotypeId] = useState('');
  const [editNewCultivarName, setEditNewCultivarName] = useState('');
  const [editNewPhenoCode, setEditNewPhenoCode] = useState('');
  const [editZoneId, setEditZoneId] = useState('');
  const [editRunId, setEditRunId] = useState('');
  const [editStage, setEditStage] = useState<PlantStage>('veg');
  const [editRole, setEditRole] = useState<PlantRole>('hunt');
  const [editSex, setEditSex] = useState<PlantSex>('unknown');
  const [editStatus, setEditStatus] = useState<PlantStatus>('active');
  const [editNotes, setEditNotes] = useState('');
  const [editDatesEnabled, setEditDatesEnabled] = useState(false);
  const [editStartedAt, setEditStartedAt] = useState('');
  const [editRootedAt, setEditRootedAt] = useState('');
  const [editFlippedAt, setEditFlippedAt] = useState('');
  const [editHarvestedAt, setEditHarvestedAt] = useState('');
  const [editProfile, setEditProfile] = useState<GeneticProfile>({});
  const [editPlantError, setEditPlantError] = useState<string | undefined>();

  // Quick Trait Overrides modal
  const [traitsModalOpen, setTraitsModalOpen] = useState(false);
  const [traitsDraft, setTraitsDraft] = useState<GeneticProfile>({});

  // Edit Event modal
  const [editingEvent, setEditingEvent] = useState<PlantEvent | null>(null);
  const [editEventNotes, setEditEventNotes] = useState('');
  const [editEventTime, setEditEventTime] = useState('');

  // Timeline view mode (persisted per device) & Quick Log Event modal
  const [timelineView, setTimelineView] = useState<TimelineViewMode>(() =>
    readStoredTimelineView(),
  );
  const [logEventOpen, setLogEventOpen] = useState(false);
  const [logEventType, setLogEventType] = useState<EventType>('note');
  const [logEventPresetId, setLogEventPresetId] = useState('');
  const [logEventNotes, setLogEventNotes] = useState('');

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== TIMELINE_VIEW_STORAGE_KEY) return;
      setTimelineView(readStoredTimelineView());
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  function handleChangeTimelineView(next: TimelineViewMode) {
    setTimelineView(next);
    writeStoredTimelineView(next);
  }

  const { data: plant, isLoading } = useQuery({
    queryKey: ['plant', plantId, mode],
    queryFn: () => repository.getPlant(plantId),
    enabled: Boolean(plantId),
  });
  const { data: zones = [] } = useQuery({
    queryKey: ['zones', mode],
    queryFn: () => repository.listZones(),
  });
  const { data: runs = [] } = useQuery({
    queryKey: ['growRuns', mode],
    queryFn: () => repository.listGrowRuns(),
  });
  const { data: cultivars = [] } = useQuery({
    queryKey: ['cultivars', mode],
    queryFn: () => repository.listCultivars(),
    enabled: editPlantOpen,
  });
  const { data: phenotypes = [] } = useQuery({
    queryKey: ['phenotypes', mode],
    queryFn: () => repository.listPhenotypes(),
    enabled: editPlantOpen,
  });
  const { data: presets = [] } = useQuery({
    queryKey: ['feedPresets', mode],
    queryFn: () => repository.listFeedPresets(false),
    enabled: logEventOpen,
  });
  const { data: events = [] } = useQuery({
    queryKey: ['events', plantId, mode],
    queryFn: () => repository.listPlantEvents(plantId),
    enabled: Boolean(plantId),
  });
  const { data: photos = [] } = useQuery({
    queryKey: ['photos', plantId, mode],
    queryFn: () => repository.listPlantPhotos(plantId),
    enabled: Boolean(plantId),
  });
  const { data: lineage = [] } = useQuery({
    queryKey: ['lineage', plantId, mode],
    queryFn: () => repository.getPlantLineage(plantId),
    enabled: Boolean(plantId) && activeTab === 'lineage',
  });
  const { data: samePhenoPlants = [] } = useQuery({
    queryKey: ['plants', 'byPheno', plant?.phenotypeId, mode],
    queryFn: () => repository.listPlants({ phenotypeId: plant!.phenotypeId }),
    enabled: deleteOpen && Boolean(plant?.phenotypeId),
  });
  const { data: sameCultivarPhenos = [] } = useQuery({
    queryKey: ['phenotypes', 'byCultivar', plant?.cultivarId, mode],
    queryFn: () => repository.listPhenotypes(plant!.cultivarId),
    enabled: deleteOpen && Boolean(plant?.cultivarId),
  });

  const isLastPlantOfPheno =
    deleteOpen &&
    Boolean(plant) &&
    samePhenoPlants.length > 0 &&
    samePhenoPlants.every((p) => p.id === plant!.id);
  const isLastPhenoOfCultivar =
    isLastPlantOfPheno &&
    sameCultivarPhenos.length > 0 &&
    sameCultivarPhenos.every((ph) => ph.id === plant!.phenotypeId);

  const quickWaterMutation = useMutation({
    mutationFn: () =>
      repository.createPlantEvent({
        plantInstanceId: plantId,
        eventType: 'water',
      }),
    onSuccess: (ev) => {
      queryClient.invalidateQueries({ queryKey: ['events', plantId] });
      queryClient.invalidateQueries({ queryKey: ['zones'] });
      toast.success('Water logged', {
        action: {
          label: 'Undo',
          onClick: () => {
            void repository.deletePlantEvent(ev.id).then(() => {
              queryClient.invalidateQueries({ queryKey: ['events', plantId] });
            });
          },
        },
      });
    },
  });

  const quickMoveZoneMutation = useMutation({
    mutationFn: (toZoneId: string) =>
      repository.createPlantEvent({
        plantInstanceId: plantId,
        eventType: 'move_zone',
        toZoneId,
      }),
    onSuccess: (_ev, toZoneId) => {
      const targetZone = zones.find((z) => z.id === toZoneId);
      queryClient.invalidateQueries({ queryKey: ['plant', plantId] });
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      queryClient.invalidateQueries({ queryKey: ['zones'] });
      queryClient.invalidateQueries({ queryKey: ['events', plantId] });
      toast.success(`Moved to ${targetZone?.name ?? 'selected zone'}`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to move plant'),
  });

  const quickStageMutation = useMutation({
    mutationFn: (toStage: PlantStage) =>
      repository.createPlantEvent({
        plantInstanceId: plantId,
        eventType: 'stage_change',
        toStage,
      }),
    onSuccess: (_ev, toStage) => {
      queryClient.invalidateQueries({ queryKey: ['plant', plantId] });
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      queryClient.invalidateQueries({ queryKey: ['zones'] });
      queryClient.invalidateQueries({ queryKey: ['events', plantId] });
      if (toStage === 'flower' && plant?.role === 'mother') {
        toast.info('Mother flipped to Flower — retire role to Production?', {
          duration: 10000,
          action: {
            label: 'Set Production',
            onClick: () => {
              quickPatchPlantMutation.mutate({ role: 'production' });
            },
          },
        });
      } else {
        toast.success(`Stage updated to ${toStage}`);
      }
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to change stage'),
  });

  const quickPatchPlantMutation = useMutation({
    mutationFn: (patch: {
      displayName?: string;
      status?: PlantStatus;
      role?: PlantRole;
      geneticProfile?: GeneticProfile | null;
    }) => repository.updatePlant(plantId, patch),
    onSuccess: (_res, patch) => {
      queryClient.invalidateQueries({ queryKey: ['plant', plantId] });
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      queryClient.invalidateQueries({ queryKey: ['zones'] });
      if (patch.displayName) {
        setInlineRenaming(false);
        toast.success('Plant name updated');
      } else if (patch.geneticProfile !== undefined) {
        setTraitsModalOpen(false);
        toast.success('Plant trait overrides saved');
      } else if (patch.status) {
        toast.success(`Status set to ${patch.status}`);
      } else if (patch.role) {
        toast.success(`Role set to ${patch.role}`);
      }
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to update plant'),
  });

  const lifecycleBusy =
    quickMoveZoneMutation.isPending ||
    quickStageMutation.isPending ||
    quickPatchPlantMutation.isPending;

  const isEditNewCultivar = editCultivarId === NEW_OPTION;
  const isEditNewPhenotype = isEditNewCultivar || editPhenotypeId === NEW_OPTION;

  const editCultivarPhenotypes = useMemo(
    () =>
      !isEditNewCultivar && editCultivarId
        ? phenotypes.filter((p) => p.cultivarId === editCultivarId)
        : [],
    [phenotypes, isEditNewCultivar, editCultivarId],
  );

  function suggestCodeForCultivar(cultivarId: string): string {
    const cult = cultivars.find((c) => c.id === cultivarId);
    const existingCodes = phenotypes.filter((p) => p.cultivarId === cultivarId).map((p) => p.code);
    const prefix = suggestPhenoPrefix(cult?.name ?? '', existingCodes);
    const nextNum = suggestNextPhenoNumber(prefix, existingCodes);
    return formatPhenoCode(prefix, nextNum, 2);
  }

  function handleEditCultivarChange(nextCultivarId: string) {
    setEditCultivarId(nextCultivarId);
    setEditPlantError(undefined);
    if (nextCultivarId === NEW_OPTION) {
      setEditPhenotypeId(NEW_OPTION);
      setEditNewCultivarName('');
      setEditNewPhenoCode('');
      return;
    }
    const matching = phenotypes.filter((p) => p.cultivarId === nextCultivarId);
    if (matching.length > 0) {
      const currentMatch = plant && matching.find((p) => p.id === plant.phenotypeId);
      setEditPhenotypeId(currentMatch ? currentMatch.id : matching[0]!.id);
      setEditNewPhenoCode('');
    } else {
      setEditPhenotypeId(NEW_OPTION);
      setEditNewPhenoCode(suggestCodeForCultivar(nextCultivarId));
    }
  }

  function handleEditPhenotypeChange(nextPhenoId: string) {
    setEditPhenotypeId(nextPhenoId);
    setEditPlantError(undefined);
    if (nextPhenoId === NEW_OPTION && !isEditNewCultivar && editCultivarId) {
      setEditNewPhenoCode(suggestCodeForCultivar(editCultivarId));
    }
  }

  const updatePlantMutation = useMutation({
    mutationFn: async () => {
      let targetCultivarId = editCultivarId;
      let targetPhenotypeId = editPhenotypeId;

      if (isEditNewCultivar) {
        const createdCultivar = await repository.createCultivar({
          name: editNewCultivarName.trim(),
        });
        targetCultivarId = createdCultivar.id;
      }

      if (isEditNewPhenotype) {
        const createdPheno = await repository.createPhenotype({
          cultivarId: targetCultivarId,
          code: editNewPhenoCode.trim(),
          verdict: 'evaluating',
        });
        targetPhenotypeId = createdPheno.id;
      }

      const datePatch = editDatesEnabled
        ? {
            startedAt: fromLocalDateInputValue(editStartedAt) ?? undefined,
            rootedAt: fromLocalDateInputValue(editRootedAt),
            flippedAt: fromLocalDateInputValue(editFlippedAt),
            harvestedAt: fromLocalDateInputValue(editHarvestedAt),
          }
        : {};

      return repository.updatePlant(plantId, {
        displayName: editName.trim(),
        ...(targetPhenotypeId && targetPhenotypeId !== plant?.phenotypeId
          ? { phenotypeId: targetPhenotypeId }
          : {}),
        zoneId: editZoneId,
        runId: editRunId || null,
        stage: editStage,
        role: editRole,
        sex: editSex,
        status: editStatus,
        notes: editNotes.trim() || null,
        geneticProfile: cleanGeneticProfile(editProfile),
        ...datePatch,
      });
    },
    onSuccess: () => {
      setEditPlantOpen(false);
      queryClient.invalidateQueries({ queryKey: ['plant', plantId] });
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      queryClient.invalidateQueries({ queryKey: ['zones'] });
      queryClient.invalidateQueries({ queryKey: ['cultivars'] });
      queryClient.invalidateQueries({ queryKey: ['phenotypes'] });
      queryClient.invalidateQueries({ queryKey: ['phenotypeComparison'] });
      queryClient.invalidateQueries({ queryKey: ['lineage', plantId] });
      toast.success('Plant updated');
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Update failed';
      setEditPlantError(msg);
      toast.error(msg);
    },
  });

  const deletePlantMutation = useMutation({
    mutationFn: async () => {
      await repository.deletePlant(plantId);
      const removed: string[] = [];
      if (plant && isLastPlantOfPheno && deleteUnusedPheno) {
        await repository.deletePhenotype(plant.phenotypeId);
        removed.push(`phenotype ${plant.phenotypeCode}`);
        if (isLastPhenoOfCultivar && deleteUnusedCultivar) {
          await repository.deleteCultivar(plant.cultivarId);
          removed.push(`cultivar ${plant.cultivarName}`);
        }
      }
      return removed;
    },
    onSuccess: (removed) => {
      setDeleteOpen(false);
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      queryClient.invalidateQueries({ queryKey: ['zones'] });
      if (removed.length > 0) {
        queryClient.invalidateQueries({ queryKey: ['phenotypes'] });
        queryClient.invalidateQueries({ queryKey: ['cultivars'] });
        queryClient.invalidateQueries({ queryKey: ['phenoComparison'] });
      }
      toast.success(
        removed.length > 0
          ? `Plant deleted (also removed ${removed.join(' and ')})`
          : 'Plant deleted',
      );
      navigate('/plants', { replace: true });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Delete failed'),
  });

  const updateEventMutation = useMutation({
    mutationFn: () => {
      if (!editingEvent) throw new Error('No event selected');
      return repository.updatePlantEvent(editingEvent.id, {
        notes: editEventNotes.trim() || null,
        occurredAt: editEventTime ? new Date(editEventTime).toISOString() : undefined,
      });
    },
    onSuccess: () => {
      setEditingEvent(null);
      queryClient.invalidateQueries({ queryKey: ['events', plantId] });
      toast.success('Event updated');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to update event'),
  });

  const deleteEventMutation = useMutation({
    mutationFn: (eventId: string) => repository.deletePlantEvent(eventId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events', plantId] });
      toast.success('Event removed');
    },
  });

  const createQuickEventMutation = useMutation({
    mutationFn: () =>
      repository.createPlantEvent({
        plantInstanceId: plantId,
        eventType: logEventType,
        feedPresetId: logEventType === 'feed' && logEventPresetId ? logEventPresetId : undefined,
        notes: logEventNotes.trim() || null,
      }),
    onSuccess: () => {
      setLogEventOpen(false);
      setLogEventNotes('');
      setLogEventPresetId('');
      queryClient.invalidateQueries({ queryKey: ['events', plantId] });
      queryClient.invalidateQueries({ queryKey: ['zones'] });
      toast.success(`${formatEventLabel(logEventType)} logged`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to log event'),
  });

  function switchTab(next: DetailTab) {
    setActiveTab(next);
    const params = new URLSearchParams(searchParams);
    params.set('tab', next);
    setSearchParams(params, { replace: true });
  }

  function openEditPlant(enableDates = false) {
    if (!plant) return;
    setEditName(plant.displayName);
    setEditCultivarId(plant.cultivarId);
    setEditPhenotypeId(plant.phenotypeId);
    setEditNewCultivarName('');
    setEditNewPhenoCode('');
    setEditZoneId(plant.zoneId);
    setEditRunId(plant.runId ?? '');
    setEditStage(plant.stage);
    setEditRole(plant.role);
    setEditSex(plant.sex);
    setEditStatus(plant.status);
    setEditNotes(plant.notes ?? '');
    setEditDatesEnabled(enableDates);
    setEditStartedAt(toLocalDateInputValue(plant.startedAt));
    setEditRootedAt(toLocalDateInputValue(plant.rootedAt));
    setEditFlippedAt(toLocalDateInputValue(plant.flippedAt));
    setEditHarvestedAt(toLocalDateInputValue(plant.harvestedAt));
    setEditProfile(plant.geneticProfile ? { ...plant.geneticProfile } : {});
    setEditPlantError(undefined);
    setEditPlantOpen(true);
  }

  if (isLoading || !plant) {
    return <Card className="h-44 animate-pulse" />;
  }

  const rootDays = computeDaysToRoot(plant);
  const flowerDays = computeFloweringDays(plant);
  const statusTone =
    plant.status === 'culled'
      ? 'rose'
      : plant.status === 'harvested'
        ? 'amber'
        : plant.status === 'archived'
          ? 'neutral'
          : 'emerald';
  const availableZones = zones.filter((z) => !z.isArchived || z.id === plant.zoneId);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <Link
          to="/plants"
          className="inline-flex items-center gap-1.5 text-xs text-fg-muted hover:text-fg"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Plants
        </Link>
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="secondary" onClick={() => openEditPlant(false)}>
            <Pencil className="h-3.5 w-3.5" />
            Edit Plant
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-rose-700 dark:text-rose-300"
            onClick={() => {
              setDeleteUnusedPheno(false);
              setDeleteUnusedCultivar(false);
              setDeleteOpen(true);
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
        </div>
      </div>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={getGenerationVisuals(plant.generation).badgeTone}>
                {getGenerationVisuals(plant.generation).label}
              </Badge>
              <Badge tone={stageTone(plant.stage)}>
                {plant.stage}
                {plant.stage === 'flower' && flowerDays !== null ? ` Day ${flowerDays}` : ''}
              </Badge>
              <Badge tone={roleTone(plant.role)}>
                {plant.role === 'mother' ? <Crown className="h-3 w-3" /> : null}
                {plant.role}
              </Badge>
              {plant.status !== 'active' ? (
                <Badge tone={statusTone}>{plant.status}</Badge>
              ) : null}
              <Badge
                tone={verdictTone(plant.phenotypeVerdict)}
                title={`Phenotype verdict: ${plant.phenotypeVerdict}`}
              >
                {plant.phenotypeVerdict}
              </Badge>
              {plant.activeTagCode ? (
                <Link to={`/t/${encodeURIComponent(plant.activeTagCode)}`}>
                  <Badge tone="emerald" className="font-mono">
                    <QrCode className="h-3 w-3" />
                    {plant.activeTagCode}
                  </Badge>
                </Link>
              ) : null}
            </div>
            {inlineRenaming ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = inlineName.trim();
                  if (!trimmed) return;
                  if (trimmed === plant.displayName) {
                    setInlineRenaming(false);
                    return;
                  }
                  quickPatchPlantMutation.mutate({ displayName: trimmed });
                }}
                className="mt-2 flex items-center gap-1.5"
              >
                <Input
                  autoFocus
                  aria-label="Edit plant display name"
                  className="min-h-9 max-w-xs text-base font-semibold"
                  value={inlineName}
                  onChange={(e) => setInlineName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setInlineRenaming(false);
                    }
                  }}
                />
                <Button
                  type="submit"
                  size="icon"
                  className="h-9 w-9 shrink-0"
                  aria-label="Save display name"
                  disabled={!inlineName.trim() || quickPatchPlantMutation.isPending}
                >
                  <Check className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-9 w-9 shrink-0"
                  aria-label="Cancel rename"
                  onClick={() => setInlineRenaming(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </form>
            ) : (
              <div className="mt-2 flex items-center gap-1.5">
                <h1 className="text-2xl font-bold text-fg">{plant.displayName}</h1>
                <button
                  type="button"
                  aria-label="Rename plant"
                  title="Rename plant"
                  onClick={() => {
                    setInlineName(plant.displayName);
                    setInlineRenaming(true);
                  }}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-fg-muted transition hover:bg-surface-elevated hover:text-fg cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <p className="text-xs text-fg-muted">
              <Link
                to={`/manage?tab=cultivars&focus=${encodeURIComponent(plant.cultivarId)}`}
                className="hover:text-brand-text hover:underline"
              >
                {plant.cultivarName}
              </Link>{' '}
              ·{' '}
              <Link
                to={`/manage?tab=phenotypes&focus=${encodeURIComponent(plant.phenotypeId)}`}
                className="font-mono hover:text-brand-text hover:underline"
              >
                {plant.phenotypeCode}
              </Link>{' '}
              · {plant.zoneName} ({plant.spaceName})
              {rootDays !== null ? ` · Rooted in ${rootDays}d` : ''}
            </p>
            {plant.notes ? <p className="mt-1.5 text-xs text-fg-muted">{plant.notes}</p> : null}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() => quickWaterMutation.mutate()}
              disabled={quickWaterMutation.isPending}
            >
              <Droplets className="h-4 w-4" />
              Water Now
            </Button>
            <PhotoCaptureButton plantInstanceId={plant.id} label="Add Photo" size="sm" />
            <Button size="sm" variant="secondary" onClick={() => setCloneOpen(true)}>
              <Scissors className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              Take Clones
            </Button>
            {plant.activeTagCode ? (
              <Link to={`/t/${encodeURIComponent(plant.activeTagCode)}`}>
                <Button size="sm" variant="outline">
                  Quick-Action Sheet
                </Button>
              </Link>
            ) : null}
          </div>
        </div>

        {/* Quick Lifecycle Controls (no Edit modal needed) */}
        <div className="grid grid-cols-2 gap-2.5 border-t border-border-subtle pt-3 sm:grid-cols-4">
          <div className="space-y-1">
            <label
              htmlFor="quick-zone-select"
              className="flex items-center gap-1 text-[11px] font-medium text-fg-muted"
            >
              <MapPin className="h-3 w-3 text-brand-text" />
              Tent / Zone
            </label>
            <Select
              id="quick-zone-select"
              className="min-h-9 rounded-lg px-2.5 py-1.5 text-xs"
              disabled={lifecycleBusy}
              value={plant.zoneId}
              onChange={(e) => {
                if (e.target.value && e.target.value !== plant.zoneId) {
                  quickMoveZoneMutation.mutate(e.target.value);
                }
              }}
            >
              {availableZones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="quick-stage-select"
              className="flex items-center gap-1 text-[11px] font-medium text-fg-muted"
            >
              <Sprout className="h-3 w-3 text-brand-text" />
              Stage
            </label>
            <Select
              id="quick-stage-select"
              className="min-h-9 rounded-lg px-2.5 py-1.5 text-xs capitalize"
              disabled={lifecycleBusy}
              value={plant.stage}
              onChange={(e) => {
                const next = e.target.value as PlantStage;
                if (next !== plant.stage) {
                  quickStageMutation.mutate(next);
                }
              }}
            >
              {PLANT_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="quick-status-select"
              className="flex items-center gap-1 text-[11px] font-medium text-fg-muted"
            >
              <Activity className="h-3 w-3 text-brand-text" />
              Status
            </label>
            <Select
              id="quick-status-select"
              className="min-h-9 rounded-lg px-2.5 py-1.5 text-xs capitalize"
              disabled={lifecycleBusy}
              value={plant.status}
              onChange={(e) => {
                const next = e.target.value as PlantStatus;
                if (next !== plant.status) {
                  quickPatchPlantMutation.mutate({ status: next });
                }
              }}
            >
              {PLANT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="quick-role-select"
              className="flex items-center gap-1 text-[11px] font-medium text-fg-muted"
            >
              <Crown className="h-3 w-3 text-brand-text" />
              Role
            </label>
            <Select
              id="quick-role-select"
              className="min-h-9 rounded-lg px-2.5 py-1.5 text-xs capitalize"
              disabled={lifecycleBusy}
              value={plant.role}
              onChange={(e) => {
                const next = e.target.value as PlantRole;
                if (next !== plant.role) {
                  quickPatchPlantMutation.mutate({ role: next });
                }
              }}
            >
              {PLANT_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="space-y-2 border-t border-border-subtle pt-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-fg">Milestone Dates</span>
            <button
              type="button"
              onClick={() => openEditPlant(true)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-fg-muted transition hover:bg-surface-elevated hover:text-fg cursor-pointer"
            >
              <Calendar className="h-3 w-3" />
              Edit Dates
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div>
              <div className="text-fg-muted">
                {plant.originType === 'clone' ? 'Started / Cut' : 'Started / Seeded'}
              </div>
              <div className="font-medium">{new Date(plant.startedAt).toLocaleDateString()}</div>
            </div>
            <div>
              <div className="text-fg-muted">Rooted</div>
              <div className="font-medium">
                {plant.rootedAt
                  ? `${new Date(plant.rootedAt).toLocaleDateString()} (${rootDays}d)`
                  : '—'}
              </div>
            </div>
            <div>
              <div className="text-fg-muted">Flipped</div>
              <div className="font-medium">
                {plant.flippedAt ? new Date(plant.flippedAt).toLocaleDateString() : '—'}
              </div>
            </div>
            <div>
              <div className="text-fg-muted">Harvested</div>
              <div className="font-medium">
                {plant.harvestedAt
                  ? `${new Date(plant.harvestedAt).toLocaleDateString()} (${flowerDays}d)`
                  : '—'}
              </div>
            </div>
          </div>
        </div>

        {/* Inherited Breeder Baseline & Plant-Level Trait Overrides */}
        <div className="space-y-2 border-t border-border-subtle pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
              <span>Genetic Baseline &amp; Targets</span>
              {countSetProfileFields(plant.geneticProfile) > 0 ? (
                <Badge tone="emerald">
                  {countSetProfileFields(plant.geneticProfile)} plant{' '}
                  {countSetProfileFields(plant.geneticProfile) === 1 ? 'override' : 'overrides'}
                </Badge>
              ) : null}
            </div>
            <Button
              size="sm"
              variant="ghost"
              className="min-h-7 px-2 text-[11px]"
              onClick={() => {
                setTraitsDraft(plant.geneticProfile ? { ...plant.geneticProfile } : {});
                setTraitsModalOpen(true);
              }}
            >
              <Pencil className="h-3 w-3" />
              {countSetProfileFields(plant.geneticProfile) > 0
                ? 'Edit Overrides'
                : 'Override Traits'}
            </Button>
          </div>
          {plant.effectiveGeneticProfile ? (
            <GeneticProfileSummary
              profile={plant.effectiveGeneticProfile}
              sources={plant.geneticProfileSources}
            />
          ) : (
            <p className="text-xs text-fg-muted">
              No breeder baseline set on{' '}
              <Link
                to={`/manage?tab=cultivars&focus=${encodeURIComponent(plant.cultivarId)}`}
                className="text-brand-text hover:underline"
              >
                {plant.cultivarName}
              </Link>{' '}
              yet. Add seed-pack specs on the cultivar or override traits directly on this plant.
            </p>
          )}
        </div>
      </Card>

      {/* Section Tabs */}
      <div className="grid grid-cols-3 gap-2">
        <Button
          size="sm"
          variant={activeTab === 'timeline' ? 'primary' : 'secondary'}
          onClick={() => switchTab('timeline')}
        >
          <Clock className="h-4 w-4" />
          Timeline &amp; Photos
        </Button>
        <Button
          size="sm"
          variant={activeTab === 'evaluation' ? 'primary' : 'secondary'}
          onClick={() => switchTab('evaluation')}
        >
          <Award className="h-4 w-4" />
          Evaluation
        </Button>
        <Button
          size="sm"
          variant={activeTab === 'lineage' ? 'primary' : 'secondary'}
          onClick={() => switchTab('lineage')}
        >
          <GitBranch className="h-4 w-4" />
          Lineage Tree
        </Button>
      </div>

      {activeTab === 'timeline' ? (
        <div className="space-y-4">
          <PlantGrowthProgressionCard
            plant={plant}
            onConfigureTargets={() => {
              setTraitsDraft(plant.geneticProfile ? { ...plant.geneticProfile } : {});
              setTraitsModalOpen(true);
            }}
          />

          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-fg">
                Event Timeline ({events.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Timeline view mode"
                  className="inline-flex rounded-xl border border-border-subtle bg-input-bg p-0.5 dark:shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)]"
                >
                  <button
                    type="button"
                    aria-pressed={timelineView === 'diagram'}
                    onClick={() => handleChangeTimelineView('diagram')}
                    className={cn(
                      'inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition cursor-pointer',
                      timelineView === 'diagram'
                        ? 'bg-brand text-brand-fg shadow-xs'
                        : 'text-fg-muted hover:bg-surface-elevated hover:text-fg',
                    )}
                  >
                    <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                    Cycle Diagram
                  </button>
                  <button
                    type="button"
                    aria-pressed={timelineView === 'list'}
                    onClick={() => handleChangeTimelineView('list')}
                    className={cn(
                      'inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition cursor-pointer',
                      timelineView === 'list'
                        ? 'bg-brand text-brand-fg shadow-xs'
                        : 'text-fg-muted hover:bg-surface-elevated hover:text-fg',
                    )}
                  >
                    <List className="h-3.5 w-3.5" aria-hidden="true" />
                    List
                  </button>
                </div>

                <Button
                  size="sm"
                  variant="secondary"
                  className="min-h-8 px-2.5 text-xs"
                  onClick={() => {
                    setLogEventType('note');
                    setLogEventPresetId('');
                    setLogEventNotes('');
                    setLogEventOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Log Event
                </Button>
              </div>
            </div>

            {timelineView === 'diagram' ? (
              <PlantCycleDiagram
                plant={plant}
                events={events}
                onEditEvent={(ev) => {
                  setEditingEvent(ev);
                  setEditEventNotes(ev.notes ?? '');
                  setEditEventTime(toLocalDatetimeInputValue(new Date(ev.occurredAt)));
                }}
                onDeleteEvent={(id) => deleteEventMutation.mutate(id)}
              />
            ) : (
              <div className="space-y-2">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className={cn(
                      'flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs',
                      ev.eventType === 'issue'
                        ? 'border-rose-300/70 bg-rose-50/70 dark:border-rose-500/35 dark:bg-rose-950/20'
                        : 'border-border-subtle bg-bg',
                    )}
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {ev.eventType === 'issue' ? (
                          <Badge tone="rose">
                            <AlertTriangle className="h-3 w-3" />
                            Plant Issue
                          </Badge>
                        ) : (
                          <span className="font-semibold text-fg">
                            {formatEventLabel(ev.eventType)}
                          </span>
                        )}
                        {ev.feedPresetSnapshot ? (
                          <Badge tone="emerald">{ev.feedPresetSnapshot.name}</Badge>
                        ) : null}
                        {ev.toStage ? <Badge tone="violet">→ {ev.toStage}</Badge> : null}
                        <span className="text-fg-muted">{formatRelativeTime(ev.occurredAt)}</span>
                      </div>
                      {ev.notes ? <p className="text-fg-muted">{ev.notes}</p> : null}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Edit event"
                        onClick={() => {
                          setEditingEvent(ev);
                          setEditEventNotes(ev.notes ?? '');
                          setEditEventTime(toLocalDatetimeInputValue(new Date(ev.occurredAt)));
                        }}
                        className="rounded-lg p-1 text-fg-muted hover:text-fg cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete event"
                        onClick={() => deleteEventMutation.mutate(ev.id)}
                        className="rounded-lg p-1 text-fg-muted hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {events.length === 0 ? (
                  <EmptyState
                    compact
                    className="border-dashed bg-bg/40 shadow-none dark:shadow-none"
                    icon={<Clock className="h-5 w-5" />}
                    title="No events logged yet"
                    description="Waterings, feedings, tent moves, notes, and plant issues will appear here automatically."
                  />
                ) : null}
              </div>
            )}
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-fg">Photos ({photos.length})</h2>
              <PhotoCaptureButton plantInstanceId={plant.id} label="Snap / Upload" size="sm" />
            </div>
            <PhotoGallery plantInstanceId={plant.id} photos={photos} />
          </Card>
        </div>
      ) : null}

      {activeTab === 'evaluation' ? <PhenoEvaluationForm plant={plant} /> : null}

      {activeTab === 'lineage' ? (
        <Card>
          <LineageTreeView nodes={lineage} currentPlantId={plant.id} />
        </Card>
      ) : null}

      <TakeClonesWizard
        open={cloneOpen}
        onClose={() => setCloneOpen(false)}
        motherPlant={plant}
      />

      {/* Edit Plant Modal */}
      <ModalDialog
        open={editPlantOpen}
        onClose={() => setEditPlantOpen(false)}
        title={`Edit Plant — ${plant.displayName}`}
        subtitle="Fields marked with * are required"
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!editName.trim()) {
              setEditPlantError('Plant display name is required.');
              return;
            }
            if (isEditNewCultivar && !editNewCultivarName.trim()) {
              setEditPlantError('Enter a name for the new strain (cultivar).');
              return;
            }
            if (isEditNewPhenotype && !editNewPhenoCode.trim()) {
              setEditPlantError('Enter a code for the new phenotype (e.g. BD-05).');
              return;
            }
            if (!isEditNewPhenotype && !editPhenotypeId) {
              setEditPlantError('Select a phenotype for this plant.');
              return;
            }
            if (editDatesEnabled && !fromLocalDateInputValue(editStartedAt)) {
              setEditPlantError('Started date is required when editing milestone dates.');
              return;
            }
            setEditPlantError(undefined);
            updatePlantMutation.mutate();
          }}
          className="space-y-3"
        >
          {editPlantError ? <FormAlert tone="error" message={editPlantError} /> : null}
          <FormField label="Display Name" required>
            <Input
              value={editName}
              onChange={(e) => {
                setEditName(e.target.value);
                setEditPlantError(undefined);
              }}
            />
          </FormField>
          <div className="space-y-2 rounded-xl border border-border-subtle bg-bg/50 p-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Strain (Cultivar)" required>
                <Select
                  value={editCultivarId}
                  onChange={(e) => handleEditCultivarChange(e.target.value)}
                >
                  {cultivars.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                  {!cultivars.some((c) => c.id === plant.cultivarId) ? (
                    <option value={plant.cultivarId}>{plant.cultivarName}</option>
                  ) : null}
                  <option value={NEW_OPTION}>+ Create new strain…</option>
                </Select>
              </FormField>

              {!isEditNewCultivar ? (
                <FormField label="Phenotype" required>
                  <Select
                    value={editPhenotypeId}
                    onChange={(e) => handleEditPhenotypeChange(e.target.value)}
                  >
                    {editCultivarPhenotypes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code}
                      </option>
                    ))}
                    {editCultivarId === plant.cultivarId &&
                    !editCultivarPhenotypes.some((p) => p.id === plant.phenotypeId) ? (
                      <option value={plant.phenotypeId}>{plant.phenotypeCode}</option>
                    ) : null}
                    <option value={NEW_OPTION}>+ Create new phenotype…</option>
                  </Select>
                </FormField>
              ) : (
                <FormField label="New Strain Name" required>
                  <Input
                    placeholder="e.g., Northern Lights F2"
                    value={editNewCultivarName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditNewCultivarName(val);
                      setEditPlantError(undefined);
                      if (!editNewPhenoCode.trim() && val.trim()) {
                        const prefix = suggestPhenoPrefix(val.trim(), []);
                        setEditNewPhenoCode(formatPhenoCode(prefix, 1, 2));
                      }
                    }}
                  />
                </FormField>
              )}
            </div>

            {isEditNewPhenotype ? (
              <FormField
                label="New Phenotype Code"
                required
                helperText="Short unique identifier under the selected strain (e.g., NL-01)."
              >
                <Input
                  placeholder="e.g., BD-05"
                  value={editNewPhenoCode}
                  onChange={(e) => {
                    setEditNewPhenoCode(e.target.value);
                    setEditPlantError(undefined);
                  }}
                />
              </FormField>
            ) : null}

            {editPhenotypeId !== plant.phenotypeId || isEditNewCultivar || isEditNewPhenotype ? (
              <p className="text-[11px] text-fg-muted">
                Inherited breeder baselines and pheno-hunt rollups will update to match the new
                strain/phenotype.
              </p>
            ) : null}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Zone" required>
              <Select value={editZoneId} onChange={(e) => setEditZoneId(e.target.value)}>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name} ({z.spaceName})
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Grow Run">
              <GrowRunSelect runs={runs} value={editRunId} onChange={setEditRunId} />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <FormField label="Stage">
              <Select value={editStage} onChange={(e) => setEditStage(e.target.value as PlantStage)}>
                {PLANT_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Status">
              <Select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as PlantStatus)}
              >
                {PLANT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Role">
              <Select value={editRole} onChange={(e) => setEditRole(e.target.value as PlantRole)}>
                {PLANT_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Sex">
              <Select value={editSex} onChange={(e) => setEditSex(e.target.value as PlantSex)}>
                {PLANT_SEXES.map((sx) => (
                  <option key={sx} value={sx}>
                    {sx}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
          <div className="space-y-2.5 rounded-xl border border-border-subtle bg-bg/50 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-brand-text" aria-hidden="true" />
                <span className="text-xs font-semibold text-fg">Milestone Dates</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={editDatesEnabled}
                onClick={() => {
                  const next = !editDatesEnabled;
                  setEditDatesEnabled(next);
                  setEditPlantError(undefined);
                  if (next) {
                    setEditStartedAt(toLocalDateInputValue(plant.startedAt));
                    setEditRootedAt(toLocalDateInputValue(plant.rootedAt));
                    setEditFlippedAt(toLocalDateInputValue(plant.flippedAt));
                    setEditHarvestedAt(toLocalDateInputValue(plant.harvestedAt));
                  }
                }}
                className="inline-flex items-center gap-2 text-xs font-medium text-fg-muted transition hover:text-fg cursor-pointer"
              >
                <span>{editDatesEnabled ? 'Manual override on' : 'Edit timestamps'}</span>
                <span
                  aria-hidden="true"
                  className={cn(
                    'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors',
                    editDatesEnabled
                      ? 'border-brand bg-brand'
                      : 'border-border-subtle bg-surface-elevated',
                  )}
                >
                  <span
                    className={cn(
                      'inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform',
                      editDatesEnabled ? 'translate-x-4' : 'translate-x-0.5',
                    )}
                  />
                </span>
              </button>
            </div>

            {editDatesEnabled ? (
              <div className="space-y-2.5 pt-1">
                <p className="text-[11px] text-fg-muted">
                  Override auto-set stage timestamps for backfilled or older runs. Leave optional
                  dates blank to clear them.
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <FormField
                    label={plant.originType === 'clone' ? 'Started / Cut' : 'Started / Seeded'}
                    required
                  >
                    <Input
                      type="date"
                      value={editStartedAt}
                      onChange={(e) => {
                        setEditStartedAt(e.target.value);
                        setEditPlantError(undefined);
                      }}
                    />
                  </FormField>

                  <FormField label="Rooted">
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="date"
                        value={editRootedAt}
                        onChange={(e) => setEditRootedAt(e.target.value)}
                      />
                      {editRootedAt ? (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-9 w-9 shrink-0"
                          aria-label="Clear rooted date"
                          title="Clear rooted date"
                          onClick={() => setEditRootedAt('')}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  </FormField>

                  <FormField label="Flipped to Flower">
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="date"
                        value={editFlippedAt}
                        onChange={(e) => setEditFlippedAt(e.target.value)}
                      />
                      {editFlippedAt ? (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-9 w-9 shrink-0"
                          aria-label="Clear flipped date"
                          title="Clear flipped date"
                          onClick={() => setEditFlippedAt('')}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  </FormField>

                  <FormField label="Harvested">
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="date"
                        value={editHarvestedAt}
                        onChange={(e) => setEditHarvestedAt(e.target.value)}
                      />
                      {editHarvestedAt ? (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-9 w-9 shrink-0"
                          aria-label="Clear harvested date"
                          title="Clear harvested date"
                          onClick={() => setEditHarvestedAt('')}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  </FormField>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-fg-muted">
                Dates auto-stamp when Stage changes. Toggle on to manually edit Started, Rooted,
                Flipped, or Harvested dates.
              </p>
            )}
          </div>

          <FormField label="Notes">
            <Textarea rows={3} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
          </FormField>
          <GeneticProfileEditor
            key={`edit-plant-profile-${plant.id}-${editPlantOpen}`}
            mode="override"
            value={editProfile}
            onChange={setEditProfile}
            inherited={plant.effectiveGeneticProfile}
          />
          <Button type="submit" className="w-full" disabled={updatePlantMutation.isPending}>
            Save Plant Changes
          </Button>
        </form>
      </ModalDialog>

      {/* Quick Plant Trait Overrides Modal */}
      <ModalDialog
        open={traitsModalOpen}
        onClose={() => setTraitsModalOpen(false)}
        title={`Trait Overrides — ${plant.displayName}`}
        subtitle="Overrides inherit down to any clones taken from this plant"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            quickPatchPlantMutation.mutate({
              geneticProfile: cleanGeneticProfile(traitsDraft),
            });
          }}
          className="space-y-4"
        >
          <GeneticProfileEditor
            key={`quick-traits-${plant.id}-${traitsModalOpen}`}
            mode="override"
            defaultOpen
            value={traitsDraft}
            onChange={setTraitsDraft}
            inherited={plant.effectiveGeneticProfile}
          />
          <div className="flex justify-end gap-2 border-t border-border-subtle pt-3">
            <Button variant="ghost" onClick={() => setTraitsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={quickPatchPlantMutation.isPending}>
              Save Overrides
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Edit Event Modal */}
      <ModalDialog
        open={Boolean(editingEvent)}
        onClose={() => setEditingEvent(null)}
        title={`Edit ${editingEvent?.eventType.replace('_', ' ') ?? 'Event'}`}
        variant="center"
      >
        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Timestamp</label>
            <Input
              type="datetime-local"
              value={editEventTime}
              onChange={(e) => setEditEventTime(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Notes</label>
            <Textarea
              rows={3}
              value={editEventNotes}
              onChange={(e) => setEditEventNotes(e.target.value)}
            />
          </div>
          <Button
            className="w-full"
            disabled={updateEventMutation.isPending}
            onClick={() => updateEventMutation.mutate()}
          >
            Save Event
          </Button>
        </div>
      </ModalDialog>

      {/* Quick Log Event Modal (Note, Plant Issue, Feed, Care) */}
      <ModalDialog
        open={logEventOpen}
        onClose={() => setLogEventOpen(false)}
        title={`Log Event — ${plant.displayName}`}
        subtitle="Adds a timestamped marker to this plant's growth timeline"
        variant="center"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createQuickEventMutation.mutate();
          }}
          className="space-y-3"
        >
          <FormField label="Event Type">
            <Select
              value={logEventType}
              onChange={(e) => setLogEventType(e.target.value as EventType)}
            >
              <option value="note">Note</option>
              <option value="issue">Plant Issue / Alert</option>
              <option value="feed">Feed</option>
              <option value="water">Water</option>
              <option value="defoliate_train">Defoliate / Train</option>
              <option value="ipm_spray">IPM / Spray</option>
            </Select>
          </FormField>

          {logEventType === 'feed' && presets.length > 0 ? (
            <FormField label="Feed Preset (Optional)">
              <Select
                value={logEventPresetId}
                onChange={(e) => setLogEventPresetId(e.target.value)}
              >
                <option value="">Custom / No preset</option>
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.targetEc != null ? ` (EC ${p.targetEc})` : ''}
                  </option>
                ))}
              </Select>
            </FormField>
          ) : null}

          <FormField
            label={logEventType === 'issue' ? 'Issue Details' : 'Notes'}
            helperText={
              logEventType === 'issue'
                ? 'e.g., Slight tip burn on upper fans, lowered EC to 1.5'
                : undefined
            }
          >
            <Textarea
              rows={3}
              value={logEventNotes}
              onChange={(e) => setLogEventNotes(e.target.value)}
              placeholder={
                logEventType === 'issue'
                  ? 'Describe deficiency, stress, or pest observation...'
                  : 'Optional context note...'
              }
            />
          </FormField>

          <Button type="submit" className="w-full" disabled={createQuickEventMutation.isPending}>
            Save {formatEventLabel(logEventType)}
          </Button>
        </form>
      </ModalDialog>

      {/* Delete Plant Modal */}
      <ModalDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={`Delete "${plant.displayName}"?`}
        subtitle="Parents with descendant clones are protected; mark them Culled or Archived instead."
        variant="center"
      >
        <div className="space-y-4">
          <p className="text-sm text-fg-muted">
            This permanently deletes this plant instance along with its events, evaluation, and
            photos.
          </p>

          {isLastPlantOfPheno ? (
            <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-950/20 p-3.5 text-xs">
              <div className="font-medium text-amber-900 dark:text-amber-200">
                This is the last plant using phenotype{' '}
                <span className="font-mono font-bold">{plant.phenotypeCode}</span>.
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-fg">
                <input
                  type="checkbox"
                  checked={deleteUnusedPheno}
                  onChange={(e) => {
                    setDeleteUnusedPheno(e.target.checked);
                    if (!e.target.checked) setDeleteUnusedCultivar(false);
                  }}
                  className="h-4 w-4 accent-brand"
                />
                <span>
                  Also delete unused phenotype{' '}
                  <strong className="font-mono">{plant.phenotypeCode}</strong>
                </span>
              </label>

              {isLastPhenoOfCultivar && deleteUnusedPheno ? (
                <label className="flex cursor-pointer items-center gap-2 pl-6 text-fg">
                  <input
                    type="checkbox"
                    checked={deleteUnusedCultivar}
                    onChange={(e) => setDeleteUnusedCultivar(e.target.checked)}
                    className="h-4 w-4 accent-brand"
                  />
                  <span>
                    Also delete unused cultivar <strong>{plant.cultivarName}</strong>
                  </span>
                </label>
              ) : null}
            </div>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={deletePlantMutation.isPending}
              onClick={() => deletePlantMutation.mutate()}
            >
              <Trash2 className="h-4 w-4" />
              {deletePlantMutation.isPending ? 'Deleting…' : 'Delete Plant'}
            </Button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
