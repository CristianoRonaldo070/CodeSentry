"""Normalized-line duplicate code detector."""

import re
from typing import Dict, List, Tuple

from app.schemas.analysis import SupportedLanguage
from app.schemas.findings import Confidence, DuplicateBlock, Finding, FindingCategory, Severity
from app.security.input_validation import redact_secrets

MIN_BLOCK_LINES = 4
MIN_BLOCK_TOKENS = 18

TRIVIAL_LINES = {"{", "}", "};", ");", "else:", "else {", "try:", "try {", "finally:", "break", "continue", "pass", "return"}
WHITESPACE_RE = re.compile(r"\s+")
TOKEN_RE = re.compile(r"[A-Za-z_][A-Za-z0-9_]*|\d+|[^\sA-Za-z0-9_]")


def _strip_inline_comment(line: str, language: SupportedLanguage) -> str:
    if language == SupportedLanguage.PYTHON:
        # Remove trailing # comment when not obviously inside quotes (best-effort)
        if line.lstrip().startswith("#"):
            return ""
        return line
    stripped = line.lstrip()
    if stripped.startswith("//") or stripped.startswith("/*") or stripped.startswith("*"):
        return ""
    return line


def _normalize_lines(source_code: str, language: SupportedLanguage) -> List[Tuple[int, str, int]]:
    """Return list of (1-based line_no, normalized_line, token_count) for meaningful lines."""
    normalized: List[Tuple[int, str, int]] = []
    for idx, raw_line in enumerate(source_code.splitlines(), start=1):
        cleaned = _strip_inline_comment(raw_line, language).strip()
        if not cleaned or cleaned in TRIVIAL_LINES:
            continue
        compact = WHITESPACE_RE.sub(" ", cleaned)
        tokens = TOKEN_RE.findall(compact)
        if not tokens:
            continue
        normalized.append((idx, compact, len(tokens)))
    return normalized


def detect_duplicates(
    source_code: str,
    filename: str,
    language: SupportedLanguage,
    min_lines: int = MIN_BLOCK_LINES,
    min_tokens: int = MIN_BLOCK_TOKENS,
) -> Tuple[List[DuplicateBlock], List[Finding]]:
    """
    Detect non-overlapping repeated blocks of normalized code lines.
    Avoids tiny false-positive matches using both minimum line count and minimum token count.
    """
    norm = _normalize_lines(source_code, language)
    n = len(norm)
    if n < min_lines * 2:
        return [], []

    raw_lines = source_code.splitlines()
    window_index: Dict[Tuple[str, ...], List[int]] = {}
    for i in range(0, n - min_lines + 1):
        key = tuple(norm[k][1] for k in range(i, i + min_lines))
        window_index.setdefault(key, []).append(i)

    used_ranges: List[Tuple[int, int, int, int]] = []
    duplicates: List[DuplicateBlock] = []
    findings: List[Finding] = []

    def overlaps_existing(a1: int, a2: int, b1: int, b2: int) -> bool:
        for ua1, ua2, ub1, ub2 in used_ranges:
            if not (a2 < ua1 or a1 > ua2) and not (b2 < ub1 or b1 > ub2):
                return True
        return False

    for key, positions in window_index.items():
        if len(positions) < 2:
            continue
        first = positions[0]
        for second in positions[1:]:
            if second < first + min_lines:
                continue

            # Extend match greedily as far as normalized lines match without crossing first->second
            length = min_lines
            while (
                first + length < second
                and second + length < n
                and norm[first + length][1] == norm[second + length][1]
            ):
                length += 1

            token_count = sum(norm[k][2] for k in range(first, first + length))
            if token_count < min_tokens:
                continue

            start_line_a = norm[first][0]
            end_line_a = norm[first + length - 1][0]
            start_line_b = norm[second][0]
            end_line_b = norm[second + length - 1][0]

            if overlaps_existing(start_line_a, end_line_a, start_line_b, end_line_b):
                continue

            used_ranges.append((start_line_a, end_line_a, start_line_b, end_line_b))
            block_idx = len(duplicates) + 1
            snippet_lines = raw_lines[start_line_a - 1 : end_line_a]
            snippet = redact_secrets("\n".join(snippet_lines)[:600])

            dup = DuplicateBlock(
                id=f"dup-{block_idx}",
                file=filename,
                start_line_a=start_line_a,
                end_line_a=end_line_a,
                start_line_b=start_line_b,
                end_line_b=end_line_b,
                line_count=end_line_a - start_line_a + 1,
                token_count=token_count,
                snippet=snippet,
                detection_method="normalized-line-window",
            )
            duplicates.append(dup)

            findings.append(
                Finding(
                    id=f"DUP-{block_idx:03d}",
                    rule_id="DUP-001",
                    title=f"Duplicate code block ({length} meaningful lines repeated)",
                    severity=Severity.LOW if length < 8 else Severity.MEDIUM,
                    confidence=Confidence.HIGH,
                    category=FindingCategory.DUPLICATION,
                    description=(
                        f"Lines {start_line_a}-{end_line_a} closely match lines "
                        f"{start_line_b}-{end_line_b} ({token_count} tokens, ignoring whitespace/comments)."
                    ),
                    why_it_matters=(
                        "Duplicated logic increases maintenance effort and creates a risk of fixing a bug "
                        "in one copy while leaving the other copy vulnerable."
                    ),
                    file=filename,
                    line=start_line_a,
                    end_line=end_line_a,
                    column=1,
                    code_snippet=snippet,
                    recommendation=(
                        "Extract the repeated sequence into a shared helper function or reusable module "
                        "parameterized by the differing inputs."
                    ),
                    suggested_fix=None,
                    reference_links=[],
                    analyzer_source="codesentry-duplication",
                    is_heuristic=False,
                )
            )

    return duplicates, findings
