# RISKWISE AI backend (FastAPI + Gemini)

Server-side bridge between the RISKWISE React app and Google Gemini.
The API key lives only here; the browser never receives it.

```
React (Vite :5173)
   │  POST /api/chat  ·  POST /api/risk-analysis   (no key)
   ▼
Vite dev proxy  ──►  FastAPI (:8000)
                        │  GEMINI_API_KEY (server-side only)
                        ▼
                   Google Gen AI API
```

## Why the backend does not compute VaR

The audited TypeScript engine in `src/lib/finance.ts` is the single source of
truth for every financial figure. The front-end sends a **validated snapshot**
of those results; Gemini only explains them.

This avoids two implementations of the same formula drifting apart, and it makes
the "never invent a number" rule enforceable: if a value is not in the snapshot,
the assistant must say it is unavailable.

`app/schemas.py` also rejects inconsistent snapshots (ES < VaR, an amount that
does not match `portfolio_value × var_percent`, percentages sent as 1.05 instead
of 0.0105, `data_source` other than `simulated`).

## Setup

The virtual environment is already created at `backend/.venv`.

```powershell
cd backend
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env
# edit .env and paste your key
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Interactive docs: <http://127.0.0.1:8000/api/docs>

## Configuring `backend/.env`

```ini
GEMINI_API_KEY=your_api_key_here
GEMINI_MODEL=gemini-3.5-flash
```

1. Create a key in [Google AI Studio](https://aistudio.google.com/apikey).
   The AI Studio key works on the **free tier**; no billing account is required
   and this project never calls a billing API.
2. Replace `your_api_key_here` with the key. Keep the line unquoted.
3. Keep the model ID exactly as returned by the API. If a request returns
   `404 model not found`, list the models available to your key:
   ```powershell
   .\.venv\Scripts\python.exe scripts\verify_gemini.py --list-models
   ```
   and put one of the returned IDs in `GEMINI_MODEL`.
4. Never commit `.env` — it is in `.gitignore`. `backend/.env.example` is the
   committed template.
5. Restart uvicorn after editing `.env` (settings are cached per process).

Optional settings (environment variables, defaults shown):

| Variable | Default | Purpose |
| --- | --- | --- |
| `GEMINI_TEMPERATURE` | `0.2` | Lower = more deterministic |
| `GEMINI_MAX_OUTPUT_TOKENS` | `1200` | Caps cost/latency |
| `GEMINI_TIMEOUT_SECONDS` | `60` | Per-request timeout |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Allowed browser origins |

## Endpoints

### `GET /api/health`
Never spends quota and never returns the key.

```json
{
  "status": "ok",
  "gemini_configured": true,
  "model": "gemini-3.5-flash",
  "data_mode": "simulated"
}
```

### `POST /api/chat`

```json
{
  "messages": [{ "role": "user", "content": "Explain my 1-day VaR." }],
  "risk_snapshot": {
    "portfolio_value": 1250000,
    "currency": "MAD",
    "confidence": 0.95,
    "horizon_days": 1,
    "method": "historical",
    "var_percent": 0.010508387621070262,
    "var_amount": 13135.484526337828,
    "es_percent": 0.014595594176232496,
    "es_amount": 18244.49272029062,
    "annual_volatility": 0.10337857615945485,
    "risk_score": 35,
    "risk_level": "Moderate",
    "data_source": "simulated"
  }
}
```

Response: `{ "reply": "...", "model": "...", "used_risk_context": true }`.

### `POST /api/risk-analysis`

Same snapshot, plus an optional `focus` string. Returns a JSON risk note:
`headline`, `summary`, `key_risks[]`, `recommendations[]`, `data_caveat`.

### Error contract

| Status | When |
| --- | --- |
| `422` | Invalid body / inconsistent snapshot |
| `429` | Free-tier quota or rate limit |
| `503` | `GEMINI_API_KEY` missing or still the placeholder |
| `400` | Unknown model ID or rejected request |
| `502` | Key rejected by Google, provider outage, unparsable output |

## Tests

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest
```

The suite is offline: a fake Gemini service is injected through FastAPI
dependency overrides. It covers validation, unit-consistency guards, error
mapping, prompt content and the guarantee that the key never appears in a
response.

## Verify against the real API

```powershell
cd backend
.\.venv\Scripts\python.exe scripts\verify_gemini.py
```

- exit `0` → a real request succeeded (the script prints the model reply)
- exit `1` → Google rejected the request (message and hint are printed)
- exit `2` → no key configured, nothing was sent

**Do not treat the integration as working until this script prints
`REAL API REQUEST SUCCEEDED`.**

## Free tier and billing

- The service only calls the Generative Language API through the official
  `google-genai` SDK. There is no billing, payment or Cloud resource call.
- Keep the key in a Google AI Studio project **without** Cloud Billing enabled
  to stay on the free tier.
- Free-tier quotas are low; `429` is expected under heavy testing. The app maps
  it to a clear message instead of retrying silently.

## Security notes

- `GEMINI_API_KEY` is a `SecretStr`, never logged, never returned, and redacted
  from provider error text before it reaches a client.
- CORS is restricted to the local Vite origins.
- Input limits: 30 messages, 8,000 characters each, 1,200 output tokens.
- This is a local academic project. Before deploying publicly, add
  authentication, per-user rate limiting and a proxy in front of the API.
