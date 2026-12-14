"""Rules catalog route."""

from fastapi import APIRouter

from app.schemas.analysis import RulesResponse
from app.services.analysis_service import get_rules_catalog

router = APIRouter(tags=["rules"])


@router.get("/api/rules", response_model=RulesResponse)
async def list_rules() -> RulesResponse:
    """Return documented static analysis and heuristic security rules."""
    return get_rules_catalog()
