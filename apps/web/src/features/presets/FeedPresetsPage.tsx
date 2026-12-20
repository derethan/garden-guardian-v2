import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, FlaskConical, Pencil, Plus, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import type { FeedPreset } from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { ModalDialog } from '../../components/ui/ModalDialog';
import {
  Badge,
  Button,
  Card,
  FormAlert,
  FormField,
  Input,
  Textarea,
} from '../../components/ui/primitives';

export function FeedPresetsPage() {
  const { repository, mode } = useRepository();
  const queryClient = useQueryClient();

  const { data: presets = [] } = useQuery({
    queryKey: ['feedPresets', 'all', mode],
    queryFn: () => repository.listFeedPresets(true),
  });

  const [modal, setModal] = useState<{ open: boolean; editing: FeedPreset | null }>({
    open: false,
    editing: null,
  });
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [targetPh, setTargetPh] = useState('');
  const [targetEc, setTargetEc] = useState('');
  const [targetPpm, setTargetPpm] = useState('');
  const [nameError, setNameError] = useState<string | undefined>();

  function openModal(editing: FeedPreset | null) {
    setName(editing?.name ?? '');
    setDescription(editing?.description ?? '');
    setTargetPh(editing?.targetPh != null ? String(editing.targetPh) : '');
    setTargetEc(editing?.targetEc != null ? String(editing.targetEc) : '');
    setTargetPpm(editing?.targetPpm != null ? String(editing.targetPpm) : '');
    setNameError(undefined);
    setModal({ open: true, editing });
  }

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        targetPh: targetPh ? Number(targetPh) : null,
        targetEc: targetEc ? Number(targetEc) : null,
        targetPpm: targetPpm ? Math.round(Number(targetPpm)) : null,
      };
      return modal.editing
        ? repository.updateFeedPreset(modal.editing.id, payload)
        : repository.createFeedPreset(payload);
    },
    onSuccess: () => {
      setModal({ open: false, editing: null });
      queryClient.invalidateQueries({ queryKey: ['feedPresets'] });
      toast.success(modal.editing ? 'Feed preset updated' : 'Feed preset saved');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to save preset'),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => repository.archiveFeedPreset(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['feedPresets'] });
      toast.success('Preset archived (past feed logs remain preserved)');
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (id: string) => repository.updateFeedPreset(id, { isArchived: false }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['feedPresets'] });
      toast.success('Preset restored');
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
        <Button size="sm" onClick={() => openModal(null)}>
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
                  <FlaskConical className="h-4 w-4 text-brand-text" />
                  <h2 className="font-semibold text-fg">{preset.name}</h2>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openModal(preset)}
                    className="rounded-lg p-1.5 text-fg-muted hover:bg-surface-elevated hover:text-fg cursor-pointer"
                    aria-label={`Edit ${preset.name}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => archiveMutation.mutate(preset.id)}
                    className="rounded-lg p-1.5 text-fg-muted hover:bg-surface-elevated hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer"
                    aria-label={`Archive ${preset.name}`}
                  >
                    <Archive className="h-4 w-4" />
                  </button>
                </div>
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
                <Button
                  size="sm"
                  variant="ghost"
                  className="min-h-7 px-2 text-xs text-brand-text"
                  onClick={() => restoreMutation.mutate(p.id)}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restore
                </Button>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <ModalDialog
        open={modal.open}
        onClose={() => setModal({ open: false, editing: null })}
        title={modal.editing ? `Edit Preset — ${modal.editing.name}` : 'New Feed Preset'}
        subtitle="Fields marked with * are required"
        variant="center"
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) {
              setNameError('Enter a preset name (e.g. Bloom Week 5).');
              return;
            }
            setNameError(undefined);
            saveMutation.mutate();
          }}
          className="space-y-3"
        >
          {nameError ? <FormAlert tone="error" message={nameError} /> : null}
          <FormField label="Preset Name" required error={nameError}>
            <Input
              error={Boolean(nameError)}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setNameError(undefined);
              }}
              placeholder="e.g., Bloom Week 5"
            />
          </FormField>
          <FormField label="Recipe / Notes">
            <Textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="4ml/gal Bloom + 2ml/gal CalMag..."
            />
          </FormField>
          <div className="grid grid-cols-3 gap-2">
            <FormField label="Target pH">
              <Input
                type="number"
                step="0.1"
                value={targetPh}
                onChange={(e) => setTargetPh(e.target.value)}
                placeholder="6.2"
              />
            </FormField>
            <FormField label="Target EC">
              <Input
                type="number"
                step="0.1"
                value={targetEc}
                onChange={(e) => setTargetEc(e.target.value)}
                placeholder="1.8"
              />
            </FormField>
            <FormField label="Target PPM">
              <Input
                type="number"
                value={targetPpm}
                onChange={(e) => setTargetPpm(e.target.value)}
                placeholder="900"
              />
            </FormField>
          </div>
          <Button type="submit" className="w-full" disabled={saveMutation.isPending}>
            {modal.editing ? 'Save Changes' : 'Save Feed Preset'}
          </Button>
        </form>
      </ModalDialog>
    </div>
  );
}
