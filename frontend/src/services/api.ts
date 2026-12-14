import type {
  AnalyzeRequest,
  AnalyzeResponse,
  AnalyzersResponse,
  ExplainRequest,
  ExplainResponse,
  HealthResponse,
  RulesResponse,
} from "../types/analysis";

const configuredBase = (
  import.meta.env.VITE_API_BASE_URL as string | undefined
)?.trim();

const API_BASE_URL =
  configuredBase !== undefined && configuredBase !== ""
    ? configuredBase.replace(/\/+$/, "")
    : import.meta.env.DEV
    ? "http://localhost:8000"
    : "";

export type ApiErrorKind = "offline" | "timeout" | "validation" | "server" | "unexpected";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;

  constructor(message: string, kind: ApiErrorKind, status?: number) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
  }
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 25000
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(options.headers || {}),
      },
    });

    if (!response.ok) {
      let detail = `Request failed with status ${response.status}.`;
      try {
        const body = (await response.json()) as { detail?: string };
        if (body && typeof body.detail === "string") {
          detail = body.detail;
        }
      } catch {
        // Keep default status detail
      }

      if (response.status >= 400 && response.status < 500) {
        throw new ApiError(detail, "validation", response.status);
      }
      throw new ApiError(detail, "server", response.status);
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new ApiError("Received malformed JSON from the analysis API.", "unexpected");
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError(
        "The request timed out waiting for the CodeSentry backend.",
        "timeout"
      );
    }
    throw new ApiError(
      `Cannot reach CodeSentry API at ${API_BASE_URL}. Ensure the FastAPI server is running.`,
      "offline"
    );
  } finally {
    window.clearTimeout(timer);
  }
}

export const apiClient = {
  baseUrl: API_BASE_URL,

  getHealth(): Promise<HealthResponse> {
    return requestJson<HealthResponse>("/api/health", { method: "GET" }, 5000);
  },

  getAnalyzers(): Promise<AnalyzersResponse> {
    return requestJson<AnalyzersResponse>("/api/analyzers", { method: "GET" }, 8000);
  },

  getRules(): Promise<RulesResponse> {
    return requestJson<RulesResponse>("/api/rules", { method: "GET" }, 8000);
  },

  analyzeCode(payload: AnalyzeRequest): Promise<AnalyzeResponse> {
    return requestJson<AnalyzeResponse>(
      "/api/analyze",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      30000
    );
  },

  explainFinding(payload: ExplainRequest): Promise<ExplainResponse> {
    return requestJson<ExplainResponse>(
      "/api/explain",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      25000
    );
  },
};
