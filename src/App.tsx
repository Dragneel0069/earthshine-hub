import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { AuthProvider } from "@/hooks/useAuth";
import { OrganizationProvider } from "@/hooks/useOrganization";
import { GlobalErrorBoundary } from "@/components/shared/GlobalErrorBoundary";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { lazy, Suspense } from "react";
import { Navigate, Link } from "react-router-dom";
import { accountsEnabled } from "./integrations/supabase/client";
import Password from "./inventory/Password";
import Inventory from "./inventory/Workspace";
import Platform from "./inventory/Platform";
const Login = lazy(() => import("./pages/Login"));
const Signup = lazy(() => import("./pages/Signup"));
const NotFound = lazy(() => import("./pages/NotFound"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./pages/TermsOfService"));
const Consultation = lazy(() => import("./pages/Consultation"));
const Calculators = lazy(() => import("./pages/Calculators"));
const Certifications = lazy(() => import("./pages/Certifications"));
const Blog = lazy(() => import("./pages/Blog"));
const SustainabilityQuiz = lazy(() => import("./pages/SustainabilityQuiz"));
const KnowledgeAgent = lazy(() => import("./pages/KnowledgeAgent"));
const Suppliers = lazy(() => import("./pages/Suppliers"));
const MarketplaceEnhanced = lazy(() => import("./pages/MarketplaceEnhanced"));
const Integrations = lazy(() => import("./pages/Integrations"));
const CBAMCompliance = lazy(() => import("./pages/CBAMCompliance"));

const queryClient = new QueryClient();

function LocalOnly() {
  return (
    <main className="zg zg-center">
      <section className="zg-card zg-pad zg-stack">
        <h1>Local edition</h1>
        <p>
          Account access requires a configured Supabase project. Your
          calculator, reports and browser workspaces are available here.
        </p>
        <Link to="/" className="zg-btn primary">
          Open dashboard
        </Link>
      </section>
    </main>
  );
}
const App = () => (
  <GlobalErrorBoundary>
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <AuthProvider>
              <OrganizationProvider>
                <Suspense
                  fallback={<div className="zg zg-center">Loading…</div>}
                >
                  <Routes>
                    {[
                      "/",
                      "/dashboard",
                      "/activity",
                      "/calculator",
                      "/reports",
                      "/data-import",
                      "/factors",
                      "/plan",
                      "/settings",
                      "/help",
                    ].map((path) => (
                      <Route key={path} path={path} element={<Inventory />} />
                    ))}
                    <Route path="/platform" element={<Platform />} />
                    <Route
                      path="/about"
                      element={<Navigate to="/platform" replace />}
                    />
                    <Route
                      path="/pricing"
                      element={<Navigate to="/platform#pilot" replace />}
                    />
                    <Route
                      path="/calculators"
                      element={<Navigate to="/calculator" replace />}
                    />
                    <Route
                      path="/methodology"
                      element={<Navigate to="/factors" replace />}
                    />
                    <Route
                      path="/compliance"
                      element={<Navigate to="/reports" replace />}
                    />
                    <Route
                      path="/login"
                      element={accountsEnabled ? <Login /> : <LocalOnly />}
                    />
                    <Route
                      path="/forgot-password"
                      element={accountsEnabled ? <Password /> : <LocalOnly />}
                    />
                    <Route
                      path="/reset-password"
                      element={
                        accountsEnabled ? <Password reset /> : <LocalOnly />
                      }
                    />
                    <Route
                      path="/signup"
                      element={accountsEnabled ? <Signup /> : <LocalOnly />}
                    />
                    <Route path="/privacy" element={<PrivacyPolicy />} />
                    <Route path="/terms" element={<TermsOfService />} />
                    <Route path="/consultation" element={<Consultation />} />
                    <Route path="/blog" element={<Blog />} />
                    <Route path="/blog/:slug" element={<Blog />} />
                    <Route path="/quiz" element={<SustainabilityQuiz />} />
                    <Route
                      path="/knowledge"
                      element={
                        <ProtectedRoute>
                          <KnowledgeAgent />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/suppliers"
                      element={
                        <ProtectedRoute>
                          <Suppliers />
                        </ProtectedRoute>
                      }
                    />
                    <Route path="/tools/industry" element={<Calculators />} />
                    <Route
                      path="/marketplace"
                      element={<MarketplaceEnhanced />}
                    />
                    <Route
                      path="/certifications"
                      element={<Certifications />}
                    />
                    <Route
                      path="/integrations"
                      element={
                        <ProtectedRoute>
                          <Integrations />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/cbam"
                      element={
                        <ProtectedRoute>
                          <CBAMCompliance />
                        </ProtectedRoute>
                      }
                    />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
              </OrganizationProvider>
            </AuthProvider>
          </BrowserRouter>
        </TooltipProvider>
      </QueryClientProvider>
    </HelmetProvider>
  </GlobalErrorBoundary>
);

export default App;
