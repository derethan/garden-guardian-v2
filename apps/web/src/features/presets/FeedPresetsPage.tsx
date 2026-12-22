import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, FlaskConical, Info, Pencil, Plus, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import type { FeedPreset } from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { ModalDialog } from '../../components/ui/ModalDialog';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormAlert,
  FormField,
  Input,
  Textarea,
} from '../../components/ui/primitives';

type EcUnit = 'ms' | 'us';

interface PresetFormErrors {
  name?: string;
  targetPh?: string;
  targetEc?: string;
  targetPpm?: string;
}

/**
 * Normalizes a grower's EC input to mS/cm (0–20).
 * Supports both mS/cm (e.g. 1.2) and µS/cm (e.g. 1200) — if a user enters a value > 20
 * while in mS/cm mode, it is automatically interpreted as µS/cm and divided by 1000.
 */
export function normalizeEcToMs(
  raw: string,
  unit: EcUnit,
): { valueMs: number | null; autoConvertedFromUs: boolean; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { valueMs: null, autoConvertedFromUs: false };

  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) {
    return { valueMs: null, autoConvertedFromUs: false, error: 'Enter a valid number (0 or higher).' };
  }

  if (unit === 'us') {
    if (num > 20000) {
      return {
        valueMs: null,
        autoConvertedFromUs: false,
        error: 'Max EC is 20,000 µS/cm (20.0 mS/cm).',
      };
    }
    return {
      valueMs: Math.round((num / 1000) * 100) / 100,
      autoConvertedFromUs: false,
    };
  }

  // mS/cm mode: values > 20 (e.g. 1200) are treated as µS/cm automatically
  if (num > 20) {
    if (num > 20000) {
      return {
        valueMs: null,
        autoConvertedFromUs: true,
        error: 'Enter 0–20 mS/cm (e.g. 1.2) or 0–20,000 µS/cm (e.g. 1200).',
      };
    }
    return {
      valueMs: Math.round((num / 1000) * 100) / 100,
      autoConvertedFromUs: true,
    };
  }

  return {
    valueMs: Math.round(num * 100) / 100,
    autoConvertedFromUs: false,
  };
}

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
  const [ecUnit, setEcUnit] = useState<EcUnit>('ms');
  const [targetPpm, setTargetPpm] = useState('');
  const [errors, setErrors] = useState<PresetFormErrors>({});
  const [submitError, setSubmitError] = useState<string | undefined>();

  function openModal(editing: FeedPreset | null) {
    setName(editing?.name ?? '');
    setDescription(editing?.description ?? '');
    setTargetPh(editing?.targetPh != null ? String(editing.targetPh) : '');
    setEcUnit('ms');
    setTargetEc(editing?.targetEc != null ? String(editing.targetEc) : '');
    setTargetPpm(editing?.targetPpm != null ? String(editing.targetPpm) : '');
    setErrors({});
    setSubmitError(undefined);
    setModal({ open: true, editing });
  }

  function handleSwitchEcUnit(nextUnit: EcUnit) {
    if (nextUnit === ecUnit) return;
    const trimmed = targetEc.trim();
    if (trimmed) {
      const num = Number(trimmed);
      if (Number.isFinite(num) && num >= 0) {
        if (nextUnit === 'us' && num <= 20) {
          setTargetEc(String(Math.round(num * 1000)));
        } else if (nextUnit === 'ms' && num > 20) {
          setTargetEc(String(Math.round((num / 1000) * 100) / 100));
        }
      }
    }
    setEcUnit(nextUnit);
    setErrors((prev) => ({ ...prev, targetEc: undefined }));
  }

  const saveMutation = useMutation({
    mutationFn: (payload: {
      name: string;
      description: string | null;
      targetPh: number | null;
      targetEc: number | null;
      targetPpm: number | null;
    }) => {
      return modal.editing
        ? repository.updateFeedPreset(modal.editing.id, payload)
        : repository.createFeedPreset(payload);
    },
    onSuccess: () => {
      setModal({ open: false, editing: null });
      setSubmitError(undefined);
      queryClient.invalidateQueries({ queryKey: ['feedPresets'] });
      toast.success(modal.editing ? 'Feed preset updated' : 'Feed preset saved');
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Failed to save preset';
      setSubmitError(msg);
      toast.error(msg);
    },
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

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nextErrors: PresetFormErrors = {};

    const cleanName = name.trim();
    if (!cleanName) {
      nextErrors.name = 'Enter a preset name (e.g. Bloom Week 5).';
    }

    let parsedPh: number | null = null;
    if (targetPh.trim()) {
      const phNum = Number(targetPh.trim());
      if (!Number.isFinite(phNum) || phNum < 0 || phNum > 14) {
        nextErrors.targetPh = 'pH must be between 0 and 14.';
      } else {
        parsedPh = Math.round(phNum * 100) / 100;
      }
    }

    const ecResult = normalizeEcToMs(targetEc, ecUnit);
    if (ecResult.error) {
      nextErrors.targetEc = ecResult.error;
    }

    let parsedPpm: number | null = null;
    if (targetPpm.trim()) {
      const ppmNum = Number(targetPpm.trim());
      if (!Number.isFinite(ppmNum) || ppmNum < 0 || ppmNum > 10000) {
        nextErrors.targetPpm = 'PPM must be between 0 and 10,000.';
      } else {
        parsedPpm = Math.round(ppmNum);
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitError(undefined);
    saveMutation.mutate({
      name: cleanName,
      description: description.trim() || null,
      targetPh: parsedPh,
      targetEc: ecResult.valueMs,
      targetPpm: parsedPpm,
    });
  }

  const ecPreview = normalizeEcToMs(targetEc, ecUnit);
  const hasFieldErrors = Object.values(errors).some(Boolean);
  const active = presets.filter((p) => !p.isArchived);
  const archived = presets.filter((p) => p.isArchived);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-fg">Saved Feed Presets</h1>
          <p className="text-xs text-fg-muted">
            Reusable nutrient recipes for 1-tap logging in Zone Batch Feeds and QR Quick-Actions
          </p>
        </div>
        <Button size="sm" onClick={() => openModal(null)}>
          <Plus className="h-4 w-4" />
          New Preset
        </Button>
      </div>

      {/* Contextual Help Banner */}
      <Card className="flex items-start gap-2.5 border-brand-border/70 bg-brand-subtle/60 p-3.5 text-xs">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-text" />
        <div className="space-y-1 text-fg-muted">
          <p className="font-medium text-fg">How Feed Presets work</p>
          <p>
            Save your regular nutrient mixes (like <em>Veg Base</em>, <em>Mid-Bloom</em>, or{' '}
            <em>Flush</em>) with target pH, EC, and PPM once. Whenever you tap{' '}
            <strong className="text-fg">Batch Feed</strong> on a Grow Zone or scan a plant&apos;s QR
            tag, you can log that exact recipe in one tap—and archiving a preset keeps all historical
            feed logs intact.
          </p>
        </div>
      </Card>

      {active.length === 0 ? (
        <EmptyState
          icon={<FlaskConical className="h-6 w-6" />}
          title="No active feed presets yet"
          description="Create a reusable nutrient mix with target pH, EC, and PPM for 1-tap logging during batch feeds."
          action={
            <Button size="sm" onClick={() => openModal(null)}>
              <Plus className="h-4 w-4" />
              Create Your First Preset
            </Button>
          }
        />
      ) : (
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
                {preset.targetEc != null ? (
                  <Badge tone="emerald">
                    EC {preset.targetEc} mS/cm ({Math.round(preset.targetEc * 1000)} µS)
                  </Badge>
                ) : null}
                {preset.targetPpm != null ? (
                  <Badge tone="violet">{preset.targetPpm} PPM</Badge>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}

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
        <form noValidate onSubmit={handleSubmit} className="space-y-3">
          {submitError ? <FormAlert tone="error" title="Could not save preset" message={submitError} /> : null}
          {hasFieldErrors ? (
            <FormAlert tone="error" message="Please fix the highlighted fields below." />
          ) : null}

          <FormField label="Preset Name" required error={errors.name}>
            <Input
              error={Boolean(errors.name)}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="e.g., Bloom Week 5"
            />
          </FormField>

          <FormField
            label="Recipe / Mixing Notes"
            helperText="Include dosages per gallon/liter and additive order."
          >
            <Textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="4ml/gal Bloom + 2ml/gal CalMag..."
            />
          </FormField>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FormField label="Target pH" error={errors.targetPh} helperText="0 – 14">
              <Input
                type="number"
                step="0.1"
                min="0"
                max="14"
                error={Boolean(errors.targetPh)}
                value={targetPh}
                onChange={(e) => {
                  setTargetPh(e.target.value);
                  setErrors((prev) => ({ ...prev, targetPh: undefined }));
                }}
                placeholder="6.2"
              />
            </FormField>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <label
                  htmlFor="preset-target-ec"
                  className={`block text-xs font-medium ${
                    errors.targetEc ? 'text-rose-700 dark:text-rose-300' : 'text-fg-muted'
                  }`}
                >
                  Target EC
                </label>
                <div className="inline-flex rounded-md border border-border-subtle bg-input-bg p-0.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => handleSwitchEcUnit('ms')}
                    className={`rounded px-1.5 py-0.5 font-medium transition cursor-pointer ${
                      ecUnit === 'ms' ? 'bg-brand text-brand-fg' : 'text-fg-muted hover:text-fg'
                    }`}
                  >
                    mS/cm
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchEcUnit('us')}
                    className={`rounded px-1.5 py-0.5 font-medium transition cursor-pointer ${
                      ecUnit === 'us' ? 'bg-brand text-brand-fg' : 'text-fg-muted hover:text-fg'
                    }`}
                  >
                    µS/cm
                  </button>
                </div>
              </div>
              <Input
                id="preset-target-ec"
                type="number"
                step={ecUnit === 'ms' ? '0.1' : '50'}
                min="0"
                max={ecUnit === 'ms' ? '20000' : '20000'}
                error={Boolean(errors.targetEc)}
                value={targetEc}
                onChange={(e) => {
                  setTargetEc(e.target.value);
                  setErrors((prev) => ({ ...prev, targetEc: undefined }));
                }}
                placeholder={ecUnit === 'ms' ? '1.8 or 1800' : '1800'}
              />
              {errors.targetEc ? (
                <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">
                  {errors.targetEc}
                </p>
              ) : ecPreview.valueMs !== null && (ecUnit === 'us' || ecPreview.autoConvertedFromUs) ? (
                <p className="text-[11px] text-brand-text">
                  Saved as <strong>{ecPreview.valueMs} mS/cm</strong> (
                  {Math.round(ecPreview.valueMs * 1000)} µS/cm)
                </p>
              ) : (
                <p className="text-[11px] text-fg-muted/85">
                  Accepts 1.2 (mS) or 1200 (µS)
                </p>
              )}
            </div>

            <FormField label="Target PPM" error={errors.targetPpm} helperText="0 – 10,000">
              <Input
                type="number"
                min="0"
                max="10000"
                error={Boolean(errors.targetPpm)}
                value={targetPpm}
                onChange={(e) => {
                  setTargetPpm(e.target.value);
                  setErrors((prev) => ({ ...prev, targetPpm: undefined }));
                }}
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
