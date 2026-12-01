"""Health endpoint: proves the service is up without spending Gemini quota."""

from fastapi import APIRouter, Depends

from ..config import Settings, get_settings

router = APIRouter(prefix="/api", tags=["system"])


@router.get("/health", summary="Service status (no secrets returned)")
def health(settings: Settings = Depends(get_settings)) -> dict[str, object]:
    return {
        "status": "ok",
        "service": "riskwise-ai",
        "gemini_configured": settings.has_api_key,
        "model": settings.gemini_model,
        "data_mode": "simulated",
        "note": "The API key is stored server-side and never returned to clients.",
    }
