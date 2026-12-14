"""Pydantic schemas for code quality and complexity metrics."""

from typing import Dict, List, Optional
from pydantic import BaseModel, Field


class ComplexityFunction(BaseModel):
    name: str
    line: int = Field(..., ge=1)
    end_line: Optional[int] = Field(default=None, ge=1)
    complexity: int = Field(..., ge=1)
    rank: str = Field(..., description="Radon-style complexity rank (A-F)")


class CodeMetrics(BaseModel):
    lines_of_code: int = Field(..., ge=0, description="Total lines in file")
    source_lines: Optional[int] = Field(default=None, ge=0, description="Non-empty, non-comment lines")
    comment_lines: Optional[int] = Field(default=None, ge=0)
    blank_lines: Optional[int] = Field(default=None, ge=0)
    function_count: Optional[int] = Field(default=None, ge=0)
    class_count: Optional[int] = Field(default=None, ge=0)
    average_complexity: Optional[float] = Field(default=None, ge=0.0)
    max_complexity: Optional[int] = Field(default=None, ge=0)
    maintainability_index: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    long_functions: Optional[int] = Field(default=None, ge=0)
    excessive_nesting_count: Optional[int] = Field(default=None, ge=0)
    too_many_parameters_count: Optional[int] = Field(default=None, ge=0)
    unused_imports_count: Optional[int] = Field(default=None, ge=0)
    unused_variables_count: Optional[int] = Field(default=None, ge=0)
    duplicate_blocks_count: int = Field(default=0, ge=0)
    functions: List[ComplexityFunction] = Field(default_factory=list)
    unavailable_metrics: List[str] = Field(default_factory=list)


class ScorePenalty(BaseModel):
    factor: str
    deduction: float
    detail: str


class ScoreBreakdown(BaseModel):
    score: int = Field(..., ge=0, le=100)
    grade: str
    calculation_version: str = "1.0.0"
    explanation: str
    metrics_used: List[str] = Field(default_factory=list)
    unavailable_checks: List[str] = Field(default_factory=list)
    penalties: List[ScorePenalty] = Field(default_factory=list)
    coverage_ratio: float = Field(default=1.0, ge=0.0, le=1.0)
    disclaimer: str = (
        "This deterministic quality score reflects static checks executed by available analyzers. "
        "It is not a formal security audit or guarantee of runtime security."
    )


class SummaryCounts(BaseModel):
    total_findings: int = 0
    critical: int = 0
    high: int = 0
    medium: int = 0
    low: int = 0
    info: int = 0
    by_category: Dict[str, int] = Field(default_factory=dict)
