import type { Severity, SupportedLanguage } from "../types/analysis";

export const LANGUAGE_META: Record<
  SupportedLanguage,
  {
    label: string;
    defaultFilename: string;
    extensions: string[];
  }
> = {
  python: {
    label: "Python",
    defaultFilename: "main.py",
    extensions: [".py", ".pyw"],
  },
  javascript: {
    label: "JavaScript",
    defaultFilename: "index.js",
    extensions: [".js", ".jsx", ".mjs", ".cjs"],
  },
  typescript: {
    label: "TypeScript",
    defaultFilename: "index.ts",
    extensions: [".ts", ".tsx", ".mts", ".cts"],
  },
  java: {
    label: "Java",
    defaultFilename: "Main.java",
    extensions: [".java"],
  },
  c: {
    label: "C",
    defaultFilename: "main.c",
    extensions: [".c", ".h"],
  },
  cpp: {
    label: "C++",
    defaultFilename: "main.cpp",
    extensions: [".cpp", ".cc", ".cxx", ".hpp", ".hh", ".hxx"],
  },
};

export const ALL_ACCEPTED_EXTENSIONS = Object.values(LANGUAGE_META).flatMap(
  (m) => m.extensions
);

export function detectLanguageFromFilename(filename: string): SupportedLanguage | null {
  const dot = filename.lastIndexOf(".");
  if (dot === -1) return null;
  const ext = filename.slice(dot).toLowerCase();
  for (const [lang, meta] of Object.entries(LANGUAGE_META)) {
    if (meta.extensions.includes(ext)) {
      return lang as SupportedLanguage;
    }
  }
  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatRelativeDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function severityBadgeClass(severity: Severity): string {
  switch (severity) {
    case "Critical":
      return "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900/70";
    case "High":
      return "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-900/70";
    case "Medium":
      return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900/70";
    case "Low":
      return "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900/70";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
  }
}

export function scoreColorClass(score: number): string {
  if (score >= 85) return "text-emerald-600 dark:text-emerald-400";
  if (score >= 65) return "text-amber-600 dark:text-amber-400";
  return "text-red-600 dark:text-red-400";
}
