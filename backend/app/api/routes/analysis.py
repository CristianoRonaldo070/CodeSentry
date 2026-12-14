"""Code analysis routes."""

from fastapi import APIRouter, HTTPException, status

from app.schemas.analysis import AnalyzeRequest, AnalyzeResponse
from app.services.analysis_service import analysis_cache, run_analysis

router = APIRouter(tags=["analysis"])


@router.post("/api/analyze", response_model=AnalyzeResponse)
async def analyze_code(request: AnalyzeRequest) -> AnalyzeResponse:
    """Run static code quality, security, complexity, and duplication checks on submitted source code."""
    return run_analysis(request)


@router.get("/api/analyze/{analysis_id}", response_model=AnalyzeResponse)
async def get_ephemeral_analysis(analysis_id: str) -> AnalyzeResponse:
    """Retrieve a recent analysis from the transient in-memory cache (no persistent storage)."""
    cached = analysis_cache.get(analysis_id)
    if cached is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Analysis result not found in transient memory cache (CodeSentry does not persist history on the server).",
        )
    return cached
