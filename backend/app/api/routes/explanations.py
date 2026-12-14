"""Optional AI Mentor explanation route."""

from fastapi import APIRouter

from app.schemas.analysis import ExplainRequest, ExplainResponse
from app.services.explanation_service import explain_finding_with_ollama

router = APIRouter(tags=["explanations"])


@router.post("/api/explain", response_model=ExplainResponse)
async def explain_finding(request: ExplainRequest) -> ExplainResponse:
    """Explain a selected finding using local Ollama if enabled and available."""
    return await explain_finding_with_ollama(request)
