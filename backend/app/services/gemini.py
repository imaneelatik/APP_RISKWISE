"""
Gemini service built on the official Google Gen AI Python SDK (`google-genai`).

Responsibilities:
  * create the client lazily, so the API can start without a key (health checks,
    tests and the UI keep working);
  * translate provider errors into stable HTTP semantics without leaking the key;
  * keep prompts, generation limits, and model configuration in one place;
  * retry transient upstream glitches (503 overloaded, 500 internal, timeouts).

The service is deliberately the only module that imports `google.genai`.
"""

from __future__ import annotations

import asyncio
import logging
import re

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from ..config import Settings
from ..prompts import build_analysis_instruction, build_system_instruction
from ..schemas import ChatMessage, RiskAnalysis, RiskSnapshot

logger = logging.getLogger("riskwise.gemini")

# Defence in depth: strip anything that looks like a Google API key from error
# text before it can reach a client. Covers AIza... and AQ.... variants.
_KEY_PATTERN = re.compile(r"(?:AIza|AQ\.)[0-9A-Za-z_\-]{10,}")


class GeminiNotConfigured(RuntimeError):
    """Raised when GEMINI_API_KEY is missing or still the placeholder."""


class GeminiUpstreamError(RuntimeError):
    """A provider-side failure, already mapped to an HTTP status code."""

    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


def _safe_detail(message: str) -> str:
    cleaned = _KEY_PATTERN.sub("[redacted]", (message or "").strip())
    # Clean up multiple spaces or newlines for concise error reporting
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned[:300]


def _strip_code_fence(text: str) -> str:
    """Models occasionally wrap JSON in ```json fences despite the schema."""
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    return text.strip()


class GeminiService:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._client: genai.Client | None = None

    # ------------------------------------------------------------------ client
    def _ensure_client(self) -> genai.Client:
        api_key = self._settings.api_key
        if not api_key:
            raise GeminiNotConfigured(
                "GEMINI_API_KEY is not configured. Create backend/.env from "
                "backend/.env.example and paste a key from Google AI Studio."
            )

        if self._client is None:
            self._client = genai.Client(
                api_key=api_key,
                http_options=types.HttpOptions(
                    # The SDK expresses timeouts in milliseconds.
                    timeout=int(self._settings.gemini_timeout_seconds * 1000)
                ),
            )
        return self._client

    # ------------------------------------------------------------------- chat
    async def chat(self, messages: list[ChatMessage], snapshot: RiskSnapshot | None) -> str:
        client = self._ensure_client()

        contents = [
            types.Content(
                role="user" if message.role == "user" else "model",
                parts=[types.Part(text=message.content)],
            )
            for message in messages
        ]

        # Explicitly set thinking_budget=0 so Gemini 3.5 Flash answers directly
        # without exhausting max_output_tokens on hidden thinking.
        config = types.GenerateContentConfig(
            system_instruction=build_system_instruction(snapshot),
            temperature=self._settings.gemini_temperature,
            max_output_tokens=self._settings.gemini_max_output_tokens,
            thinking_config=types.ThinkingConfig(thinking_budget=0),
        )

        response = await self._generate(client, contents, config, label="chat")

        text = (getattr(response, "text", None) or "").strip()
        if not text:
            raise GeminiUpstreamError("Gemini returned an empty response. Please retry.", 502)
        return text

    # ---------------------------------------------------------- risk analysis
    async def analyze_risk(self, snapshot: RiskSnapshot, focus: str | None = None) -> RiskAnalysis:
        client = self._ensure_client()

        config = types.GenerateContentConfig(
            system_instruction=build_analysis_instruction(snapshot, focus),
            temperature=self._settings.gemini_temperature,
            max_output_tokens=self._settings.gemini_max_output_tokens,
            thinking_config=types.ThinkingConfig(thinking_budget=0),
            response_mime_type="application/json",
            response_schema=RiskAnalysis,
        )

        response = await self._generate(
            client,
            [types.Content(role="user", parts=[types.Part(text="Produce the risk note.")])],
            config,
            label="risk-analysis",
        )

        parsed = getattr(response, "parsed", None)
        if isinstance(parsed, RiskAnalysis):
            return parsed
        if isinstance(parsed, dict):
            try:
                return RiskAnalysis(**parsed)
            except Exception as exc:  # noqa: BLE001 - provider output is untrusted
                logger.warning("Structured response did not match the schema: %s", exc)

        # google-genai 3.x exposes the JSON as text (no `.parsed` property),
        # so validate it ourselves against the same Pydantic model.
        raw = _strip_code_fence((getattr(response, "text", None) or "").strip())
        if not raw:
            raise GeminiUpstreamError("Gemini returned an empty analysis. Please retry.", 502)
        try:
            return RiskAnalysis.model_validate_json(raw)
        except Exception as exc:  # noqa: BLE001 - provider output is untrusted
            logger.warning("Unparsable structured response: %s", _safe_detail(raw))
            raise GeminiUpstreamError(
                "Gemini returned a response that did not match the analysis schema. "
                "Please retry.",
                502,
            ) from exc

    # ---------------------------------------------------------------- helpers
    def _is_transient(self, exc: Exception) -> bool:
        """Identify transient failures that should be retried automatically."""
        if isinstance(exc, asyncio.TimeoutError):
            return True
        if isinstance(exc, genai_errors.APIError):
            status_str = str(getattr(exc, "status", "") or "").upper()
            raw_code = getattr(exc, "code", None)
            try:
                code = int(raw_code) if raw_code is not None else None
            except (ValueError, TypeError):
                code = None
            if code in (500, 502, 503, 504):
                return True
            if status_str in ("UNAVAILABLE", "DEADLINE_EXCEEDED", "INTERNAL"):
                return True
            msg = str(getattr(exc, "message", "") or "").lower()
            if any(term in msg for term in ("overloaded", "unavailable", "timeout", "timed out", "retry")):
                return True
        return False

    async def _generate(
        self,
        client: genai.Client,
        contents: list[types.Content],
        config: types.GenerateContentConfig,
        label: str,
    ):
        model = self._settings.gemini_model
        logger.info("Gemini request | endpoint=%s model=%s", label, model)

        max_retries = 2
        for attempt in range(max_retries + 1):
            try:
                response = await client.aio.models.generate_content(
                    model=model,
                    contents=contents,
                    config=config,
                )
                break
            except genai_errors.APIError as exc:
                if attempt < max_retries and self._is_transient(exc):
                    delay = 1.0 * (attempt + 1)
                    logger.warning(
                        "Transient Gemini error (attempt %d/%d): %s. Retrying in %.1fs...",
                        attempt + 1,
                        max_retries + 1,
                        exc,
                        delay,
                    )
                    await asyncio.sleep(delay)
                    continue
                raise self._translate(exc, model) from exc
            except asyncio.TimeoutError as exc:
                if attempt < max_retries:
                    delay = 1.0 * (attempt + 1)
                    logger.warning(
                        "Gemini request timed out (attempt %d/%d). Retrying in %.1fs...",
                        attempt + 1,
                        max_retries + 1,
                        delay,
                    )
                    await asyncio.sleep(delay)
                    continue
                raise GeminiUpstreamError(
                    "The Gemini request timed out. Check your network and retry.", 504
                ) from exc
            except Exception as exc:  # noqa: BLE001 - network / SDK transport failures
                logger.exception("Gemini transport failure")
                raise GeminiUpstreamError(
                    "Could not reach the Gemini API. Check your network connection and retry.", 502
                ) from exc

        usage = getattr(response, "usage_metadata", None)
        if usage is not None:
            logger.info(
                "Gemini response | endpoint=%s prompt_tokens=%s output_tokens=%s",
                label,
                getattr(usage, "prompt_token_count", "?"),
                getattr(usage, "candidates_token_count", "?"),
            )
        return response

    def _translate(self, exc: genai_errors.APIError, model: str) -> GeminiUpstreamError:
        status_str = str(getattr(exc, "status", "") or "").upper()
        raw_code = getattr(exc, "code", None)
        try:
            code = int(raw_code) if raw_code is not None else None
        except (ValueError, TypeError):
            code = None

        detail = _safe_detail(getattr(exc, "message", str(exc)))
        logger.warning(
            "Gemini API error | code=%s status=%s detail=%s",
            code,
            status_str,
            detail,
        )

        # 401 / 403: Authentication or permissions
        if code in (401, 403) or status_str in ("UNAUTHENTICATED", "PERMISSION_DENIED"):
            return GeminiUpstreamError(
                "Google rejected the API key. Verify GEMINI_API_KEY in backend/.env "
                "and ensure the Generative Language API is enabled.",
                502,
            )

        # 404: Unknown model
        if code == 404 or status_str == "NOT_FOUND":
            return GeminiUpstreamError(
                f"Model '{model}' was not found for this API key. Verify GEMINI_MODEL in backend/.env.",
                400,
            )

        # 429: Rate limit / Quota exceeded
        if (
            code == 429
            or status_str == "RESOURCE_EXHAUSTED"
            or "quota" in detail.lower()
            or "rate limit" in detail.lower()
        ):
            return GeminiUpstreamError(
                "The Gemini free-tier rate limit or quota was reached. Please wait a minute and retry.",
                429,
            )

        # 400: Bad request
        if code == 400 or status_str == "INVALID_ARGUMENT":
            return GeminiUpstreamError(f"Gemini rejected the request: {detail}", 400)

        # 503 / 504: Overloaded or timeout
        if code == 503 or status_str == "UNAVAILABLE" or "overloaded" in detail.lower():
            return GeminiUpstreamError(
                "Gemini service is temporarily overloaded. Please retry in a few moments.",
                503,
            )
        if code == 504 or status_str == "DEADLINE_EXCEEDED":
            return GeminiUpstreamError(
                "The Gemini request timed out. Check your network and retry.",
                504,
            )

        # Other 5xx errors
        if isinstance(code, int) and code >= 500:
            return GeminiUpstreamError(
                f"Gemini service is temporarily unavailable ({code}). Please retry.",
                502,
            )

        return GeminiUpstreamError(f"Gemini request failed: {detail}", 502)
