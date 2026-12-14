"""Analyzer capability and availability route."""

from fastapi import APIRouter

from app.schemas.analysis import AnalyzersResponse
from app.services.analysis_service import build_analyzers_response

router = APIRouter(tags=["analyzers"])


@router.get("/api/analyzers", response_model=AnalyzersResponse)
async def list_analyzers() -> AnalyzersResponse:
    """Return supported languages, analyzer availability, checks, and missing dependencies."""
    return build_analyzers_response()
