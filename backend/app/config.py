"""
Server-side configuration for the RISKWISE AI backend.

The Gemini API key is read here and only here. It is never sent to the React
application: the browser calls this API, and this API calls Google.

`pydantic-settings` maps the environment variables case-insensitively, so
`GEMINI_API_KEY` in `backend/.env` populates `gemini_api_key`.
"""

from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/app/config.py -> backend/
BACKEND_DIR = Path(__file__).resolve().parents[1]
ENV_FILE = BACKEND_DIR / ".env"

# Values that mean "the user copied .env.example but did not paste a key yet".
PLACEHOLDER_KEYS = {"", "your_api_key_here", "replace_me", "changeme"}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # SecretStr keeps the key out of logs, tracebacks and repr() output.
    gemini_api_key: SecretStr | None = None
    gemini_model: str = "gemini-3.5-flash"

    # Generation limits keep responses fast, structured, and free tier friendly.
    gemini_temperature: float = Field(default=0.2, ge=0.0, le=1.0)
    gemini_max_output_tokens: int = Field(default=4096, ge=64, le=8192)
    gemini_timeout_seconds: float = Field(default=60.0, ge=5.0, le=300.0)

    # Only the local Vite dev server may call this API from a browser.
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    @property
    def api_key(self) -> str | None:
        """The usable key, or None when missing / still the placeholder."""
        if self.gemini_api_key is None:
            return None
        # Tolerate keys pasted with surrounding quotes or spaces.
        value = self.gemini_api_key.get_secret_value().strip().strip('"').strip("'").strip()
        if value.lower() in PLACEHOLDER_KEYS:
            return None
        return value

    @field_validator("gemini_model")
    @classmethod
    def clean_model(cls, value: str) -> str:
        return value.strip()

    @property
    def has_api_key(self) -> bool:
        return self.api_key is not None

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Cached so the .env file is parsed once per process."""
    return Settings()
