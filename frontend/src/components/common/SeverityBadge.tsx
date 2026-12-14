import type { Severity } from "../../types/analysis";
import { severityBadgeClass } from "../../utils/format";

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${severityBadgeClass(
        severity
      )}`}
    >
      {severity}
    </span>
  );
}

export function SourceBadge({
  source,
  isHeuristic,
}: {
  source: string;
  isHeuristic: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
      <span>{source}</span>
      {isHeuristic && (
        <span className="text-[10px] font-sans uppercase tracking-wide text-amber-700 dark:text-amber-300">
          heuristic
        </span>
      )}
    </span>
  );
}
