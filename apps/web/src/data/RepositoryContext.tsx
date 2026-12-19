import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AuthUser, DataRepository, LoginInput } from '@gg/shared';
import { ApiRepository } from './apiRepository';
import { DemoRepository } from './demoRepository';
import type { DemoDatasetKey } from './demoSeeds';

export type AppMode = 'api' | 'demo';

const MODE_STORAGE_KEY = 'gg_v2_app_mode';
const DATASET_STORAGE_KEY = 'gg_v2_demo_dataset';

export const IS_DEMO_ONLY_BUILD = import.meta.env.VITE_DEMO_ONLY === 'true';

function detectInitialMode(): AppMode {
  if (IS_DEMO_ONLY_BUILD) return 'demo';
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('demo') === '1' || params.get('demo') === 'true') {
      window.localStorage.setItem(MODE_STORAGE_KEY, 'demo');
      return 'demo';
    }
    const stored = window.localStorage.getItem(MODE_STORAGE_KEY);
    if (stored === 'demo') return 'demo';
  }
  return 'api';
}

function detectInitialDataset(): DemoDatasetKey {
  if (typeof window !== 'undefined') {
    const stored = window.localStorage.getItem(DATASET_STORAGE_KEY);
    if (stored === 'botanical' || stored === 'cannabis') return stored;
  }
  return 'cannabis';
}

interface RepositoryContextValue {
  repository: DataRepository;
  repo: DataRepository;
  mode: AppMode;
  isDemoOnlyBuild: boolean;
  demoDataset: DemoDatasetKey;
  user: AuthUser | null;
  authLoading: boolean;
  login: (input: LoginInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  enterDemoMode: (dataset?: DemoDatasetKey) => void;
  exitDemoMode: () => void;
  switchDemoDataset: (dataset: DemoDatasetKey) => void;
  resetDemoData: () => void;
}

const RepositoryContext = createContext<RepositoryContextValue | null>(null);

export function RepositoryProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<AppMode>(detectInitialMode);
  const [demoDataset, setDemoDataset] = useState<DemoDatasetKey>(detectInitialDataset);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const apiRepo = useMemo(() => new ApiRepository(), []);
  const demoRepo = useMemo(() => new DemoRepository(demoDataset), []);

  useEffect(() => {
    demoRepo.setDataset(demoDataset);
  }, [demoDataset, demoRepo]);

  const repo: DataRepository = mode === 'demo' ? demoRepo : apiRepo;

  useEffect(() => {
    let active = true;
    setAuthLoading(true);
    repo
      .getSession()
      .then((sessionUser) => {
        if (active) setUser(sessionUser);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repo, mode]);

  const login = useCallback(
    async (input: LoginInput) => {
      const loggedIn = await repo.login(input);
      setUser(loggedIn);
      queryClient.clear();
      return loggedIn;
    },
    [repo, queryClient],
  );

  const logout = useCallback(async () => {
    await repo.logout();
    if (mode === 'api') {
      setUser(null);
    }
    queryClient.clear();
  }, [repo, mode, queryClient]);

  const refreshSession = useCallback(async () => {
    const updated = await repo.getSession();
    setUser(updated);
  }, [repo]);

  const enterDemoMode = useCallback(
    (dataset?: DemoDatasetKey) => {
      if (dataset) {
        setDemoDataset(dataset);
        demoRepo.setDataset(dataset);
        window.localStorage.setItem(DATASET_STORAGE_KEY, dataset);
      }
      window.localStorage.setItem(MODE_STORAGE_KEY, 'demo');
      setMode('demo');
      queryClient.clear();
    },
    [demoRepo, queryClient],
  );

  const exitDemoMode = useCallback(() => {
    if (IS_DEMO_ONLY_BUILD) return;
    window.localStorage.setItem(MODE_STORAGE_KEY, 'api');
    setMode('api');
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  const switchDemoDataset = useCallback(
    (dataset: DemoDatasetKey) => {
      setDemoDataset(dataset);
      demoRepo.setDataset(dataset);
      window.localStorage.setItem(DATASET_STORAGE_KEY, dataset);
      queryClient.clear();
    },
    [demoRepo, queryClient],
  );

  const resetDemoData = useCallback(() => {
    demoRepo.reset();
    queryClient.clear();
  }, [demoRepo, queryClient]);

  const value = useMemo<RepositoryContextValue>(
    () => ({
      repository: repo,
      repo,
      mode,
      isDemoOnlyBuild: IS_DEMO_ONLY_BUILD,
      demoDataset,
      user,
      authLoading,
      login,
      logout,
      refreshSession,
      enterDemoMode,
      exitDemoMode,
      switchDemoDataset,
      resetDemoData,
    }),
    [
      repo,
      mode,
      demoDataset,
      user,
      authLoading,
      login,
      logout,
      refreshSession,
      enterDemoMode,
      exitDemoMode,
      switchDemoDataset,
      resetDemoData,
    ],
  );

  return <RepositoryContext.Provider value={value}>{children}</RepositoryContext.Provider>;
}

export function useRepository(): RepositoryContextValue {
  const ctx = useContext(RepositoryContext);
  if (!ctx) {
    throw new Error('useRepository must be used within RepositoryProvider');
  }
  return ctx;
}
