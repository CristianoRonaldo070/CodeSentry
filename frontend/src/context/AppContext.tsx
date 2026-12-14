import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { apiClient } from "../services/api";
import {
  clearHistoryStorage,
  loadHistory,
  loadSettings,
  saveHistory,
  saveSettings,
} from "../services/storage";
import type { AnalyzeResponse, HealthResponse, UserSettings } from "../types/analysis";

export interface ToastMessage {
  id: string;
  type: "info" | "success" | "warning" | "error";
  title: string;
  description?: string;
}

interface AppContextValue {
  settings: UserSettings;
  updateSettings: (patch: Partial<UserSettings>) => void;
  toggleTheme: () => void;
  effectiveReducedMotion: boolean;
  history: AnalyzeResponse[];
  activeReport: AnalyzeResponse | null;
  setActiveReportId: (analysisId: string) => void;
  addReportToHistory: (report: AnalyzeResponse) => void;
  deleteReportFromHistory: (analysisId: string) => void;
  clearAllHistory: () => void;
  health: HealthResponse | null;
  backendOnline: boolean | null;
  refreshHealth: () => Promise<void>;
  toasts: ToastMessage[];
  notify: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<UserSettings>(() => loadSettings());
  const [history, setHistory] = useState<AnalyzeResponse[]>(() => loadHistory());
  const [activeId, setActiveId] = useState<string | null>(() => {
    const initial = loadHistory();
    return initial.length > 0 ? initial[0].analysis_id : null;
  });
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [osReducedMotion, setOsReducedMotion] = useState<boolean>(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? Boolean(window.matchMedia("(prefers-reduced-motion: reduce)")?.matches)
      : false
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!mq || typeof mq.addEventListener !== "function") return;
    const listener = (e: MediaQueryListEvent) => setOsReducedMotion(e.matches);
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, []);

  // Apply light/dark theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    saveSettings(settings);
  }, [settings]);

  const refreshHealth = useCallback(async () => {
    try {
      const h = await apiClient.getHealth();
      setHealth(h);
      setBackendOnline(true);
    } catch {
      setHealth(null);
      setBackendOnline(false);
    }
  }, []);

  useEffect(() => {
    void refreshHealth();
  }, [refreshHealth]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (toast: Omit<ToastMessage, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => dismissToast(id), 4500);
    },
    [dismissToast]
  );

  const updateSettings = useCallback((patch: Partial<UserSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const toggleTheme = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      theme: prev.theme === "dark" ? "light" : "dark",
    }));
  }, []);

  const addReportToHistory = useCallback((report: AnalyzeResponse) => {
    setHistory((prev) => {
      const filtered = prev.filter((r) => r.analysis_id !== report.analysis_id);
      return saveHistory([report, ...filtered]);
    });
    setActiveId(report.analysis_id);
  }, []);

  const deleteReportFromHistory = useCallback((analysisId: string) => {
    setHistory((prev) => {
      const next = saveHistory(prev.filter((r) => r.analysis_id !== analysisId));
      setActiveId((cur) => (cur === analysisId ? next[0]?.analysis_id ?? null : cur));
      return next;
    });
  }, []);

  const clearAllHistory = useCallback(() => {
    clearHistoryStorage();
    setHistory([]);
    setActiveId(null);
  }, []);

  const activeReport = useMemo(() => {
    if (history.length === 0) return null;
    if (!activeId) return history[0];
    return history.find((r) => r.analysis_id === activeId) ?? history[0];
  }, [history, activeId]);

  const value: AppContextValue = {
    settings,
    updateSettings,
    toggleTheme,
    effectiveReducedMotion: settings.reducedMotion || osReducedMotion,
    history,
    activeReport,
    setActiveReportId: setActiveId,
    addReportToHistory,
    deleteReportFromHistory,
    clearAllHistory,
    health,
    backendOnline,
    refreshHealth,
    toasts,
    notify,
    dismissToast,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
