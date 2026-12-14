"""Optional local Ollama explanation service (disabled by default)."""

import httpx

from app.config import settings
from app.schemas.analysis import ExplainRequest, ExplainResponse
from app.security.input_validation import redact_secrets


async def check_ollama_available() -> bool:
    """Check whether Ollama is enabled and responding locally."""
    if not settings.OLLAMA_ENABLED:
        return False
    try:
        async with httpx.AsyncClient(timeout=2.5) as client:
            resp = await client.get(f"{settings.OLLAMA_BASE_URL.rstrip('/')}/api/tags")
            if resp.status_code != 200:
                return False
            data = resp.json()
            models = [m.get("name", "") for m in data.get("models", []) if isinstance(m, dict)]
            # Available if server is up and model prefix matches (or any tag matching model)
            base_model = settings.OLLAMA_MODEL.split(":")[0]
            return any(m == settings.OLLAMA_MODEL or m.startswith(f"{base_model}:") or m == base_model for m in models)
    except (httpx.HTTPError, ValueError):
        return False


async def explain_finding_with_ollama(request: ExplainRequest) -> ExplainResponse:
    """
    Request an educational explanation for a single finding via local Ollama.
    Never exposes Ollama directly to the browser and never sends full source files.
    """
    if not settings.OLLAMA_ENABLED:
        return ExplainResponse(
            available=False,
            model=None,
            message="Optional AI Mentor is disabled (OLLAMA_ENABLED=false). Static analysis works independently.",
        )

    redacted_snippet = redact_secrets(request.code_snippet or "")
    question_part = f"\nUser question: {request.question}" if request.question else ""
    prompt = (
        "You are a concise software security and code quality mentor. "
        "Explain the static analysis finding below clearly for a developer, and show a safer alternative.\n\n"
        f"Language: {request.language.value}\n"
        f"Rule: {request.rule_id} ({request.severity.value})\n"
        f"Title: {request.title}\n"
        f"Description: {request.description}\n"
        f"Snippet:\n{redacted_snippet}\n"
        f"{question_part}\n\n"
        "Respond with two brief sections: 'Explanation' and 'Safer Alternative'."
    )

    try:
        async with httpx.AsyncClient(timeout=settings.OLLAMA_TIMEOUT_SECONDS) as client:
            resp = await client.post(
                f"{settings.OLLAMA_BASE_URL.rstrip('/')}/api/generate",
                json={
                    "model": settings.OLLAMA_MODEL,
                    "prompt": prompt,
                    "stream": False,
                    "options": {"temperature": 0.2},
                },
            )
            if resp.status_code != 200:
                return ExplainResponse(
                    available=False,
                    model=settings.OLLAMA_MODEL,
                    message=f"Local Ollama returned HTTP {resp.status_code}. Check that model '{settings.OLLAMA_MODEL}' is pulled.",
                )
            data = resp.json()
            text = str(data.get("response") or "").strip()
            if not text:
                return ExplainResponse(
                    available=False,
                    model=settings.OLLAMA_MODEL,
                    message="Local Ollama returned an empty response.",
                )
            return ExplainResponse(
                available=True,
                model=settings.OLLAMA_MODEL,
                explanation=text,
                safer_alternative=None,
                message="Explanation generated locally via Ollama.",
            )
    except httpx.TimeoutException:
        return ExplainResponse(
            available=False,
            model=settings.OLLAMA_MODEL,
            message=f"Local Ollama request timed out after {settings.OLLAMA_TIMEOUT_SECONDS}s.",
        )
    except (httpx.HTTPError, ValueError):
        return ExplainResponse(
            available=False,
            model=settings.OLLAMA_MODEL,
            message="Local Ollama server is unreachable at the configured address.",
        )
