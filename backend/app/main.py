"""
RISKWISE AI API — FastAPI application.

Run it from the `backend` directory:
    .venv\\Scripts\\python -m uvicorn app.main:app --reload --port 8000

The React app never sees GEMINI_API_KEY. It calls these endpoints through the
Vite dev proxy (`/api` -> http://127.0.0.1:8000).
"""

import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import Settings, get_settings
from .routers import chat, health
from .services.gemini import GeminiNotConfigured, GeminiUpstreamError

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("riskwise.api")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    logger.info(
        "RISKWISE AI API starting | model=%s | key_configured=%s",
        settings.gemini_model,
        settings.has_api_key,
    )
    if not settings.has_api_key:
        logger.warning(
            "GEMINI_API_KEY is missing: /api/chat and /api/risk-analysis will "
            "return 503 until backend/.env is configured."
        )
    yield


app = FastAPI(
    title="RISKWISE AI API",
    version="0.1.0",
    description=(
        "Server-side Gemini integration for RISKWISE. The financial figures are "
        "computed by the TypeScript engine in the browser and sent here as a "
        "validated snapshot; this service only explains them."
    ),
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.exception_handler(GeminiNotConfigured)
async def handle_not_configured(request: Request, exc: GeminiNotConfigured) -> JSONResponse:
    return JSONResponse(
        status_code=503,
        content={"detail": str(exc), "code": "gemini_not_configured"},
    )


@app.exception_handler(GeminiUpstreamError)
async def handle_upstream(request: Request, exc: GeminiUpstreamError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": str(exc), "code": "gemini_upstream_error"},
    )


@app.exception_handler(Exception)
async def handle_unexpected(request: Request, exc: Exception) -> JSONResponse:
    # Log the stack trace server-side, return nothing that could leak internals.
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"detail": "Unexpected server error.", "code": "internal_error"},
    )


app.include_router(health.router)
app.include_router(chat.router)


@app.get("/api", include_in_schema=False)
def api_root() -> dict[str, str]:
    return {
        "service": "RISKWISE AI API",
        "docs": "/api/docs",
        "health": "/api/health",
    }


@app.get("/health", include_in_schema=False)
def health_alias(settings: Settings = Depends(get_settings)) -> dict[str, object]:
    """Convenience alias for hosting platforms that probe /health."""
    return {
        "status": "ok",
        "gemini_configured": settings.has_api_key,
        "model": settings.gemini_model,
    }
