import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { Pencil, Plus, Printer, QrCode, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { QrTag } from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { Badge, Button, Card, EmptyState, Input } from '../../components/ui/primitives';

export function TagManagementPage() {
  const { repository, mode } = useRepository();
  const queryClient = useQueryClient();

  const { data: tags = [] } = useQuery({
    queryKey: ['tags', mode],
    queryFn: () => repository.listTags(),
  });

  const [filter, setFilter] = useState<'all' | 'assigned' | 'unassigned'>('all');
  const [batchOpen, setBatchOpen] = useState(false);
  const [prefix, setPrefix] = useState('TAG-');
  const [startNumber, setStartNumber] = useState(1);
  const [count, setCount] = useState(20);
  const [printMode, setPrintMode] = useState(false);
  const [editingTag, setEditingTag] = useState<QrTag | null>(null);
  const [editLabel, setEditLabel] = useState('');

  const publicOrigin =
    import.meta.env.VITE_PUBLIC_APP_URL ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://gg.home.example');

  const batchMutation = useMutation({
    mutationFn: () =>
      repository.batchCreateTags({
        prefix,
        startNumber,
        count,
        padLength: 3,
      }),
    onSuccess: (created) => {
      setBatchOpen(false);
      queryClient.invalidateQueries({ queryKey: ['tags'] });
      toast.success(`Prepared ${created.length} QR tags`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Batch generation failed'),
  });

  const updateTagMutation = useMutation({
    mutationFn: () => {
      if (!editingTag) throw new Error('No tag selected');
      return repository.updateTag(editingTag.id, { label: editLabel.trim() || null });
    },
    onSuccess: () => {
      setEditingTag(null);
      queryClient.invalidateQueries({ queryKey: ['tags'] });
      toast.success('Tag label updated');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Update failed'),
  });

  const deleteTagMutation = useMutation({
    mutationFn: (id: string) => repository.deleteTag(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tags'] });
      toast.success('QR tag deleted');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Delete failed'),
  });

  const visible = tags.filter((t) => {
    if (filter === 'assigned') return Boolean(t.activePlant);
    if (filter === 'unassigned') return !t.activePlant;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-fg">Reusable QR Tags</h1>
          <p className="text-xs text-fg-muted">
            Batch-generate numbered pot stakes encoding{' '}
            <code className="font-mono text-brand-text">{publicOrigin}/t/&lt;TAG&gt;</code>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setPrintMode((v) => !v)}>
            <Printer className="h-4 w-4" />
            {printMode ? 'Back to List' : 'Print Label Sheet'}
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setStartNumber(tags.length + 1);
              setBatchOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Batch Generate
          </Button>
        </div>
      </div>

      {printMode ? (
        <div className="space-y-4">
          <div className="no-print flex items-center justify-between rounded-xl border border-brand-border bg-brand-subtle px-4 py-3 text-xs">
            <span>
              Showing {visible.length} QR stake labels formatted for cutting &amp; laminating.
            </span>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Print Now
            </Button>
          </div>

          <div className="qr-print-grid grid grid-cols-2 gap-3 sm:grid-cols-4">
            {visible.map((item) => {
              const url = `${publicOrigin.replace(/\/$/, '')}/t/${item.tag.tagCode}`;
              return (
                <div
                  key={item.tag.id}
                  className="qr-print-card flex flex-col items-center gap-2 rounded-xl border border-dashed border-border-subtle bg-white p-3 text-center text-slate-900"
                >
                  <QRCodeSVG value={url} size={112} level="M" includeMargin={false} />
                  <div className="font-mono text-sm font-bold tracking-wider">
                    {item.tag.tagCode}
                  </div>
                  <div className="max-w-full truncate font-mono text-[9px] text-slate-500">
                    /t/{item.tag.tagCode}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <>
          <div className="no-print flex gap-2">
            {(['all', 'assigned', 'unassigned'] as const).map((tab) => (
              <Button
                key={tab}
                size="sm"
                variant={filter === tab ? 'primary' : 'secondary'}
                onClick={() => setFilter(tab)}
                className="capitalize"
              >
                {tab} (
                {tab === 'all'
                  ? tags.length
                  : tab === 'assigned'
                    ? tags.filter((t) => t.activePlant).length
                    : tags.filter((t) => !t.activePlant).length}
                )
              </Button>
            ))}
          </div>

          {visible.length === 0 ? (
            <EmptyState
              icon={<QrCode className="h-6 w-6" />}
              title={
                tags.length === 0
                  ? 'No QR tags generated yet'
                  : filter === 'assigned'
                    ? 'No assigned QR tags'
                    : 'No unassigned QR tags'
              }
              description={
                tags.length === 0
                  ? 'Batch-generate numbered pot stakes so you can scan any plant with your phone for 1-tap logging.'
                  : filter === 'assigned'
                    ? 'Scan or open any free tag to link it to an active plant.'
                    : 'All of your QR tags are currently assigned to plants. Generate another batch whenever you need more.'
              }
              action={
                tags.length === 0 || filter === 'unassigned' ? (
                  <Button size="sm" onClick={() => setBatchOpen(true)}>
                    <Plus className="h-4 w-4" />
                    Batch Generate
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => setFilter('all')}>
                    Show All Tags
                  </Button>
                )
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {visible.map((item) => (
                <Card
                  key={item.tag.id}
                  className="flex items-center justify-between gap-2 transition hover:border-brand-border"
                >
                  <Link
                    to={`/t/${encodeURIComponent(item.tag.tagCode)}`}
                    className="flex min-w-0 flex-1 items-center gap-3"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-subtle text-brand-text">
                      <QrCode className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-fg">
                          {item.tag.tagCode}
                        </span>
                        {item.tag.label ? (
                          <span className="truncate text-xs text-brand-text">{item.tag.label}</span>
                        ) : null}
                      </div>
                      <div className="truncate text-xs text-fg-muted">
                        {item.activePlant
                          ? `${item.activePlant.displayName} · ${item.activePlant.zoneName}`
                          : `Unassigned · ${item.historyCount} past run${
                              item.historyCount === 1 ? '' : 's'
                            }`}
                      </div>
                    </div>
                  </Link>
                  <div className="flex shrink-0 items-center gap-1">
                    <Badge tone={item.activePlant ? 'emerald' : 'amber'}>
                      {item.activePlant ? item.activePlant.stage : 'Free'}
                    </Badge>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      aria-label={`Edit ${item.tag.tagCode}`}
                      onClick={() => {
                        setEditingTag(item.tag);
                        setEditLabel(item.tag.label ?? '');
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    {!item.activePlant ? (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-rose-700 dark:text-rose-300"
                        aria-label={`Delete ${item.tag.tagCode}`}
                        onClick={() => {
                          if (window.confirm(`Delete unassigned tag ${item.tag.tagCode}?`)) {
                            deleteTagMutation.mutate(item.tag.id);
                          }
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      <ModalDialog
        open={batchOpen}
        onClose={() => setBatchOpen(false)}
        title="Batch Generate QR Tags"
        variant="center"
      >
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-muted">Prefix</label>
              <Input value={prefix} onChange={(e) => setPrefix(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-muted">Start #</label>
              <Input
                type="number"
                min={1}
                value={startNumber}
                onChange={(e) => setStartNumber(Math.max(1, Number(e.target.value) || 1))}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-fg-muted">Count</label>
              <Input
                type="number"
                min={1}
                max={200}
                value={count}
                onChange={(e) => setCount(Math.max(1, Math.min(200, Number(e.target.value) || 1)))}
              />
            </div>
          </div>
          <Button
            className="w-full"
            disabled={batchMutation.isPending}
            onClick={() => batchMutation.mutate()}
          >
            Generate {count} Tags
          </Button>
        </div>
      </ModalDialog>

      <ModalDialog
        open={Boolean(editingTag)}
        onClose={() => setEditingTag(null)}
        title={`Edit Tag — ${editingTag?.tagCode ?? ''}`}
        variant="center"
      >
        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Optional Label / Color Note</label>
            <Input
              value={editLabel}
              onChange={(e) => setEditLabel(e.target.value)}
              placeholder="e.g., Green stake, 5-gal pot"
            />
          </div>
          <Button
            className="w-full"
            disabled={updateTagMutation.isPending}
            onClick={() => updateTagMutation.mutate()}
          >
            Save Label
          </Button>
        </div>
      </ModalDialog>
    </div>
  );
}
