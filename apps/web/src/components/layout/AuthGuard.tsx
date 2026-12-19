import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useRepository } from '../../data/RepositoryContext';

export function AuthGuard() {
  const { user, authLoading, mode } = useRepository();
  const location = useLocation();

  if (authLoading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-bg text-fg-muted">
        <img
          src={`${import.meta.env.BASE_URL}icons/pwa-192x192.png`}
          alt="Garden Guardian"
          className="h-14 w-14 animate-pulse"
        />
        <p className="text-xs">Loading Garden Guardian…</p>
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
