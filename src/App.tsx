import { useEffect, type ReactNode } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ThemeProvider, ToastProvider, AuthProvider, useAuth } from "./state/store";
import AppShell, { Logo } from "./components/AppShell";
import Landing from "./pages/Landing";
import Auth from "./pages/Auth";
import Onboarding from "./pages/Onboarding";
import Home from "./pages/Home";
import CallPage from "./pages/Call";
import Profile from "./pages/Profile";
import Settings from "./pages/Settings";
import Admin from "./pages/Admin";
import { ConnectionsPage, DiscoverPage, NotFoundPage } from "./pages/Misc";
import { runSelftest } from "./lib/selftest";

function Splash() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4">
      <div className="a-float"><Logo size={44} wordmark={false} /></div>
      <p className="font-display text-sm font-bold text-sub">Warming up the queue…</p>
    </div>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, booting } = useAuth();
  if (booting) return <Splash />;
  if (!user) return <Navigate to="/auth" replace />;
  if (!user.active) return <Navigate to="/onboarding" replace />;
  return <>{children}</>;
}

function OnboardingGate() {
  const { user, booting } = useAuth();
  if (booting) return <Splash />;
  if (!user) return <Navigate to="/auth" replace />;
  if (user.active) return <Navigate to="/home" replace />;
  return <Onboarding />;
}

function AdminGate() {
  const { role } = useAuth();
  if (role !== "admin") return <Navigate to="/home" replace />;
  return <Admin />;
}

function ShellRoutes() {
  return (
    <AppShell>
      <Routes>
        <Route path="/home" element={<Home />} />
        <Route path="/discover" element={<DiscoverPage />} />
        <Route path="/connections" element={<ConnectionsPage />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/admin" element={<AdminGate />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </AppShell>
  );
}

function ScrollReset() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  useEffect(() => {
    runSelftest();
  }, []);

  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <HashRouter>
            <ScrollReset />
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/auth" element={<Auth />} />
              <Route path="/onboarding" element={<OnboardingGate />} />
              <Route path="/call/:mode" element={<RequireAuth><CallPage /></RequireAuth>} />
              <Route
                path="/*"
                element={
                  <RequireAuth>
                    <ShellRoutes />
                  </RequireAuth>
                }
              />
            </Routes>
          </HashRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
