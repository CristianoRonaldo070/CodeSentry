import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Code2,
  FileCode2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApp } from "../context/AppContext";
import {
  LANGUAGE_META,
  formatRelativeDate,
  scoreColorClass,
} from "../utils/format";
import { SeverityBadge } from "../components/common/SeverityBadge";

const LANG_COLORS = ["#102a43", "#2563eb", "#0ea5e9", "#475569", "#64748b", "#334155"];

export function OverviewPage() {
  const { history, setActiveReportId } = useApp();
  const navigate = useNavigate();

  const stats = useMemo(() => {
    const totalAnalyses = history.length;
    let critical = 0;
    let high = 0;
    let medium = 0;
    let scoreSum = 0;

    const langCounts: Record<string, number> = {};
    for (const item of history) {
      critical += item.summary.critical;
      high += item.summary.high;
      medium += item.summary.medium;
      scoreSum += item.quality_score.score;
      const lbl = LANGUAGE_META[item.language]?.label ?? item.language;
      langCounts[lbl] = (langCounts[lbl] || 0) + 1;
    }

    const avgScore = totalAnalyses > 0 ? Math.round(scoreSum / totalAnalyses) : null;
    const langData = Object.entries(langCounts).map(([name, value]) => ({
      name,
      value,
    }));

    const activityData = history
      .slice(0, 8)
      .reverse()
      .map((r) => ({
        name: r.filename.length > 14 ? `${r.filename.slice(0, 12)}..` : r.filename,
        score: r.quality_score.score,
        findings: r.summary.total_findings,
      }));

    const recentFindings = history
      .flatMap((r) =>
        r.findings.slice(0, 3).map((f) => ({
          ...f,
          analysisId: r.analysis_id,
        }))
      )
      .slice(0, 6);

    return {
      totalAnalyses,
      critical,
      high,
      medium,
      avgScore,
      langData,
      activityData,
      recentFindings,
    };
  }, [history]);

  const handleViewReport = (id: string) => {
    setActiveReportId(id);
    navigate("/reports");
  };

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Code Analysis Overview
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Monitor code quality, security findings, and recent analysis activity.
          </p>
        </div>
        <Link
          to="/analyze"
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md text-sm font-medium bg-navy-900 text-white hover:bg-navy-800 dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors shrink-0"
        >
          <Code2 className="w-4 h-4" />
          <span>New Analysis</span>
        </Link>
      </div>

      {history.length === 0 ? (
        <div className="cs-panel p-10 text-center max-w-2xl mx-auto space-y-4">
          <div className="mx-auto w-12 h-12 rounded-lg bg-navy-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-navy-900 dark:text-blue-400">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              No analyses recorded yet
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              CodeSentry runs real static analysis tools without storing source code on a server.
              Paste code or upload a source file to inspect security risks, complexity, and quality metrics.
            </p>
          </div>
          <div className="pt-1">
            <Link
              to="/analyze"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium bg-navy-900 text-white hover:bg-navy-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <span>Start Your First Analysis</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Summary metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="cs-panel p-4">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Analyses
              </div>
              <div className="mt-1.5 flex items-baseline justify-between">
                <span className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
                  {stats.totalAnalyses}
                </span>
                <FileCode2 className="w-4 h-4 text-slate-400" />
              </div>
            </div>

            <div className="cs-panel p-4">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Critical Findings
              </div>
              <div className="mt-1.5 flex items-baseline justify-between">
                <span className="text-2xl font-semibold text-red-600 dark:text-red-400">
                  {stats.critical}
                </span>
                <AlertOctagon className="w-4 h-4 text-red-500" />
              </div>
            </div>

            <div className="cs-panel p-4">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                High Severity
              </div>
              <div className="mt-1.5 flex items-baseline justify-between">
                <span className="text-2xl font-semibold text-orange-600 dark:text-orange-400">
                  {stats.high}
                </span>
                <ShieldAlert className="w-4 h-4 text-orange-500" />
              </div>
            </div>

            <div className="cs-panel p-4">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Medium Severity
              </div>
              <div className="mt-1.5 flex items-baseline justify-between">
                <span className="text-2xl font-semibold text-amber-600 dark:text-amber-400">
                  {stats.medium}
                </span>
                <AlertTriangle className="w-4 h-4 text-amber-500" />
              </div>
            </div>

            <div className="cs-panel p-4">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Average Quality Score
              </div>
              <div className="mt-1.5 flex items-baseline justify-between">
                <span
                  className={`text-2xl font-semibold ${
                    stats.avgScore !== null ? scoreColorClass(stats.avgScore) : ""
                  }`}
                >
                  {stats.avgScore !== null ? `${stats.avgScore}/100` : "—"}
                </span>
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              </div>
            </div>
          </div>

          {/* Charts row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="cs-panel p-4 lg:col-span-2 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Analysis Activity &amp; Score Trend
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Quality scores across your most recent local analyses
                  </p>
                </div>
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.activityData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        fontSize: "12px",
                        borderRadius: "6px",
                        border: "1px solid #cbd5e1",
                      }}
                    />
                    <Bar dataKey="score" name="Quality Score" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="cs-panel p-4 space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Language Distribution
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Files analyzed by language
                </p>
              </div>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stats.langData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={40}
                      outerRadius={66}
                      paddingAngle={2}
                    >
                      {stats.langData.map((_, idx) => (
                        <Cell key={idx} fill={LANG_COLORS[idx % LANG_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ fontSize: "12px", borderRadius: "6px" }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                {stats.langData.map((entry, idx) => (
                  <span key={entry.name} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <span
                      className="w-2.5 h-2.5 rounded-sm"
                      style={{ backgroundColor: LANG_COLORS[idx % LANG_COLORS.length] }}
                    />
                    {entry.name}: {entry.value}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Recent analyses table */}
          <div className="cs-panel overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recent Analyses
              </h2>
              <Link
                to="/history"
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                View all history
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-navy-900/50 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">File Name</th>
                    <th className="px-4 py-2.5 font-medium">Language</th>
                    <th className="px-4 py-2.5 font-medium">Quality Score</th>
                    <th className="px-4 py-2.5 font-medium">Total Findings</th>
                    <th className="px-4 py-2.5 font-medium">Critical</th>
                    <th className="px-4 py-2.5 font-medium">Date</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {history.slice(0, 6).map((item) => (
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
                      <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                        {item.summary.total_findings}
                      </td>
                      <td className="px-4 py-2.5 text-red-600 dark:text-red-400 font-medium">
                        {item.summary.critical}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">
                        {formatRelativeDate(item.timestamp)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded text-[11px] font-medium border ${
                            item.status === "completed"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/60"
                              : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/60"
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleViewReport(item.analysis_id)}
                          className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                        >
                          View report
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent findings & Security overview */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="cs-panel p-4 lg:col-span-2 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Recent Findings Snapshot
                </h2>
                <Link
                  to="/security"
                  className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Security overview
                </Link>
              </div>
              {stats.recentFindings.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                  No findings reported in recent analyses.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {stats.recentFindings.map((f) => (
                    <div
                      key={`${f.analysisId}-${f.id}`}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <SeverityBadge severity={f.severity} />
                        <span className="font-mono text-slate-500 dark:text-slate-400 shrink-0">
                          {f.rule_id}
                        </span>
                        <span className="truncate text-slate-800 dark:text-slate-200 font-medium">
                          {f.title}
                        </span>
                      </div>
                      <span className="text-slate-500 dark:text-slate-400 shrink-0 font-mono">
                        {f.file}:{f.line}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="cs-panel p-4 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Security Posture Notes
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Across {stats.totalAnalyses} locally stored report(s), CodeSentry identified{" "}
                <strong className="text-slate-900 dark:text-slate-100">
                  {stats.critical + stats.high}
                </strong>{" "}
                Critical/High severity issues.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Static analysis inspects code patterns without executing user code. Always combine
                static findings with code review and runtime testing.
              </p>
              <Link
                to="/analyze"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline pt-1"
              >
                <span>Run another scan</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
