"""Base structures and shared helpers for language analyzers."""

from dataclasses import dataclass, field
from typing import List, Optional

from app.schemas.analysis import ToolExecutionDetail
from app.schemas.findings import DuplicateBlock, Finding
from app.schemas.metrics import CodeMetrics


@dataclass
class LanguageAnalysisResult:
    findings: List[Finding] = field(default_factory=list)
    metrics: Optional[CodeMetrics] = None
    duplicates: List[DuplicateBlock] = field(default_factory=list)
    tool_details: List[ToolExecutionDetail] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)


def compute_basic_line_metrics(source_code: str, comment_prefix: str = "#") -> tuple[int, int, int, int]:
    """
    Compute (total_lines, source_lines, comment_lines, blank_lines) deterministically.
    Supports single-line comments and basic /* */ block comments for C-family/JS/TS/Java.
    """
    lines = source_code.splitlines()
    total = len(lines)
    blank = 0
    comments = 0
    in_block = False

    for line in lines:
        stripped = line.strip()
        if not stripped:
            blank += 1
            continue

        if comment_prefix == "//":
            if in_block:
                comments += 1
                if "*/" in stripped:
                    in_block = False
                continue
            if stripped.startswith("/*"):
                comments += 1
                if "*/" not in stripped[2:]:
                    in_block = True
                continue
            if stripped.startswith("//"):
                comments += 1
                continue
        else:
            if stripped.startswith(comment_prefix):
                comments += 1
                continue

    source = max(0, total - blank - comments)
    return total, source, comments, blank
