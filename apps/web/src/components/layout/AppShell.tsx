import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Dna,
  FlaskConical,
  LayoutGrid,
  LogOut,
  Menu,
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
import { ModalDialog } from '../ui/ModalDialog';
import { Button } from '../ui/primitives';
import { ThemeQuickToggle } from '../ui/ThemeToggle';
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
  const [menuOpen, setMenuOpen] = useState(false);

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="flex min-h-dvh flex-col text-fg">
      {/* Portfolio Demo Mode Banner */}
      {mode === 'demo' ? (
        <div className="no-print border-b border-brand-border bg-brand-subtle dark:border-border-subtle dark:bg-surface/90 px-3 py-2 text-xs backdrop-blur-md">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-md border border-brand-border/70 bg-brand/15 px-2 py-0.5 font-semibold text-brand-text">
                DEMO MODE
              </span>
              <div className="inline-flex rounded-lg border border-brand-border dark:border-border-subtle bg-surface/80 dark:bg-input-bg p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    switchDemoDataset('cannabis');
                    toast.success('Switched to Cannabis Pheno Hunt dataset');
                  }}
                  className={cn(
                    'rounded-md px-2 py-0.5 text-[11px] font-medium transition cursor-pointer',
                    demoDataset === 'cannabis'
                      ? 'bg-brand text-brand-fg'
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
                      ? 'bg-brand text-brand-fg'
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
                <QrCode className="h-3.5 w-3.5 text-brand-text" />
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
      <header className="no-print sticky top-0 z-30 border-b border-border-subtle bg-bg/85 backdrop-blur-xl dark:shadow-[0_1px_0_rgba(255,255,255,0.03)]">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4">
          <Link to="/" className="flex shrink-0 items-center gap-2.5 whitespace-nowrap">
            <img
              src={`${import.meta.env.BASE_URL}icons/pwa-192x192.png`}
              alt="Garden Guardian"
              className="h-8 w-8 shrink-0 object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
            />
            <span className="font-bold tracking-tight text-fg">Garden Guardian</span>
          </Link>

          <nav className="hidden items-center gap-0.5 lg:gap-1 md:flex">
            <TopNavItem to="/" label="Zones" end />
            <TopNavItem to="/plants" label="Plants" />
            <TopNavItem to="/compare" label="Compare" />
            <TopNavItem to="/manage" label="Genetics" />
            <TopNavItem to="/presets" label="Presets" />
            <TopNavItem to="/tags" label="QR Tags" />
            {user?.role === 'admin' ? <TopNavItem to="/admin/users" label="Users" /> : null}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5">
            <Button size="sm" className="whitespace-nowrap" onClick={() => setScannerOpen(true)}>
              <QrCode className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Scan QR</span>
            </Button>
            <ThemeQuickToggle />
            <Button
              size="icon"
              variant="ghost"
              className="h-9 w-9"
              aria-label="Open menu"
              onClick={() => setMenuOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-24 sm:pb-10">
        <Outlet />
      </main>

      {/* Mobile-First Bottom Navigation */}
      <nav className="no-print fixed right-0 bottom-0 left-0 z-30 border-t border-border-subtle bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] sm:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5 items-center px-2 py-1.5">
          <MobileNavItem to="/" icon={<LayoutGrid className="h-5 w-5" />} label="Zones" end />
          <MobileNavItem to="/plants" icon={<Sprout className="h-5 w-5" />} label="Plants" />

          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            aria-label="Scan QR Code"
            className="mx-auto -mt-5 flex h-13 w-13 items-center justify-center rounded-2xl bg-brand text-brand-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_8px_20px_-4px_rgba(24,134,36,0.55)] active:scale-95 cursor-pointer"
          >
            <QrCode className="h-6 w-6" />
          </button>

          <MobileNavItem to="/compare" icon={<BarChart3 className="h-5 w-5" />} label="Compare" />
          <MobileNavItem to="/tags" icon={<Tag className="h-5 w-5" />} label="Tags" />
        </div>
      </nav>

      <QrScannerModal open={scannerOpen} onClose={() => setScannerOpen(false)} />

      <ModalDialog
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Navigation Menu"
        subtitle="Jump directly to any section of Garden Guardian"
        variant="center"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="px-1 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
              Growing &amp; Pheno Hunting
            </div>
            <MenuLink
              to="/"
              end
              icon={<LayoutGrid className="h-4 w-4 text-brand-text" />}
              label="Grow Zones"
              description="Spaces, tents, and batch watering/feeding"
              onClick={() => setMenuOpen(false)}
            />
            <MenuLink
              to="/plants"
              icon={<Sprout className="h-4 w-4 text-brand-text" />}
              label="Plants"
              description="Seed plants, mothers, and clones"
              onClick={() => setMenuOpen(false)}
            />
            <MenuLink
              to="/manage"
              icon={<Dna className="h-4 w-4 text-brand-text" />}
              label="Genetics Vault"
              description="Cultivars, phenotypes, seed packs, and grow runs"
              onClick={() => setMenuOpen(false)}
            />
            <MenuLink
              to="/compare"
              icon={<BarChart3 className="h-4 w-4 text-brand-text" />}
              label="Pheno Comparison"
              description="Compare scores, yields, and keeper verdicts"
              onClick={() => setMenuOpen(false)}
            />
          </div>

          <div className="space-y-1.5">
            <div className="px-1 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
              Tools
            </div>
            <MenuLink
              to="/presets"
              icon={<FlaskConical className="h-4 w-4 text-sky-600 dark:text-sky-400" />}
              label="Feed Presets"
              description="Saved nutrient recipes and target pH/EC/PPM"
              onClick={() => setMenuOpen(false)}
            />
            <MenuLink
              to="/tags"
              icon={<Tag className="h-4 w-4 text-sky-600 dark:text-sky-400" />}
              label="QR Tags"
              description="Generate, label, and print reusable pot stakes"
              onClick={() => setMenuOpen(false)}
            />
          </div>

          <div className="space-y-1.5">
            <div className="px-1 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
              Account
            </div>
            <MenuLink
              to="/account"
              icon={<User className="h-4 w-4 text-fg-muted" />}
              label="Account & Security"
              description={user?.email ?? 'Profile, password, and active sessions'}
              onClick={() => setMenuOpen(false)}
            />
            {user?.role === 'admin' ? (
              <MenuLink
                to="/admin/users"
                icon={<Shield className="h-4 w-4 text-violet-600 dark:text-violet-300" />}
                label="Admin Users"
                description="Manage users, roles, and shared households"
                onClick={() => setMenuOpen(false)}
              />
            ) : null}
          </div>

          {mode === 'api' ? (
            <div className="border-t border-border-subtle pt-3">
              <Button
                variant="outline"
                className="w-full justify-start text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/30"
                onClick={() => {
                  setMenuOpen(false);
                  void handleLogout();
                }}
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </Button>
            </div>
          ) : null}
        </div>
      </ModalDialog>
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
          'whitespace-nowrap rounded-lg border px-2.5 lg:px-3 py-1.5 text-sm font-medium transition',
          isActive
            ? 'border-brand-border/80 bg-brand-subtle text-brand-text'
            : 'border-transparent text-fg-muted hover:bg-surface-elevated hover:text-fg',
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
          isActive ? 'text-brand-text' : 'text-fg-muted',
        )
      }
    >
      {icon}
      <span>{label}</span>
    </NavLink>
  );
}

function MenuLink({
  to,
  icon,
  label,
  description,
  end,
  onClick,
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
  description: string;
  end?: boolean;
  onClick: () => void;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-3 rounded-xl border px-3 py-2.5 transition',
          isActive
            ? 'border-brand-border bg-brand-subtle text-fg'
            : 'border-border-subtle bg-bg hover:border-brand-border hover:bg-surface-elevated',
        )
      }
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-elevated">
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-sm font-semibold text-fg">{label}</div>
        <div className="truncate text-xs text-fg-muted">{description}</div>
      </div>
    </NavLink>
  );
}

export { FlaskConical };
