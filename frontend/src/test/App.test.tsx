import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../app/App";
import { apiClient, ApiError } from "../services/api";
import * as exportSvc from "../services/export";
import type { AnalyzeResponse } from "../types/analysis";

vi.mock("@uiw/react-codemirror", () => ({
  default: ({
    value,
    onChange,
  }: {
    value: string;
    onChange: (val: string) => void;
  }) => (
    <textarea
      aria-label="Code editor"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

const MOCK_REPORT: AnalyzeResponse = {
  analysis_id: "11111111-2222-3333-4444-555555555555",
  status: "completed",
  filename: "demo_service.py",
  language: "python",
  timestamp: new Date().toISOString(),
  summary: {
    total_findings: 2,
    critical: 1,
    high: 0,
    medium: 1,
    low: 0,
    info: 0,
    by_category: { security: 1, quality: 1 },
  },
  quality_score: {
    score: 77,
    grade: "C",
    calculation_version: "1.0.0",
    explanation: "Score 77/100 (Grade C) computed deterministically.",
    metrics_used: ["finding_severity_counts", "lines_of_code"],
    unavailable_checks: [],
    penalties: [
      { factor: "Critical findings", deduction: 18, detail: "1 x 18 pts" },
      { factor: "Medium severity findings", deduction: 5, detail: "1 x 5 pts" },
    ],
    coverage_ratio: 1,
    disclaimer: "Static analysis disclaimer.",
  },
  metrics: {
    lines_of_code: 24,
    source_lines: 18,
    comment_lines: 2,
    blank_lines: 4,
    function_count: 2,
    class_count: 0,
    average_complexity: 2.0,
    max_complexity: 3,
    maintainability_index: 78.5,
    long_functions: 0,
    excessive_nesting_count: 0,
    too_many_parameters_count: 0,
    unused_imports_count: 1,
    unused_variables_count: 0,
    duplicate_blocks_count: 0,
    functions: [{ name: "run_diagnostic", line: 10, complexity: 3, rank: "A" }],
    unavailable_metrics: [],
  },
  findings: [
    {
      id: "BANDIT-B602-12-1",
      rule_id: "BANDIT-B602",
      title: "subprocess call with shell=True identified",
      severity: "Critical",
      confidence: "High",
      category: "security",
      description: "Running subprocess with shell=True risks shell injection.",
      why_it_matters: "Attackers can inject arbitrary shell commands.",
      file: "demo_service.py",
      line: 12,
      column: 5,
      code_snippet: "12: subprocess.run(cmd, shell=True)",
      recommendation: "Pass an argument list with shell=False.",
      suggested_fix: 'subprocess.run(["ping", target_host], shell=False)',
      reference_links: [],
      analyzer_source: "bandit",
      is_heuristic: false,
    },
    {
      id: "RUFF-F401-2-1",
      rule_id: "RUFF-F401",
      title: "`os` imported but unused",
      severity: "Medium",
      confidence: "High",
      category: "quality",
      description: "Ruff detected F401: `os` imported but unused",
      why_it_matters: "Dead imports clutter code.",
      file: "demo_service.py",
      line: 2,
      column: 8,
      code_snippet: "2: import os",
      recommendation: "Remove unused import `os`.",
      suggested_fix: null,
      reference_links: [],
      analyzer_source: "ruff",
      is_heuristic: false,
    },
  ],
  duplicates: [],
  analyzer_details: [
    {
      tool: "bandit",
      available: true,
      executed: true,
      status: "completed",
      findings_count: 1,
    },
    {
      tool: "ruff",
      available: true,
      executed: true,
      status: "completed",
      findings_count: 1,
    },
  ],
  warnings: [],
  disclaimer: "Static analysis cannot prove runtime security.",
};

describe("CodeSentry Frontend", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove("dark");
    window.history.pushState({}, "", "/");
    vi.restoreAllMocks();
    vi.spyOn(apiClient, "getHealth").mockResolvedValue({
      status: "ok",
      version: "1.0.0",
      environment: "test",
      available_tools: { ruff: true, bandit: true, radon: true, eslint: true },
      ollama_enabled: false,
      ollama_available: false,
    });
    vi.spyOn(apiClient, "getAnalyzers").mockResolvedValue({
      supported_languages: [],
      tools: [],
      missing_dependencies: [],
    });
  });

  it("renders loading screen initially and transitions to empty Overview", async () => {
    render(<App initialLoadingMs={120} />);
    expect(screen.getByText(/Preparing CodeSentry|Analysis engine ready/i)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText(/Preparing CodeSentry|Analysis engine ready/i)).not.toBeInTheDocument()
    );
    expect(screen.getByText("Code Analysis Overview")).toBeInTheDocument();
    expect(screen.getByText("No analyses recorded yet")).toBeInTheDocument();
  });

  it("supports theme toggling and persists to LocalStorage", async () => {
    render(<App initialLoadingMs={0} />);
    await waitFor(() =>
      expect(screen.getByText("Code Analysis Overview")).toBeInTheDocument()
    );

    const themeBtn = screen.getByRole("button", { name: /switch to dark mode/i });
    fireEvent.click(themeBtn);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(window.localStorage.getItem("codesentry:settings:v1")).toContain('"theme":"dark"');
  });

  it("validates file uploads and handles backend offline errors gracefully", async () => {
    vi.spyOn(apiClient, "analyzeCode").mockRejectedValue(
      new ApiError("Cannot reach CodeSentry API", "offline")
    );

    render(<App initialLoadingMs={0} />);
    await waitFor(() =>
      expect(screen.getByText("Code Analysis Overview")).toBeInTheDocument()
    );

    fireEvent.click(screen.getAllByRole("link", { name: /new analysis/i })[0]);
    await waitFor(() =>
      expect(screen.getByText("New Code Analysis")).toBeInTheDocument()
    );

    // Reject unsupported extension
    const fileInput = document.getElementById("source-file-upload") as HTMLInputElement;
    const badFile = new File(["binary"], "malware.exe", { type: "application/octet-stream" });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/unsupported file extension/i)
    );

    // Load Example & submit when backend is offline -> shows Retry button
    fireEvent.click(screen.getByRole("button", { name: /load example/i }));
    expect(screen.getByText(/demonstration input loaded/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /analyze code/i }));
    await waitFor(() =>
      expect(screen.getByText("Analysis could not complete")).toBeInTheDocument()
    );
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("submits analysis, persists to history, filters findings, and triggers JSON/PDF exports", async () => {
    vi.spyOn(apiClient, "analyzeCode").mockResolvedValue(MOCK_REPORT);
    const jsonSpy = vi.spyOn(exportSvc, "exportReportAsJson").mockImplementation(() => {});
    const pdfSpy = vi.spyOn(exportSvc, "exportReportAsPdf").mockImplementation(() => {});

    render(<App initialLoadingMs={0} />);
    await waitFor(() =>
      expect(screen.getByText("Code Analysis Overview")).toBeInTheDocument()
    );

    fireEvent.click(screen.getAllByRole("link", { name: /new analysis/i })[0]);
    await waitFor(() =>
      expect(screen.getByText("New Code Analysis")).toBeInTheDocument()
    );

    fireEvent.click(screen.getByRole("button", { name: /load example/i }));
    fireEvent.click(screen.getByRole("button", { name: /analyze code/i }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /export pdf/i })).toBeInTheDocument()
    );

    // Both findings rendered
    expect(screen.getAllByText("BANDIT-B602").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("RUFF-F401").length).toBeGreaterThanOrEqual(1);

    // Filter by severity = Critical
    fireEvent.change(screen.getByLabelText("Filter by severity"), {
      target: { value: "Critical" },
    });
    expect(screen.getAllByText("BANDIT-B602").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("RUFF-F401")).not.toBeInTheDocument();

    // Exports
    fireEvent.click(screen.getByRole("button", { name: /export json/i }));
    expect(jsonSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /export pdf/i }));
    expect(pdfSpy).toHaveBeenCalledTimes(1);

    // Persisted in LocalStorage history
    const saved = window.localStorage.getItem("codesentry:history:v1");
    expect(saved).toContain("demo_service.py");

    // Mobile drawer opens and closes
    expect(screen.getAllByRole("button", { name: /close navigation menu/i })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    const closeBtns = screen.getAllByRole("button", { name: /close navigation menu/i });
    expect(closeBtns).toHaveLength(2);
    fireEvent.click(closeBtns[1]);
    expect(screen.getAllByRole("button", { name: /close navigation menu/i })).toHaveLength(1);
  });
});
