import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppProvider, useApp } from "../context/AppContext";
import { ErrorBoundary } from "../components/common/ErrorBoundary";
import { AppShell } from "../components/layout/AppShell";
import { InitialLoadingScreen } from "../components/loading/ShieldScene3D";
import { OverviewPage } from "../pages/OverviewPage";
import { NewAnalysisPage } from "../pages/NewAnalysisPage";
import { HistoryPage } from "../pages/HistoryPage";
import { SecurityFindingsPage } from "../pages/SecurityFindingsPage";
import { CodeQualityPage } from "../pages/CodeQualityPage";
import { ReportsPage } from "../pages/ReportsPage";
import { SettingsPage } from "../pages/SettingsPage";

function AppRoutes({ initialLoadingMs = 2400 }: { initialLoadingMs?: number }) {
  const { backendOnline, effectiveReducedMotion } = useApp();
  const targetMs = effectiveReducedMotion ? Math.min(initialLoadingMs, 600) : initialLoadingMs;

  const [minDelayPassed, setMinDelayPassed] = useState(targetMs <= 0);
  const [maxWaitPassed, setMaxWaitPassed] = useState(targetMs <= 0);
  const [fadingOut, setFadingOut] = useState(false);
  const [dismissed, setDismissed] = useState(targetMs <= 0);

  useEffect(() => {
    if (targetMs <= 0) return;
    const minTimer = window.setTimeout(() => setMinDelayPassed(true), targetMs);
    const maxTimer = window.setTimeout(() => setMaxWaitPassed(true), targetMs + 1200);
    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, [targetMs]);

  const readyToEnter = minDelayPassed && (backendOnline !== null || maxWaitPassed);

  useEffect(() => {
    if (!readyToEnter || dismissed) return;
    setFadingOut(true);
    const fadeTimer = window.setTimeout(() => setDismissed(true), targetMs > 0 ? 300 : 0);
    return () => window.clearTimeout(fadeTimer);
  }, [readyToEnter, dismissed, targetMs]);

  const statusMessage =
    backendOnline === null
      ? "Preparing CodeSentry..."
      : backendOnline
      ? "Analysis engine ready"
      : "Starting in offline mode...";

  return (
    <>
      {!dismissed && (
        <InitialLoadingScreen
          message={statusMessage}
          reducedMotion={effectiveReducedMotion}
          fadingOut={fadingOut}
        />
      )}
      <AppShell>
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/analyze" element={<NewAnalysisPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/security" element={<SecurityFindingsPage />} />
          <Route path="/quality" element={<CodeQualityPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </>
  );
}

export function App({ initialLoadingMs = 2400 }: { initialLoadingMs?: number }) {
  return (
    <ErrorBoundary>
      <AppProvider>
        <BrowserRouter>
          <AppRoutes initialLoadingMs={initialLoadingMs} />
        </BrowserRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}

export default App;
