import React from "react"
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { OrganizationProvider } from "@/components/providers/OrganizationProvider";
import { GlobalErrorBoundary } from "@/components/shared/GlobalErrorBoundary";
import { useAuth } from "@/hooks/useAuth";
import { lazy, Suspense } from "react";
import { Navigate, Link } from "react-router-dom";
import { accountsEnabled } from "./integrations/supabase/client";
import Password from "./inventory/Password";
import "./inventory/workspace.css";
import { workspaceRoutes } from "./inventory/routes";
function Home() {
  React.useEffect(() => {
    window.location.replace("/" + window.location.search + window.location.hash);
  }, []);
  return null;
}
const Owner = lazy(() => import("./inventory/Owner"));
const Inventory = lazy(() => import("./inventory/Workspace"));
const Guest = lazy(() => import("./inventory/reports/Guest"));
import Platform from "./inventory/Platform";
const PublicDemo = lazy(() => import("./pages/PublicDemo"));
const FreeEstimate = lazy(() => import("./pages/FreeEstimate"));
const Assurance = lazy(() => import("./pages/Assurance"));
const Login = lazy(() => import("./pages/Login"));
const Signup = lazy(() => import("./pages/Signup"));
const NotFound = lazy(() => import("./pages/NotFound"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./pages/TermsOfService"));

const Certifications = lazy(() => import("./pages/Certifications"));
const Blog = lazy(() => import("./pages/Blog"));
const SustainabilityQuiz = lazy(() => import("./pages/SustainabilityQuiz"));

const queryClient = new QueryClient();

function LocalOnly() {
  return (
    <main className="zg zg-center">
      <section className="zg-card zg-pad zg-stack">
        <h1>Local edition</h1>
        <p>
          Account access requires a configured Supabase project. You can explore the sample inventory here.
        </p>
        <Link to="/demo" className="zg-btn primary">
          Explore sample inventory
        </Link>
      </section>
    </main>
  );
}
function AccountBoundary({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  return (
    <OrganizationProvider key={user?.id ?? "public"}>
      {children}
    </OrganizationProvider>
  );
}
function SubscribedWorkspace() {
  const { user, loading } = useAuth();
  if (loading) return <div className="zg zg-center">Checking account…</div>;
  return user ? <Inventory /> : <Navigate to="/demo" replace />;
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
              <AccountBoundary>
                <Suspense
                  fallback={<div className="zg zg-center">Loading…</div>}
                >
                  <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/platform" element={<Home />} />
                    <Route path="/index.html" element={<Home />} />
                    <Route path="/owner" element={<Owner />} />
                    <Route path="/verify/:id?" element={<Guest />} />
                    <Route path="/exchange" element={<Guest inbox />} />
                    <Route path="/demo" element={<PublicDemo />} />
                    <Route path="/demo/*" element={<Navigate to="/demo" replace />} />
                    <Route path="/free-estimate" element={accountsEnabled ? <FreeEstimate /> : <LocalOnly />} />
                    <Route path="/assurance" element={<Assurance />} />
                    <Route path="/methodology" element={<Navigate to="/assurance" replace />} />
                    {workspaceRoutes.map((path) => (
                      <Route key={path} path={path} element={<SubscribedWorkspace />} />
                    ))}
                    {[
                      "/pricing",
                      "/billing",
                      "/pilots",
                      "/security",
                      "/contact",
                    ].map((path) => (
                      <Route key={path} path={path} element={<Platform />} />
                    ))}
                    <Route
                      path="/about"
                      element={<Navigate to="/" replace />}
                    />
                    <Route
                      path="/calculators"
                      element={<Navigate to="/calculator" replace />}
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
                    <Route
                      path="/consultation"
                      element={<Navigate to="/contact" replace />}
                    />
                    <Route path="/blog" element={<Blog />} />
                    <Route path="/blog/:slug" element={<Blog />} />
                    <Route path="/quiz" element={<SustainabilityQuiz />} />
                    <Route path="/tools/industry" element={<Navigate to="/free-estimate" replace />} />
                    <Route
                      path="/certifications"
                      element={<Certifications />}
                    />
                    {[
                      "/knowledge",
                      "/suppliers",
                      "/integrations",
                      "/cbam",
                    ].map((path) => (
                      <Route
                        key={path}
                        path={path}
                        element={<Navigate to="/" replace />}
                      />
                    ))}
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
              </AccountBoundary>
            </AuthProvider>
          </BrowserRouter>
        </TooltipProvider>
      </QueryClientProvider>
    </HelmetProvider>
  </GlobalErrorBoundary>
);

export default App;
