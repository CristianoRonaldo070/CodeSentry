import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  Download,
  FileJson,
  Info,
  Search,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { exportReportAsJson, exportReportAsPdf } from "../services/export";
import type { Finding, FindingCategory, Severity } from "../types/analysis";
import {
  LANGUAGE_META,
  formatRelativeDate,
  scoreColorClass,
} from "../utils/format";
import { SeverityBadge, SourceBadge } from "../components/common/SeverityBadge";
import { FindingDetailPanel } from "../components/findings/FindingDetailPanel";

const SEVERITY_RANK: Record<Severity, number> = {
  Critical: 0,
  High: 1,
  Medium: 2,
  Low: 3,
  Info: 4,
};

const PAGE_SIZE = 10;

export function ReportsPage() {
  const { history, activeReport, setActiveReportId, notify } = useApp();

  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState<Severity | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<FindingCategory | "all">("all");
  const [sortBy, setSortBy] = useState<"severity" | "line" | "rule">("severity");
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
    setSelectedFindingId(activeReport?.findings[0]?.id ?? null);
  }, [activeReport?.analysis_id]);

  const filteredFindings = useMemo(() => {
    if (!activeReport) return [];
    const q = search.trim().toLowerCase();
    const list = activeReport.findings.filter((f) => {
      if (severityFilter !== "all" && f.severity !== severityFilter) return false;
      if (categoryFilter !== "all" && f.category !== categoryFilter) return false;
      if (q) {
        const hay = `${f.rule_id} ${f.title} ${f.description} ${f.analyzer_source}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === "severity") {
        cmp = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
      } else if (sortBy === "line") {
        cmp = a.line - b.line;
      } else {
        cmp = a.rule_id.localeCompare(b.rule_id);
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [activeReport, search, severityFilter, categoryFilter, sortBy, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredFindings.length / PAGE_SIZE));
  const pagedFindings = filteredFindings.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  const selectedFinding: Finding | null = useMemo(() => {
    if (!activeReport) return null;
    return (
      filteredFindings.find((f) => f.id === selectedFindingId) ??
      filteredFindings[0] ??
      null
    );
  }, [activeReport, filteredFindings, selectedFindingId]);

  const handleSort = (col: "severity" | "line" | "rule") => {
    if (sortBy === col) {
      setSortAsc((prev) => !prev);
    } else {
      setSortBy(col);
      setSortAsc(true);
    }
  };

  if (!activeReport) {
    return (
      <div className="cs-panel p-10 text-center max-w-xl mx-auto space-y-4">
        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          No Analysis Report Selected
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Run a code analysis or pick a saved report from Analysis History to inspect detailed findings.
        </p>
        <Link
          to="/analyze"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium bg-navy-900 text-white hover:bg-navy-800 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          <Code2 className="w-4 h-4" />
          <span>New Analysis</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="cs-panel p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold font-mono text-slate-900 dark:text-slate-100">
              {activeReport.filename}
            </h1>
            <span className="px-2 py-0.5 rounded text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              {LANGUAGE_META[activeReport.language]?.label ?? activeReport.language}
            </span>
            <span
              className={`px-2 py-0.5 rounded text-xs font-medium border ${
                activeReport.status === "completed"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/60"
                  : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/60"
              }`}
            >
              {activeReport.status}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Analyzed {formatRelativeDate(activeReport.timestamp)} · ID{" "}
            <span className="font-mono">{activeReport.analysis_id.slice(0, 8)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {history.length > 1 && (
            <select
              aria-label="Switch active report"
              value={activeReport.analysis_id}
              onChange={(e) => setActiveReportId(e.target.value)}
              className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200"
            >
              {history.map((h) => (
                <option key={h.analysis_id} value={h.analysis_id}>
                  {h.filename} ({h.quality_score.score}/100)
                </option>
              ))}
            </select>
          )}

          <div className="px-3.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900/60 text-center">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Quality Score
            </div>
            <div className={`text-base font-bold ${scoreColorClass(activeReport.quality_score.score)}`}>
              {activeReport.quality_score.score}/100 · {activeReport.quality_score.grade}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              exportReportAsJson(activeReport);
              notify({ type: "success", title: "Exported JSON report" });
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={() => {
              exportReportAsPdf(activeReport);
              notify({ type: "success", title: "Exported PDF report" });
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium bg-navy-900 text-white hover:bg-navy-800 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Warnings & coverage notices */}
      {activeReport.warnings.length > 0 && (
        <div className="rounded-md border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 space-y-1 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Analyzer Coverage Notices</span>
          </div>
          <ul className="list-disc pl-5 space-y-0.5">
            {activeReport.warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Summary strip */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
        {[
          { label: "Total", value: activeReport.summary.total_findings, cls: "text-slate-900 dark:text-slate-100" },
          { label: "Critical", value: activeReport.summary.critical, cls: "text-red-600 dark:text-red-400" },
          { label: "High", value: activeReport.summary.high, cls: "text-orange-600 dark:text-orange-400" },
          { label: "Medium", value: activeReport.summary.medium, cls: "text-amber-600 dark:text-amber-400" },
          { label: "Low", value: activeReport.summary.low, cls: "text-sky-600 dark:text-sky-400" },
          { label: "Info", value: activeReport.summary.info, cls: "text-slate-600 dark:text-slate-400" },
        ].map((item) => (
          <div key={item.label} className="cs-panel px-3.5 py-2.5">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.label}</div>
            <div className={`text-lg font-semibold ${item.cls}`}>{item.value}</div>
          </div>
        ))}
      </div>

      {/* Findings Table */}
      <div className="cs-panel overflow-hidden">
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search rule ID, message, or tool..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by severity"
              value={severityFilter}
              onChange={(e) => {
                setSeverityFilter(e.target.value as Severity | "all");
                setPage(1);
              }}
              className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Severities</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
              <option value="Info">Info</option>
            </select>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value as FindingCategory | "all");
                setPage(1);
              }}
              className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Categories</option>
              <option value="security">Security</option>
              <option value="quality">Quality</option>
              <option value="complexity">Complexity</option>
              <option value="duplication">Duplication</option>
              <option value="syntax">Syntax</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-navy-900/50 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-2.5 font-medium">
                  <button
                    type="button"
                    onClick={() => handleSort("severity")}
                    className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    Severity <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 font-medium">
                  <button
                    type="button"
                    onClick={() => handleSort("rule")}
                    className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    Rule ID <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 font-medium">Finding</th>
                <th className="px-4 py-2.5 font-medium">Category</th>
                <th className="px-4 py-2.5 font-medium">Source</th>
                <th className="px-4 py-2.5 font-medium">
                  <button
                    type="button"
                    onClick={() => handleSort("line")}
                    className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    Line <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {pagedFindings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                    {activeReport.findings.length === 0
                      ? "No findings were reported by the executed static analyzers."
                      : "No findings match the current filter criteria."}
                  </td>
                </tr>
              ) : (
                pagedFindings.map((f) => {
                  const isSelected = selectedFinding?.id === f.id;
                  return (
                    <tr
                      key={f.id}
                      onClick={() => setSelectedFindingId(f.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-blue-50/70 dark:bg-blue-950/35"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      }`}
                    >
                      <td className="px-4 py-2.5">
                        <SeverityBadge severity={f.severity} />
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-700 dark:text-slate-300">
                        {f.rule_id}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100 max-w-md truncate">
                        {f.title}
                      </td>
                      <td className="px-4 py-2.5 capitalize text-slate-600 dark:text-slate-300">
                        {f.category}
                      </td>
                      <td className="px-4 py-2.5">
                        <SourceBadge source={f.analyzer_source} isHeuristic={f.is_heuristic} />
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-300">
                        {f.line}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              Page {page} of {totalPages} ({filteredFindings.length} finding(s))
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Selected finding detail */}
      <FindingDetailPanel
        finding={selectedFinding}
        language={activeReport.language}
      />

      {/* Score breakdown & analyzer execution details */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="cs-panel p-4 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Deterministic Score Breakdown (v{activeReport.quality_score.calculation_version})
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {activeReport.quality_score.explanation}
          </p>
          {activeReport.quality_score.penalties.length > 0 && (
            <div className="space-y-1.5">
              {activeReport.quality_score.penalties.map((p, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between text-xs border-b border-slate-100 dark:border-slate-800 pb-1"
                >
                  <div>
                    <span className="font-medium text-slate-800 dark:text-slate-200">{p.factor}</span>
                    <span className="text-slate-500 dark:text-slate-400 ml-2">{p.detail}</span>
                  </div>
                  <span className="font-mono text-red-600 dark:text-red-400">
                    -{p.deduction}
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{activeReport.quality_score.disclaimer}</span>
          </div>
        </div>

        <div className="cs-panel p-4 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Analyzer Execution Coverage
          </h2>
          <div className="space-y-2">
            {activeReport.analyzer_details.map((tool) => (
              <div
                key={tool.tool}
                className="flex items-center justify-between text-xs border-b border-slate-100 dark:border-slate-800 pb-1.5"
              >
                <div>
                  <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                    {tool.tool}
                  </span>
                  {tool.notes && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {tool.notes}
                    </div>
                  )}
                </div>
                <div className="text-right shrink-0 ml-3">
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${
                      tool.status === "completed"
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                        : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                    }`}
                  >
                    {tool.status}
                  </span>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {tool.findings_count} finding(s)
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
