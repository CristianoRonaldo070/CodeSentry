"""Core analysis orchestration, capability reporting, and ephemeral in-memory cache."""

from collections import OrderedDict
from datetime import datetime, timezone
from threading import Lock
from typing import Dict, List, Optional
import uuid

from app.analyzers.compiled_lang_analyzer import analyze_compiled_language
from app.analyzers.duplication_analyzer import detect_duplicates
from app.analyzers.js_ts_analyzer import analyze_js_ts
from app.analyzers.python_analyzer import analyze_python
from app.analyzers.runner import get_tool_paths, probe_tool_version
from app.analyzers.security_heuristics import SECURITY_RULES, scan_security_heuristics
from app.config import settings
from app.schemas.analysis import (
    AnalysisCheck,
    AnalyzeRequest,
    AnalyzeResponse,
    AnalyzersResponse,
    AnalyzerToolStatus,
    LanguageSupportInfo,
    RuleDefinition,
    RulesResponse,
    SupportedLanguage,
    ToolExecutionDetail,
)
from app.schemas.findings import Finding, Severity
from app.schemas.metrics import SummaryCounts
from app.security.input_validation import LANGUAGE_EXTENSIONS, sanitize_filename, validate_source_code
from app.services.scoring_service import calculate_quality_score
from app.utils.temporary_files import isolated_temp_file

SEVERITY_ORDER = {
    Severity.CRITICAL: 0,
    Severity.HIGH: 1,
    Severity.MEDIUM: 2,
    Severity.LOW: 3,
    Severity.INFO: 4,
}


class EphemeralAnalysisCache:
    """Bounded in-memory cache for recent analysis responses (not a persistent database)."""

    def __init__(self, max_items: int = 25) -> None:
        self._max_items = max_items
        self._store: OrderedDict[str, AnalyzeResponse] = OrderedDict()
        self._lock = Lock()

    def put(self, response: AnalyzeResponse) -> None:
        with self._lock:
            self._store[response.analysis_id] = response
            self._store.move_to_end(response.analysis_id)
            while len(self._store) > self._max_items:
                self._store.popitem(last=False)

    def get(self, analysis_id: str) -> Optional[AnalyzeResponse]:
        with self._lock:
            item = self._store.get(analysis_id)
            if item is not None:
                self._store.move_to_end(analysis_id)
            return item


analysis_cache = EphemeralAnalysisCache(max_items=settings.MAX_EPHEMERAL_CACHE_ITEMS)


def _summarize_findings(findings: List[Finding]) -> SummaryCounts:
    summary = SummaryCounts(total_findings=len(findings))
    by_cat: Dict[str, int] = {}
    for f in findings:
        if f.severity == Severity.CRITICAL:
            summary.critical += 1
        elif f.severity == Severity.HIGH:
            summary.high += 1
        elif f.severity == Severity.MEDIUM:
            summary.medium += 1
        elif f.severity == Severity.LOW:
            summary.low += 1
        else:
            summary.info += 1

        cat_key = f.category.value
        by_cat[cat_key] = by_cat.get(cat_key, 0) + 1
    summary.by_category = by_cat
    return summary


def run_analysis(request: AnalyzeRequest) -> AnalyzeResponse:
    """Validate input, run static analyzers in isolation, score results, and clean temp files."""
    clean_filename = sanitize_filename(request.filename, request.language)
    source_code, _ = validate_source_code(request.source_code)
    checks = set(request.checks) or set(AnalysisCheck)

    with isolated_temp_file(clean_filename, source_code) as temp_file:
        if request.language == SupportedLanguage.PYTHON:
            lang_result = analyze_python(temp_file, clean_filename, source_code, checks)
        elif request.language in {SupportedLanguage.JAVASCRIPT, SupportedLanguage.TYPESCRIPT}:
            lang_result = analyze_js_ts(temp_file, clean_filename, source_code, request.language, checks)
        else:
            lang_result = analyze_compiled_language(
                temp_file, clean_filename, source_code, request.language, checks
            )

    findings = list(lang_result.findings)
    tool_details = list(lang_result.tool_details)
    warnings = list(lang_result.warnings)
    metrics = lang_result.metrics
    assert metrics is not None

    # Supplemental heuristic security scan
    if AnalysisCheck.SECURITY in checks:
        heuristic_findings = scan_security_heuristics(
            source_code=source_code,
            filename=clean_filename,
            language=request.language,
            existing_findings=findings,
        )
        findings.extend(heuristic_findings)
        tool_details.append(
            ToolExecutionDetail(
                tool="codesentry-security-heuristics",
                available=True,
                executed=True,
                status="completed",
                version="1.0.0",
                findings_count=len(heuristic_findings),
                notes="Supplemental pattern-based heuristic rules (tagged as heuristic).",
            )
        )

    # Duplicate code detection
    duplicates = []
    if AnalysisCheck.DUPLICATION in checks:
        duplicates, dup_findings = detect_duplicates(source_code, clean_filename, request.language)
        findings.extend(dup_findings)
        metrics.duplicate_blocks_count = len(duplicates)
        tool_details.append(
            ToolExecutionDetail(
                tool="codesentry-duplication",
                available=True,
                executed=True,
                status="completed",
                version="1.0.0",
                findings_count=len(dup_findings),
            )
        )

    findings.sort(key=lambda f: (SEVERITY_ORDER[f.severity], f.line, f.rule_id))
    summary = _summarize_findings(findings)
    score_breakdown = calculate_quality_score(findings, metrics, tool_details)

    has_unavailable = any(not t.available or t.status in {"timeout", "error"} for t in tool_details)
    status_str = "partial" if has_unavailable else "completed"

    response = AnalyzeResponse(
        analysis_id=str(uuid.uuid4()),
        status=status_str,
        filename=clean_filename,
        language=request.language,
        timestamp=datetime.now(timezone.utc).isoformat(),
        summary=summary,
        quality_score=score_breakdown,
        metrics=metrics,
        findings=findings,
        duplicates=duplicates,
        analyzer_details=tool_details,
        warnings=warnings,
    )
    analysis_cache.put(response)
    return response


def get_available_tools_map() -> Dict[str, bool]:
    paths = get_tool_paths()
    return {
        "ruff": bool(paths.get("ruff")),
        "bandit": bool(paths.get("bandit")),
        "radon": bool(paths.get("radon")),
        "eslint": bool(paths.get("eslint")),
        "semgrep": bool(paths.get("semgrep")),
        "cppcheck": bool(paths.get("cppcheck")),
        "pmd": bool(paths.get("pmd")),
        "python_ast": True,
        "security_heuristics": True,
        "duplication_detector": True,
    }


def build_analyzers_response() -> AnalyzersResponse:
    avail = get_available_tools_map()
    tools = [
        AnalyzerToolStatus(
            name="python-ast",
            available=True,
            version="stdlib",
            languages=[SupportedLanguage.PYTHON],
            checks=[AnalysisCheck.QUALITY, AnalysisCheck.COMPLEXITY],
            mode="ast",
            notes="Structural AST metrics, parameter counts, function length, and nesting depth.",
        ),
        AnalyzerToolStatus(
            name="ruff",
            available=avail["ruff"],
            version=probe_tool_version("ruff") if avail["ruff"] else None,
            languages=[SupportedLanguage.PYTHON],
            checks=[AnalysisCheck.QUALITY, AnalysisCheck.COMPLEXITY],
            mode="native-tool",
            notes="Fast Python linter for unused imports, unused variables, bugbear patterns, and style.",
        ),
        AnalyzerToolStatus(
            name="bandit",
            available=avail["bandit"],
            version=probe_tool_version("bandit") if avail["bandit"] else None,
            languages=[SupportedLanguage.PYTHON],
            checks=[AnalysisCheck.SECURITY],
            mode="native-tool",
            notes="Python AST security analyzer for common vulnerabilities.",
        ),
        AnalyzerToolStatus(
            name="radon",
            available=avail["radon"],
            version=probe_tool_version("radon") if avail["radon"] else None,
            languages=[SupportedLanguage.PYTHON],
            checks=[AnalysisCheck.COMPLEXITY, AnalysisCheck.QUALITY],
            mode="native-tool",
            notes="McCabe cyclomatic complexity, Maintainability Index, and SLOC metrics.",
        ),
        AnalyzerToolStatus(
            name="eslint",
            available=avail["eslint"],
            version=probe_tool_version("eslint") if avail["eslint"] else None,
            languages=[SupportedLanguage.JAVASCRIPT, SupportedLanguage.TYPESCRIPT],
            checks=[AnalysisCheck.QUALITY, AnalysisCheck.SECURITY, AnalysisCheck.COMPLEXITY],
            mode="native-tool",
            notes="Isolated ESLint 9 with @typescript-eslint and eslint-plugin-security.",
        ),
        AnalyzerToolStatus(
            name="cppcheck",
            available=avail["cppcheck"],
            version=probe_tool_version("cppcheck") if avail["cppcheck"] else None,
            languages=[SupportedLanguage.C, SupportedLanguage.CPP],
            checks=[AnalysisCheck.QUALITY, AnalysisCheck.SECURITY],
            mode="native-tool",
            notes="Static analyzer for C/C++ defects and undefined behavior.",
        ),
        AnalyzerToolStatus(
            name="pmd",
            available=avail["pmd"],
            version=probe_tool_version("pmd") if avail["pmd"] else None,
            languages=[SupportedLanguage.JAVA],
            checks=[AnalysisCheck.QUALITY, AnalysisCheck.SECURITY],
            mode="native-tool",
            notes="Java static rule analyzer for best practices, error-prone code, and security.",
        ),
        AnalyzerToolStatus(
            name="codesentry-security-heuristics",
            available=True,
            version="1.0.0",
            languages=list(SupportedLanguage),
            checks=[AnalysisCheck.SECURITY],
            mode="heuristic",
            notes="Curated regex/pattern heuristics for secrets, injection sinks, and unsafe calls.",
        ),
        AnalyzerToolStatus(
            name="codesentry-duplication",
            available=True,
            version="1.0.0",
            languages=list(SupportedLanguage),
            checks=[AnalysisCheck.DUPLICATION],
            mode="ast",
            notes="Normalized-line sliding-window duplicate block detector.",
        ),
    ]

    missing = [name for name in ("ruff", "bandit", "radon", "eslint", "cppcheck", "pmd", "semgrep") if not avail.get(name)]

    def lang_info(lang: SupportedLanguage, expected_native: List[str], limitations: List[str]) -> LanguageSupportInfo:
        present = [t for t in expected_native if avail.get(t)]
        missing_t = [t for t in expected_native if not avail.get(t)]
        if not missing_t and expected_native:
            cov = "full"
        elif present:
            cov = "standard"
        else:
            cov = "partial"
        return LanguageSupportInfo(
            language=lang,
            extensions=sorted(LANGUAGE_EXTENSIONS[lang]),
            coverage_level=cov,
            available_tools=present + ["codesentry-security-heuristics", "codesentry-duplication"],
            missing_tools=missing_t,
            supported_checks=list(AnalysisCheck),
            limitations=limitations,
        )

    languages = [
        lang_info(
            SupportedLanguage.PYTHON,
            ["ruff", "bandit", "radon"],
            [],
        ),
        lang_info(
            SupportedLanguage.JAVASCRIPT,
            ["eslint"],
            ["Maintainability index and per-function average complexity are not computed for JS; threshold breaches are flagged by ESLint."],
        ),
        lang_info(
            SupportedLanguage.TYPESCRIPT,
            ["eslint"],
            ["Type-checking across multi-file projects is out of scope for single-file analysis; ESLint parser checks syntax, lint, and security rules."],
        ),
        lang_info(
            SupportedLanguage.JAVA,
            ["pmd"],
            ["PMD not installed on host; Java relies on heuristic security, duplication, and structural line checks."]
            if not avail["pmd"]
            else ["Cyclomatic complexity and maintainability index require additional Java plugins."],
        ),
        lang_info(
            SupportedLanguage.C,
            ["cppcheck"],
            ["cppcheck not installed on host; C relies on heuristic security, duplication, and structural line checks."]
            if not avail["cppcheck"]
            else ["Maintainability index is unavailable for C."],
        ),
        lang_info(
            SupportedLanguage.CPP,
            ["cppcheck"],
            ["cppcheck not installed on host; C++ relies on heuristic security, duplication, and structural line checks."]
            if not avail["cppcheck"]
            else ["Maintainability index is unavailable for C++."],
        ),
    ]

    return AnalyzersResponse(
        supported_languages=languages,
        tools=tools,
        missing_dependencies=missing,
    )


def get_rules_catalog() -> RulesResponse:
    """Return curated catalog of documented rules across analyzers."""
    rules: List[RuleDefinition] = [
        RuleDefinition(
            rule_id=r.rule_id,
            title=r.title,
            description=r.description,
            severity=r.severity,
            category="security",
            supported_languages=sorted(r.languages, key=lambda x: x.value),
            analyzer_source="codesentry-security-heuristics",
            is_heuristic=True,
        )
        for r in SECURITY_RULES
    ]

    native_catalog = [
        ("RUFF-F401", "Unused import", "Module imported but never referenced.", Severity.MEDIUM, "quality", [SupportedLanguage.PYTHON], "ruff"),
        ("RUFF-F841", "Unused local variable", "Local variable assigned but never read.", Severity.MEDIUM, "quality", [SupportedLanguage.PYTHON], "ruff"),
        ("RUFF-B", "Bugbear risky Python pattern", "Common Python anti-pattern or likely bug.", Severity.MEDIUM, "quality", [SupportedLanguage.PYTHON], "ruff"),
        ("BANDIT-B105", "Hardcoded password string", "Literal password assignment detected.", Severity.CRITICAL, "security", [SupportedLanguage.PYTHON], "bandit"),
        ("BANDIT-B602", "Subprocess call with shell=True", "Shell execution with untrusted arguments risks command injection.", Severity.CRITICAL, "security", [SupportedLanguage.PYTHON], "bandit"),
        ("BANDIT-B301", "Unsafe pickle deserialization", "Unpickling untrusted data allows arbitrary code execution.", Severity.CRITICAL, "security", [SupportedLanguage.PYTHON], "bandit"),
        ("BANDIT-B324", "Weak hash algorithm", "MD5 or SHA-1 used in security context.", Severity.MEDIUM, "security", [SupportedLanguage.PYTHON], "bandit"),
        ("RADON-CC-HIGH", "High cyclomatic complexity", "Function exceeds McCabe complexity threshold of 10.", Severity.MEDIUM, "complexity", [SupportedLanguage.PYTHON], "radon"),
        ("PY-AST-LONG-FUNC", "Long function", "Function exceeds 50 lines.", Severity.LOW, "quality", [SupportedLanguage.PYTHON], "python-ast"),
        ("PY-AST-DEEP-NESTING", "Excessive nesting depth", "Control-flow nesting exceeds 4 levels.", Severity.MEDIUM, "complexity", [SupportedLanguage.PYTHON], "python-ast"),
        ("ESLINT-no-eval", "Unsafe eval() call", "Dynamic string evaluation risks arbitrary code execution.", Severity.HIGH, "security", [SupportedLanguage.JAVASCRIPT, SupportedLanguage.TYPESCRIPT], "eslint"),
        ("ESLINT-security/detect-child-process", "Child process execution", "Potential command injection in child_process call.", Severity.HIGH, "security", [SupportedLanguage.JAVASCRIPT, SupportedLanguage.TYPESCRIPT], "eslint"),
        ("ESLINT-complexity", "High function complexity", "Function exceeds cyclomatic complexity threshold of 10.", Severity.MEDIUM, "complexity", [SupportedLanguage.JAVASCRIPT, SupportedLanguage.TYPESCRIPT], "eslint"),
        ("DUP-001", "Duplicate code block", "Repeated sequence of 4+ meaningful lines and 18+ tokens.", Severity.LOW, "duplication", list(SupportedLanguage), "codesentry-duplication"),
    ]

    for rule_id, title, desc, sev, cat, langs, src in native_catalog:
        rules.append(
            RuleDefinition(
                rule_id=rule_id,
                title=title,
                description=desc,
                severity=sev,
                category=cat,
                supported_languages=langs,
                analyzer_source=src,
                is_heuristic=False,
            )
        )

    return RulesResponse(total=len(rules), rules=rules)
