"""
Real-API verification for the RISKWISE Gemini integration.

This is the only script that contacts Google. It exits with:
    0  a real request succeeded (the model answered)
    1  the API rejected the request (bad key, unknown model, quota, ...)
    2  no key configured (nothing was sent to Google)

Usage (from the backend directory):
    .venv\\Scripts\\python scripts\\verify_gemini.py
    .venv\\Scripts\\python scripts\\verify_gemini.py --list-models
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import get_settings  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify the Gemini API connection.")
    parser.add_argument(
        "--list-models",
        action="store_true",
        help="List the models available to this API key and exit.",
    )
    parser.add_argument(
        "--prompt",
        default="Reply with exactly: RISKWISE OK",
        help="Prompt sent to the model in the verification request.",
    )
    parser.add_argument(
        "--model",
        default=None,
        help="Override GEMINI_MODEL for this request (the .env value is unchanged).",
    )
    parser.add_argument(
        "--check-model",
        action="store_true",
        help="Verify that the model exists and is available to this key before sending.",
    )
    args = parser.parse_args()

    settings = get_settings()

    if not settings.has_api_key:
        print("NO API KEY CONFIGURED — nothing was sent to Google.")
        print()
        print("1. Copy the template:  copy .env.example .env")
        print("2. Paste a key from https://aistudio.google.com/apikey into GEMINI_API_KEY")
        print("3. Run this script again.")
        return 2

    # Imported lazily so the script can explain a missing key even if the SDK
    # is not installed yet.
    from google import genai
    from google.genai import errors

    model = (args.model or settings.gemini_model).strip()
    print(f"Model requested: {model}")
    client = genai.Client(api_key=settings.api_key)

    try:
        if args.check_model:
            try:
                info = client.models.get(model=model)
                display = getattr(info, "display_name", None) or model
                print(f"Model available: YES ({display})")
            except errors.APIError as exc:
                print(
                    f"Model available: NO - API error "
                    f"{getattr(exc, 'code', '?')}: {getattr(exc, 'message', exc)}"
                )
                if getattr(exc, "code", None) == 404:
                    print("\nModels available to this key (generation-capable):")
                    shown = 0
                    for candidate in client.models.list():
                        actions = getattr(candidate, "supported_actions", None) or []
                        if "generateContent" not in actions:
                            continue
                        print(f"  {getattr(candidate, 'name', '?')}")
                        shown += 1
                        if shown >= 20:
                            break
                    print(
                        "\nUpdate GEMINI_MODEL in backend/.env with one of the IDs above "
                        "(the 'models/' prefix is optional)."
                    )
                return 1

        if args.list_models:
            count = 0
            for candidate in client.models.list():
                name = getattr(candidate, "name", "?")
                actions = getattr(candidate, "supported_actions", None) or ""
                print(f"  {name}  {actions}")
                count += 1
            print(f"\n{count} model(s) visible to this API key.")
            return 0

        response = client.models.generate_content(
            model=model,
            contents=args.prompt,
        )
        text = (response.text or "").strip()
        if not text:
            print("The API returned an empty response.")
            return 1

        usage = getattr(response, "usage_metadata", None)
        print(f"Response: {text}")
        if usage is not None:
            print(
                "Tokens: "
                f"prompt={getattr(usage, 'prompt_token_count', '?')} "
                f"output={getattr(usage, 'candidates_token_count', '?')}"
            )
        print(f"\nModel used: {model}")
        print("REAL API REQUEST SUCCEEDED")
        return 0

    except errors.APIError as exc:
        print(f"\nAPI ERROR {getattr(exc, 'code', '?')}: {getattr(exc, 'message', exc)}")
        if getattr(exc, "code", None) == 404:
            print(
                "Hint: the model ID may not exist for this key. "
                "Run with --list-models and update GEMINI_MODEL in backend/.env."
            )
        elif getattr(exc, "code", None) in (401, 403):
            print("Hint: check that the key is valid and the Generative Language API is enabled.")
        elif getattr(exc, "code", None) == 429:
            print("Hint: free-tier quota reached; wait and retry.")
        return 1
    except Exception as exc:  # noqa: BLE001 - network failures
        print(f"\nREQUEST FAILED: {type(exc).__name__}: {exc}")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
