"""Python static analyzer integrating Python AST, Ruff, Bandit, and Radon."""

import ast
import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Set

from app.analyzers.base import LanguageAnalysisResult, compute_basic_line_metrics
from app.analyzers.runner import build_tool_command, get_tool_paths, probe_tool_version, run_tool_command
from app.schemas.analysis import AnalysisCheck, ToolExecutionDetail
from app.schemas.findings import Confidence, Finding, FindingCategory, Severity
from app.schemas.metrics import CodeMetrics, ComplexityFunction
from app.security.input_validation import extract_snippet, redact_secrets

BANDIT_GUIDANCE: Dict[str, Dict[str, str]] = {
    "B105": {
        "why": "Hardcoded password strings in source code can be discovered by anyone with repository or artifact access.",
        "rec": "Read secrets from environment variables or a secure secret vault.",
        "fix": 'import os\npassword = os.environ.get("APP_PASSWORD", "")',
    },
    "B106": {
        "why": "Passing literal secrets in function arguments exposes credentials in source control and stack traces.",
        "rec": "Pass credentials via configuration or environment variables.",
        "fix": 'connect(password=os.environ["DB_PASSWORD"])',
    },
    "B301": {
        "why": "Unpickling untrusted data can execute arbitrary Python code during deserialization.",
        "rec": "Use JSON or another safe data serialization format for untrusted inputs.",
        "fix": "import json\ndata = json.loads(payload)",
    },
    "B303": {
        "why": "MD5 and SHA-1 are cryptographically broken against collision attacks.",
        "rec": "Use SHA-256 or SHA-3 via hashlib.sha256(), or Argon2/bcrypt for passwords.",
        "fix": "import hashlib\ndigest = hashlib.sha256(data).hexdigest()",
    },
    "B324": {
        "why": "Weak hash functions like MD5 or SHA-1 are unsuitable for security-sensitive integrity or password checks.",
        "rec": "Replace with hashlib.sha256() or a password-hashing KDF.",
        "fix": "import hashlib\ndigest = hashlib.sha256(data).hexdigest()",
    },
    "B506": {
        "why": "yaml.load() with default/unsafe loaders can instantiate arbitrary Python objects and execute code.",
        "rec": "Use yaml.safe_load() instead of yaml.load().",
        "fix": "import yaml\ndata = yaml.safe_load(raw_yaml)",
    },
    "B602": {
        "why": "Running subprocess with shell=True passes the command through a system shell, enabling command injection.",
        "rec": "Pass an argument list with shell=False.",
        "fix": 'subprocess.run(["cmd", arg1], shell=False, check=True)',
    },
    "B605": {
        "why": "os.system() invokes a subshell and is vulnerable to shell metacharacter injection.",
        "rec": "Use subprocess.run() with an explicit argument list and shell=False.",
        "fix": 'subprocess.run(["echo", safe_arg], shell=False, check=True)',
    },
    "B608": {
        "why": "Building SQL statements with string formatting or concatenation enables SQL injection.",
        "rec": "Use parameterized queries supported by your database driver.",
        "fix": 'cursor.execute("SELECT * FROM users WHERE id = ?", (user_id,))',
    },
    "B108": {
        "why": "Hardcoded paths in /tmp can be exploited via symlink or race-condition attacks.",
        "rec": "Use Python's tempfile.NamedTemporaryFile or tempfile.TemporaryDirectory.",
        "fix": "import tempfile\nwith tempfile.TemporaryDirectory() as tmpdir:\n    ...",
    },
    "B110": {
        "why": "Silently swallowing all exceptions hides runtime failures and security anomalies.",
        "rec": "Catch specific exception types and log or handle the failure explicitly.",
        "fix": "except ValueError as exc:\n    logger.warning('Invalid input: %s', exc)",
    },
}


def _complexity_rank(score: int) -> str:
    if score <= 5:
        return "A"
    if score <= 10:
        return "B"
    if score <= 20:
        return "C"
    if score <= 30:
        return "D"
    if score <= 40:
        return "E"
    return "F"


def _max_nesting_depth(node: ast.AST, current: int = 0) -> int:
    nest_nodes = (ast.If, ast.For, ast.AsyncFor, ast.While, ast.With, ast.AsyncWith, ast.Try)
    best = current
    for child in ast.iter_child_nodes(node):
        if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            continue
        next_depth = current + 1 if isinstance(child, nest_nodes) else current
        best = max(best, _max_nesting_depth(child, next_depth))
    return best


def _extract_json_payload(raw: str) -> Optional[Any]:
    text = raw.strip()
    if not text:
        return None
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        # Some tools emit warning lines before JSON; locate first [ or {
        for idx, ch in enumerate(text):
            if ch in "[{":
                try:
                    return json.loads(text[idx:])
                except json.JSONDecodeError:
                    continue
        return None


def analyze_python(
    temp_file: Path,
    filename: str,
    source_code: str,
    checks: Set[AnalysisCheck],
) -> LanguageAnalysisResult:
    """Analyze Python source code using AST, Ruff, Bandit, and Radon."""
    result = LanguageAnalysisResult()
    tool_paths = get_tool_paths()
    lines_of_code, basic_sloc, basic_comments, basic_blanks = compute_basic_line_metrics(source_code, "#")

    metrics = CodeMetrics(
        lines_of_code=lines_of_code,
        source_lines=basic_sloc,
        comment_lines=basic_comments,
        blank_lines=basic_blanks,
    )

    # 1. Python AST structural check
    syntax_valid = False
    long_funcs = 0
    deep_nesting = 0
    many_params = 0
    func_count = 0
    class_count = 0

    try:
        tree = ast.parse(source_code, filename=filename)
        syntax_valid = True
        for node in ast.walk(tree):
            if isinstance(node, ast.ClassDef):
                class_count += 1
            elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                func_count += 1
                end_line = getattr(node, "end_lineno", node.lineno) or node.lineno
                func_len = max(1, end_line - node.lineno + 1)
                if func_len > 50:
                    long_funcs += 1
                    if AnalysisCheck.QUALITY in checks or AnalysisCheck.COMPLEXITY in checks:
                        result.findings.append(
                            Finding(
                                id=f"AST-LEN-{node.lineno}",
                                rule_id="PY-AST-LONG-FUNC",
                                title=f"Function '{node.name}' is {func_len} lines long",
                                severity=Severity.LOW if func_len <= 80 else Severity.MEDIUM,
                                confidence=Confidence.HIGH,
                                category=FindingCategory.QUALITY,
                                description=f"Function '{node.name}' spans {func_len} lines (threshold: 50).",
                                why_it_matters="Long functions combine multiple responsibilities, making testing and debugging harder.",
                                file=filename,
                                line=node.lineno,
                                end_line=end_line,
                                column=node.col_offset + 1,
                                code_snippet=extract_snippet(source_code, node.lineno),
                                recommendation="Split this function into smaller, single-purpose helper functions.",
                                analyzer_source="python-ast",
                                is_heuristic=False,
                            )
                        )

                args = [a.arg for a in node.args.posonlyargs + node.args.args + node.args.kwonlyargs]
                effective_args = [a for a in args if a not in {"self", "cls"}]
                if len(effective_args) > 5:
                    many_params += 1
                    if AnalysisCheck.QUALITY in checks:
                        result.findings.append(
                            Finding(
                                id=f"AST-PARAM-{node.lineno}",
                                rule_id="PY-AST-TOO-MANY-PARAMS",
                                title=f"Function '{node.name}' accepts {len(effective_args)} parameters",
                                severity=Severity.LOW,
                                confidence=Confidence.HIGH,
                                category=FindingCategory.QUALITY,
                                description=f"Function '{node.name}' defines {len(effective_args)} parameters (threshold: 5).",
                                why_it_matters="Functions with many parameters are error-prone to call and indicate tight coupling.",
                                file=filename,
                                line=node.lineno,
                                column=node.col_offset + 1,
                                code_snippet=extract_snippet(source_code, node.lineno),
                                recommendation="Group related parameters into a dataclass or configuration object.",
                                analyzer_source="python-ast",
                                is_heuristic=False,
                            )
                        )

                depth = _max_nesting_depth(node, 0)
                if depth > 4:
                    deep_nesting += 1
                    if AnalysisCheck.COMPLEXITY in checks or AnalysisCheck.QUALITY in checks:
                        result.findings.append(
                            Finding(
                                id=f"AST-NEST-{node.lineno}",
                                rule_id="PY-AST-DEEP-NESTING",
                                title=f"Excessive nesting depth ({depth} levels) in '{node.name}'",
                                severity=Severity.MEDIUM,
                                confidence=Confidence.HIGH,
                                category=FindingCategory.COMPLEXITY,
                                description=f"Control-flow nesting inside '{node.name}' reaches {depth} levels (threshold: 4).",
                                why_it_matters="Deeply nested branches obscure control flow and increase the risk of subtle edge-case bugs.",
                                file=filename,
                                line=node.lineno,
                                column=node.col_offset + 1,
                                code_snippet=extract_snippet(source_code, node.lineno),
                                recommendation="Use early returns (guard clauses) or extract inner branches into helper functions.",
                                analyzer_source="python-ast",
                                is_heuristic=False,
                            )
                        )

        metrics.function_count = func_count
        metrics.class_count = class_count
        metrics.long_functions = long_funcs
        metrics.excessive_nesting_count = deep_nesting
        metrics.too_many_parameters_count = many_params
        result.tool_details.append(
            ToolExecutionDetail(
                tool="python-ast",
                available=True,
                executed=True,
                status="completed",
                version="stdlib",
                findings_count=len(result.findings),
            )
        )
    except SyntaxError as exc:
        err_line = max(1, exc.lineno or 1)
        err_col = max(1, exc.offset or 1)
        result.findings.append(
            Finding(
                id=f"PY-SYNTAX-{err_line}",
                rule_id="PY-SYNTAX",
                title=f"Python syntax error: {exc.msg}",
                severity=Severity.CRITICAL,
                confidence=Confidence.HIGH,
                category=FindingCategory.SYNTAX,
                description=f"Python parser failed at line {err_line}, column {err_col}: {exc.msg}.",
                why_it_matters="Code with syntax errors cannot be compiled or fully analyzed by AST-based tools.",
                file=filename,
                line=err_line,
                column=err_col,
                code_snippet=extract_snippet(source_code, err_line),
                recommendation="Fix the syntax error so full AST, quality, and complexity checks can run.",
                analyzer_source="python-ast",
                is_heuristic=False,
            )
        )
        result.warnings.append(
            f"Python syntax error on line {err_line}: AST and Radon metrics are unavailable until fixed."
        )
        result.tool_details.append(
            ToolExecutionDetail(
                tool="python-ast",
                available=True,
                executed=True,
                status="completed",
                version="stdlib",
                findings_count=1,
                notes=f"SyntaxError at line {err_line}",
            )
        )

    # 2. Ruff quality analysis
    ruff_bin = tool_paths.get("ruff")
    if AnalysisCheck.QUALITY in checks:
        if not ruff_bin:
            result.tool_details.append(
                ToolExecutionDetail(
                    tool="ruff",
                    available=False,
                    executed=False,
                    status="unavailable",
                    notes="Ruff executable was not found in environment.",
                )
            )
            result.warnings.append("Ruff is unavailable; Python linting checks could not run.")
        else:
            cmd = build_tool_command(
                ruff_bin,
                [
                    "check",
                    "--output-format",
                    "json",
                    "--select",
                    "E,F,W,B,C90,UP",
                    "--no-cache",
                    temp_file.name,
                ],
            )
            res = run_tool_command(cmd, cwd=temp_file.parent)
            if res.timed_out:
                result.tool_details.append(
                    ToolExecutionDetail(
                        tool="ruff",
                        available=True,
                        executed=True,
                        status="timeout",
                        duration_ms=res.duration_ms,
                        notes=res.error,
                    )
                )
                result.warnings.append("Ruff analysis timed out.")
            else:
                payload = _extract_json_payload(res.stdout)
                ruff_count = 0
                unused_imports = 0
                unused_vars = 0
                if isinstance(payload, list):
                    for idx, item in enumerate(payload, start=1):
                        code = str(item.get("code") or "RUFF")
                        message = str(item.get("message") or "Ruff rule violation")
                        loc = item.get("location") or {}
                        end_loc = item.get("end_location") or {}
                        line_no = max(1, int(loc.get("row") or 1))
                        col_no = max(1, int(loc.get("column") or 1))

                        if code == "F401":
                            unused_imports += 1
                        elif code == "F841":
                            unused_vars += 1

                        sev = Severity.LOW
                        if code.startswith(("F", "B", "E9")):
                            sev = Severity.MEDIUM
                        if code == "C901":
                            sev = Severity.MEDIUM

                        cat = FindingCategory.COMPLEXITY if code == "C901" else FindingCategory.QUALITY
                        if code == "E999":
                            cat = FindingCategory.SYNTAX
                            sev = Severity.CRITICAL

                        suggested = None
                        fix = item.get("fix")
                        if isinstance(fix, dict) and fix.get("message"):
                            suggested = f"# Ruff suggestion: {fix['message']}"

                        result.findings.append(
                            Finding(
                                id=f"RUFF-{code}-{line_no}-{idx}",
                                rule_id=f"RUFF-{code}",
                                title=redact_secrets(message),
                                severity=sev,
                                confidence=Confidence.HIGH,
                                category=cat,
                                description=redact_secrets(f"Ruff detected {code}: {message}"),
                                why_it_matters=(
                                    "Static lint violations indicate dead code, subtle bug patterns, or style "
                                    "inconsistencies that increase defect rates."
                                ),
                                file=filename,
                                line=line_no,
                                end_line=end_loc.get("row"),
                                column=col_no,
                                end_column=end_loc.get("column"),
                                code_snippet=extract_snippet(source_code, line_no),
                                recommendation=redact_secrets(
                                    (fix.get("message") if isinstance(fix, dict) else None)
                                    or f"Address Ruff rule {code} at line {line_no}."
                                ),
                                suggested_fix=suggested,
                                reference_links=[f"https://docs.astral.sh/ruff/rules/{code}/"] if code != "E999" else [],
                                analyzer_source="ruff",
                                is_heuristic=False,
                            )
                        )
                        ruff_count += 1

                metrics.unused_imports_count = unused_imports
                metrics.unused_variables_count = unused_vars
                result.tool_details.append(
                    ToolExecutionDetail(
                        tool="ruff",
                        available=True,
                        executed=True,
                        status="completed",
                        version=probe_tool_version("ruff"),
                        findings_count=ruff_count,
                        duration_ms=res.duration_ms,
                    )
                )

    # 3. Bandit security analysis
    bandit_bin = tool_paths.get("bandit")
    if AnalysisCheck.SECURITY in checks:
        if not bandit_bin:
            result.tool_details.append(
                ToolExecutionDetail(
                    tool="bandit",
                    available=False,
                    executed=False,
                    status="unavailable",
                    notes="Bandit executable was not found in environment.",
                )
            )
            result.warnings.append("Bandit is unavailable; Python security AST checks could not run.")
        else:
            res = run_tool_command(
                build_tool_command(bandit_bin, ["-f", "json", "-q", temp_file.name]),
                cwd=temp_file.parent,
            )
            if res.timed_out:
                result.tool_details.append(
                    ToolExecutionDetail(
                        tool="bandit",
                        available=True,
                        executed=True,
                        status="timeout",
                        duration_ms=res.duration_ms,
                        notes=res.error,
                    )
                )
                result.warnings.append("Bandit security scan timed out.")
            else:
                payload = _extract_json_payload(res.stdout)
                bandit_count = 0
                if isinstance(payload, dict):
                    for idx, issue in enumerate(payload.get("results", []), start=1):
                        test_id = str(issue.get("test_id") or "B000")
                        raw_sev = str(issue.get("issue_severity") or "MEDIUM").upper()
                        raw_conf = str(issue.get("issue_confidence") or "MEDIUM").upper()
                        line_no = max(1, int(issue.get("line_number") or 1))
                        col_no = max(1, int(issue.get("col_offset") or 0) + 1)

                        sev_map = {
                            "HIGH": Severity.HIGH,
                            "MEDIUM": Severity.MEDIUM,
                            "LOW": Severity.LOW,
                        }
                        severity = sev_map.get(raw_sev, Severity.MEDIUM)
                        if raw_sev == "HIGH" and test_id in {"B105", "B106", "B107", "B301", "B602", "B605", "B608"}:
                            severity = Severity.CRITICAL

                        conf_map = {
                            "HIGH": Confidence.HIGH,
                            "MEDIUM": Confidence.MEDIUM,
                            "LOW": Confidence.LOW,
                        }
                        confidence = conf_map.get(raw_conf, Confidence.MEDIUM)

                        guidance = BANDIT_GUIDANCE.get(test_id, {})
                        cwe = issue.get("issue_cwe") or {}
                        links = [cwe["link"]] if isinstance(cwe, dict) and cwe.get("link") else []
                        if issue.get("more_info"):
                            links.append(str(issue["more_info"]))

                        issue_text = redact_secrets(str(issue.get("issue_text") or "Security issue detected by Bandit"))
                        result.findings.append(
                            Finding(
                                id=f"BANDIT-{test_id}-{line_no}-{idx}",
                                rule_id=f"BANDIT-{test_id}",
                                title=issue_text,
                                severity=severity,
                                confidence=confidence,
                                category=FindingCategory.SECURITY,
                                description=issue_text,
                                why_it_matters=guidance.get(
                                    "why",
                                    "Bandit flagged an unsafe Python security pattern that could expose the application to attack.",
                                ),
                                file=filename,
                                line=line_no,
                                column=col_no,
                                code_snippet=extract_snippet(source_code, line_no),
                                recommendation=guidance.get(
                                    "rec",
                                    "Review the flagged call and replace it with a safer Python standard library alternative.",
                                ),
                                suggested_fix=guidance.get("fix"),
                                reference_links=links,
                                analyzer_source="bandit",
                                is_heuristic=False,
                            )
                        )
                        bandit_count += 1

                result.tool_details.append(
                    ToolExecutionDetail(
                        tool="bandit",
                        available=True,
                        executed=True,
                        status="completed",
                        version=probe_tool_version("bandit"),
                        findings_count=bandit_count,
                        duration_ms=res.duration_ms,
                    )
                )

    # 4. Radon complexity & maintainability metrics
    radon_bin = tool_paths.get("radon")
    if AnalysisCheck.COMPLEXITY in checks:
        if not radon_bin:
            result.tool_details.append(
                ToolExecutionDetail(
                    tool="radon",
                    available=False,
                    executed=False,
                    status="unavailable",
                    notes="Radon executable was not found in environment.",
                )
            )
            metrics.unavailable_metrics.extend(["average_complexity", "max_complexity", "maintainability_index"])
            result.warnings.append("Radon is unavailable; Python complexity metrics could not be computed.")
        elif not syntax_valid:
            result.tool_details.append(
                ToolExecutionDetail(
                    tool="radon",
                    available=True,
                    executed=False,
                    status="skipped",
                    notes="Skipped due to Python syntax error.",
                )
            )
            metrics.unavailable_metrics.extend(["average_complexity", "max_complexity", "maintainability_index"])
        else:
            # Raw metrics
            raw_res = run_tool_command(
                build_tool_command(radon_bin, ["raw", "-j", temp_file.name]),
                cwd=temp_file.parent,
            )
            raw_json = _extract_json_payload(raw_res.stdout)
            if isinstance(raw_json, dict) and raw_json:
                first_val = next(iter(raw_json.values()))
                if isinstance(first_val, dict):
                    metrics.lines_of_code = int(first_val.get("loc", metrics.lines_of_code))
                    metrics.source_lines = int(first_val.get("sloc", metrics.source_lines or 0))
                    metrics.comment_lines = int(first_val.get("comments", metrics.comment_lines or 0))
                    metrics.blank_lines = int(first_val.get("blank", metrics.blank_lines or 0))

            # Cyclomatic complexity
            cc_res = run_tool_command(
                build_tool_command(radon_bin, ["cc", "-j", temp_file.name]),
                cwd=temp_file.parent,
            )
            cc_json = _extract_json_payload(cc_res.stdout)
            cc_findings_count = 0
            complexities: List[int] = []
            func_metrics: List[ComplexityFunction] = []
            if isinstance(cc_json, dict) and cc_json:
                items = next(iter(cc_json.values()))
                if isinstance(items, list):
                    for block in items:
                        if not isinstance(block, dict):
                            continue
                        b_type = str(block.get("type", ""))
                        if b_type in {"function", "method"}:
                            cc_val = max(1, int(block.get("complexity", 1)))
                            rank = str(block.get("rank") or _complexity_rank(cc_val))
                            name = str(block.get("name") or "anonymous")
                            lineno = max(1, int(block.get("lineno") or 1))
                            endline = block.get("endline")
                            complexities.append(cc_val)
                            func_metrics.append(
                                ComplexityFunction(
                                    name=name,
                                    line=lineno,
                                    end_line=endline,
                                    complexity=cc_val,
                                    rank=rank,
                                )
                            )
                            if cc_val > 10:
                                sev = Severity.MEDIUM if cc_val <= 20 else Severity.HIGH
                                result.findings.append(
                                    Finding(
                                        id=f"RADON-CC-{lineno}-{name}",
                                        rule_id="RADON-CC-HIGH",
                                        title=f"High cyclomatic complexity ({cc_val}, rank {rank}) in '{name}'",
                                        severity=sev,
                                        confidence=Confidence.HIGH,
                                        category=FindingCategory.COMPLEXITY,
                                        description=f"Function '{name}' has a McCabe cyclomatic complexity of {cc_val} (recommended <= 10).",
                                        why_it_matters="High cyclomatic complexity increases the number of independent execution paths, raising test burden and defect likelihood.",
                                        file=filename,
                                        line=lineno,
                                        end_line=endline,
                                        column=1,
                                        code_snippet=extract_snippet(source_code, lineno),
                                        recommendation="Decompose conditional logic into smaller, cohesive helper functions or lookup tables.",
                                        analyzer_source="radon",
                                        is_heuristic=False,
                                    )
                                )
                                cc_findings_count += 1

            if complexities:
                metrics.average_complexity = round(sum(complexities) / len(complexities), 2)
                metrics.max_complexity = max(complexities)
            else:
                metrics.average_complexity = 1.0 if func_count > 0 else None
                metrics.max_complexity = 1 if func_count > 0 else None
                if func_count == 0:
                    metrics.unavailable_metrics.extend(["average_complexity", "max_complexity"])
            metrics.functions = func_metrics

            # Maintainability Index
            mi_res = run_tool_command(
                build_tool_command(radon_bin, ["mi", "-j", temp_file.name]),
                cwd=temp_file.parent,
            )
            mi_json = _extract_json_payload(mi_res.stdout)
            if isinstance(mi_json, dict) and mi_json:
                first_mi = next(iter(mi_json.values()))
                if isinstance(first_mi, dict) and "mi" in first_mi:
                    mi_val = max(0.0, min(100.0, float(first_mi["mi"])))
                    metrics.maintainability_index = round(mi_val, 2)
            if metrics.maintainability_index is None:
                metrics.unavailable_metrics.append("maintainability_index")

            result.tool_details.append(
                ToolExecutionDetail(
                    tool="radon",
                    available=True,
                    executed=True,
                    status="completed",
                    version=probe_tool_version("radon"),
                    findings_count=cc_findings_count,
                    duration_ms=raw_res.duration_ms + cc_res.duration_ms + mi_res.duration_ms,
                )
            )
    else:
        metrics.unavailable_metrics.extend(["average_complexity", "max_complexity", "maintainability_index"])

    result.metrics = metrics
    return result
