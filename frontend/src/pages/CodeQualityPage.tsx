import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Activity, Code2, Copy, Info } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApp } from "../context/AppContext";
import { scoreColorClass } from "../utils/format";
import { SeverityBadge } from "../components/common/SeverityBadge";

export function CodeQualityPage() {
  const { activeReport, history, setActiveReportId } = useApp();

  const qualityAndComplexityFindings = useMemo(() => {
    if (!activeReport) return [];
    return activeReport.findings.filter(
      (f) => f.category === "quality" || f.category === "complexity" || f.category === "syntax"
    );
  }, [activeReport]);

  if (!activeReport) {
    return (
      <div className="cs-panel p-10 text-center max-w-xl mx-auto space-y-4">
        <Activity className="w-8 h-8 mx-auto text-slate-400" />
        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          No Quality Metrics Available
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Submit a source file to calculate lines of code, complexity, maintainability index, and duplicate blocks.
        </p>
        <Link
          to="/analyze"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium bg-navy-900 text-white hover:bg-navy-800 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          <Code2 className="w-4 h-4" />
          <span>Analyze Code</span>
        </Link>
      </div>
    );
  }

  const m = activeReport.metrics;
  const formatOpt = (v: number | null | undefined, suffix = "") =>
    v === null || v === undefined ? "Unavailable" : `${v}${suffix}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Code Quality &amp; Complexity
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Structural metrics and code smells for{" "}
            <span className="font-mono font-medium">{activeReport.filename}</span>
          </p>
        </div>

        {history.length > 1 && (
          <select
            aria-label="Select report for code quality view"
            value={activeReport.analysis_id}
            onChange={(e) => setActiveReportId(e.target.value)}
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 px-3 py-1.5 text-xs"
          >
            {history.map((h) => (
              <option key={h.analysis_id} value={h.analysis_id}>
                {h.filename} ({h.quality_score.score}/100)
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Key metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="cs-panel p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Quality Score</div>
          <div className={`text-xl font-bold mt-1 ${scoreColorClass(activeReport.quality_score.score)}`}>
            {activeReport.quality_score.score}/100
          </div>
        </div>
        <div className="cs-panel p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Lines</div>
          <div className="text-xl font-semibold mt-1">{m.lines_of_code}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            SLOC: {formatOpt(m.source_lines)} · Comments: {formatOpt(m.comment_lines)}
          </div>
        </div>
        <div className="cs-panel p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Functions / Classes</div>
          <div className="text-xl font-semibold mt-1">
            {formatOpt(m.function_count)} / {formatOpt(m.class_count)}
          </div>
        </div>
        <div className="cs-panel p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Avg Complexity</div>
          <div className="text-xl font-semibold mt-1">{formatOpt(m.average_complexity)}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Max: {formatOpt(m.max_complexity)}
          </div>
        </div>
        <div className="cs-panel p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Maintainability Index</div>
          <div className="text-xl font-semibold mt-1">
            {m.maintainability_index !== null && m.maintainability_index !== undefined
              ? `${m.maintainability_index.toFixed(1)}`
              : "Unavailable"}
          </div>
        </div>
        <div className="cs-panel p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Duplicate Blocks</div>
          <div className="text-xl font-semibold mt-1">{m.duplicate_blocks_count}</div>
        </div>
      </div>

      {m.unavailable_metrics.length > 0 && (
        <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-navy-900/50 px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
          <Info className="w-4 h-4 shrink-0 text-slate-500" />
          <span>
            Metrics not calculated for {activeReport.language} (or skipped checks):{" "}
            <span className="font-mono">{m.unavailable_metrics.join(", ")}</span>
          </span>
        </div>
      )}

      {/* Function complexity chart */}
      {m.functions.length > 0 && (
        <div className="cs-panel p-4 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Function Cyclomatic Complexity
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              McCabe complexity calculated by Radon (recommended threshold: 10 or below).
            </p>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={m.functions} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ fontSize: "12px", borderRadius: "6px" }} />
                <Bar dataKey="complexity" name="Complexity" fill="#102a43" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Code smells & quality findings */}
      <div className="cs-panel overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Code Smells &amp; Quality Issues ({qualityAndComplexityFindings.length})
          </h2>
        </div>
        {qualityAndComplexityFindings.length === 0 ? (
          <p className="p-4 text-xs text-slate-500 dark:text-slate-400">
            No quality or complexity findings reported.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {qualityAndComplexityFindings.map((f) => (
              <div key={f.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <SeverityBadge severity={f.severity} />
                    <span className="font-mono text-slate-500 dark:text-slate-400">{f.rule_id}</span>
                    <span className="font-medium text-slate-900 dark:text-slate-100">{f.title}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400">{f.recommendation}</p>
                </div>
                <span className="font-mono text-slate-500 dark:text-slate-400 shrink-0">
                  Line {f.line} · {f.analyzer_source}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Duplicate blocks */}
      <div className="cs-panel p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Copy className="w-4 h-4 text-slate-500" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Duplicate Code Blocks ({activeReport.duplicates.length})
          </h2>
        </div>
        {activeReport.duplicates.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No repeated blocks (&ge;4 meaningful lines &amp; &ge;18 tokens) detected.
          </p>
        ) : (
          <div className="space-y-3">
            {activeReport.duplicates.map((dup) => (
              <div
                key={dup.id}
                className="rounded-md border border-slate-200 dark:border-slate-800 overflow-hidden text-xs"
              >
                <div className="px-3 py-2 bg-slate-50 dark:bg-navy-900/50 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    Lines {dup.start_line_a}-{dup.end_line_a} match Lines {dup.start_line_b}-{dup.end_line_b}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 font-mono">
                    {dup.line_count} lines · {dup.token_count} tokens · {dup.detection_method}
                  </span>
                </div>
                <pre className="p-3 font-mono overflow-x-auto bg-white dark:bg-navy-950 text-slate-800 dark:text-slate-200">
                  {dup.snippet}
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
