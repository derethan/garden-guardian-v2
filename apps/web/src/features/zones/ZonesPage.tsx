import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  Droplets,
  FlaskConical,
  FolderKanban,
  Pencil,
  Plus,
  RotateCcw,
  Sprout,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Space, ZoneWithStats } from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { formatRelativeTime } from '../../lib/cn';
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
} from '../../components/ui/primitives';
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
  const [showArchived, setShowArchived] = useState(false);

  // Zone Create/Edit Modal
  const [zoneModal, setZoneModal] = useState<{ open: boolean; editing: ZoneWithStats | null }>({
    open: false,
    editing: null,
  });
  const [zoneName, setZoneName] = useState('');
  const [zoneDesc, setZoneDesc] = useState('');
  const [zoneSpaceId, setZoneSpaceId] = useState('');
  const [zoneErrors, setZoneErrors] = useState<{ name?: string; spaceId?: string }>({});

  // Spaces Manager Modal
  const [spacesOpen, setSpacesOpen] = useState(false);
  const [editingSpace, setEditingSpace] = useState<Space | null>(null);
  const [spaceName, setSpaceName] = useState('');
  const [spaceDesc, setSpaceDesc] = useState('');
  const [spaceError, setSpaceError] = useState<string | undefined>();

  function openZoneModal(editing: ZoneWithStats | null) {
    setZoneName(editing?.name ?? '');
    setZoneDesc(editing?.description ?? '');
    setZoneSpaceId(editing?.spaceId ?? spaces[0]?.id ?? '');
    setZoneErrors({});
    setZoneModal({ open: true, editing });
  }

  const saveZoneMutation = useMutation({
    mutationFn: () => {
      const payload = {
        spaceId: zoneSpaceId || spaces[0]?.id || '',
        name: zoneName.trim(),
        description: zoneDesc.trim() || null,
      };
      return zoneModal.editing
        ? repository.updateZone(zoneModal.editing.id, payload)
        : repository.createZone(payload);
    },
    onSuccess: () => {
      setZoneModal({ open: false, editing: null });
      queryClient.invalidateQueries({ queryKey: ['zones'] });
      toast.success(zoneModal.editing ? 'Zone updated' : 'Zone created');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to save zone'),
  });

  const archiveZoneMutation = useMutation({
    mutationFn: ({ id, isArchived }: { id: string; isArchived: boolean }) =>
      repository.updateZone(id, { isArchived }),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['zones'] });
      toast.success(vars.isArchived ? 'Zone archived' : 'Zone restored');
    },
  });

  const deleteZoneMutation = useMutation({
    mutationFn: (id: string) => repository.deleteZone(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['zones'] });
      toast.success('Zone deleted');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Delete failed'),
  });

  const saveSpaceMutation = useMutation({
    mutationFn: () => {
      const payload = { name: spaceName.trim(), description: spaceDesc.trim() || null };
      return editingSpace
        ? repository.updateSpace(editingSpace.id, payload)
        : repository.createSpace(payload);
    },
    onSuccess: () => {
      setEditingSpace(null);
      setSpaceName('');
      setSpaceDesc('');
      queryClient.invalidateQueries({ queryKey: ['spaces'] });
      queryClient.invalidateQueries({ queryKey: ['zones'] });
      toast.success('Space saved');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to save space'),
  });

  const deleteSpaceMutation = useMutation({
    mutationFn: (id: string) => repository.deleteSpace(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['spaces'] });
      toast.success('Space deleted');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Delete failed'),
  });

  const visibleZones = zones.filter((z) => (showArchived ? true : !z.isArchived));
  const archivedCount = zones.filter((z) => z.isArchived).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-fg">Grow Zones</h1>
          <p className="text-xs text-fg-muted">
            1-tap tent watering, feeding with saved presets, and space/zone management
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => setSpacesOpen(true)}>
            <FolderKanban className="h-4 w-4 text-brand-text" />
            Spaces ({spaces.length})
          </Button>
          <Link to="/presets">
            <Button size="sm" variant="secondary">
              <FlaskConical className="h-4 w-4 text-brand-text" />
              Presets
            </Button>
          </Link>
          <Button size="sm" onClick={() => openZoneModal(null)}>
            <Plus className="h-4 w-4" />
            Add Zone
          </Button>
        </div>
      </div>

      {archivedCount > 0 ? (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="text-xs text-fg-muted hover:text-fg cursor-pointer"
          >
            {showArchived ? 'Hide archived zones' : `Show archived zones (${archivedCount})`}
          </button>
        </div>
      ) : null}

      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="h-36 animate-pulse" />
          ))}
        </div>
      ) : visibleZones.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="h-6 w-6" />}
          title={archivedCount > 0 ? 'No active grow zones' : 'No grow zones yet'}
          description={
            archivedCount > 0
              ? 'All of your grow zones are currently archived. Restore one or create a new tent/zone.'
              : 'Create your first tent, dome, or drying room to organize plants and log 1-tap batch waterings.'
          }
          action={
            <>
              <Button size="sm" onClick={() => openZoneModal(null)}>
                <Plus className="h-4 w-4" />
                Add Zone
              </Button>
              {archivedCount > 0 ? (
                <Button size="sm" variant="secondary" onClick={() => setShowArchived(true)}>
                  Show Archived ({archivedCount})
                </Button>
              ) : null}
            </>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {visibleZones.map((zone) => {
            const zonePlants = activePlants.filter((p) => p.zoneId === zone.id);
            return (
              <Card
                key={zone.id}
                className={`flex flex-col justify-between gap-4 ${zone.isArchived ? 'opacity-65' : ''}`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium uppercase tracking-wider text-fg-muted">
                        {zone.spaceName}
                      </div>
                      <Link
                        to={`/plants?zoneId=${encodeURIComponent(zone.id)}`}
                        className="text-lg font-bold text-fg hover:text-brand-text"
                      >
                        {zone.name}
                      </Link>
                    </div>
                    <div className="flex items-center gap-1">
                      <Badge tone={zone.activePlantCount > 0 ? 'emerald' : 'neutral'}>
                        <Sprout className="h-3 w-3" />
                        {zone.activePlantCount}
                      </Badge>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        aria-label={`Edit ${zone.name}`}
                        onClick={() => openZoneModal(zone)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        aria-label={zone.isArchived ? `Restore ${zone.name}` : `Archive ${zone.name}`}
                        onClick={() =>
                          archiveZoneMutation.mutate({ id: zone.id, isArchived: !zone.isArchived })
                        }
                      >
                        {zone.isArchived ? (
                          <RotateCcw className="h-3.5 w-3.5 text-brand-text" />
                        ) : (
                          <Archive className="h-3.5 w-3.5" />
                        )}
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-rose-700 dark:text-rose-300"
                        aria-label={`Delete ${zone.name}`}
                        onClick={() => {
                          if (window.confirm(`Delete zone "${zone.name}"?`)) {
                            deleteZoneMutation.mutate(zone.id);
                          }
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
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
                    <Droplets className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                    Batch Water
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={zonePlants.length === 0}
                    onClick={() => setBatchTarget({ zone, type: 'feed' })}
                  >
                    <FlaskConical className="h-3.5 w-3.5 text-brand-text" />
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

      {/* Create / Edit Zone Modal */}
      <ModalDialog
        open={zoneModal.open}
        onClose={() => setZoneModal({ open: false, editing: null })}
        title={zoneModal.editing ? `Edit Zone — ${zoneModal.editing.name}` : 'Add Grow Zone'}
        subtitle="Fields marked with * are required"
        variant="center"
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const next: { name?: string; spaceId?: string } = {};
            if (!(zoneSpaceId || spaces[0]?.id)) next.spaceId = 'Create or select a grow space first.';
            if (!zoneName.trim()) next.name = 'Enter a zone name (e.g. Veg Tent, Flower Tent).';
            if (Object.keys(next).length > 0) {
              setZoneErrors(next);
              return;
            }
            setZoneErrors({});
            saveZoneMutation.mutate();
          }}
          className="space-y-3"
        >
          {Object.keys(zoneErrors).length > 0 ? (
            <FormAlert tone="error" message="Please complete the required fields below." />
          ) : null}
          <FormField label="Space" required error={zoneErrors.spaceId}>
            <Select
              error={Boolean(zoneErrors.spaceId)}
              value={zoneSpaceId}
              onChange={(e) => {
                setZoneSpaceId(e.target.value);
                setZoneErrors((p) => ({ ...p, spaceId: undefined }));
              }}
            >
              {spaces.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Zone Name" required error={zoneErrors.name}>
            <Input
              error={Boolean(zoneErrors.name)}
              value={zoneName}
              onChange={(e) => {
                setZoneName(e.target.value);
                setZoneErrors((p) => ({ ...p, name: undefined }));
              }}
              placeholder="e.g., 2x4 Auto Tent"
            />
          </FormField>
          <FormField label="Description" helperText="Optional tent dimensions, lighting, or notes.">
            <Textarea
              rows={2}
              value={zoneDesc}
              onChange={(e) => setZoneDesc(e.target.value)}
              placeholder="Optional tent dimensions, lighting, or environment notes..."
            />
          </FormField>
          <Button type="submit" className="w-full" disabled={saveZoneMutation.isPending}>
            {zoneModal.editing ? 'Save Zone' : 'Create Zone'}
          </Button>
        </form>
      </ModalDialog>

      {/* Spaces Manager Modal */}
      <ModalDialog
        open={spacesOpen}
        onClose={() => {
          setSpacesOpen(false);
          setEditingSpace(null);
          setSpaceName('');
          setSpaceDesc('');
          setSpaceError(undefined);
        }}
        title="Manage Grow Spaces"
        subtitle="Top-level rooms or buildings that contain your Zones"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-fg-muted">
              Existing Spaces ({spaces.length})
            </div>
            {spaces.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border-subtle px-3 py-4 text-center text-xs text-fg-muted">
                No grow spaces yet. Add your first room or tent area below.
              </p>
            ) : (
              spaces.map((sp) => (
                <div
                  key={sp.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs transition ${
                    editingSpace?.id === sp.id
                      ? 'border-brand bg-brand-subtle'
                      : 'border-border-subtle bg-surface-elevated/50'
                  }`}
                >
                  <div>
                    <div className="font-semibold text-fg">{sp.name}</div>
                    {sp.description ? <div className="text-fg-muted">{sp.description}</div> : null}
                  </div>
                  <div className="flex gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      aria-label={`Edit space ${sp.name}`}
                      onClick={() => {
                        setEditingSpace(sp);
                        setSpaceName(sp.name);
                        setSpaceDesc(sp.description ?? '');
                        setSpaceError(undefined);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-rose-700 dark:text-rose-300"
                      aria-label={`Delete space ${sp.name}`}
                      onClick={() => {
                        if (window.confirm(`Delete space "${sp.name}"?`)) {
                          deleteSpaceMutation.mutate(sp.id);
                        }
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>

          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (!spaceName.trim()) {
                setSpaceError('Enter a name for this space (e.g. Indoor Grow).');
                return;
              }
              setSpaceError(undefined);
              saveSpaceMutation.mutate();
            }}
            className="space-y-2.5 rounded-xl border border-border-subtle bg-bg p-3"
          >
            <div className="text-xs font-semibold text-fg">
              {editingSpace ? `Editing: ${editingSpace.name}` : 'Add New Space'}
            </div>
            <FormField label="Space Name" required error={spaceError}>
              <Input
                error={Boolean(spaceError)}
                value={spaceName}
                onChange={(e) => {
                  setSpaceName(e.target.value);
                  setSpaceError(undefined);
                }}
                placeholder="e.g., Basement Grow or Outdoor Greenhouse"
              />
            </FormField>
            <FormField label="Description">
              <Input
                value={spaceDesc}
                onChange={(e) => setSpaceDesc(e.target.value)}
                placeholder="Optional description"
              />
            </FormField>
            <div className="flex gap-2">
              <Button type="submit" size="sm" className="flex-1" disabled={saveSpaceMutation.isPending}>
                {editingSpace ? 'Update Space' : 'Create Space'}
              </Button>
              {editingSpace ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditingSpace(null);
                    setSpaceName('');
                    setSpaceDesc('');
                    setSpaceError(undefined);
                  }}
                >
                  Cancel
                </Button>
              ) : null}
            </div>
          </form>
        </div>
      </ModalDialog>
    </div>
  );
}
