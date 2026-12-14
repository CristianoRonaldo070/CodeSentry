"""Pydantic schemas for analysis requests, responses, rules, and AI explanations."""

from enum import Enum
from typing import Dict, List, Optional
from pydantic import BaseModel, Field

from app.schemas.findings import DuplicateBlock, Finding, Severity
from app.schemas.metrics import CodeMetrics, ScoreBreakdown, SummaryCounts


class SupportedLanguage(str, Enum):
    PYTHON = "python"
    JAVASCRIPT = "javascript"
    TYPESCRIPT = "typescript"
    JAVA = "java"
    C = "c"
    CPP = "cpp"


class AnalysisCheck(str, Enum):
    QUALITY = "quality"
    SECURITY = "security"
    COMPLEXITY = "complexity"
    DUPLICATION = "duplication"


class AnalyzeRequest(BaseModel):
    filename: str = Field(..., min_length=1, max_length=128)
    language: SupportedLanguage
    source_code: str = Field(..., min_length=1)
    checks: List[AnalysisCheck] = Field(
        default_factory=lambda: [
            AnalysisCheck.QUALITY,
            AnalysisCheck.SECURITY,
            AnalysisCheck.COMPLEXITY,
            AnalysisCheck.DUPLICATION,
        ]
    )


class ToolExecutionDetail(BaseModel):
    tool: str
    available: bool
    executed: bool
    status: str  # "completed", "unavailable", "skipped", "error", "timeout"
    version: Optional[str] = None
    findings_count: int = 0
    duration_ms: Optional[int] = None
    notes: Optional[str] = None


class AnalyzeResponse(BaseModel):
    analysis_id: str
    status: str  # "completed", "partial"
    filename: str
    language: SupportedLanguage
    timestamp: str
    summary: SummaryCounts
    quality_score: ScoreBreakdown
    metrics: CodeMetrics
    findings: List[Finding]
    duplicates: List[DuplicateBlock]
    analyzer_details: List[ToolExecutionDetail]
    warnings: List[str] = Field(default_factory=list)
    disclaimer: str = (
        "Static analysis identifies known patterns and structural issues without executing code. "
        "Passing static checks does not prove that code is free of vulnerabilities."
    )


class AnalyzerToolStatus(BaseModel):
    name: str
    available: bool
    version: Optional[str] = None
    languages: List[SupportedLanguage]
    checks: List[AnalysisCheck]
    mode: str  # "native-tool", "ast", "heuristic"
    notes: str


class LanguageSupportInfo(BaseModel):
    language: SupportedLanguage
    extensions: List[str]
    coverage_level: str  # "full", "standard", "partial"
    available_tools: List[str]
    missing_tools: List[str]
    supported_checks: List[AnalysisCheck]
    limitations: List[str] = Field(default_factory=list)


class HealthResponse(BaseModel):
    status: str
    version: str
    environment: str
    available_tools: Dict[str, bool]
    ollama_enabled: bool
    ollama_available: bool


class AnalyzersResponse(BaseModel):
    supported_languages: List[LanguageSupportInfo]
    tools: List[AnalyzerToolStatus]
    missing_dependencies: List[str]


class RuleDefinition(BaseModel):
    rule_id: str
    title: str
    description: str
    severity: Severity
    category: str
    supported_languages: List[SupportedLanguage]
    analyzer_source: str
    is_heuristic: bool = False


class RulesResponse(BaseModel):
    total: int
    rules: List[RuleDefinition]


class ExplainRequest(BaseModel):
    rule_id: str = Field(..., min_length=1, max_length=64)
    title: str = Field(..., min_length=1, max_length=256)
    severity: Severity
    language: SupportedLanguage
    description: str = Field(..., min_length=1, max_length=2000)
    code_snippet: str = Field(default="", max_length=2000)
    question: Optional[str] = Field(default=None, max_length=500)


class ExplainResponse(BaseModel):
    available: bool
    model: Optional[str] = None
    explanation: Optional[str] = None
    safer_alternative: Optional[str] = None
    message: str
