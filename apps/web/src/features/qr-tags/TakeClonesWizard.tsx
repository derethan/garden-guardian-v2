import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, QrCode, Scissors, SkipForward } from 'lucide-react';
import { toast } from 'sonner';
import {
  PLANT_ROLES,
  parseTagCodeFromScan,
  type PlantRole,
  type PlantSummary,
} from '@gg/shared';
import { RepositoryError } from '../../data/apiRepository';
import { useRepository } from '../../data/RepositoryContext';
import { GrowRunSelect } from '../../components/ui/GrowRunSelect';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { Badge, Button, Input, Select } from '../../components/ui/primitives';
import { QrScannerModal } from './QrScannerModal';

interface TakeClonesWizardProps {
  open: boolean;
  onClose: () => void;
  motherPlant: PlantSummary;
  initialTagCode?: string;
}

function defaultCloneRole(parentRole: PlantRole): PlantRole {
  if (parentRole === 'hunt') return 'hunt';
  if (parentRole === 'backup') return 'backup';
  return 'production';
}

export function TakeClonesWizard({
  open,
  onClose,
  motherPlant,
  initialTagCode,
}: TakeClonesWizardProps) {
  const { repository, mode } = useRepository();
  const queryClient = useQueryClient();

  const { data: zones = [] } = useQuery({
    queryKey: ['zones', mode],
    queryFn: () => repository.listZones(),
    enabled: open,
  });
  const { data: runs = [] } = useQuery({
    queryKey: ['growRuns', mode],
    queryFn: () => repository.listGrowRuns(),
    enabled: open,
  });
  const { data: tags = [] } = useQuery({
    queryKey: ['tags', mode],
    queryFn: () => repository.listTags(),
    enabled: open,
  });

  const defaultZoneId =
    zones.find((z) => /clone|dome|prop/i.test(z.name))?.id ?? zones[0]?.id ?? motherPlant.zoneId;

  const [count, setCount] = useState(4);
  const [zoneId, setZoneId] = useState<string>('');
  const [runId, setRunId] = useState<string>(motherPlant.runId ?? '');
  const [role, setRole] = useState<PlantRole>(() => defaultCloneRole(motherPlant.role));
  const [namePrefix, setNamePrefix] = useState(`${motherPlant.phenotypeCode} Cut`);

  useEffect(() => {
    if (open) {
      setRole(defaultCloneRole(motherPlant.role));
      setRunId(motherPlant.runId ?? '');
      setNamePrefix(`${motherPlant.phenotypeCode} Cut`);
    }
  }, [open, motherPlant.id, motherPlant.role, motherPlant.runId, motherPlant.phenotypeCode]);

  const [createdClones, setCreatedClones] = useState<PlantSummary[] | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [boundTags, setBoundTags] = useState<Record<string, string>>({});
  const [manualTagCode, setManualTagCode] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [conflict, setConflict] = useState<{
    tagCode: string;
    currentPlantName: string;
  } | null>(null);

  const effectiveZoneId = zoneId || defaultZoneId;
  const unassignedTags = tags.filter((t) => !t.activePlant);

  const createClonesMutation = useMutation({
    mutationFn: () =>
      repository.takeClones(motherPlant.id, {
        count,
        zoneId: effectiveZoneId,
        runId: runId || null,
        role,
        namePrefix: namePrefix.trim() || undefined,
      }),
    onSuccess: async (result) => {
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      queryClient.invalidateQueries({ queryKey: ['zones'] });
      queryClient.invalidateQueries({ queryKey: ['events', motherPlant.id] });
      toast.success(
        `Created ${result.clones.length} Gen ${motherPlant.generation + 1} clone${
          result.clones.length === 1 ? '' : 's'
        }`,
      );
      setCreatedClones(result.clones);
      setActiveIndex(0);

      // If launched from an unassigned tag scan, bind that first tag automatically
      if (initialTagCode && result.clones[0]) {
        try {
          await repository.assignTag(initialTagCode, {
            plantInstanceId: result.clones[0].id,
            forceReassign: false,
          });
          setBoundTags({ [result.clones[0].id]: initialTagCode });
          queryClient.invalidateQueries({ queryKey: ['tags'] });
          if (result.clones.length > 1) {
            setActiveIndex(1);
          }
        } catch {
          // Leave for manual binding if already taken
        }
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to create clones');
    },
  });

  async function bindTagToCurrentClone(rawCode: string, forceReassign = false) {
    if (!createdClones) return;
    const currentClone = createdClones[activeIndex];
    if (!currentClone) return;

    const code = parseTagCodeFromScan(rawCode);
    if (!code) {
      toast.error('Invalid QR tag code');
      return;
    }

    try {
      await repository.assignTag(code, {
        plantInstanceId: currentClone.id,
        forceReassign,
      });
      navigator.vibrate?.(40);
      setBoundTags((prev) => ({ ...prev, [currentClone.id]: code }));
      setConflict(null);
      setManualTagCode('');
      queryClient.invalidateQueries({ queryKey: ['tags'] });
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      toast.success(`Bound ${code} → ${currentClone.displayName}`);

      if (activeIndex < createdClones.length - 1) {
        setActiveIndex((idx) => idx + 1);
      } else {
        setScannerOpen(false);
      }
    } catch (err) {
      if (err instanceof RepositoryError && err.code === 'TAG_ALREADY_ASSIGNED') {
        setScannerOpen(false);
        setConflict({
          tagCode: code,
          currentPlantName: String(err.details?.currentPlantName ?? 'another plant'),
        });
      } else {
        toast.error(err instanceof Error ? err.message : 'Failed to bind tag');
      }
    }
  }

  function handleClose() {
    setCreatedClones(null);
    setActiveIndex(0);
    setBoundTags({});
    setConflict(null);
    setScannerOpen(false);
    onClose();
  }

  const currentClone = createdClones?.[activeIndex];
  const boundCount = Object.keys(boundTags).length;

  return (
    <>
      <ModalDialog
        open={open}
        onClose={handleClose}
        title={createdClones ? 'Scan & Bind QR Tags' : 'Take Clones'}
        subtitle={`Mother: ${motherPlant.displayName} (Gen ${motherPlant.generation} → Gen ${
          motherPlant.generation + 1
        })`}
      >
        {!createdClones ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-medium text-fg-muted">Number of Clones</label>
              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 4, 6, 8].map((n) => (
                  <Button
                    key={n}
                    size="sm"
                    variant={count === n ? 'primary' : 'secondary'}
                    onClick={() => setCount(n)}
                  >
                    {n}
                  </Button>
                ))}
              </div>
              <Input
                type="number"
                min={1}
                max={50}
                value={count}
                onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-fg-muted">Target Zone</label>
                <Select
                  value={effectiveZoneId}
                  onChange={(e) => setZoneId(e.target.value)}
                >
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} ({z.spaceName})
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-fg-muted">Role</label>
                <Select value={role} onChange={(e) => setRole(e.target.value as PlantRole)}>
                  {PLANT_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            {role === 'mother' && count > 1 ? (
              <p className="rounded-lg border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/25 dark:text-amber-200/90">
                Tip: Usually only one kept plant is marked <strong>Mother</strong>. You can leave
                clones as <strong>production</strong> or <strong>backup</strong> and promote one to
                Mother later.
              </p>
            ) : null}

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-fg-muted">Grow Run (optional)</label>
                <GrowRunSelect runs={runs} value={runId} onChange={setRunId} emptyLabel="No specific run" />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-fg-muted">Clone Name Prefix</label>
                <Input
                  value={namePrefix}
                  onChange={(e) => setNamePrefix(e.target.value)}
                  placeholder="BD-04 Cut"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={handleClose}>
                Cancel
              </Button>
              <Button
                onClick={() => createClonesMutation.mutate()}
                disabled={createClonesMutation.isPending || !effectiveZoneId}
              >
                <Scissors className="h-4 w-4" />
                {createClonesMutation.isPending
                  ? 'Creating...'
                  : `Create ${count} Clone${count === 1 ? '' : 's'} & Tag`}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-brand-border bg-brand-subtle px-3.5 py-2.5 text-xs">
              <span className="font-medium text-brand-text">
                Tagged {boundCount} of {createdClones.length} clones
              </span>
              <Badge tone="emerald">Gen {motherPlant.generation + 1}</Badge>
            </div>

            {conflict ? (
              <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-950/30 p-3.5 text-xs">
                <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div>
                    <p className="font-semibold">
                      {conflict.tagCode} is already assigned to {conflict.currentPlantName}
                    </p>
                    <p className="mt-0.5 text-amber-800 dark:text-amber-200/80">
                      Reassigning will archive the previous assignment in tag history and bind{' '}
                      {conflict.tagCode} to {currentClone?.displayName}.
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => void bindTagToCurrentClone(conflict.tagCode, true)}
                  >
                    Confirm Reassign
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setConflict(null)}>
                    Scan Different Tag
                  </Button>
                </div>
              </div>
            ) : null}

            {currentClone ? (
              <div className="space-y-3 rounded-xl border border-border-subtle bg-bg p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-fg-muted">
                      Clone {activeIndex + 1} of {createdClones.length}
                    </div>
                    <div className="text-base font-semibold">{currentClone.displayName}</div>
                  </div>
                  {boundTags[currentClone.id] ? (
                    <Badge tone="emerald">{boundTags[currentClone.id]}</Badge>
                  ) : (
                    <Badge tone="amber">Needs Tag</Badge>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button className="flex-1" onClick={() => setScannerOpen(true)}>
                    <QrCode className="h-4 w-4" />
                    Scan Next QR Stake
                  </Button>
                  {activeIndex < createdClones.length - 1 ? (
                    <Button
                      variant="secondary"
                      onClick={() => setActiveIndex((i) => Math.min(createdClones.length - 1, i + 1))}
                    >
                      <SkipForward className="h-4 w-4" />
                      Skip
                    </Button>
                  ) : null}
                </div>

                <div className="flex gap-2">
                  <Input
                    value={manualTagCode}
                    onChange={(e) => setManualTagCode(e.target.value)}
                    placeholder="Or type TAG-010..."
                  />
                  <Button
                    variant="secondary"
                    disabled={!parseTagCodeFromScan(manualTagCode)}
                    onClick={() => void bindTagToCurrentClone(manualTagCode)}
                  >
                    Bind
                  </Button>
                </div>

                {unassignedTags.length > 0 ? (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-fg-muted">
                      Quick-bind unassigned stakes:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {unassignedTags.slice(0, 8).map((item) => (
                        <button
                          key={item.tag.id}
                          type="button"
                          onClick={() => void bindTagToCurrentClone(item.tag.tagCode)}
                          className="rounded-lg border border-border-subtle bg-surface px-2.5 py-1 font-mono text-xs text-fg hover:border-brand-border hover:text-brand-text cursor-pointer"
                        >
                          {item.tag.tagCode}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="space-y-1.5">
              {createdClones.map((clone, idx) => (
                <button
                  key={clone.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className="flex w-full items-center justify-between rounded-xl border border-border-subtle bg-surface-elevated/60 px-3 py-2 text-left text-xs cursor-pointer"
                >
                  <span className="font-medium">
                    {idx + 1}. {clone.displayName}
                  </span>
                  {boundTags[clone.id] ? (
                    <span className="inline-flex items-center gap-1 font-mono text-brand-text">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {boundTags[clone.id]}
                    </span>
                  ) : (
                    <span className="text-fg-muted">Unbound</span>
                  )}
                </button>
              ))}
            </div>

            <div className="flex justify-end pt-1">
              <Button onClick={handleClose}>Done</Button>
            </div>
          </div>
        )}
      </ModalDialog>

      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        preferUnassigned
        title={`Bind Tag for ${currentClone?.displayName ?? 'Clone'}`}
        subtitle={`Scanning clone ${activeIndex + 1} of ${createdClones?.length ?? 0}`}
        onTagScanned={(code) => {
          void bindTagToCurrentClone(code);
        }}
      />
    </>
  );
}
