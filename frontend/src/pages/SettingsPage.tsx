import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { useApp } from "../context/AppContext";
import { apiClient } from "../services/api";
import type {
  AnalysisCheck,
  AnalyzersResponse,
  SupportedLanguage,
} from "../types/analysis";
import { LANGUAGE_META } from "../utils/format";
import { Modal } from "../components/common/Modal";
import { CodeSentryLogo } from "../components/common/Logo";

const CHECK_LABELS: { id: AnalysisCheck; label: string }[] = [
  { id: "security", label: "Security Scan" },
  { id: "quality", label: "Code Quality" },
  { id: "complexity", label: "Complexity Analysis" },
  { id: "duplication", label: "Duplicate Code Detection" },
];

export function SettingsPage() {
  const {
    settings,
    updateSettings,
    clearAllHistory,
    history,
    notify,
    backendOnline,
  } = useApp();

  const [confirmClear, setConfirmClear] = useState(false);
  const [analyzersInfo, setAnalyzersInfo] = useState<AnalyzersResponse | null>(null);

  useEffect(() => {
    let mounted = true;
    apiClient
      .getAnalyzers()
      .then((res) => {
        if (mounted) setAnalyzersInfo(res);
      })
      .catch(() => {
        if (mounted) setAnalyzersInfo(null);
      });
    return () => {
      mounted = false;
    };
  }, [backendOnline]);

  const toggleDefaultCheck = (id: AnalysisCheck) => {
    const exists = settings.defaultChecks.includes(id);
    const next = exists
      ? settings.defaultChecks.filter((c) => c !== id)
      : [...settings.defaultChecks, id];
    if (next.length === 0) return;
    updateSettings({ defaultChecks: next });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Settings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          Preferences are persisted locally in your browser.
        </p>
      </div>

      {/* Appearance & Editor */}
      <div className="cs-panel p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Appearance &amp; Editor
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label
              htmlFor="theme-select"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Theme
            </label>
            <select
              id="theme-select"
              value={settings.theme}
              onChange={(e) =>
                updateSettings({ theme: e.target.value as "light" | "dark" })
              }
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 px-3 py-1.5 text-sm"
            >
              <option value="light">Light Mode (Default)</option>
              <option value="dark">Dark Mode</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="font-size-select"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Editor Font Size
            </label>
            <select
              id="font-size-select"
              value={settings.editorFontSize}
              onChange={(e) =>
                updateSettings({ editorFontSize: Number(e.target.value) })
              }
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 px-3 py-1.5 text-sm"
            >
              {[12, 13, 14, 15, 16, 18].map((sz) => (
                <option key={sz} value={sz}>
                  {sz}px
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="tab-size-select"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Tab Size
            </label>
            <select
              id="tab-size-select"
              value={settings.tabSize}
              onChange={(e) =>
                updateSettings({ tabSize: Number(e.target.value) })
              }
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 px-3 py-1.5 text-sm"
            >
              <option value={2}>2 spaces</option>
              <option value={4}>4 spaces</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="default-lang-select"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Default Language
            </label>
            <select
              id="default-lang-select"
              value={settings.defaultLanguage}
              onChange={(e) =>
                updateSettings({
                  defaultLanguage: e.target.value as SupportedLanguage,
                })
              }
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 px-3 py-1.5 text-sm"
            >
              {Object.entries(LANGUAGE_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Default Analysis Checks
          </div>
          <div className="flex flex-wrap gap-4">
            {CHECK_LABELS.map((c) => (
              <label key={c.id} className="inline-flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.defaultChecks.includes(c.id)}
                  onChange={() => toggleDefaultCheck(c.id)}
                  className="rounded border-slate-300"
                />
                <span>{c.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={settings.reducedMotion}
              onChange={(e) => updateSettings({ reducedMotion: e.target.checked })}
              className="rounded border-slate-300"
            />
            <span>
              Reduce 3D &amp; UI motion (in addition to OS prefers-reduced-motion)
            </span>
          </label>
        </div>
      </div>

      {/* Backend Analyzer Availability */}
      <div className="cs-panel p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Analyzer Engine Status
        </h2>
        {!analyzersInfo ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Connect to the FastAPI backend to inspect live static analyzer tool availability.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-3 font-medium">Tool</th>
                  <th className="py-2 pr-3 font-medium">Mode</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {analyzersInfo.tools.map((t) => (
                  <tr key={t.name}>
                    <td className="py-2 pr-3 font-mono font-medium">{t.name}</td>
                    <td className="py-2 pr-3">{t.mode}</td>
                    <td className="py-2 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                          t.available
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                            : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                        }`}
                      >
                        {t.available ? t.version || "Available" : "Unavailable"}
                      </span>
                    </td>
                    <td className="py-2 text-slate-500 dark:text-slate-400">{t.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Data Management */}
      <div className="cs-panel p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Local Storage Data
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {history.length} saved report(s) stored in browser LocalStorage.
          </p>
        </div>
        <button
          type="button"
          disabled={history.length === 0}
          onClick={() => setConfirmClear(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium border border-red-200 dark:border-red-900/70 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-40"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Clear Analysis History</span>
        </button>
      </div>

      {/* About */}
      <div className="cs-panel p-5 space-y-2">
        <CodeSentryLogo size={26} subtitle="Write Better. Build Safer." />
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed pt-1">
          CodeSentry is a stateless static code quality and security analysis platform.
          Submitted source code is inspected in isolated temporary files without execution and is never persisted on a backend database.
        </p>
      </div>

      <Modal
        open={confirmClear}
        title="Confirm Clear History"
        onClose={() => setConfirmClear(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="px-3 py-1.5 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                clearAllHistory();
                setConfirmClear(false);
                notify({ type: "info", title: "Analysis history cleared" });
              }}
              className="px-3 py-1.5 rounded-md text-xs font-medium bg-red-600 text-white hover:bg-red-500"
            >
              Confirm Clear
            </button>
          </>
        }
      >
        <p>Remove all {history.length} stored report(s) from browser LocalStorage?</p>
      </Modal>
    </div>
  );
}
