import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Sprout } from 'lucide-react';
import { useRepository } from '../../data/RepositoryContext';

export function AuthGuard() {
  const { user, authLoading, mode } = useRepository();
  const location = useLocation();

  if (authLoading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-bg text-fg-muted">
        <Sprout className="h-8 w-8 animate-pulse text-emerald-400" />
        <p className="text-sm">Loading Garden Guardian…</p>
      </div>
    );
  }

  if (mode === 'api' && !user) {
    const nextPath = `${location.pathname}${location.search}${location.hash}`;
    const target = nextPath && nextPath !== '/' ? `/login?next=${encodeURIComponent(nextPath)}` : '/login';
    return <Navigate to={target} replace />;
  }

  return <Outlet />;
}
