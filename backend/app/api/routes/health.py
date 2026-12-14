"""Health check route."""

from fastapi import APIRouter

from app.config import settings
from app.schemas.analysis import HealthResponse
from app.services.analysis_service import get_available_tools_map
from app.services.explanation_service import check_ollama_available

router = APIRouter(tags=["health"])


@router.get("/api/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    """Return API status, version, tool availability, and optional AI availability."""
    ollama_ok = await check_ollama_available()
    return HealthResponse(
        status="ok",
        version=settings.APP_VERSION,
        environment=settings.ENVIRONMENT,
        available_tools=get_available_tools_map(),
        ollama_enabled=settings.OLLAMA_ENABLED,
        ollama_available=ollama_ok,
    )
