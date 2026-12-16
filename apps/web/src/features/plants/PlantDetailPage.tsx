import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Award,
  Clock,
  Droplets,
  GitBranch,
  QrCode,
  Scissors,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { computeDaysToRoot, computeFloweringDays } from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { formatRelativeTime } from '../../lib/cn';
import { Badge, Button, Card, stageTone, verdictTone } from '../../components/ui/primitives';
import { TakeClonesWizard } from '../qr-tags/TakeClonesWizard';
import { PhotoCaptureButton } from '../photos/PhotoCaptureButton';
import { PhotoGallery } from '../photos/PhotoGallery';
import { PhenoEvaluationForm } from '../pheno-hunt/PhenoEvaluationForm';
import { LineageTreeView } from '../pheno-hunt/LineageTreeView';

type DetailTab = 'timeline' | 'evaluation' | 'lineage';

export function PlantDetailPage() {
  const { plantId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { repository, mode } = useRepository();
  const queryClient = useQueryClient();

  const initialTab = (searchParams.get('tab') as DetailTab | null) ?? 'timeline';
  const [activeTab, setActiveTab] = useState<DetailTab>(
    initialTab === 'evaluation' || initialTab === 'lineage' ? initialTab : 'timeline',
  );
  const [cloneOpen, setCloneOpen] = useState(false);

  const { data: plant, isLoading } = useQuery({
    queryKey: ['plant', plantId, mode],
    queryFn: () => repository.getPlant(plantId),
    enabled: Boolean(plantId),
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

  const deleteEventMutation = useMutation({
    mutationFn: (eventId: string) => repository.deletePlantEvent(eventId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events', plantId] });
      toast.success('Event removed');
    },
  });

  function switchTab(next: DetailTab) {
    setActiveTab(next);
    const params = new URLSearchParams(searchParams);
    params.set('tab', next);
    setSearchParams(params, { replace: true });
  }

  if (isLoading || !plant) {
    return <Card className="h-44 animate-pulse" />;
  }

  const rootDays = computeDaysToRoot(plant);
  const flowerDays = computeFloweringDays(plant);

  return (
    <div className="space-y-5">
      <Link
        to="/plants"
        className="inline-flex items-center gap-1.5 text-xs text-fg-muted hover:text-fg"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Plants
      </Link>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={stageTone(plant.stage)}>
                {plant.stage}
                {plant.stage === 'flower' && flowerDays !== null ? ` Day ${flowerDays}` : ''}
              </Badge>
              <Badge tone={verdictTone(plant.phenotypeVerdict)}>{plant.phenotypeVerdict}</Badge>
              <Badge>Gen {plant.generation}</Badge>
              {plant.activeTagCode ? (
                <Link to={`/t/${encodeURIComponent(plant.activeTagCode)}`}>
                  <Badge tone="emerald" className="font-mono">
                    <QrCode className="h-3 w-3" />
                    {plant.activeTagCode}
                  </Badge>
                </Link>
              ) : null}
            </div>
            <h1 className="mt-2 text-2xl font-bold text-fg">{plant.displayName}</h1>
            <p className="text-xs text-fg-muted">
              {plant.cultivarName} · <span className="font-mono">{plant.phenotypeCode}</span> ·{' '}
              {plant.zoneName} ({plant.spaceName})
              {rootDays !== null ? ` · Rooted in ${rootDays}d` : ''}
            </p>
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
              <Scissors className="h-4 w-4 text-sky-400" />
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

        <div className="grid grid-cols-2 gap-2 border-t border-border-subtle pt-3 text-xs sm:grid-cols-4">
          <div>
            <div className="text-fg-muted">Started</div>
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
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-fg">Photos ({photos.length})</h2>
              <PhotoCaptureButton plantInstanceId={plant.id} label="Snap / Upload" size="sm" />
            </div>
            <PhotoGallery plantInstanceId={plant.id} photos={photos} />
          </Card>

          <Card className="space-y-3">
            <h2 className="text-base font-semibold text-fg">Event Timeline ({events.length})</h2>
            <div className="space-y-2">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-border-subtle bg-bg px-3.5 py-2.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold capitalize text-fg">
                        {ev.eventType.replace('_', ' ')}
                      </span>
                      {ev.feedPresetSnapshot ? (
                        <Badge tone="emerald">{ev.feedPresetSnapshot.name}</Badge>
                      ) : null}
                      {ev.toStage ? <Badge tone="violet">→ {ev.toStage}</Badge> : null}
                      <span className="text-fg-muted">{formatRelativeTime(ev.occurredAt)}</span>
                    </div>
                    {ev.notes ? <p className="text-fg-muted">{ev.notes}</p> : null}
                  </div>
                  <button
                    type="button"
                    aria-label="Delete event"
                    onClick={() => deleteEventMutation.mutate(ev.id)}
                    className="rounded-lg p-1 text-fg-muted hover:text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {events.length === 0 ? (
                <p className="py-4 text-center text-xs text-fg-muted">No events logged yet.</p>
              ) : null}
            </div>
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
    </div>
  );
}
