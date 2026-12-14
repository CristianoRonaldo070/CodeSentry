import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ExternalLink, Search, Trash2 } from "lucide-react";
import { useApp } from "../context/AppContext";
import type { Severity, SupportedLanguage } from "../types/analysis";
import {
  LANGUAGE_META,
  formatRelativeDate,
  scoreColorClass,
} from "../utils/format";
import { Modal } from "../components/common/Modal";

export function HistoryPage() {
  const {
    history,
    setActiveReportId,
    deleteReportFromHistory,
    clearAllHistory,
    notify,
  } = useApp();
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [langFilter, setLangFilter] = useState<SupportedLanguage | "all">("all");
  const [sevFilter, setSevFilter] = useState<Severity | "all">("all");
  const [dateFilter, setDateFilter] = useState<"all" | "today" | "7d">("all");
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    return history.filter((r) => {
      if (q && !r.filename.toLowerCase().includes(q)) return false;
      if (langFilter !== "all" && r.language !== langFilter) return false;
      if (sevFilter !== "all") {
        const hasSev = r.findings.some((f) => f.severity === sevFilter);
        if (!hasSev) return false;
      }
      if (dateFilter !== "all") {
        const ts = new Date(r.timestamp).getTime();
        const ageMs = now - ts;
        if (dateFilter === "today" && ageMs > 24 * 60 * 60 * 1000) return false;
        if (dateFilter === "7d" && ageMs > 7 * 24 * 60 * 60 * 1000) return false;
      }
      return true;
    });
  }, [history, search, langFilter, sevFilter, dateFilter]);

  const handleOpen = (id: string) => {
    setActiveReportId(id);
    navigate("/reports");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Analysis History
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Stored locally in your browser. Source code is not persisted.
          </p>
        </div>

        {history.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-red-200 dark:border-red-900/70 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear All History</span>
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="cs-panel p-3.5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by filename..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900"
          />
        </div>

        <select
          aria-label="Filter by language"
          value={langFilter}
          onChange={(e) => setLangFilter(e.target.value as SupportedLanguage | "all")}
          className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 px-2.5 py-1.5 text-xs"
        >
          <option value="all">All Languages</option>
          {Object.entries(LANGUAGE_META).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by severity"
          value={sevFilter}
          onChange={(e) => setSevFilter(e.target.value as Severity | "all")}
          className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 px-2.5 py-1.5 text-xs"
        >
          <option value="all">Any Severity</option>
          <option value="Critical">Has Critical</option>
          <option value="High">Has High</option>
          <option value="Medium">Has Medium</option>
          <option value="Low">Has Low</option>
        </select>

        <select
          aria-label="Filter by date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value as "all" | "today" | "7d")}
          className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 px-2.5 py-1.5 text-xs"
        >
          <option value="all">All Dates</option>
          <option value="today">Last 24 Hours</option>
          <option value="7d">Last 7 Days</option>
        </select>
      </div>

      {/* Table */}
      <div className="cs-panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-navy-900/50 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-2.5 font-medium">File Name</th>
                <th className="px-4 py-2.5 font-medium">Language</th>
                <th className="px-4 py-2.5 font-medium">Score</th>
                <th className="px-4 py-2.5 font-medium">Findings (C/H/M/L)</th>
                <th className="px-4 py-2.5 font-medium">Analyzed</th>
                <th className="px-4 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                    {history.length === 0
                      ? "Your local analysis history is empty."
                      : "No history entries match your filters."}
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr
                    key={item.analysis_id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-2.5 font-mono font-medium text-slate-900 dark:text-slate-100">
                      {item.filename}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                      {LANGUAGE_META[item.language]?.label ?? item.language}
                    </td>
                    <td className={`px-4 py-2.5 font-semibold ${scoreColorClass(item.quality_score.score)}`}>
                      {item.quality_score.score}/100 ({item.quality_score.grade})
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-300">
                      {item.summary.critical}/{item.summary.high}/{item.summary.medium}/{item.summary.low}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">
                      {formatRelativeDate(item.timestamp)}
                    </td>
                    <td className="px-4 py-2.5 text-right space-x-3">
                      <button
                        type="button"
                        onClick={() => handleOpen(item.analysis_id)}
                        className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-medium"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Open</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteReportFromHistory(item.analysis_id);
                          notify({ type: "info", title: `Removed ${item.filename}` });
                        }}
                        aria-label={`Delete ${item.filename}`}
                        className="text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={confirmClearOpen}
        title="Clear Analysis History"
        onClose={() => setConfirmClearOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmClearOpen(false)}
              className="px-3 py-1.5 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                clearAllHistory();
                setConfirmClearOpen(false);
                notify({ type: "info", title: "Local analysis history cleared" });
              }}
              className="px-3 py-1.5 rounded-md text-xs font-medium bg-red-600 text-white hover:bg-red-500"
            >
              Clear All
            </button>
          </>
        }
      >
        <p>
          This will permanently remove all {history.length} saved analysis report(s) from browser
          LocalStorage. This action cannot be undone.
        </p>
      </Modal>
    </div>
  );
}
