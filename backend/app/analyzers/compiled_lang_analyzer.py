"""Java, C, and C++ analyzer adapter with native tool support and honest coverage reporting."""

from pathlib import Path
import re
from typing import Set
import xml.etree.ElementTree as ET
import json

from app.analyzers.base import LanguageAnalysisResult, compute_basic_line_metrics
from app.analyzers.runner import get_tool_paths, probe_tool_version, run_tool_command
from app.schemas.analysis import AnalysisCheck, SupportedLanguage, ToolExecutionDetail
from app.schemas.findings import Confidence, Finding, FindingCategory, Severity
from app.schemas.metrics import CodeMetrics
from app.security.input_validation import extract_snippet, redact_secrets

C_FUNC_RE = re.compile(
    r"^\s*(?:[A-Za-z_][\w:*&<>\s]+)\s+[A-Za-z_][\w]*\s*\([^;]*\)\s*(?:\{|const\s*\{)"
)
JAVA_METHOD_RE = re.compile(
    r"^\s*(?:public|private|protected|static|final|synchronized|\s)+[\w<>\[\]]+\s+[A-Za-z_][\w]*\s*\([^;]*\)\s*(?:throws\s+[\w,\s]+)?\{"
)
CLASS_RE = re.compile(r"\b(?:class|struct|interface)\s+[A-Za-z_][\w]*")


def _analyze_brace_nesting(source_code: str) -> int:
    """Estimate count of deep brace nesting (> 4 levels)."""
    depth = 0
    excessive_lines = 0
    for line in source_code.splitlines():
        opens = line.count("{")
        closes = line.count("}")
        depth = max(0, depth + opens - closes)
        if depth > 5:
            excessive_lines += 1
    return 1 if excessive_lines > 0 else 0


def analyze_compiled_language(
    temp_file: Path,
    filename: str,
    source_code: str,
    language: SupportedLanguage,
    checks: Set[AnalysisCheck],
) -> LanguageAnalysisResult:
    """
    Analyze Java, C, or C++ using cppcheck / PMD when installed.
    Explicitly reports unavailable tools and marks supplemental checks as heuristic.
    """
    result = LanguageAnalysisResult()
    tool_paths = get_tool_paths()
    loc, sloc, comments, blanks = compute_basic_line_metrics(source_code, "//")

    lines = source_code.splitlines()
    if language == SupportedLanguage.JAVA:
        func_count = sum(1 for line in lines if JAVA_METHOD_RE.search(line))
    else:
        func_count = sum(1 for line in lines if C_FUNC_RE.search(line))
    class_count = sum(1 for line in lines if CLASS_RE.search(line))

    metrics = CodeMetrics(
        lines_of_code=loc,
        source_lines=sloc,
        comment_lines=comments,
        blank_lines=blanks,
        function_count=func_count,
        class_count=class_count,
        excessive_nesting_count=_analyze_brace_nesting(source_code),
        unavailable_metrics=[
            "average_complexity",
            "max_complexity",
            "maintainability_index",
            "unused_imports_count",
            "unused_variables_count",
        ],
    )

    if language in {SupportedLanguage.C, SupportedLanguage.CPP}:
        cppcheck_bin = tool_paths.get("cppcheck")
        if not cppcheck_bin:
            result.tool_details.append(
                ToolExecutionDetail(
                    tool="cppcheck",
                    available=False,
                    executed=False,
                    status="unavailable",
                    notes="cppcheck binary not found on host PATH.",
                )
            )
            result.warnings.append(
                f"cppcheck is not installed; {language.value.upper()} analysis is limited to heuristic security patterns, duplicate detection, and basic line metrics."
            )
        else:
            lang_flag = "--language=c" if language == SupportedLanguage.C else "--language=c++"
            res = run_tool_command(
                [cppcheck_bin, "--enable=warning,style,performance,portability", "--xml", lang_flag, str(temp_file)]
            )
            if res.timed_out:
                result.tool_details.append(
                    ToolExecutionDetail(
                        tool="cppcheck",
                        available=True,
                        executed=True,
                        status="timeout",
                        duration_ms=res.duration_ms,
                        notes=res.error,
                    )
                )
                result.warnings.append("cppcheck execution timed out.")
            else:
                xml_text = (res.stderr or res.stdout).strip()
                cpp_count = 0
                if "<results" in xml_text:
                    try:
                        root = ET.fromstring(xml_text[xml_text.find("<results") :])
                        for idx, err in enumerate(root.findall(".//error"), start=1):
                            err_id = err.attrib.get("id", "cppcheck")
                            sev_raw = err.attrib.get("severity", "style")
                            msg = redact_secrets(err.attrib.get("msg", "cppcheck finding"))
                            loc_el = err.find("location")
                            line_no = max(1, int(loc_el.attrib.get("line", "1"))) if loc_el is not None else 1
                            sev = Severity.MEDIUM
                            if sev_raw == "error":
                                sev = Severity.HIGH
                            elif sev_raw in {"style", "information"}:
                                sev = Severity.LOW
                            result.findings.append(
                                Finding(
                                    id=f"CPPCHECK-{err_id}-{line_no}-{idx}",
                                    rule_id=f"CPPCHECK-{err_id}",
                                    title=msg,
                                    severity=sev,
                                    confidence=Confidence.HIGH,
                                    category=FindingCategory.QUALITY,
                                    description=msg,
                                    why_it_matters="cppcheck detected a potential defect, portability issue, or unsafe construct.",
                                    file=filename,
                                    line=line_no,
                                    column=1,
                                    code_snippet=extract_snippet(source_code, line_no),
                                    recommendation="Inspect the flagged C/C++ construct and apply safe memory/type practices.",
                                    analyzer_source="cppcheck",
                                    is_heuristic=False,
                                )
                            )
                            cpp_count += 1
                    except ET.ParseError:
                        result.warnings.append("Failed to parse cppcheck XML output.")
                result.tool_details.append(
                    ToolExecutionDetail(
                        tool="cppcheck",
                        available=True,
                        executed=True,
                        status="completed",
                        version=probe_tool_version("cppcheck"),
                        findings_count=cpp_count,
                        duration_ms=res.duration_ms,
                    )
                )

    elif language == SupportedLanguage.JAVA:
        pmd_bin = tool_paths.get("pmd")
        if not pmd_bin:
            result.tool_details.append(
                ToolExecutionDetail(
                    tool="pmd",
                    available=False,
                    executed=False,
                    status="unavailable",
                    notes="PMD CLI binary not found on host PATH.",
                )
            )
            result.warnings.append(
                "PMD is not installed; Java analysis is limited to heuristic security patterns, duplicate detection, and basic line metrics."
            )
        else:
            res = run_tool_command(
                [
                    pmd_bin,
                    "check",
                    "-f",
                    "json",
                    "-R",
                    "category/java/bestpractices.xml,category/java/errorprone.xml,category/java/security.xml",
                    "-d",
                    str(temp_file),
                ]
            )
            if res.timed_out:
                result.tool_details.append(
                    ToolExecutionDetail(
                        tool="pmd",
                        available=True,
                        executed=True,
                        status="timeout",
                        duration_ms=res.duration_ms,
                        notes=res.error,
                    )
                )
                result.warnings.append("PMD execution timed out.")
            else:
                pmd_count = 0
                try:
                    data = json.loads(res.stdout or "{}")
                    for file_entry in data.get("files", []):
                        for idx, v in enumerate(file_entry.get("violations", []), start=1):
                            rule = str(v.get("rule") or "PMD")
                            desc = redact_secrets(str(v.get("description") or "PMD violation"))
                            line_no = max(1, int(v.get("beginline") or 1))
                            prio = int(v.get("priority") or 3)
                            sev = Severity.HIGH if prio <= 2 else (Severity.MEDIUM if prio == 3 else Severity.LOW)
                            cat = FindingCategory.SECURITY if "security" in str(v.get("ruleset", "")).lower() else FindingCategory.QUALITY
                            result.findings.append(
                                Finding(
                                    id=f"PMD-{rule}-{line_no}-{idx}",
                                    rule_id=f"PMD-{rule}",
                                    title=desc[:120],
                                    severity=sev,
                                    confidence=Confidence.HIGH,
                                    category=cat,
                                    description=desc,
                                    why_it_matters="PMD identified a Java quality, error-prone, or security violation.",
                                    file=filename,
                                    line=line_no,
                                    end_line=v.get("endline"),
                                    column=max(1, int(v.get("begincolumn") or 1)),
                                    code_snippet=extract_snippet(source_code, line_no),
                                    recommendation=f"Refactor according to PMD rule {rule}.",
                                    reference_links=[v["externalInfoUrl"]] if v.get("externalInfoUrl") else [],
                                    analyzer_source="pmd",
                                    is_heuristic=False,
                                )
                            )
                            pmd_count += 1
                except json.JSONDecodeError:
                    result.warnings.append("Failed to parse PMD JSON output.")

                result.tool_details.append(
                    ToolExecutionDetail(
                        tool="pmd",
                        available=True,
                        executed=True,
                        status="completed",
                        version=probe_tool_version("pmd"),
                        findings_count=pmd_count,
                        duration_ms=res.duration_ms,
                    )
                )

    # Report heuristic quality/complexity checks if requested and native tool unavailable
    if AnalysisCheck.QUALITY in checks and result.findings == []:
        # Lightweight heuristic check for long lines (> 120 chars)
        for line_no, line in enumerate(lines, start=1):
            if len(line) > 120:
                result.findings.append(
                    Finding(
                        id=f"HEUR-LEN-{line_no}",
                        rule_id="HEUR-LINE-LENGTH",
                        title=f"Line exceeds 120 characters ({len(line)} chars)",
                        severity=Severity.INFO,
                        confidence=Confidence.HIGH,
                        category=FindingCategory.QUALITY,
                        description=f"Line {line_no} is {len(line)} characters long.",
                        why_it_matters="Overly long lines reduce readability in code reviews and diffs.",
                        file=filename,
                        line=line_no,
                        column=121,
                        code_snippet=extract_snippet(source_code, line_no),
                        recommendation="Wrap long expressions or statements across multiple lines.",
                        analyzer_source="codesentry-heuristic",
                        is_heuristic=True,
                    )
                )
                break  # Keep heuristic noise restrained (report first occurrence as sample)

    result.metrics = metrics
    return result
