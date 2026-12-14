import { useEffect, useState } from "react";
import {
  Bot,
  ExternalLink,
  Info,
  MapPin,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { apiClient, ApiError } from "../../services/api";
import type {
  ExplainResponse,
  Finding,
  SupportedLanguage,
} from "../../types/analysis";
import { SeverityBadge, SourceBadge } from "../common/SeverityBadge";
import { useApp } from "../../context/AppContext";
import { MiniShieldSpinner } from "../loading/ShieldScene3D";

interface FindingDetailPanelProps {
  finding: Finding | null;
  language: SupportedLanguage;
}

export function FindingDetailPanel({
  finding,
  language,
}: FindingDetailPanelProps) {
  const { health } = useApp();
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<ExplainResponse | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    setAiResult(null);
    setAiError(null);
    setAiLoading(false);
  }, [finding?.id]);

  if (!finding) {
    return (
      <div className="cs-panel p-6 text-center text-sm text-slate-500 dark:text-slate-400">
        Select a finding from the table to inspect full details, remediation guidance,
        and before/after comparison.
      </div>
    );
  }

  const handleExplain = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const resp = await apiClient.explainFinding({
        rule_id: finding.rule_id,
        title: finding.title,
        severity: finding.severity,
        language,
        description: finding.description,
        code_snippet: finding.code_snippet,
      });
      setAiResult(resp);
    } catch (err) {
      setAiError(
        err instanceof ApiError
          ? err.message
          : "Unable to request optional AI explanation."
      );
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="cs-panel p-5 space-y-5">
      {/* Header */}
      <div className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <SeverityBadge severity={finding.severity} />
          <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            {finding.rule_id}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Confidence: <strong className="text-slate-700 dark:text-slate-200">{finding.confidence}</strong>
          </span>
          <SourceBadge
            source={finding.analyzer_source}
            isHeuristic={finding.is_heuristic}
          />
        </div>
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {finding.title}
        </h3>
        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <MapPin className="w-3.5 h-3.5" />
          <span>
            {finding.file} : line {finding.line}, column {finding.column}
          </span>
        </div>
      </div>

      {/* Explanation & Why it matters */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <div className="space-y-1">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Explanation
          </h4>
          <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
            {finding.description}
          </p>
        </div>
        <div className="space-y-1">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Why It Matters
          </h4>
          <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
            {finding.why_it_matters}
          </p>
        </div>
      </div>

      {/* Recommendation */}
      <div className="rounded-md border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/20 p-3.5 space-y-1">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
          <ShieldCheck className="w-4 h-4" />
          <span>Recommended Remediation (Advisory Only)</span>
        </div>
        <p className="text-sm text-emerald-900 dark:text-emerald-200">
          {finding.recommendation}
        </p>
      </div>

      {/* Before and after code comparison */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Code Context &amp; Recommended Pattern
          </h4>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Suggestions are not auto-applied
          </span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="rounded-md border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-3 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
              Original Code (Redacted)
            </div>
            <pre className="p-3 text-xs font-mono overflow-x-auto bg-white dark:bg-navy-950 text-slate-800 dark:text-slate-200 leading-relaxed">
              {finding.code_snippet || "No source snippet available."}
            </pre>
          </div>
          <div className="rounded-md border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-3 py-1.5 text-xs font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-b border-slate-200 dark:border-slate-700">
              Suggested Fix Pattern (Recommendation)
            </div>
            <pre className="p-3 text-xs font-mono overflow-x-auto bg-white dark:bg-navy-950 text-slate-800 dark:text-slate-200 leading-relaxed">
              {finding.suggested_fix ||
                `// Follow recommendation:\n// ${finding.recommendation}`}
            </pre>
          </div>
        </div>
      </div>

      {/* Reference links */}
      {finding.reference_links.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            References
          </h4>
          <div className="flex flex-wrap gap-2">
            {finding.reference_links.map((url) => (
              <a
                key={url}
                href={url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline"
              >
                <ExternalLink className="w-3 h-3" />
                <span>{url}</span>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Optional Local AI Mentor */}
      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <Bot className="w-4 h-4 text-slate-500" />
            <span>
              Optional Local AI Mentor (Ollama):{" "}
              <strong className="text-slate-800 dark:text-slate-200">
                {health?.ollama_enabled
                  ? health.ollama_available
                    ? "Available"
                    : "Enabled (Server Unreachable)"
                  : "Disabled by Default"}
              </strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleExplain()}
            disabled={aiLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Explain Finding</span>
          </button>
        </div>

        {aiLoading && <MiniShieldSpinner label="Querying local Ollama mentor..." />}

        {aiError && (
          <div className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded p-2.5">
            {aiError}
          </div>
        )}

        {aiResult && (
          <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-navy-900/50 p-3 text-xs space-y-1.5">
            <div className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
              <Info className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>{aiResult.message}</span>
            </div>
            {aiResult.explanation && (
              <pre className="whitespace-pre-wrap font-sans text-slate-700 dark:text-slate-300 leading-relaxed">
                {aiResult.explanation}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
