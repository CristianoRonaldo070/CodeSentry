import type {
  AnalyzeResponse,
  StoredHistoryEnvelope,
  UserSettings,
} from "../types/analysis";

const HISTORY_KEY = "codesentry:history:v1";
const SETTINGS_KEY = "codesentry:settings:v1";
const MAX_HISTORY_ITEMS = 40;
const MAX_HISTORY_BYTES = 2_500_000;

export const DEFAULT_SETTINGS: UserSettings = {
  theme: "light",
  editorFontSize: 13,
  tabSize: 4,
  defaultLanguage: "python",
  defaultChecks: ["quality", "security", "complexity", "duplication"],
  reducedMotion: false,
};

export function loadSettings(): UserSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      theme: parsed.theme === "dark" ? "dark" : "light",
      editorFontSize:
        typeof parsed.editorFontSize === "number" &&
        parsed.editorFontSize >= 11 &&
        parsed.editorFontSize <= 20
          ? parsed.editorFontSize
          : DEFAULT_SETTINGS.editorFontSize,
      tabSize: parsed.tabSize === 2 || parsed.tabSize === 4 ? parsed.tabSize : 4,
      defaultLanguage: parsed.defaultLanguage ?? DEFAULT_SETTINGS.defaultLanguage,
      defaultChecks:
        Array.isArray(parsed.defaultChecks) && parsed.defaultChecks.length > 0
          ? parsed.defaultChecks
          : DEFAULT_SETTINGS.defaultChecks,
      reducedMotion: Boolean(parsed.reducedMotion),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: UserSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadHistory(): AnalyzeResponse[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<StoredHistoryEnvelope>;
    if (parsed.version !== 1 || !Array.isArray(parsed.reports)) {
      return [];
    }
    return parsed.reports.filter(
      (item): item is AnalyzeResponse =>
        Boolean(item && typeof item.analysis_id === "string" && item.summary && item.quality_score)
    );
  } catch {
    return [];
  }
}

export function saveHistory(reports: AnalyzeResponse[]): AnalyzeResponse[] {
  let trimmed = reports.slice(0, MAX_HISTORY_ITEMS);
  let serialized = JSON.stringify({ version: 1, reports: trimmed });
  while (serialized.length > MAX_HISTORY_BYTES && trimmed.length > 1) {
    trimmed = trimmed.slice(0, trimmed.length - 1);
    serialized = JSON.stringify({ version: 1, reports: trimmed });
  }
  try {
    window.localStorage.setItem(HISTORY_KEY, serialized);
  } catch {
    // Best-effort trim if quota is constrained
    if (trimmed.length > 1) {
      return saveHistory(trimmed.slice(0, Math.max(1, Math.floor(trimmed.length / 2))));
    }
  }
  return trimmed;
}

export function clearHistoryStorage(): void {
  try {
    window.localStorage.removeItem(HISTORY_KEY);
  } catch {
    // No-op
  }
}
