import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  FlaskConical,
  LayoutGrid,
  LogOut,
  QrCode,
  RotateCcw,
  Shield,
  Sprout,
  Tag,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import { useRepository } from '../../data/RepositoryContext';
import { cn } from '../../lib/cn';
import { Button } from '../ui/primitives';
import { QrScannerModal } from '../../features/qr-tags/QrScannerModal';

export function AppShell() {
  const {
    mode,
    user,
    isDemoOnlyBuild,
    demoDataset,
    switchDemoDataset,
    resetDemoData,
    exitDemoMode,
    logout,
  } = useRepository();
  const navigate = useNavigate();
  const [scannerOpen, setScannerOpen] = useState(false);

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="flex min-h-dvh flex-col bg-bg text-fg">
      {/* Portfolio Demo Mode Banner */}
      {mode === 'demo' ? (
        <div className="no-print border-b border-emerald-500/30 bg-emerald-950/60 px-3 py-2 text-xs">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-semibold text-emerald-300">
                DEMO MODE
              </span>
              <div className="inline-flex rounded-lg border border-emerald-500/30 bg-bg/60 p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    switchDemoDataset('cannabis');
                    toast.success('Switched to Cannabis Pheno Hunt dataset');
                  }}
                  className={cn(
                    'rounded-md px-2 py-0.5 text-[11px] font-medium transition cursor-pointer',
                    demoDataset === 'cannabis'
                      ? 'bg-emerald-500 text-emerald-950'
                      : 'text-fg-muted hover:text-fg',
                  )}
                >
                  Cannabis Hunt
                </button>
                <button
                  type="button"
                  onClick={() => {
                    switchDemoDataset('botanical');
                    toast.success('Switched to Heirloom Botanical dataset');
                  }}
                  className={cn(
                    'rounded-md px-2 py-0.5 text-[11px] font-medium transition cursor-pointer',
                    demoDataset === 'botanical'
                      ? 'bg-emerald-500 text-emerald-950'
                      : 'text-fg-muted hover:text-fg',
                  )}
                >
                  Heirloom Breeding
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                className="min-h-7 px-2.5 text-[11px]"
                onClick={() => setScannerOpen(true)}
              >
                <QrCode className="h-3.5 w-3.5 text-emerald-400" />
                Simulate QR Scan
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="min-h-7 px-2 text-[11px]"
                onClick={() => {
                  resetDemoData();
                  toast.success('Demo data reset to defaults');
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
              {!isDemoOnlyBuild ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="min-h-7 px-2 text-[11px]"
                  onClick={() => {
                    exitDemoMode();
                    navigate('/login', { replace: true });
                  }}
                >
                  Exit Demo
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Top App Header */}
      <header className="no-print sticky top-0 z-30 border-b border-border-subtle bg-bg/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2.5">
            <img
              src={`${import.meta.env.BASE_URL}icons/pwa-192x192.png`}
              alt="Garden Guardian"
              className="h-8 w-8 object-contain"
            />
            <span className="font-bold tracking-tight text-fg">Garden Guardian</span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            <TopNavItem to="/" label="Zones" end />
            <TopNavItem to="/plants" label="Plants" />
            <TopNavItem to="/compare" label="Compare" />
            <TopNavItem to="/manage" label="Library" />
            <TopNavItem to="/presets" label="Presets" />
            <TopNavItem to="/tags" label="QR Tags" />
            {user?.role === 'admin' ? <TopNavItem to="/admin/users" label="Users" /> : null}
          </nav>

          <div className="flex items-center gap-1.5">
            <Button size="sm" onClick={() => setScannerOpen(true)}>
              <QrCode className="h-4 w-4" />
              <span className="hidden sm:inline">Scan QR</span>
            </Button>
            {user?.role === 'admin' ? (
              <Link
                to="/admin/users"
                aria-label="Admin Users"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-violet-300 hover:bg-surface-elevated md:hidden"
              >
                <Shield className="h-4 w-4" />
              </Link>
            ) : null}
            <Link
              to="/account"
              aria-label="Account Settings"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-fg-muted hover:bg-surface-elevated hover:text-fg"
            >
              <User className="h-4 w-4" />
            </Link>
            {mode === 'api' ? (
              <Button
                size="icon"
                variant="ghost"
                className="h-9 w-9"
                aria-label="Sign out"
                onClick={() => void handleLogout()}
              >
                <LogOut className="h-4 w-4" />
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-24 sm:pb-10">
        <Outlet />
      </main>

      {/* Mobile-First Bottom Navigation */}
      <nav className="no-print fixed right-0 bottom-0 left-0 z-30 border-t border-border-subtle bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5 items-center px-2 py-1.5">
          <MobileNavItem to="/" icon={<LayoutGrid className="h-5 w-5" />} label="Zones" end />
          <MobileNavItem to="/plants" icon={<Sprout className="h-5 w-5" />} label="Plants" />

          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            aria-label="Scan QR Code"
            className="mx-auto -mt-5 flex h-13 w-13 items-center justify-center rounded-2xl bg-emerald-500 text-emerald-950 shadow-lg shadow-emerald-950/60 active:scale-95 cursor-pointer"
          >
            <QrCode className="h-6 w-6" />
          </button>

          <MobileNavItem to="/compare" icon={<BarChart3 className="h-5 w-5" />} label="Compare" />
          <MobileNavItem to="/tags" icon={<Tag className="h-5 w-5" />} label="Tags" />
        </div>
      </nav>

      {/* Quick Presets shortcut link on mobile via Zones/Tags; also accessible at /presets */}
      <QrScannerModal open={scannerOpen} onClose={() => setScannerOpen(false)} />
    </div>
  );
}

function TopNavItem({ to, label, end }: { to: string; label: string; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'rounded-lg px-3 py-1.5 text-sm font-medium transition',
          isActive
            ? 'bg-emerald-500/15 text-emerald-300'
            : 'text-fg-muted hover:bg-surface-elevated hover:text-fg',
        )
      }
    >
      {label}
    </NavLink>
  );
}

function MobileNavItem({
  to,
  icon,
  label,
  end,
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
  end?: boolean;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'flex flex-col items-center gap-0.5 py-1 text-[11px] font-medium transition',
          isActive ? 'text-emerald-400' : 'text-fg-muted',
        )
      }
    >
      {icon}
      <span>{label}</span>
    </NavLink>
  );
}

export { FlaskConical };
