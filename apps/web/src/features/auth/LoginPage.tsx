import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FlaskConical, Lock, Sprout } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, Input } from '../../components/ui/primitives';
import { useRepository } from '../../data/RepositoryContext';

export function LoginPage() {
  const { login, enterDemoMode } = useRepository();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const nextUrl = searchParams.get('next') || '/';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await login({ email, password });
      toast.success('Signed in');
      navigate(nextUrl, { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setSubmitting(false);
    }
  }

  function handleLaunchDemo(dataset: 'cannabis' | 'botanical') {
    enterDemoMode(dataset);
    toast.success(
      dataset === 'cannabis'
        ? 'Entered Portfolio Demo (Cannabis Pheno Hunt)'
        : 'Entered Portfolio Demo (Heirloom Botanical)',
    );
    navigate(nextUrl, { replace: true });
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
            <Sprout className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-fg">Garden Guardian v2</h1>
          <p className="mt-1 text-sm text-fg-muted">
            Zero-friction QR tent logging, clone lineage &amp; pheno hunting
          </p>
        </div>

        <Card className="space-y-4 p-5">
          <div className="flex items-center gap-2 text-sm font-medium text-fg">
            <Lock className="h-4 w-4 text-emerald-400" />
            <span>Personal Grow Server Sign-In</span>
          </div>

          {nextUrl.startsWith('/t/') ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              Sign in to open scanned QR tag <strong className="font-mono">{nextUrl.replace('/t/', '')}</strong>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label htmlFor="email" className="mb-1 block text-xs font-medium text-fg-muted">
                Email
              </label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="username"
                placeholder="admin@gg.home.example"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-1 block text-xs font-medium text-fg-muted">
                Password
              </label>
              <Input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Signing in…' : 'Sign In'}
            </Button>
          </form>
        </Card>

        <Card className="space-y-3 border-emerald-500/25 bg-surface-elevated/60 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
            <FlaskConical className="h-4 w-4" />
            <span>Interactive Portfolio Demo Mode</span>
          </div>
          <p className="text-xs leading-relaxed text-fg-muted">
            Explore the complete PWA offline in your browser with realistic mock data, simulated QR
            scans, rapid cloning, and pheno scorecards—zero backend required.
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button variant="secondary" size="sm" onClick={() => handleLaunchDemo('cannabis')}>
              Cannabis Pheno Hunt
            </Button>
            <Button variant="secondary" size="sm" onClick={() => handleLaunchDemo('botanical')}>
              Heirloom Peppers/Tomatoes
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
