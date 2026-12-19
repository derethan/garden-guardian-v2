import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Download, RefreshCw, X } from 'lucide-react';
import { Button } from '../ui/primitives';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

const INSTALL_DISMISSED_KEY = 'gg_v2_pwa_install_dismissed';

function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function PwaBanners() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installDismissed, setInstallDismissed] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.sessionStorage.getItem(INSTALL_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [installing, setInstalling] = useState(false);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      // Check for deployed updates once per hour while app stays open
      window.setInterval(() => {
        void registration.update();
      }, 60 * 60 * 1000);
    },
  });

  useEffect(() => {
    if (isRunningStandalone()) return;

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  async function handleInstall() {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    } finally {
      setInstalling(false);
    }
  }

  function handleDismissInstall() {
    setInstallDismissed(true);
    try {
      window.sessionStorage.setItem(INSTALL_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }

  const showInstall = Boolean(deferredPrompt) && !installDismissed && !isRunningStandalone();
  if (!showInstall && !needRefresh) {
    return null;
  }

  return (
    <div className="no-print pointer-events-none fixed right-3 bottom-20 left-3 z-40 mx-auto flex max-w-md flex-col gap-2 sm:right-4 sm:bottom-4 sm:left-auto sm:mx-0 sm:w-96">
      {needRefresh ? (
        <div
          role="status"
          className="pointer-events-auto flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-surface-elevated/95 p-3.5 shadow-xl backdrop-blur-md"
        >
          <div className="min-w-0">
            <div className="text-sm font-semibold text-fg">Update Available</div>
            <p className="text-xs text-fg-muted">A newer version of Garden Guardian is ready.</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button size="sm" onClick={() => void updateServiceWorker(true)}>
              <RefreshCw className="h-3.5 w-3.5" />
              Reload
            </Button>
            <button
              type="button"
              aria-label="Dismiss update banner"
              onClick={() => setNeedRefresh(false)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-fg-muted hover:bg-surface hover:text-fg cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}

      {showInstall ? (
        <div
          role="region"
          aria-label="Install Garden Guardian"
          className="pointer-events-auto flex items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-surface-elevated/95 p-3.5 shadow-xl backdrop-blur-md"
        >
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={`${import.meta.env.BASE_URL}icons/pwa-192x192.png`}
              alt=""
              className="h-10 w-10 shrink-0 rounded-xl border border-border-subtle bg-bg p-1"
            />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-fg">Install Garden Guardian</div>
              <p className="truncate text-xs text-fg-muted">
                Add to your home screen for full-screen tent logging.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button size="sm" disabled={installing} onClick={() => void handleInstall()}>
              <Download className="h-3.5 w-3.5" />
              {installing ? 'Installing…' : 'Install'}
            </Button>
            <button
              type="button"
              aria-label="Dismiss install banner"
              onClick={handleDismissInstall}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-fg-muted hover:bg-surface hover:text-fg cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
