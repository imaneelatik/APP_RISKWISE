"""Shared FastAPI dependencies (kept tiny so tests can override them)."""

from functools import lru_cache

from .config import get_settings
from .services.gemini import GeminiService


@lru_cache
def get_gemini_service() -> GeminiService:
    """One service (and therefore one HTTP client) per process."""
    return GeminiService(get_settings())
