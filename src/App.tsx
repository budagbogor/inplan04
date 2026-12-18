import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar } from "@/components/AppSidebar";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AuthProvider, useAuth } from "@/lib/auth";
import { isAdmin } from "@/lib/roles";
import { AIAssistant } from "./components/AIAssistant";

const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const UploadPage = lazy(() => import("./pages/UploadPage"));
const InventoryPage = lazy(() => import("./pages/InventoryPage"));
const StoresPage = lazy(() => import("./pages/StoresPage"));
const OrdersPage = lazy(() => import("./pages/OrdersPage"));
const AverageDemandPage = lazy(() => import("./pages/AverageDemandPage"));
const POSupplierPage = lazy(() => import("./pages/POSupplierPage"));
const AnalysisPage = lazy(() => import("./pages/AnalysisPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const MovingStockPage = lazy(() => import("./pages/MovingStockPage"));
const HistoricalPage = lazy(() => import("./pages/HistoricalPage"));
const GuidePage = lazy(() => import("./pages/GuidePage"));
const NotFound = lazy(() => import("./pages/NotFound"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const UserManagementPage = lazy(() => import("./pages/UserManagementPage"));
const ProductSearchPage = lazy(() => import("./pages/ProductSearchPage"));
const AfterMarketOemPage = lazy(() => import("./pages/AfterMarketOemPage"));

function PageFallback() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] gap-3">
      <div className="w-9 h-9 border-4 border-accent border-t-transparent rounded-full animate-spin" />
      <p className="text-xs text-muted-foreground">Memuat halaman...</p>
    </div>
  );
}

const queryClient = new QueryClient();

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return null;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <>{children}</>;
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!isAdmin(user)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function AppShell() {
  return (
    <div className="flex min-h-screen w-full">
      <AppSidebar />
      <main className="flex-1 min-w-0 pt-14 md:pt-0 flex flex-col futuristic-surface">
        <div className="relative z-10 flex-1 p-4 sm:p-5 lg:p-6 w-full">
          <ErrorBoundary>
            <Suspense fallback={<PageFallback />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </div>
        <footer className="relative z-10 border-t py-4 text-center text-xs text-muted-foreground">
          Copyright @2026 Product & Service Development
        </footer>
        <AIAssistant />
      </main>
    </div>
  );
}

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Sonner />
        <BrowserRouter>
          <AuthProvider>
            <Suspense fallback={<PageFallback />}>
              <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              element={
                <RequireAuth>
                  <AppShell />
                </RequireAuth>
              }
            >
              <Route path="/" element={<DashboardPage />} />
              <Route path="/analysis" element={<AnalysisPage />} />
              <Route path="/moving-stock" element={<MovingStockPage />} />
              <Route path="/historical" element={<HistoricalPage />} />
              <Route path="/product-search" element={<ProductSearchPage />} />
              <Route path="/aftermarket-oem" element={<AfterMarketOemPage />} />
              <Route path="/upload" element={<UploadPage />} />
              <Route path="/average-demand" element={<AverageDemandPage />} />
              <Route path="/inventory" element={<InventoryPage />} />
              <Route path="/stores" element={<StoresPage />} />
              <Route path="/orders" element={<OrdersPage />} />
              <Route path="/po-supplier" element={<POSupplierPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/guide" element={<GuidePage />} />
              <Route
                path="/user-management"
                element={
                  <RequireAdmin>
                    <UserManagementPage />
                  </RequireAdmin>
                }
              />
              <Route path="*" element={<NotFound />} />
            </Route>
              </Routes>
            </Suspense>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
