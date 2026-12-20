import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AppShell } from './components/layout/AppShell';
import { AuthGuard } from './components/layout/AuthGuard';
import { PwaBanners } from './components/pwa/PwaBanners';
import { SplashScreen } from './components/pwa/SplashScreen';
import { RepositoryProvider } from './data/RepositoryContext';
import { ThemeProvider, useTheme } from './lib/ThemeContext';
import { AccountPage } from './features/account/AccountPage';
import { AdminUsersPage } from './features/admin/AdminUsersPage';
import { LoginPage } from './features/auth/LoginPage';
import { ManageLibraryPage } from './features/manage/ManageLibraryPage';
import { PhenoComparisonPage } from './features/pheno-hunt/PhenoComparisonPage';
import { PlantDetailPage } from './features/plants/PlantDetailPage';
import { PlantsListPage } from './features/plants/PlantsListPage';
import { FeedPresetsPage } from './features/presets/FeedPresetsPage';
import { TagManagementPage } from './features/qr-tags/TagManagementPage';
import { TagResolverPage } from './features/qr-tags/TagResolverPage';
import { ZonesPage } from './features/zones/ZonesPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
    },
  },
});

function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  return <Toaster theme={resolvedTheme} position="top-center" richColors />;
}

export function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <RepositoryProvider>
          <BrowserRouter basename={import.meta.env.BASE_URL}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<AuthGuard />}>
                <Route element={<AppShell />}>
                  <Route path="/" element={<ZonesPage />} />
                  <Route path="/plants" element={<PlantsListPage />} />
                  <Route path="/plants/:plantId" element={<PlantDetailPage />} />
                  <Route path="/t/:tagCode" element={<TagResolverPage />} />
                  <Route path="/tags" element={<TagManagementPage />} />
                  <Route path="/presets" element={<FeedPresetsPage />} />
                  <Route path="/compare" element={<PhenoComparisonPage />} />
                  <Route path="/manage" element={<ManageLibraryPage />} />
                  <Route path="/account" element={<AccountPage />} />
                  <Route path="/admin/users" element={<AdminUsersPage />} />
                </Route>
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
          <SplashScreen />
          <PwaBanners />
          <ThemedToaster />
        </RepositoryProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
