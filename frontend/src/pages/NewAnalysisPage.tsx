import React, { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Beaker,
  FileUp,
  Play,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { apiClient, ApiError } from "../services/api";
import { SAMPLE_CODE_BY_LANGUAGE } from "../data/sampleCode";
import type { AnalysisCheck, SupportedLanguage } from "../types/analysis";
import {
  ALL_ACCEPTED_EXTENSIONS,
  LANGUAGE_META,
  detectLanguageFromFilename,
  formatBytes,
} from "../utils/format";
import { CodeInputEditor } from "../components/editor/CodeInputEditor";
import { AnalysisProgressOverlay } from "../components/loading/ShieldScene3D";

const MAX_FILE_BYTES = 262144; // 256 KB matching backend limit

const CHECK_OPTIONS: { id: AnalysisCheck; label: string; desc: string }[] = [
  { id: "security", label: "Security Scan", desc: "Vulnerabilities, secrets, unsafe calls" },
  { id: "quality", label: "Code Quality", desc: "Lint issues, unused code, anti-patterns" },
  { id: "complexity", label: "Complexity Analysis", desc: "Cyclomatic complexity & nesting" },
  { id: "duplication", label: "Duplicate Detection", desc: "Repeated normalized code blocks" },
];

export function NewAnalysisPage() {
  const {
    settings,
    effectiveReducedMotion,
    addReportToHistory,
    notify,
    refreshHealth,
  } = useApp();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [language, setLanguage] = useState<SupportedLanguage>(settings.defaultLanguage);
  const [filename, setFilename] = useState<string>(
    LANGUAGE_META[settings.defaultLanguage].defaultFilename
  );
  const [sourceCode, setSourceCode] = useState<string>("");
  const [checks, setChecks] = useState<AnalysisCheck[]>(settings.defaultChecks);
  const [uploadedFileMeta, setUploadedFileMeta] = useState<{
    name: string;
    size: number;
  } | null>(null);
  const [isExampleLoaded, setIsExampleLoaded] = useState(false);

  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [stageIndex, setStageIndex] = useState(0);

  const allChecked = useMemo(
    () => CHECK_OPTIONS.every((c) => checks.includes(c.id)),
    [checks]
  );

  const handleLanguageChange = (nextLang: SupportedLanguage) => {
    setLanguage(nextLang);
    setFilename(LANGUAGE_META[nextLang].defaultFilename);
    setValidationError(null);
    setIsExampleLoaded(false);
  };

  const toggleCheck = (checkId: AnalysisCheck) => {
    setChecks((prev) =>
      prev.includes(checkId)
        ? prev.filter((c) => c !== checkId)
        : [...prev, checkId]
    );
  };

  const toggleAllChecks = () => {
    if (allChecked) {
      setChecks(["security"]);
    } else {
      setChecks(CHECK_OPTIONS.map((c) => c.id));
    }
  };

  const handleLoadExample = () => {
    const sample = SAMPLE_CODE_BY_LANGUAGE[language];
    setFilename(sample.filename);
    setSourceCode(sample.code);
    setUploadedFileMeta(null);
    setIsExampleLoaded(true);
    setValidationError(null);
    setApiError(null);
  };

  const handleClear = () => {
    setSourceCode("");
    setUploadedFileMeta(null);
    setIsExampleLoaded(false);
    setValidationError(null);
    setApiError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setValidationError(null);
    setApiError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const detected = detectLanguageFromFilename(file.name);
    if (!detected) {
      setValidationError(
        `Unsupported file extension for '${file.name}'. Allowed extensions: ${ALL_ACCEPTED_EXTENSIONS.join(", ")}.`
      );
      e.target.value = "";
      return;
    }

    if (file.size === 0) {
      setValidationError("The selected file is empty.");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setValidationError(
        `File size (${formatBytes(file.size)}) exceeds the 256 KB limit.`
      );
      e.target.value = "";
      return;
    }

    const text = await file.text();
    if (text.includes("\u0000")) {
      setValidationError("Binary or non-text file content is not supported.");
      e.target.value = "";
      return;
    }
    if (!text.trim()) {
      setValidationError("The selected file contains only whitespace.");
      e.target.value = "";
      return;
    }

    setLanguage(detected);
    setFilename(file.name);
    setSourceCode(text);
    setUploadedFileMeta({ name: file.name, size: file.size });
    setIsExampleLoaded(false);
  };

  const validateBeforeSubmit = (): string | null => {
    const trimmedName = filename.trim();
    if (!trimmedName) {
      return "Please provide a source filename (e.g. main.py).";
    }
    if (trimmedName.includes("/") || trimmedName.includes("\\") || trimmedName.includes("..")) {
      return "Filename must not contain directory paths or traversal characters.";
    }
    const extIdx = trimmedName.lastIndexOf(".");
    const ext = extIdx >= 0 ? trimmedName.slice(extIdx).toLowerCase() : "";
    const allowed = LANGUAGE_META[language].extensions;
    if (!allowed.includes(ext)) {
      return `Filename '${trimmedName}' must end with ${allowed.join(" or ")} for ${LANGUAGE_META[language].label}.`;
    }
    if (!sourceCode.trim()) {
      return "Paste source code or upload a file before running analysis.";
    }
    if (new Blob([sourceCode]).size > MAX_FILE_BYTES) {
      return "Source code exceeds the 256 KB maximum limit.";
    }
    if (checks.length === 0) {
      return "Select at least one analysis check category.";
    }
    return null;
  };

  const runAnalysis = async () => {
    const errMsg = validateBeforeSubmit();
    if (errMsg) {
      setValidationError(errMsg);
      return;
    }

    setValidationError(null);
    setApiError(null);
    setAnalyzing(true);
    setStageIndex(0);

    const stageTimers: number[] = [
      window.setTimeout(() => setStageIndex(1), 150),
      window.setTimeout(() => setStageIndex(2), 450),
      window.setTimeout(() => setStageIndex(3), 1200),
    ];

    try {
      const response = await apiClient.analyzeCode({
        filename: filename.trim(),
        language,
        source_code: sourceCode,
        checks,
      });

      setStageIndex(4);
      addReportToHistory(response);
      notify({
        type: response.status === "completed" ? "success" : "warning",
        title: `Analysis ${response.status === "completed" ? "complete" : "completed with limitations"}`,
        description: `${response.filename}: ${response.summary.total_findings} finding(s), score ${response.quality_score.score}/100`,
      });
      navigate("/reports");
    } catch (err) {
      void refreshHealth();
      if (err instanceof ApiError) {
        setApiError(err.message);
      } else {
        setApiError("Analysis failed due to an unexpected error.");
      }
    } finally {
      stageTimers.forEach((id) => window.clearTimeout(id));
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-5">
      <AnalysisProgressOverlay
        open={analyzing}
        activeStageIndex={stageIndex}
        filename={filename}
        reducedMotion={effectiveReducedMotion}
      />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            New Code Analysis
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Paste source code or upload a file to run static security, quality, complexity, and duplication checks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleLoadExample}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <Beaker className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Load Example</span>
          </button>

          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {isExampleLoaded && (
        <div className="rounded-md border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 px-4 py-2.5 text-xs text-blue-900 dark:text-blue-200 flex items-center justify-between gap-2">
          <span>
            <strong>Demonstration Input Loaded:</strong>{" "}
            {SAMPLE_CODE_BY_LANGUAGE[language].label}
          </span>
          <span className="font-mono text-[11px] opacity-80">{filename}</span>
        </div>
      )}

      {validationError && (
        <div
          role="alert"
          className="rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>{validationError}</span>
        </div>
      )}

      {apiError && (
        <div
          role="alert"
          className="rounded-md border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-900 dark:text-red-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
            <div>
              <div className="font-semibold">Analysis could not complete</div>
              <div className="mt-0.5">{apiError}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void runAnalysis()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium bg-red-600 text-white hover:bg-red-500 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left/Main editor column */}
        <div className="lg:col-span-2 space-y-4">
          <div className="cs-panel p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="language-select"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  Programming Language
                </label>
                <select
                  id="language-select"
                  value={language}
                  onChange={(e) =>
                    handleLanguageChange(e.target.value as SupportedLanguage)
                  }
                  className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {Object.entries(LANGUAGE_META).map(([key, meta]) => (
                    <option key={key} value={key}>
                      {meta.label} ({meta.extensions.join(", ")})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="filename-input"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  File Name
                </label>
                <input
                  id="filename-input"
                  type="text"
                  value={filename}
                  onChange={(e) => setFilename(e.target.value)}
                  placeholder={LANGUAGE_META[language].defaultFilename}
                  className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-900 px-3 py-1.5 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <CodeInputEditor
              value={sourceCode}
              onChange={(val) => {
                setSourceCode(val);
                if (validationError) setValidationError(null);
              }}
              language={language}
              theme={settings.theme}
              fontSize={settings.editorFontSize}
              tabSize={settings.tabSize}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>
                {sourceCode ? `${sourceCode.split(/\r?\n/).length} lines · ${formatBytes(new Blob([sourceCode]).size)}` : "0 lines · Empty buffer"}
              </span>
              <span>Submitted code is never executed or stored on the backend.</span>
            </div>
          </div>
        </div>

        {/* Right configuration & upload column */}
        <div className="space-y-4">
          {/* File upload */}
          <div className="cs-panel p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Upload Source File
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Max 256 KB. Supported: {ALL_ACCEPTED_EXTENSIONS.join(", ")}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept={ALL_ACCEPTED_EXTENSIONS.join(",")}
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
              id="source-file-upload"
            />
            <label
              htmlFor="source-file-upload"
              className="flex flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-navy-900/40 px-4 py-5 text-center cursor-pointer hover:border-blue-500 transition-colors"
            >
              <FileUp className="w-5 h-5 text-slate-500 dark:text-slate-400" />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Choose a source file
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Extension &amp; content validated automatically
              </span>
            </label>
            {uploadedFileMeta && (
              <div className="text-xs rounded bg-slate-100 dark:bg-slate-800 px-3 py-2 flex items-center justify-between">
                <span className="font-mono truncate text-slate-800 dark:text-slate-200">
                  {uploadedFileMeta.name}
                </span>
                <span className="text-slate-500 dark:text-slate-400 shrink-0 ml-2">
                  {formatBytes(uploadedFileMeta.size)}
                </span>
              </div>
            )}
          </div>

          {/* Analysis checks */}
          <div className="cs-panel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Analysis Options
              </h2>
              <button
                type="button"
                onClick={toggleAllChecks}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                {allChecked ? "Minimal" : "All Checks"}
              </button>
            </div>

            <div className="space-y-2.5">
              {CHECK_OPTIONS.map((opt) => {
                const checked = checks.includes(opt.id);
                return (
                  <label
                    key={opt.id}
                    className="flex items-start gap-2.5 cursor-pointer text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCheck(opt.id)}
                      className="mt-0.5 rounded border-slate-300 text-navy-900 focus:ring-blue-500"
                    />
                    <div>
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {opt.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {opt.desc}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Run analysis */}
          <button
            type="button"
            onClick={() => void runAnalysis()}
            disabled={analyzing}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md text-sm font-medium bg-navy-900 text-white hover:bg-navy-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 transition-colors"
          >
            <Play className="w-4 h-4" />
            <span>{analyzing ? "Analyzing..." : "Analyze Code"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
