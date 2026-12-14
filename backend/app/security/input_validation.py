"""Security validation and secret redaction utilities."""

from pathlib import Path
import re
from typing import Dict, Set, Tuple

from fastapi import HTTPException, status

from app.config import settings
from app.schemas.analysis import SupportedLanguage

LANGUAGE_EXTENSIONS: Dict[SupportedLanguage, Set[str]] = {
    SupportedLanguage.PYTHON: {".py", ".pyw"},
    SupportedLanguage.JAVASCRIPT: {".js", ".jsx", ".mjs", ".cjs"},
    SupportedLanguage.TYPESCRIPT: {".ts", ".tsx", ".mts", ".cts"},
    SupportedLanguage.JAVA: {".java"},
    SupportedLanguage.C: {".c", ".h"},
    SupportedLanguage.CPP: {".cpp", ".cc", ".cxx", ".hpp", ".hh", ".hxx"},
}

SAFE_FILENAME_RE = re.compile(r"^[A-Za-z0-9._-]+$")

# Patterns used solely to redact detected secrets in snippets/logs
SECRET_PATTERNS = [
    # Generic assignment: password = "secret", API_PASSWORD = 'xyz', api_key = 'xyz'
    (
        re.compile(
            r'(?i)(\b[A-Za-z0-9_]*(?:password|passwd|pwd|secret|api_key|apikey|token|access_token|auth_token|private_key|client_secret)\b\s*[:=]\s*["\'])([^"\']{3,})(["\'])'
        ),
        r"\1[REDACTED]\3",
    ),
    # Bearer / JWT-like tokens
    (
        re.compile(r"(?i)(Bearer\s+)[A-Za-z0-9\-._~+/]+=*"),
        r"\1[REDACTED]",
    ),
    # AWS access keys
    (
        re.compile(r"\b(AKIA|ASIA)[0-9A-Z]{16}\b"),
        "[REDACTED_AWS_KEY]",
    ),
    # GitHub / OpenAI / Stripe style prefixed tokens
    (
        re.compile(r"\b(ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}|sk_live_[A-Za-z0-9]{16,})\b"),
        "[REDACTED_TOKEN]",
    ),
    # PEM private keys
    (
        re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----"),
        "-----BEGIN PRIVATE KEY-----\n[REDACTED]\n-----END PRIVATE KEY-----",
    ),
]


def sanitize_filename(raw_filename: str, language: SupportedLanguage) -> str:
    """Validate and sanitize the filename to prevent path traversal and unsupported extensions."""
    cleaned = raw_filename.strip()
    if not cleaned:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Filename cannot be empty.",
        )

    # Reject path separators or traversal attempts
    if "/" in cleaned or "\\" in cleaned or ".." in cleaned or "\x00" in cleaned:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Filename contains invalid path characters.",
        )

    name = Path(cleaned).name
    if not SAFE_FILENAME_RE.match(name) or name.startswith("."):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Filename may only contain letters, numbers, dots, underscores, and hyphens.",
        )

    suffix = Path(name).suffix.lower()
    allowed = LANGUAGE_EXTENSIONS[language]
    if suffix not in allowed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Unsupported file extension '{suffix or '(none)'}' for language '{language.value}'. "
                f"Expected one of: {', '.join(sorted(allowed))}."
            ),
        )

    return name


def validate_source_code(source_code: str) -> Tuple[str, int]:
    """Validate source code content, byte size, line count, and binary absence."""
    if "\x00" in source_code:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Source code contains null bytes or binary content.",
        )

    if not source_code.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Source code cannot be empty or whitespace-only.",
        )

    encoded = source_code.encode("utf-8", errors="strict")
    if len(encoded) > settings.MAX_SOURCE_CODE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=(
                f"Source code exceeds the maximum allowed size of "
                f"{settings.MAX_SOURCE_CODE_BYTES // 1024} KB."
            ),
        )

    lines = source_code.splitlines()
    if len(lines) > settings.MAX_SOURCE_LINES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"Source code exceeds the maximum allowed {settings.MAX_SOURCE_LINES} lines.",
        )

    return source_code, len(lines)


def redact_secrets(text: str) -> str:
    """Redact potential secret literals from snippets, recommendations, and logs."""
    if not text:
        return text
    result = text
    for pattern, replacement in SECRET_PATTERNS:
        result = pattern.sub(replacement, result)
    return result


def extract_snippet(source_code: str, line: int, context_lines: int = 1) -> str:
    """Extract a short redacted code snippet centered on a 1-based line number."""
    lines = source_code.splitlines()
    if not lines or line < 1:
        return ""
    idx = min(line - 1, len(lines) - 1)
    start = max(0, idx - context_lines)
    end = min(len(lines), idx + context_lines + 1)
    excerpt = "\n".join(f"{i + 1}: {lines[i]}" for i in range(start, end))
    return redact_secrets(excerpt[:600])
