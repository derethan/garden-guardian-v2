import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { Plus, Printer, QrCode, Unlink } from 'lucide-react';
import { toast } from 'sonner';
import { useRepository } from '../../data/RepositoryContext';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { Badge, Button, Card, Input } from '../../components/ui/primitives';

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
  const [count, setCount] = useState(12);
  const [printMode, setPrintMode] = useState(false);

  const publicOrigin =
    import.meta.env.VITE_PUBLIC_APP_URL ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://gg.home.example');

  const batchMutation = useMutation({
    mutationFn: () =>
      repository.batchCreateTags({
        prefix: prefix.trim() || 'TAG-',
        startNumber,
        count,
        padLength: 3,
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['tags'] });
      toast.success(`Prepared ${created.length} reusable QR tags`);
      setBatchOpen(false);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Batch generation failed'),
  });

  const releaseMutation = useMutation({
    mutationFn: (tagCode: string) => repository.releaseTag(tagCode),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tags'] });
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      toast.success('Tag released back to unassigned pool');
    },
  });

  function handleBatchSubmit(e: FormEvent) {
    e.preventDefault();
    batchMutation.mutate();
  }

  const filteredTags = tags.filter((t) => {
    if (filter === 'assigned') return Boolean(t.activePlant);
    if (filter === 'unassigned') return !t.activePlant;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reusable QR Tags</h1>
          <p className="text-sm text-fg-muted">
            Stable origin: <span className="font-mono text-emerald-300">{publicOrigin}/t/TAG-XXX</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={printMode ? 'primary' : 'secondary'}
            onClick={() => setPrintMode((v) => !v)}
          >
            <Printer className="h-4 w-4" />
            {printMode ? 'Exit Print Sheet' : 'Printable Sheet'}
          </Button>
          {printMode ? (
            <Button size="sm" onClick={() => window.print()}>
              Print Now
            </Button>
          ) : null}
          <Button size="sm" onClick={() => setBatchOpen(true)}>
            <Plus className="h-4 w-4" />
            Batch Generate
          </Button>
        </div>
      </div>

      <div className="no-print flex items-center gap-2">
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

      {printMode ? (
        <div className="qr-print-grid grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {filteredTags.map((item) => {
            const url = `${publicOrigin.replace(/\/$/, '')}/t/${item.tag.tagCode}`;
            return (
              <div
                key={item.tag.id}
                className="qr-print-card flex flex-col items-center justify-center rounded-xl border border-dashed border-border-subtle bg-white p-3 text-center text-black"
              >
                <QRCodeSVG value={url} size={116} level="M" includeMargin={false} />
                <div className="mt-2 font-mono text-sm font-bold tracking-wider">
                  {item.tag.tagCode}
                </div>
                <div className="mt-0.5 text-[9px] text-neutral-600">Garden Guardian</div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredTags.map((item) => (
            <Card key={item.tag.id} className="flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-2">
                <Link
                  to={`/t/${item.tag.tagCode}`}
                  className="flex items-center gap-2 hover:text-emerald-300"
                >
                  <QrCode className="h-4 w-4 text-emerald-400" />
                  <span className="font-mono text-sm font-bold">{item.tag.tagCode}</span>
                </Link>
                <Badge tone={item.activePlant ? 'emerald' : 'amber'}>
                  {item.activePlant ? 'Assigned' : 'Free'}
                </Badge>
              </div>

              {item.activePlant ? (
                <div className="text-xs">
                  <Link
                    to={`/plants/${item.activePlant.id}`}
                    className="font-semibold text-fg hover:text-emerald-300"
                  >
                    {item.activePlant.displayName}
                  </Link>
                  <div className="text-fg-muted">
                    {item.activePlant.zoneName} · {item.activePlant.stage}
                  </div>
                </div>
              ) : (
                <div className="text-xs text-fg-muted">
                  Ready to scan &amp; bind ({item.historyCount} prior assignment
                  {item.historyCount === 1 ? '' : 's'})
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <Link to={`/t/${item.tag.tagCode}`} className="text-xs text-emerald-400 hover:underline">
                  Open /t/{item.tag.tagCode}
                </Link>
                {item.activePlant ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="min-h-8 px-2 text-xs text-rose-300"
                    onClick={() => releaseMutation.mutate(item.tag.tagCode)}
                  >
                    <Unlink className="h-3.5 w-3.5" />
                    Release
                  </Button>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}

      <ModalDialog
        open={batchOpen}
        onClose={() => setBatchOpen(false)}
        title="Batch Generate QR Tags"
        subtitle="Create numbered reusable pot stakes for printing"
      >
        <form onSubmit={handleBatchSubmit} className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-fg-muted">Prefix</label>
              <Input value={prefix} onChange={(e) => setPrefix(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-fg-muted">Start #</label>
              <Input
                type="number"
                min={1}
                value={startNumber}
                onChange={(e) => setStartNumber(Math.max(1, Number(e.target.value) || 1))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-fg-muted">Count</label>
              <Input
                type="number"
                min={1}
                max={200}
                value={count}
                onChange={(e) => setCount(Math.max(1, Math.min(200, Number(e.target.value) || 1)))}
              />
            </div>
          </div>
          <p className="text-xs text-fg-muted">
            Existing tag codes in this range are preserved without overwriting assignments.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setBatchOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={batchMutation.isPending}>
              Generate {count} Tags
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
