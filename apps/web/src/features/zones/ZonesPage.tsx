import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Droplets, FlaskConical, Plus, Sprout } from 'lucide-react';
import { toast } from 'sonner';
import type { ZoneWithStats } from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { formatRelativeTime } from '../../lib/cn';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { Badge, Button, Card, Input, Select } from '../../components/ui/primitives';
import { ZoneBatchActionSheet } from './ZoneBatchActionSheet';

export function ZonesPage() {
  const { repository, mode } = useRepository();
  const queryClient = useQueryClient();

  const { data: spaces = [] } = useQuery({
    queryKey: ['spaces', mode],
    queryFn: () => repository.listSpaces(),
  });
  const { data: zones = [], isLoading } = useQuery({
    queryKey: ['zones', mode],
    queryFn: () => repository.listZones(),
  });
  const { data: activePlants = [] } = useQuery({
    queryKey: ['plants', 'active', mode],
    queryFn: () => repository.listPlants({ status: 'active' }),
  });

  const [batchTarget, setBatchTarget] = useState<{
    zone: ZoneWithStats;
    type: 'water' | 'feed';
  } | null>(null);

  const [newZoneOpen, setNewZoneOpen] = useState(false);
  const [zoneName, setZoneName] = useState('');
  const [zoneSpaceId, setZoneSpaceId] = useState('');

  const createZoneMutation = useMutation({
    mutationFn: () =>
      repository.createZone({
        spaceId: zoneSpaceId || spaces[0]?.id || '',
        name: zoneName.trim(),
      }),
    onSuccess: () => {
      setZoneName('');
      setNewZoneOpen(false);
      queryClient.invalidateQueries({ queryKey: ['zones'] });
      toast.success('Zone created');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to create zone'),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-fg">Grow Zones</h1>
          <p className="text-xs text-fg-muted">
            1-tap tent watering, feeding with saved presets, and active plant overview
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/presets">
            <Button size="sm" variant="secondary">
              <FlaskConical className="h-4 w-4 text-emerald-400" />
              Feed Presets
            </Button>
          </Link>
          <Button size="sm" onClick={() => setNewZoneOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Zone
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="h-36 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {zones
            .filter((z) => !z.isArchived)
            .map((zone) => {
              const zonePlants = activePlants.filter((p) => p.zoneId === zone.id);
              return (
                <Card key={zone.id} className="flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-medium uppercase tracking-wider text-fg-muted">
                          {zone.spaceName}
                        </div>
                        <Link
                          to={`/plants?zoneId=${encodeURIComponent(zone.id)}`}
                          className="text-lg font-bold text-fg hover:text-emerald-300"
                        >
                          {zone.name}
                        </Link>
                      </div>
                      <Badge tone={zone.activePlantCount > 0 ? 'emerald' : 'neutral'}>
                        <Sprout className="h-3 w-3" />
                        {zone.activePlantCount} active
                      </Badge>
                    </div>
                    {zone.description ? (
                      <p className="text-xs text-fg-muted">{zone.description}</p>
                    ) : null}
                    <div className="flex flex-wrap gap-3 pt-1 text-[11px] text-fg-muted">
                      <span>Watered: {formatRelativeTime(zone.lastWateredAt)}</span>
                      <span>Fed: {formatRelativeTime(zone.lastFedAt)}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={zonePlants.length === 0}
                      onClick={() => setBatchTarget({ zone, type: 'water' })}
                    >
                      <Droplets className="h-3.5 w-3.5 text-sky-400" />
                      Batch Water
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={zonePlants.length === 0}
                      onClick={() => setBatchTarget({ zone, type: 'feed' })}
                    >
                      <FlaskConical className="h-3.5 w-3.5 text-emerald-400" />
                      Batch Feed
                    </Button>
                  </div>
                </Card>
              );
            })}
        </div>
      )}

      {batchTarget ? (
        <ZoneBatchActionSheet
          open={Boolean(batchTarget)}
          onClose={() => setBatchTarget(null)}
          zone={batchTarget.zone}
          initialEventType={batchTarget.type}
          activePlants={activePlants.filter((p) => p.zoneId === batchTarget.zone.id)}
        />
      ) : null}

      <ModalDialog
        open={newZoneOpen}
        onClose={() => setNewZoneOpen(false)}
        title="Add Grow Zone"
        variant="center"
      >
        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Space</label>
            <Select
              value={zoneSpaceId || spaces[0]?.id || ''}
              onChange={(e) => setZoneSpaceId(e.target.value)}
            >
              {spaces.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Zone Name</label>
            <Input
              value={zoneName}
              onChange={(e) => setZoneName(e.target.value)}
              placeholder="e.g., 2x4 Auto Tent"
            />
          </div>
          <Button
            className="w-full"
            disabled={!zoneName.trim() || createZoneMutation.isPending}
            onClick={() => createZoneMutation.mutate()}
          >
            Create Zone
          </Button>
        </div>
      </ModalDialog>
    </div>
  );
}
