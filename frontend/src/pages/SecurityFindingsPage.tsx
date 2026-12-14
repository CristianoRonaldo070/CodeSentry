import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Code2, Info, ShieldAlert, ShieldCheck } from "lucide-react";
import { useApp } from "../context/AppContext";
import type { Finding, Severity } from "../types/analysis";
import { SeverityBadge, SourceBadge } from "../components/common/SeverityBadge";
import { FindingDetailPanel } from "../components/findings/FindingDetailPanel";

const SEVERITY_GUIDE: { level: Severity; meaning: string; action: string }[] = [
  {
    level: "Critical",
    meaning: "Direct exploitation risk (hardcoded credentials, command/SQL injection, unsafe deserialization).",
    action: "Remediate immediately before merging or deploying.",
  },
  {
    level: "High",
    meaning: "Serious security weakness (eval/XSS sinks, unbounded C string writes, risky process spawning).",
    action: "Fix within the current engineering sprint.",
  },
  {
    level: "Medium",
    meaning: "Moderate weakness (weak hash algorithms, path traversal indicators, high-risk patterns).",
    action: "Plan remediation and add input validation or modern primitives.",
  },
  {
    level: "Low",
    meaning: "Defense-in-depth improvement (non-cryptographic PRNG, minor hardening opportunity).",
    action: "Address during routine maintenance.",
  },
];

export function SecurityFindingsPage() {
  const { activeReport, history, setActiveReportId } = useApp();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const securityFindings = useMemo(() => {
    if (!activeReport) return [];
    return activeReport.findings.filter((f) => f.category === "security");
  }, [activeReport]);

  const counts = useMemo(() => {
    const map = { Critical: 0, High: 0, Medium: 0, Low: 0 };
    for (const f of securityFindings) {
      if (f.severity in map) {
        map[f.severity as keyof typeof map] += 1;
      }
    }
    return map;
  }, [securityFindings]);

  const byRuleGroup = useMemo(() => {
    const groups: Record<string, { ruleId: string; count: number; severity: Severity }> = {};
    for (const f of securityFindings) {
      if (!groups[f.rule_id]) {
        groups[f.rule_id] = { ruleId: f.rule_id, count: 0, severity: f.severity };
      }
      groups[f.rule_id].count += 1;
    }
    return Object.values(groups);
  }, [securityFindings]);

  const selectedFinding: Finding | null = useMemo(() => {
    return (
      securityFindings.find((f) => f.id === selectedId) ??
      securityFindings[0] ??
      null
    );
  }, [securityFindings, selectedId]);

  if (!activeReport) {
    return (
      <div className="cs-panel p-10 text-center max-w-xl mx-auto space-y-4">
        <ShieldAlert className="w-8 h-8 mx-auto text-slate-400" />
        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          No Security Scan Results Yet
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Analyze a source file to inspect detected security vulnerabilities, hardcoded secrets, and remediation guidance.
        </p>
        <Link
          to="/analyze"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium bg-navy-900 text-white hover:bg-navy-800 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          <Code2 className="w-4 h-4" />
          <span>Run Security Scan</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Security Findings
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Security assessment for <span className="font-mono font-medium">{activeReport.filename}</span>
          </p>
        </div>

        {history.length > 1 && (
          <select
            aria-label="Select report for security view"
            value={activeReport.analysis_id}
            onChange={(e) => setActiveReportId(e.target.value)}
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 px-3 py-1.5 text-xs"
          >
            {history.map((h) => (
              <option key={h.analysis_id} value={h.analysis_id}>
                {h.filename} ({h.language})
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Critical Findings", count: counts.Critical, color: "text-red-600 dark:text-red-400" },
          { label: "High Findings", count: counts.High, color: "text-orange-600 dark:text-orange-400" },
          { label: "Medium Findings", count: counts.Medium, color: "text-amber-600 dark:text-amber-400" },
          { label: "Low Findings", count: counts.Low, color: "text-sky-600 dark:text-sky-400" },
        ].map((card) => (
          <div key={card.label} className="cs-panel p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">{card.label}</div>
            <div className={`text-2xl font-semibold mt-1 ${card.color}`}>{card.count}</div>
          </div>
        ))}
      </div>

      {/* Findings by rule category & list */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="cs-panel p-4 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Findings by Rule
          </h2>
          {byRuleGroup.length === 0 ? (
            <div className="py-4 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>No security findings triggered by active rules.</span>
            </div>
          ) : (
            <div className="space-y-2">
              {byRuleGroup.map((g) => (
                <div
                  key={g.ruleId}
                  className="flex items-center justify-between text-xs border-b border-slate-100 dark:border-slate-800 pb-1.5"
                >
                  <div className="flex items-center gap-2">
                    <SeverityBadge severity={g.severity} />
                    <span className="font-mono text-slate-800 dark:text-slate-200">{g.ruleId}</span>
                  </div>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{g.count}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="cs-panel p-4 lg:col-span-2 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Security Issues ({securityFindings.length})
          </h2>
          {securityFindings.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              No security issues were flagged in this scan. Remember that static analysis cannot guarantee full runtime security.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {securityFindings.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedId(f.id)}
                  className={`w-full text-left py-2.5 px-2 rounded transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                    selectedFinding?.id === f.id
                      ? "bg-blue-50/70 dark:bg-blue-950/35"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <SeverityBadge severity={f.severity} />
                    <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {f.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <SourceBadge source={f.analyzer_source} isHeuristic={f.is_heuristic} />
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      L{f.line}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {selectedFinding && (
        <FindingDetailPanel
          finding={selectedFinding}
          language={activeReport.language}
        />
      )}

      {/* Educational severity guide + disclaimer */}
      <div className="cs-panel p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Severity Classification Guide
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Understanding how CodeSentry prioritizes static security findings.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {SEVERITY_GUIDE.map((item) => (
            <div
              key={item.level}
              className="rounded-md border border-slate-200 dark:border-slate-800 p-3 space-y-1 text-xs"
            >
              <SeverityBadge severity={item.level} />
              <p className="text-slate-700 dark:text-slate-300 pt-1">{item.meaning}</p>
              <p className="text-slate-500 dark:text-slate-400">
                <strong>Guidance:</strong> {item.action}
              </p>
            </div>
          ))}
        </div>
        <div className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{activeReport.disclaimer}</span>
        </div>
      </div>
    </div>
  );
}
