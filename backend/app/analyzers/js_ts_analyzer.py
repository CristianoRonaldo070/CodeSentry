"""JavaScript and TypeScript static analyzer using isolated ESLint."""

import json
from pathlib import Path
import re
from typing import Dict, List, Optional, Set

from app.analyzers.base import LanguageAnalysisResult, compute_basic_line_metrics
from app.analyzers.runner import probe_tool_version, resolve_eslint_command, run_tool_command
from app.schemas.analysis import AnalysisCheck, SupportedLanguage, ToolExecutionDetail
from app.schemas.findings import Confidence, Finding, FindingCategory, Severity
from app.schemas.metrics import CodeMetrics
from app.security.input_validation import extract_snippet, redact_secrets

JS_FUNC_RE = re.compile(
    r"(?:^|\s)(?:async\s+)?function\s+[A-Za-z_$][\w$]*\s*\(|(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>"
)
JS_CLASS_RE = re.compile(r"(?:^|\s)class\s+[A-Za-z_$][\w$]*")

ESLINT_RULE_GUIDANCE: Dict[str, Dict[str, str]] = {
    "no-eval": {
        "why": "eval() executes arbitrary strings as JavaScript, creating severe code-injection risks.",
        "rec": "Use JSON.parse() for data or explicit lookup functions instead of eval().",
        "fix": "const parsed = JSON.parse(rawInput);",
    },
    "no-implied-eval": {
        "why": "Passing strings to setTimeout/setInterval invokes implicit eval and risks code injection.",
        "rec": "Pass a function reference or arrow function instead of a string.",
        "fix": "setTimeout(() => handleTimeout(), 1000);",
    },
    "no-new-func": {
        "why": "The Function constructor compiles arbitrary strings into executable code like eval().",
        "rec": "Replace dynamic Function() construction with static helper functions.",
    },
    "eqeqeq": {
        "why": "Loose equality (== / !=) performs implicit type coercion that causes subtle bugs.",
        "rec": "Use strict equality (=== / !==).",
        "fix": "if (value === expected) { ... }",
    },
    "no-var": {
        "why": "var declarations are function-scoped and hoisted, often leading to accidental shadowing or leaks.",
        "rec": "Use const for immutable bindings and let for reassigned variables.",
        "fix": "const item = getValue();",
    },
    "security/detect-child-process": {
        "why": "Executing child processes with dynamic inputs can expose the host to OS command injection.",
        "rec": "Use execFile/spawn with an explicit argument array and shell: false.",
        "fix": "execFile('ls', ['-la', targetDir], { shell: false });",
    },
    "security/detect-eval-with-expression": {
        "why": "Evaluating dynamic expressions allows attackers to execute arbitrary JavaScript.",
        "rec": "Remove eval() and parse structured data safely.",
    },
    "security/detect-unsafe-regex": {
        "why": "Catastrophic backtracking in regular expressions can trigger ReDoS (Denial of Service).",
        "rec": "Simplify nested quantifiers or use a linear-time regex matcher.",
    },
}

SECURITY_RULE_IDS = {
    "no-eval",
    "no-implied-eval",
    "no-new-func",
    "no-script-url",
}


def _extract_json(raw: str) -> Optional[list]:
    text = raw.strip()
    if not text:
        return None
    try:
        parsed = json.loads(text)
        return parsed if isinstance(parsed, list) else None
    except json.JSONDecodeError:
        idx = text.find("[")
        if idx != -1:
            try:
                parsed = json.loads(text[idx:])
                return parsed if isinstance(parsed, list) else None
            except json.JSONDecodeError:
                return None
        return None


def analyze_js_ts(
    temp_file: Path,
    filename: str,
    source_code: str,
    language: SupportedLanguage,
    checks: Set[AnalysisCheck],
) -> LanguageAnalysisResult:
    """Analyze JavaScript or TypeScript using isolated ESLint and structural line counters."""
    result = LanguageAnalysisResult()
    loc, sloc, comments, blanks = compute_basic_line_metrics(source_code, "//")
    func_count = sum(1 for line in source_code.splitlines() if JS_FUNC_RE.search(line))
    class_count = sum(1 for line in source_code.splitlines() if JS_CLASS_RE.search(line))

    metrics = CodeMetrics(
        lines_of_code=loc,
        source_lines=sloc,
        comment_lines=comments,
        blank_lines=blanks,
        function_count=func_count,
        class_count=class_count,
        # ESLint only flags threshold breaches, not per-function full MI/average CC
        unavailable_metrics=["average_complexity", "max_complexity", "maintainability_index", "unused_imports_count"],
    )

    eslint_cmd = resolve_eslint_command()
    if not eslint_cmd:
        result.tool_details.append(
            ToolExecutionDetail(
                tool="eslint",
                available=False,
                executed=False,
                status="unavailable",
                notes="Isolated ESLint runtime is not installed in backend/tools-js.",
            )
        )
        result.warnings.append(
            f"ESLint is unavailable; {language.value} lint and AST security checks did not run."
        )
        result.metrics = metrics
        return result

    cmd = [*eslint_cmd, temp_file.name]
    res = run_tool_command(cmd, cwd=temp_file.parent)
    if res.timed_out:
        result.tool_details.append(
            ToolExecutionDetail(
                tool="eslint",
                available=True,
                executed=True,
                status="timeout",
                duration_ms=res.duration_ms,
                notes=res.error,
            )
        )
        result.warnings.append("ESLint execution timed out.")
        result.metrics = metrics
        return result

    payload = _extract_json(res.stdout)
    findings_count = 0
    unused_vars = 0
    deep_nesting = 0
    long_funcs = 0
    many_params = 0

    if isinstance(payload, list) and payload:
        file_report = payload[0]
        messages = file_report.get("messages") if isinstance(file_report, dict) else []
        if isinstance(messages, list):
            for idx, msg in enumerate(messages, start=1):
                if not isinstance(msg, dict):
                    continue
                is_fatal = bool(msg.get("fatal"))
                if not is_fatal and not msg.get("ruleId"):
                    continue
                rule_id = str(msg.get("ruleId") or "ESLINT-PARSE")
                text = redact_secrets(str(msg.get("message") or "ESLint violation"))
                line_no = max(1, int(msg.get("line") or 1))
                col_no = max(1, int(msg.get("column") or 1))
                end_line = msg.get("endLine")
                end_col = msg.get("endColumn")
                eslint_sev = int(msg.get("severity") or 1)

                if is_fatal:
                    cat = FindingCategory.SYNTAX
                    sev = Severity.CRITICAL
                elif rule_id.startswith("security/") or rule_id in SECURITY_RULE_IDS:
                    if AnalysisCheck.SECURITY not in checks:
                        continue
                    cat = FindingCategory.SECURITY
                    sev = Severity.HIGH if eslint_sev == 2 else Severity.MEDIUM
                elif rule_id in {"complexity", "max-depth"}:
                    if AnalysisCheck.COMPLEXITY not in checks and AnalysisCheck.QUALITY not in checks:
                        continue
                    cat = FindingCategory.COMPLEXITY
                    sev = Severity.MEDIUM
                    if rule_id == "max-depth":
                        deep_nesting += 1
                else:
                    if AnalysisCheck.QUALITY not in checks:
                        continue
                    cat = FindingCategory.QUALITY
                    sev = Severity.MEDIUM if eslint_sev == 2 else Severity.LOW
                    if rule_id in {"no-unused-vars", "@typescript-eslint/no-unused-vars"}:
                        unused_vars += 1
                    elif rule_id == "max-lines-per-function":
                        long_funcs += 1
                    elif rule_id == "max-params":
                        many_params += 1

                guidance = ESLINT_RULE_GUIDANCE.get(rule_id, {})
                suggested = guidance.get("fix")
                if not suggested and isinstance(msg.get("fix"), dict) and msg["fix"].get("text") is not None:
                    suggested = redact_secrets(str(msg["fix"]["text"]))[:300]

                result.findings.append(
                    Finding(
                        id=f"ESLINT-{rule_id}-{line_no}-{idx}",
                        rule_id=f"ESLINT-{rule_id}",
                        title=text,
                        severity=sev,
                        confidence=Confidence.HIGH,
                        category=cat,
                        description=text,
                        why_it_matters=guidance.get(
                            "why",
                            "ESLint flagged a language quality, safety, or structural issue in this block.",
                        ),
                        file=filename,
                        line=line_no,
                        end_line=end_line,
                        column=col_no,
                        end_column=end_col,
                        code_snippet=extract_snippet(source_code, line_no),
                        recommendation=guidance.get(
                            "rec",
                            f"Review ESLint rule '{rule_id}' and refactor line {line_no}.",
                        ),
                        suggested_fix=suggested,
                        reference_links=(
                            [f"https://eslint.org/docs/latest/rules/{rule_id}"]
                            if not rule_id.startswith(("@typescript-eslint/", "security/", "ESLINT-"))
                            else []
                        ),
                        analyzer_source="eslint",
                        is_heuristic=False,
                    )
                )
                findings_count += 1

    metrics.unused_variables_count = unused_vars
    metrics.excessive_nesting_count = deep_nesting
    metrics.long_functions = long_funcs
    metrics.too_many_parameters_count = many_params

    result.tool_details.append(
        ToolExecutionDetail(
            tool="eslint",
            available=True,
            executed=True,
            status="completed",
            version=probe_tool_version("eslint"),
            findings_count=findings_count,
            duration_ms=res.duration_ms,
        )
    )
    result.metrics = metrics
    return result
