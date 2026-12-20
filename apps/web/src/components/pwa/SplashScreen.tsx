import { useEffect, useState } from 'react';
import { useRepository } from '../../data/RepositoryContext';

const SPLASH_SHOWN_KEY = 'gg_v2_splash_shown';
const MIN_DISPLAY_MS = 2250;
const REDUCED_MIN_DISPLAY_MS = 600;
const FADE_OUT_MS = 350;

export function SplashScreen() {
  const { authLoading } = useRepository();

  const [visible, setVisible] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.sessionStorage.getItem(SPLASH_SHOWN_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [minElapsed, setMinElapsed] = useState(false);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(
      () => setMinElapsed(true),
      reduced ? REDUCED_MIN_DISPLAY_MS : MIN_DISPLAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [visible]);

  useEffect(() => {
    if (!visible || !minElapsed || authLoading || fading) return;
    setFading(true);
    try {
      window.sessionStorage.setItem(SPLASH_SHOWN_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    const timer = window.setTimeout(() => setVisible(false), FADE_OUT_MS);
    return () => window.clearTimeout(timer);
  }, [visible, minElapsed, authLoading, fading]);

  if (!visible) return null;

  return (
    <div
      aria-label="Loading Garden Guardian"
      role="status"
      className={`no-print fixed inset-0 z-50 flex flex-col items-center justify-center bg-bg transition-all duration-350 ${
        fading ? 'pointer-events-none scale-105 opacity-0' : 'opacity-100'
      }`}
    >
      <div className="relative flex flex-col items-center">
        {/* Soft pulsing brand aura behind the shield */}
        <div
          aria-hidden="true"
          className="gg-splash-halo pointer-events-none absolute -inset-6 rounded-full bg-brand/20 blur-2xl"
        />

        <div className="gg-splash-logo relative flex flex-col items-center">
          <img
            src={`${import.meta.env.BASE_URL}icons/pwa-512x512.png`}
            alt="Garden Guardian"
            className="h-28 w-28 drop-shadow-[0_12px_28px_rgba(15,122,28,0.28)] dark:drop-shadow-[0_12px_32px_rgba(16,185,129,0.35)] sm:h-32 sm:w-32"
          />

          <div className="mt-5 text-center">
            <div className="text-xl font-bold tracking-tight text-fg">Garden Guardian</div>
            <div className="mt-0.5 text-xs font-medium tracking-widest uppercase text-brand-text">
              Pheno &amp; Grow Tracker
            </div>
          </div>

          {/* Subtle shimmer progress bar */}
          <div className="mt-6 h-1 w-36 overflow-hidden rounded-full bg-surface-elevated">
            <div className="gg-splash-bar h-full w-1/2 rounded-full bg-gradient-to-r from-transparent via-brand to-transparent" />
          </div>
        </div>
      </div>
    </div>
  );
}
