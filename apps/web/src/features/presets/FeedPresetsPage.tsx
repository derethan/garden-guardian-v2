import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, FlaskConical, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { useRepository } from '../../data/RepositoryContext';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { Badge, Button, Card, Input, Textarea } from '../../components/ui/primitives';

export function FeedPresetsPage() {
  const { repository, mode } = useRepository();
  const queryClient = useQueryClient();

  const { data: presets = [] } = useQuery({
    queryKey: ['feedPresets', 'all', mode],
    queryFn: () => repository.listFeedPresets(true),
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [targetPh, setTargetPh] = useState('');
  const [targetEc, setTargetEc] = useState('');
  const [targetPpm, setTargetPpm] = useState('');

  const createMutation = useMutation({
    mutationFn: () =>
      repository.createFeedPreset({
        name: name.trim(),
        description: description.trim() || null,
        targetPh: targetPh ? Number(targetPh) : null,
        targetEc: targetEc ? Number(targetEc) : null,
        targetPpm: targetPpm ? Math.round(Number(targetPpm)) : null,
      }),
    onSuccess: () => {
      setName('');
      setDescription('');
      setTargetPh('');
      setTargetEc('');
      setTargetPpm('');
      setCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ['feedPresets'] });
      toast.success('Feed preset saved');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to create preset'),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => repository.archiveFeedPreset(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['feedPresets'] });
      toast.success('Preset archived (past feed logs remain preserved)');
    },
  });

  const active = presets.filter((p) => !p.isArchived);
  const archived = presets.filter((p) => p.isArchived);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-fg">Saved Feed Presets</h1>
          <p className="text-xs text-fg-muted">
            1-tap nutrient recipes selectable during QR Quick-Actions and Zone Batch Feeds
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          New Preset
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {active.map((preset) => (
          <Card key={preset.id} className="flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FlaskConical className="h-4 w-4 text-emerald-400" />
                  <h2 className="font-semibold text-fg">{preset.name}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => archiveMutation.mutate(preset.id)}
                  className="rounded-lg p-1.5 text-fg-muted hover:bg-surface-elevated hover:text-rose-300 cursor-pointer"
                  aria-label={`Archive ${preset.name}`}
                >
                  <Archive className="h-4 w-4" />
                </button>
              </div>
              {preset.description ? (
                <p className="text-xs text-fg-muted">{preset.description}</p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {preset.targetPh != null ? <Badge tone="sky">pH {preset.targetPh}</Badge> : null}
              {preset.targetEc != null ? <Badge tone="emerald">EC {preset.targetEc}</Badge> : null}
              {preset.targetPpm != null ? <Badge tone="violet">{preset.targetPpm} PPM</Badge> : null}
            </div>
          </Card>
        ))}
      </div>

      {archived.length > 0 ? (
        <div className="space-y-2 pt-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
            Archived Presets ({archived.length})
          </h2>
          <div className="space-y-1.5">
            {archived.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface/50 px-3.5 py-2 text-xs text-fg-muted"
              >
                <span>{p.name}</span>
                <Badge>Archived</Badge>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Feed Preset"
        variant="center"
      >
        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Preset Name</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Bloom Week 5"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Recipe / Notes</label>
            <Textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="4ml/gal Bloom + 2ml/gal CalMag..."
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-muted">Target pH</label>
              <Input
                type="number"
                step="0.1"
                value={targetPh}
                onChange={(e) => setTargetPh(e.target.value)}
                placeholder="6.2"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-muted">Target EC</label>
              <Input
                type="number"
                step="0.1"
                value={targetEc}
                onChange={(e) => setTargetEc(e.target.value)}
                placeholder="1.8"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-muted">Target PPM</label>
              <Input
                type="number"
                value={targetPpm}
                onChange={(e) => setTargetPpm(e.target.value)}
                placeholder="900"
              />
            </div>
          </div>
          <Button
            className="w-full"
            disabled={!name.trim() || createMutation.isPending}
            onClick={() => createMutation.mutate()}
          >
            Save Feed Preset
          </Button>
        </div>
      </ModalDialog>
    </div>
  );
}
