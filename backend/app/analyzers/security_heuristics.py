"""Heuristic security pattern scanner supplementing native static analysis tools."""

from dataclasses import dataclass
import re
from typing import List, Optional, Pattern, Set, Tuple

from app.schemas.analysis import SupportedLanguage
from app.schemas.findings import Confidence, Finding, FindingCategory, Severity
from app.security.input_validation import extract_snippet, redact_secrets


@dataclass(frozen=True)
class SecurityPatternRule:
    rule_id: str
    title: str
    severity: Severity
    confidence: Confidence
    languages: Set[SupportedLanguage]
    pattern: Pattern[str]
    description: str
    why_it_matters: str
    recommendation: str
    suggested_fix: Optional[str] = None
    reference_links: Tuple[str, ...] = ()


ALL_LANGS = set(SupportedLanguage)

SECURITY_RULES: List[SecurityPatternRule] = [
    SecurityPatternRule(
        rule_id="SEC-SECRET-001",
        title="Potential hardcoded secret or credential",
        severity=Severity.CRITICAL,
        confidence=Confidence.HIGH,
        languages=ALL_LANGS,
        pattern=re.compile(
            r'(?i)\b[A-Za-z0-9_]*(?:password|passwd|pwd|api_key|apikey|secret_key|client_secret|access_token|auth_token|private_key|secret)\b\s*[:=]\s*["\'][^"\']{4,}["\']'
        ),
        description="A literal string appears to be assigned directly to a credential or secret variable.",
        why_it_matters=(
            "Hardcoded credentials in source code can be extracted from repositories, build artifacts, "
            "or error dumps, giving attackers direct unauthorized access."
        ),
        recommendation="Load secrets from environment variables or a dedicated secret manager instead of source literals.",
        suggested_fix='import os\napi_key = os.environ["API_KEY"]',
        reference_links=("https://owasp.org/Top10/A07_2021-Identification_and_Authentication_Failures/",),
    ),
    SecurityPatternRule(
        rule_id="SEC-SECRET-002",
        title="Embedded token or private key marker",
        severity=Severity.CRITICAL,
        confidence=Confidence.HIGH,
        languages=ALL_LANGS,
        pattern=re.compile(
            r"(?:AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|sk_live_[A-Za-z0-9]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)"
        ),
        description="A recognized API key prefix or PEM private key header was detected in source code.",
        why_it_matters="Committed keys or tokens can be abused immediately if the codebase is exposed.",
        recommendation="Revoke and rotate the exposed credential immediately, and inject credentials at runtime.",
        suggested_fix=None,
        reference_links=("https://cwe.mitre.org/data/definitions/798.html",),
    ),
    SecurityPatternRule(
        rule_id="SEC-SQLI-001",
        title="Potential SQL injection via dynamic query construction",
        severity=Severity.CRITICAL,
        confidence=Confidence.MEDIUM,
        languages=ALL_LANGS,
        pattern=re.compile(
            r'(?is)(?:execute|query|raw|prepareStatement|executeQuery)\s*\(\s*(?:f?["\'].*?\b(?:SELECT|INSERT|UPDATE|DELETE)\b.*?(?:\{[^}]+\}|%s|\+|`)|[^)]*\+\s*[A-Za-z_][A-Za-z0-9_]*)'
        ),
        description="A SQL statement appears to be constructed using string concatenation or interpolation.",
        why_it_matters=(
            "Interpolating untrusted input into SQL strings allows attackers to alter query structure, "
            "read sensitive tables, or modify data."
        ),
        recommendation="Use parameterized queries or prepared statements with bound parameters.",
        suggested_fix='cursor.execute("SELECT * FROM users WHERE id = %s", (user_id,))',
        reference_links=("https://owasp.org/Top10/A03_2021-Injection/",),
    ),
    SecurityPatternRule(
        rule_id="SEC-INJ-001",
        title="Dynamic code execution (eval/exec)",
        severity=Severity.HIGH,
        confidence=Confidence.HIGH,
        languages={SupportedLanguage.PYTHON, SupportedLanguage.JAVASCRIPT, SupportedLanguage.TYPESCRIPT},
        pattern=re.compile(r"\b(?:eval|exec|Function)\s*\("),
        description="Dynamic code evaluation executes strings as code at runtime.",
        why_it_matters="If any part of the evaluated string is user-controlled, attackers achieve arbitrary code execution.",
        recommendation="Replace eval/exec with safe parsing (e.g., json.loads, ast.literal_eval, or explicit dispatch maps).",
        suggested_fix="import ast\nvalue = ast.literal_eval(raw_input)",
        reference_links=("https://cwe.mitre.org/data/definitions/95.html",),
    ),
    SecurityPatternRule(
        rule_id="SEC-CMD-001",
        title="Potential OS command injection via shell execution",
        severity=Severity.CRITICAL,
        confidence=Confidence.HIGH,
        languages=ALL_LANGS,
        pattern=re.compile(
            r"(?:\bos\.system\s*\(|subprocess\.\w+\s*\([^)]*shell\s*=\s*True|Runtime\.getRuntime\(\)\.exec\s*\(|child_process\.(?:exec|execSync)\s*\(|\bsystem\s*\()"
        ),
        description="A system command API or shell=True invocation was detected.",
        why_it_matters=(
            "Invoking a shell with concatenated or unsanitized arguments lets attackers chain arbitrary OS commands."
        ),
        recommendation="Pass command arguments as an explicit list/array without a shell wrapper and validate inputs.",
        suggested_fix='subprocess.run(["ls", "-la", target_dir], shell=False, check=True)',
        reference_links=("https://cwe.mitre.org/data/definitions/78.html",),
    ),
    SecurityPatternRule(
        rule_id="SEC-XSS-001",
        title="Unsafe HTML/DOM injection sink",
        severity=Severity.HIGH,
        confidence=Confidence.HIGH,
        languages={SupportedLanguage.JAVASCRIPT, SupportedLanguage.TYPESCRIPT},
        pattern=re.compile(r"(?:\.innerHTML\s*=|\.outerHTML\s*=|document\.write\s*\(|dangerouslySetInnerHTML)"),
        description="Raw HTML assignment or injection sink detected.",
        why_it_matters="Writing unescaped user data into HTML sinks exposes users to Cross-Site Scripting (XSS).",
        recommendation="Use textContent/innerText or sanitize HTML with a trusted sanitizer such as DOMPurify.",
        suggested_fix="element.textContent = userInput;",
        reference_links=("https://owasp.org/www-community/attacks/xss/",),
    ),
    SecurityPatternRule(
        rule_id="SEC-CRYPTO-001",
        title="Weak cryptographic hash algorithm (MD5/SHA-1)",
        severity=Severity.MEDIUM,
        confidence=Confidence.HIGH,
        languages=ALL_LANGS,
        pattern=re.compile(r"(?i)(?:hashlib\.(?:md5|sha1)\b|createHash\(\s*['\"](?:md5|sha1)['\"]\)|MessageDigest\.getInstance\(\s*['\"](?:MD5|SHA-1)['\"]\))"),
        description="MD5 or SHA-1 cryptographic hashing was detected.",
        why_it_matters="MD5 and SHA-1 suffer from collision weaknesses and should not be used for integrity or passwords.",
        recommendation="Use SHA-256/SHA-3 for general hashing or Argon2/bcrypt/scrypt for password hashing.",
        suggested_fix="import hashlib\ndigest = hashlib.sha256(data).hexdigest()",
        reference_links=("https://cwe.mitre.org/data/definitions/327.html",),
    ),
    SecurityPatternRule(
        rule_id="SEC-CRYPTO-002",
        title="Insecure pseudo-random generator in potential security context",
        severity=Severity.LOW,
        confidence=Confidence.LOW,
        languages={SupportedLanguage.PYTHON, SupportedLanguage.JAVASCRIPT, SupportedLanguage.TYPESCRIPT, SupportedLanguage.JAVA},
        pattern=re.compile(r"(?:\bMath\.random\s*\(|\brandom\.(?:random|randint|choice)\s*\(|new\s+Random\s*\()"),
        description="A non-cryptographic pseudo-random generator is used.",
        why_it_matters="Predictable PRNG outputs are unsafe for tokens, session IDs, nonces, or passwords.",
        recommendation="Use secrets (Python), crypto.getRandomValues/randomBytes (JS/TS), or SecureRandom (Java) for security values.",
        suggested_fix="import secrets\ntoken = secrets.token_urlsafe(32)",
        reference_links=("https://cwe.mitre.org/data/definitions/338.html",),
    ),
    SecurityPatternRule(
        rule_id="SEC-DESER-001",
        title="Unsafe deserialization pattern",
        severity=Severity.HIGH,
        confidence=Confidence.HIGH,
        languages={SupportedLanguage.PYTHON, SupportedLanguage.JAVA},
        pattern=re.compile(r"(?:\bpickle\.loads?\s*\(|\byaml\.load\s*\([^)]*\)|ObjectInputStream\b)"),
        description="Potentially unsafe object deserialization call detected.",
        why_it_matters="Deserializing untrusted payloads can execute arbitrary code or trigger denial-of-service.",
        recommendation="Use JSON or yaml.safe_load(), and never deserialize untrusted binary streams.",
        suggested_fix="import yaml\ndata = yaml.safe_load(raw_yaml)",
        reference_links=("https://cwe.mitre.org/data/definitions/502.html",),
    ),
    SecurityPatternRule(
        rule_id="SEC-MEM-001",
        title="Unsafe C/C++ buffer function (strcpy/gets/sprintf)",
        severity=Severity.HIGH,
        confidence=Confidence.HIGH,
        languages={SupportedLanguage.C, SupportedLanguage.CPP},
        pattern=re.compile(r"\b(?:gets|strcpy|strcat|sprintf|vsprintf)\s*\("),
        description="Unbounded C string function detected without buffer length enforcement.",
        why_it_matters="Unbounded writes frequently cause stack or heap buffer overflows and memory corruption.",
        recommendation="Use bounded alternatives such as fgets, snprintf, or std::string in C++.",
        suggested_fix="snprintf(dest, sizeof(dest), \"%s\", src);",
        reference_links=("https://cwe.mitre.org/data/definitions/120.html",),
    ),
    SecurityPatternRule(
        rule_id="SEC-PATH-001",
        title="Potential path traversal in file access",
        severity=Severity.MEDIUM,
        confidence=Confidence.LOW,
        languages={SupportedLanguage.PYTHON, SupportedLanguage.JAVASCRIPT, SupportedLanguage.TYPESCRIPT, SupportedLanguage.JAVA},
        pattern=re.compile(r"(?:open|readFile|readFileSync|Files\.readString)\s*\(\s*(?:f?['\"][^'\"]*\{|req\.|request\.|user_|input_)"),
        description="File path argument appears constructed directly from request or user-named variables.",
        why_it_matters="Unvalidated paths containing '../' can read or overwrite sensitive files outside the intended directory.",
        recommendation="Resolve the canonical path and verify it stays within an allowed base directory.",
        suggested_fix="safe_path = (BASE_DIR / filename).resolve()\nassert safe_path.is_relative_to(BASE_DIR)",
        reference_links=("https://cwe.mitre.org/data/definitions/22.html",),
    ),
]


def scan_security_heuristics(
    source_code: str,
    filename: str,
    language: SupportedLanguage,
    existing_findings: List[Finding],
) -> List[Finding]:
    """
    Run heuristic pattern checks and return non-duplicate findings.
    All findings returned here are explicitly flagged with is_heuristic=True.
    """
    existing_security_lines = {
        f.line for f in existing_findings if f.category == FindingCategory.SECURITY
    }
    findings: List[Finding] = []
    lines = source_code.splitlines()

    for line_no, line_text in enumerate(lines, start=1):
        stripped = line_text.strip()
        if not stripped or stripped.startswith("#") or stripped.startswith("//"):
            continue
        for rule in SECURITY_RULES:
            if language not in rule.languages:
                continue
            if rule.rule_id == "SEC-DESER-001" and "SafeLoader" in line_text:
                continue
            match = rule.pattern.search(line_text)
            if not match:
                continue
            # Avoid duplicating a native Bandit/ESLint security finding on the same line
            # unless this is a secret detection that native tools may have missed
            if line_no in existing_security_lines and not rule.rule_id.startswith("SEC-SECRET"):
                continue

            idx = len(findings) + 1
            findings.append(
                Finding(
                    id=f"{rule.rule_id}-{line_no}-{idx}",
                    rule_id=rule.rule_id,
                    title=rule.title,
                    severity=rule.severity,
                    confidence=rule.confidence,
                    category=FindingCategory.SECURITY,
                    description=redact_secrets(rule.description),
                    why_it_matters=rule.why_it_matters,
                    file=filename,
                    line=line_no,
                    column=match.start() + 1,
                    code_snippet=extract_snippet(source_code, line_no),
                    recommendation=rule.recommendation,
                    suggested_fix=rule.suggested_fix,
                    reference_links=list(rule.reference_links),
                    analyzer_source="codesentry-security-heuristics",
                    is_heuristic=True,
                )
            )
    return findings
