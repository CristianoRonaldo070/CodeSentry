"""Pydantic schemas for CodeSentry findings."""

from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, Field


class Severity(str, Enum):
    CRITICAL = "Critical"
    HIGH = "High"
    MEDIUM = "Medium"
    LOW = "Low"
    INFO = "Info"


class Confidence(str, Enum):
    HIGH = "High"
    MEDIUM = "Medium"
    LOW = "Low"


class FindingCategory(str, Enum):
    SECURITY = "security"
    QUALITY = "quality"
    COMPLEXITY = "complexity"
    DUPLICATION = "duplication"
    SYNTAX = "syntax"


class Finding(BaseModel):
    id: str = Field(..., description="Deterministic finding identifier within the analysis")
    rule_id: str = Field(..., description="Rule identifier from analyzer or heuristic engine")
    title: str = Field(..., description="Short human-readable finding title")
    severity: Severity
    confidence: Confidence
    category: FindingCategory
    description: str = Field(..., description="Detailed explanation of the issue")
    why_it_matters: str = Field(..., description="Impact and risk explanation")
    file: str = Field(..., description="Sanitized filename analyzed")
    line: int = Field(..., ge=1)
    end_line: Optional[int] = Field(default=None, ge=1)
    column: int = Field(default=1, ge=1)
    end_column: Optional[int] = Field(default=None, ge=1)
    code_snippet: str = Field(default="", description="Redacted source snippet around the finding")
    recommendation: str = Field(..., description="Actionable remediation guidance")
    suggested_fix: Optional[str] = Field(
        default=None,
        description="Optional recommended code replacement snippet (never auto-applied)",
    )
    reference_links: List[str] = Field(default_factory=list)
    analyzer_source: str = Field(..., description="Tool or analyzer that produced this finding")
    is_heuristic: bool = Field(
        default=False,
        description="True when produced by CodeSentry pattern heuristics rather than an external AST/linter tool",
    )


class DuplicateBlock(BaseModel):
    id: str
    file: str
    start_line_a: int = Field(..., ge=1)
    end_line_a: int = Field(..., ge=1)
    start_line_b: int = Field(..., ge=1)
    end_line_b: int = Field(..., ge=1)
    line_count: int = Field(..., ge=1)
    token_count: int = Field(..., ge=1)
    snippet: str
    detection_method: str = "normalized-line-window"
