import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, QrCode, Search } from 'lucide-react';
import { parseTagCodeFromScan } from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { Badge, Button, Input } from '../../components/ui/primitives';

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onTagScanned?: (tagCode: string) => void;
  preferUnassigned?: boolean;
  title?: string;
  subtitle?: string;
}

export function QrScannerModal({
  open,
  onClose,
  onTagScanned,
  preferUnassigned = false,
  title = 'Scan QR Pot Stake',
  subtitle = 'Point your camera at a Garden Guardian QR stake or pick a tag below',
}: QrScannerModalProps) {
  const { repository, mode } = useRepository();
  const navigate = useNavigate();
  const regionId = useId().replace(/:/g, '');
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');

  const { data: tags = [] } = useQuery({
    queryKey: ['tags', mode],
    queryFn: () => repository.listTags(),
    enabled: open,
  });

  function handleResolvedCode(code: string) {
    navigator.vibrate?.(40);
    if (onTagScanned) {
      onTagScanned(code);
    } else {
      onClose();
      navigate(`/t/${encodeURIComponent(code)}`);
    }
  }

  useEffect(() => {
    if (!open || !cameraActive) return;

    let cancelled = false;
    const isSecure =
      typeof window !== 'undefined' &&
      (window.isSecureContext || window.location.hostname === 'localhost');

    if (!isSecure || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera scanning requires HTTPS and camera permissions. Use the manual tag search or simulated tag picker below.',
      );
      setCameraActive(false);
      return;
    }

    const html5Qr = new Html5Qrcode(regionId);
    scannerRef.current = html5Qr;

    html5Qr
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 230, height: 230 } },
        (decodedText) => {
          const parsed = parseTagCodeFromScan(decodedText);
          if (parsed && !cancelled) {
            cancelled = true;
            void html5Qr.stop().catch(() => {});
            setCameraActive(false);
            handleResolvedCode(parsed);
          }
        },
        () => {
          // Ignore per-frame decode misses
        },
      )
      .catch((err) => {
        if (!cancelled) {
          setCameraError(
            err instanceof Error
              ? `Camera unavailable: ${err.message}. Use manual tag picker below.`
              : 'Camera permission denied. Use manual tag picker below.',
          );
          setCameraActive(false);
        }
      });

    return () => {
      cancelled = true;
      if (scannerRef.current) {
        void scannerRef.current
          .stop()
          .then(() => scannerRef.current?.clear())
          .catch(() => {});
        scannerRef.current = null;
      }
    };
  }, [open, cameraActive, regionId]);

  useEffect(() => {
    if (!open) {
      setCameraActive(false);
      setCameraError(null);
      setManualInput('');
    }
  }, [open]);

  const sortedTags = [...tags]
    .filter((t) => {
      if (!manualInput.trim()) return true;
      const q = manualInput.toLowerCase();
      return (
        t.tag.tagCode.toLowerCase().includes(q) ||
        (t.activePlant?.displayName.toLowerCase().includes(q) ?? false)
      );
    })
    .sort((a, b) => {
      if (preferUnassigned) {
        const aUn = a.activePlant ? 1 : 0;
        const bUn = b.activePlant ? 1 : 0;
        if (aUn !== bUn) return aUn - bUn;
      }
      return a.tag.tagCode.localeCompare(b.tag.tagCode);
    });

  const parsedManual = parseTagCodeFromScan(manualInput);

  return (
    <ModalDialog open={open} onClose={onClose} title={title} subtitle={subtitle}>
      <div className="space-y-4">
        <div className="rounded-xl border border-border-subtle bg-bg p-3">
          {cameraActive ? (
            <div className="space-y-2">
              <div id={regionId} className="overflow-hidden rounded-lg" />
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => setCameraActive(false)}
              >
                <CameraOff className="h-4 w-4" />
                Stop Camera
              </Button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 py-3 text-center">
              <Button
                onClick={() => {
                  setCameraError(null);
                  setCameraActive(true);
                }}
              >
                <Camera className="h-4 w-4" />
                Start Camera Scanner
              </Button>
              {cameraError ? (
                <p className="max-w-sm text-xs text-amber-700 dark:text-amber-300">{cameraError}</p>
              ) : (
                <p className="text-xs text-fg-muted">
                  Works over HTTPS on mobile &amp; desktop, or simulate/search a tag below.
                </p>
              )}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (parsedManual) handleResolvedCode(parsedManual);
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-muted" />
            <Input
              className="pl-9"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Enter TAG-001 or search plant..."
            />
          </div>
          <Button type="submit" variant="secondary" disabled={!parsedManual}>
            Open
          </Button>
        </form>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-fg-muted">
            <span className="font-medium">
              {mode === 'demo' ? 'Simulate QR Scan (Tap any tag)' : 'Quick Tag Picker'}
            </span>
            <span>{sortedTags.length} tags</span>
          </div>
          <div className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
            {sortedTags.slice(0, 20).map((item) => (
              <button
                key={item.tag.id}
                type="button"
                onClick={() => handleResolvedCode(item.tag.tagCode)}
                className="flex w-full items-center justify-between rounded-xl border border-border-subtle bg-surface-elevated/50 px-3 py-2.5 text-left transition hover:border-brand-border cursor-pointer"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <QrCode className="h-4 w-4 shrink-0 text-brand-text" />
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-semibold text-fg">
                      {item.tag.tagCode}
                    </div>
                    <div className="truncate text-xs text-fg-muted">
                      {item.activePlant ? item.activePlant.displayName : 'Unassigned stake'}
                    </div>
                  </div>
                </div>
                <Badge tone={item.activePlant ? 'emerald' : 'amber'}>
                  {item.activePlant ? item.activePlant.stage : 'Free'}
                </Badge>
              </button>
            ))}
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
