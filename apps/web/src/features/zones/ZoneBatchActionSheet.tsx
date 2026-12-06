import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Clock, Droplets, FlaskConical } from 'lucide-react';
import { toast } from 'sonner';
import type { PlantSummary, ZoneWithStats } from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { toLocalDatetimeInputValue } from '../../lib/cn';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { Badge, Button, Input, Textarea, stageTone } from '../../components/ui/primitives';

interface ZoneBatchActionSheetProps {
  open: boolean;
  onClose: () => void;
  zone: ZoneWithStats;
  initialEventType: 'water' | 'feed';
  activePlants: PlantSummary[];
}

export function ZoneBatchActionSheet({
  open,
  onClose,
  zone,
  initialEventType,
  activePlants,
}: ZoneBatchActionSheetProps) {
  const { repository, mode } = useRepository();
  const queryClient = useQueryClient();

  const { data: presets = [] } = useQuery({
    queryKey: ['feedPresets', mode],
    queryFn: () => repository.listFeedPresets(false),
    enabled: open,
  });

  const [eventType, setEventType] = useState<'water' | 'feed'>(initialEventType);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(activePlants.map((p) => p.id)),
  );
  const [feedPresetId, setFeedPresetId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [showTimeOverride, setShowTimeOverride] = useState(false);
  const [customTime, setCustomTime] = useState(() => toLocalDatetimeInputValue());

  useEffect(() => {
    if (open) {
      setEventType(initialEventType);
      setSelectedIds(new Set(activePlants.map((p) => p.id)));
      setNotes('');
      setShowTimeOverride(false);
    }
  }, [open, initialEventType, activePlants]);

  const effectivePresetId = feedPresetId || presets[0]?.id || '';

  const batchMutation = useMutation({
    mutationFn: () =>
      repository.createZoneBatchEvent({
        zoneId: zone.id,
        eventType,
        plantInstanceIds: Array.from(selectedIds),
        feedPresetId: eventType === 'feed' && effectivePresetId ? effectivePresetId : null,
        notes: notes.trim() || null,
        occurredAt:
          showTimeOverride && customTime ? new Date(customTime).toISOString() : undefined,
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['zones'] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
      toast.success(
        `Logged ${eventType} for ${created.length} plant${created.length === 1 ? '' : 's'} in ${zone.name}`,
      );
      onClose();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Batch log failed'),
  });

  function togglePlant(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={`Batch ${eventType === 'water' ? 'Water' : 'Feed'} — ${zone.name}`}
      subtitle="All active plants pre-checked; uncheck any exceptions"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            variant={eventType === 'water' ? 'primary' : 'secondary'}
            onClick={() => setEventType('water')}
          >
            <Droplets className="h-4 w-4" />
            Batch Water
          </Button>
          <Button
            size="sm"
            variant={eventType === 'feed' ? 'primary' : 'secondary'}
            onClick={() => setEventType('feed')}
          >
            <FlaskConical className="h-4 w-4" />
            Batch Feed
          </Button>
        </div>

        {eventType === 'feed' ? (
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-fg-muted">Saved Feed Preset</label>
            <div className="grid grid-cols-1 gap-1.5">
              {presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setFeedPresetId(preset.id)}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition cursor-pointer ${
                    effectivePresetId === preset.id
                      ? 'border-emerald-500 bg-emerald-500/15 text-fg'
                      : 'border-border-subtle bg-bg text-fg-muted hover:text-fg'
                  }`}
                >
                  <div>
                    <div className="font-semibold text-fg">{preset.name}</div>
                    {preset.description ? (
                      <div className="text-[11px] text-fg-muted">{preset.description}</div>
                    ) : null}
                  </div>
                  <div className="font-mono text-[11px] text-emerald-300">
                    {preset.targetPh != null ? `pH ${preset.targetPh}` : ''}
                    {preset.targetEc != null ? ` · EC ${preset.targetEc}` : ''}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-fg-muted">
              Selected ({selectedIds.size} of {activePlants.length})
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds(new Set(activePlants.map((p) => p.id)))}
                className="text-emerald-400 hover:underline cursor-pointer"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-fg-muted hover:underline cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="max-h-56 space-y-1.5 overflow-y-auto">
            {activePlants.map((p) => {
              const checked = selectedIds.has(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => togglePlant(p.id)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                    checked
                      ? 'border-emerald-500/40 bg-emerald-950/20'
                      : 'border-border-subtle bg-bg opacity-60'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                        checked
                          ? 'border-emerald-500 bg-emerald-500 text-emerald-950'
                          : 'border-border-subtle bg-surface'
                      }`}
                    >
                      {checked ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : null}
                    </span>
                    <div>
                      <div className="text-sm font-medium text-fg">{p.displayName}</div>
                      <div className="text-xs text-fg-muted">
                        {p.phenotypeCode}
                        {p.activeTagCode ? ` · ${p.activeTagCode}` : ''}
                      </div>
                    </div>
                  </div>
                  <Badge tone={stageTone(p.stage)}>{p.stage}</Badge>
                </button>
              );
            })}
            {activePlants.length === 0 ? (
              <p className="py-4 text-center text-xs text-fg-muted">
                No active plants in this zone.
              </p>
            ) : null}
          </div>
        </div>

        <Textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional batch note (e.g., 15% runoff)..."
        />

        <div>
          <button
            type="button"
            onClick={() => setShowTimeOverride((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs text-fg-muted hover:text-fg cursor-pointer"
          >
            <Clock className="h-3.5 w-3.5" />
            {showTimeOverride ? 'Using custom time' : 'Defaults to NOW — tap to back-date'}
          </button>
          {showTimeOverride ? (
            <Input
              className="mt-2"
              type="datetime-local"
              value={customTime}
              onChange={(e) => setCustomTime(e.target.value)}
            />
          ) : null}
        </div>

        <Button
          className="w-full"
          size="lg"
          disabled={selectedIds.size === 0 || batchMutation.isPending}
          onClick={() => batchMutation.mutate()}
        >
          {batchMutation.isPending
            ? 'Logging...'
            : `Log ${eventType === 'water' ? 'Water' : 'Feed'} for ${selectedIds.size} Plant${
                selectedIds.size === 1 ? '' : 's'
              }`}
        </Button>
      </div>
    </ModalDialog>
  );
}
