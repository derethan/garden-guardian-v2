import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Droplets, FlaskConical, QrCode } from 'lucide-react';
import { computeFloweringDays } from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { Badge, Button, Card, EmptyState, stageTone } from '../../components/ui/primitives';
import { ZoneBatchActionSheet } from './ZoneBatchActionSheet';

export function ZoneDetailPage() {
  const { zoneId = '' } = useParams();
  const { repository, mode } = useRepository();
  const [batchType, setBatchType] = useState<'water' | 'feed' | null>(null);

  const { data: zones = [] } = useQuery({
    queryKey: ['zones', mode],
    queryFn: () => repository.listZones(),
  });
  const zone = zones.find((z) => z.id === zoneId);

  const { data: plants = [] } = useQuery({
    queryKey: ['plants', 'zone', zoneId, mode],
    queryFn: () => repository.listPlants({ zoneId, status: 'active' }),
    enabled: Boolean(zoneId),
  });

  if (!zone) {
    return (
      <div className="space-y-4">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-fg-muted">
          <ArrowLeft className="h-4 w-4" />
          Back to Zones
        </Link>
        <Card className="py-10 text-center text-sm text-fg-muted">Zone not found.</Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/" className="inline-flex items-center gap-1 text-xs text-fg-muted hover:text-fg">
            <ArrowLeft className="h-3.5 w-3.5" />
            All Zones
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">{zone.name}</h1>
          <p className="text-sm text-fg-muted">
            {zone.spaceName} · {plants.length} active plant{plants.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={plants.length === 0}
            onClick={() => setBatchType('water')}
          >
            <Droplets className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            Batch Water
          </Button>
          <Button
            size="sm"
            disabled={plants.length === 0}
            onClick={() => setBatchType('feed')}
          >
            <FlaskConical className="h-4 w-4" />
            Batch Feed
          </Button>
        </div>
      </div>

      {plants.length === 0 ? (
        <EmptyState
          icon={<FlaskConical className="h-6 w-6" />}
          title={`No active plants in ${zone.name}`}
          description="Move an existing plant into this zone or add a new plant from the Plants page."
          action={
            <Link to="/plants">
              <Button size="sm" variant="secondary">
                Go to Plants
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {plants.map((plant) => {
            const flowerDays = computeFloweringDays(plant);
            return (
              <Link key={plant.id} to={`/plants/${plant.id}`}>
                <Card className="transition hover:border-brand-border">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-fg">{plant.displayName}</div>
                      <div className="text-xs text-fg-muted">
                        {plant.cultivarName} · {plant.phenotypeCode} · Gen {plant.generation}
                      </div>
                    </div>
                    <Badge tone={stageTone(plant.stage)}>
                      {plant.stage}
                      {plant.stage === 'flower' && flowerDays !== null ? ` D${flowerDays}` : ''}
                    </Badge>
                  </div>
                  {plant.activeTagCode ? (
                    <div className="mt-2.5">
                      <Badge tone="emerald" className="font-mono">
                        <QrCode className="h-3 w-3" />
                        {plant.activeTagCode}
                      </Badge>
                    </div>
                  ) : null}
                </Card>
              </Link>
            );
          })}
        </div>
      )}

      {batchType ? (
        <ZoneBatchActionSheet
          open={Boolean(batchType)}
          onClose={() => setBatchType(null)}
          zone={zone}
          initialEventType={batchType}
          activePlants={plants}
        />
      ) : null}
    </div>
  );
}
