export type SupportedLanguage =
  | "python"
  | "javascript"
  | "typescript"
  | "java"
  | "c"
  | "cpp";

export type AnalysisCheck = "quality" | "security" | "complexity" | "duplication";

export type Severity = "Critical" | "High" | "Medium" | "Low" | "Info";

export type Confidence = "High" | "Medium" | "Low";

export type FindingCategory =
  | "security"
  | "quality"
  | "complexity"
  | "duplication"
  | "syntax";

export interface Finding {
  id: string;
  rule_id: string;
  title: string;
  severity: Severity;
  confidence: Confidence;
  category: FindingCategory;
  description: string;
  why_it_matters: string;
  file: string;
  line: number;
  end_line?: number | null;
  column: number;
  end_column?: number | null;
  code_snippet: string;
  recommendation: string;
  suggested_fix?: string | null;
  reference_links: string[];
  analyzer_source: string;
  is_heuristic: boolean;
}

export interface DuplicateBlock {
  id: string;
  file: string;
  start_line_a: number;
  end_line_a: number;
  start_line_b: number;
  end_line_b: number;
  line_count: number;
  token_count: number;
  snippet: string;
  detection_method: string;
}

export interface ComplexityFunction {
  name: string;
  line: number;
  end_line?: number | null;
  complexity: number;
  rank: string;
}

export interface CodeMetrics {
  lines_of_code: number;
  source_lines: number | null;
  comment_lines: number | null;
  blank_lines: number | null;
  function_count: number | null;
  class_count: number | null;
  average_complexity: number | null;
  max_complexity: number | null;
  maintainability_index: number | null;
  long_functions: number | null;
  excessive_nesting_count: number | null;
  too_many_parameters_count: number | null;
  unused_imports_count: number | null;
  unused_variables_count: number | null;
  duplicate_blocks_count: number;
  functions: ComplexityFunction[];
  unavailable_metrics: string[];
}

export interface ScorePenalty {
  factor: string;
  deduction: number;
  detail: string;
}

export interface ScoreBreakdown {
  score: number;
  grade: string;
  calculation_version: string;
  explanation: string;
  metrics_used: string[];
  unavailable_checks: string[];
  penalties: ScorePenalty[];
  coverage_ratio: number;
  disclaimer: string;
}

export interface SummaryCounts {
  total_findings: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  info: number;
  by_category: Record<string, number>;
}

export interface ToolExecutionDetail {
  tool: string;
  available: boolean;
  executed: boolean;
  status: "completed" | "unavailable" | "skipped" | "error" | "timeout";
  version?: string | null;
  findings_count: number;
  duration_ms?: number | null;
  notes?: string | null;
}

export interface AnalyzeRequest {
  filename: string;
  language: SupportedLanguage;
  source_code: string;
  checks: AnalysisCheck[];
}

export interface AnalyzeResponse {
  analysis_id: string;
  status: "completed" | "partial";
  filename: string;
  language: SupportedLanguage;
  timestamp: string;
  summary: SummaryCounts;
  quality_score: ScoreBreakdown;
  metrics: CodeMetrics;
  findings: Finding[];
  duplicates: DuplicateBlock[];
  analyzer_details: ToolExecutionDetail[];
  warnings: string[];
  disclaimer: string;
}

export interface HealthResponse {
  status: string;
  version: string;
  environment: string;
  available_tools: Record<string, boolean>;
  ollama_enabled: boolean;
  ollama_available: boolean;
}

export interface LanguageSupportInfo {
  language: SupportedLanguage;
  extensions: string[];
  coverage_level: "full" | "standard" | "partial";
  available_tools: string[];
  missing_tools: string[];
  supported_checks: AnalysisCheck[];
  limitations: string[];
}

export interface AnalyzerToolStatus {
  name: string;
  available: boolean;
  version?: string | null;
  languages: SupportedLanguage[];
  checks: AnalysisCheck[];
  mode: "native-tool" | "ast" | "heuristic";
  notes: string;
}

export interface AnalyzersResponse {
  supported_languages: LanguageSupportInfo[];
  tools: AnalyzerToolStatus[];
  missing_dependencies: string[];
}

export interface RuleDefinition {
  rule_id: string;
  title: string;
  description: string;
  severity: Severity;
  category: string;
  supported_languages: SupportedLanguage[];
  analyzer_source: string;
  is_heuristic: boolean;
}

export interface RulesResponse {
  total: number;
  rules: RuleDefinition[];
}

export interface ExplainRequest {
  rule_id: string;
  title: string;
  severity: Severity;
  language: SupportedLanguage;
  description: string;
  code_snippet: string;
  question?: string;
}

export interface ExplainResponse {
  available: boolean;
  model?: string | null;
  explanation?: string | null;
  safer_alternative?: string | null;
  message: string;
}

export interface UserSettings {
  theme: "light" | "dark";
  editorFontSize: number;
  tabSize: number;
  defaultLanguage: SupportedLanguage;
  defaultChecks: AnalysisCheck[];
  reducedMotion: boolean;
}

export interface StoredHistoryEnvelope {
  version: 1;
  reports: AnalyzeResponse[];
}
