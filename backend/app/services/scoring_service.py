"""Deterministic quality score calculation service."""

from typing import List

from app.schemas.analysis import ToolExecutionDetail
from app.schemas.findings import Finding, Severity
from app.schemas.metrics import CodeMetrics, ScoreBreakdown, ScorePenalty


def _grade_for_score(score: int) -> str:
    if score >= 90:
        return "A"
    if score >= 80:
        return "B"
    if score >= 70:
        return "C"
    if score >= 60:
        return "D"
    return "F"


def calculate_quality_score(
    findings: List[Finding],
    metrics: CodeMetrics,
    tool_details: List[ToolExecutionDetail],
) -> ScoreBreakdown:
    """
    Calculate a deterministic 0-100 quality score from observed findings and metrics.
    Formula v1.0.0:
      Base = 100
      - Critical findings: 18 pts each (max 60)
      - High findings:     10 pts each (max 40)
      - Medium findings:    5 pts each (max 25)
      - Low findings:       2 pts each (max 15)
      - Info findings:    0.5 pts each (max 5)
      - Max cyclomatic complexity > 10: min(15, (max_cc - 10) * 1.5)
      - Maintainability Index < 65:     min(10, (65 - MI) * 0.3)
      - Duplicate blocks:               min(12, duplicate_blocks * 4)
    """
    score = 100.0
    penalties: List[ScorePenalty] = []
    metrics_used: List[str] = ["finding_severity_counts", "lines_of_code"]

    counts = {sev: 0 for sev in Severity}
    for f in findings:
        counts[f.severity] += 1

    tier_rules = [
        (Severity.CRITICAL, 18.0, 60.0, "Critical findings"),
        (Severity.HIGH, 10.0, 40.0, "High severity findings"),
        (Severity.MEDIUM, 5.0, 25.0, "Medium severity findings"),
        (Severity.LOW, 2.0, 15.0, "Low severity findings"),
        (Severity.INFO, 0.5, 5.0, "Informational findings"),
    ]
    for sev, weight, cap, label in tier_rules:
        n = counts[sev]
        if n > 0:
            deduction = min(cap, n * weight)
            score -= deduction
            penalties.append(
                ScorePenalty(
                    factor=label,
                    deduction=round(deduction, 2),
                    detail=f"{n} x {weight} pts (capped at {cap})",
                )
            )

    if metrics.max_complexity is not None:
        metrics_used.append("max_complexity")
        if metrics.max_complexity > 10:
            cc_deduction = min(15.0, (metrics.max_complexity - 10) * 1.5)
            score -= cc_deduction
            penalties.append(
                ScorePenalty(
                    factor="Cyclomatic complexity",
                    deduction=round(cc_deduction, 2),
                    detail=f"Max complexity {metrics.max_complexity} exceeds recommended threshold of 10",
                )
            )

    if metrics.maintainability_index is not None:
        metrics_used.append("maintainability_index")
        if metrics.maintainability_index < 65.0:
            mi_deduction = min(10.0, (65.0 - metrics.maintainability_index) * 0.3)
            score -= mi_deduction
            penalties.append(
                ScorePenalty(
                    factor="Maintainability index",
                    deduction=round(mi_deduction, 2),
                    detail=f"Maintainability index {metrics.maintainability_index:.1f} is below 65",
                )
            )

    if metrics.duplicate_blocks_count > 0:
        metrics_used.append("duplicate_blocks_count")
        dup_deduction = min(12.0, metrics.duplicate_blocks_count * 4.0)
        score -= dup_deduction
        penalties.append(
            ScorePenalty(
                factor="Code duplication",
                deduction=round(dup_deduction, 2),
                detail=f"{metrics.duplicate_blocks_count} duplicate block(s) detected",
            )
        )

    unavailable_checks = [
        f"{t.tool} ({t.status})"
        for t in tool_details
        if not t.available or t.status in {"unavailable", "timeout", "error", "skipped"}
    ]
    executed_count = sum(1 for t in tool_details if t.executed and t.status == "completed")
    total_tools = max(1, len(tool_details))
    coverage_ratio = round(executed_count / total_tools, 2)

    final_score = max(0, min(100, round(score)))
    grade = _grade_for_score(final_score)

    if unavailable_checks:
        explanation = (
            f"Score {final_score}/100 (Grade {grade}) computed across {executed_count}/{total_tools} "
            f"active analyzers. Missing or skipped analyzers ({', '.join(unavailable_checks)}) "
            "are NOT treated as passed checks."
        )
    else:
        explanation = (
            f"Score {final_score}/100 (Grade {grade}) computed deterministically from "
            f"{len(findings)} finding(s) and {len(metrics_used)} verified metric(s)."
        )

    return ScoreBreakdown(
        score=final_score,
        grade=grade,
        calculation_version="1.0.0",
        explanation=explanation,
        metrics_used=metrics_used,
        unavailable_checks=unavailable_checks,
        penalties=penalties,
        coverage_ratio=coverage_ratio,
    )
