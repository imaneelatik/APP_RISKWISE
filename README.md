# RISKWISE AI — Streamlit edition

This is a Streamlit port of the uploaded RISKWISE React/FastAPI project.

## Run locally
```bash
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
streamlit run streamlit_app.py
```

## Gemini setup
Create `.streamlit/secrets.toml` locally:
```toml
GEMINI_API_KEY = "YOUR_PRIVATE_KEY"
GEMINI_MODEL = "gemini-3.5-flash"
```
Do not commit this file. On Streamlit Community Cloud, add the same values in
App settings → Secrets.

## Deploy
Push the contents of this folder to a GitHub repository. In Streamlit Community
Cloud choose that repository, branch `main`, and main file
`streamlit_app.py`.

## Data notice
The app uses a deterministic simulated 756-trading-day portfolio history and
illustrative holdings. It is not live market data or investment advice.

## Scope
The Streamlit version includes Dashboard, all three VaR methods, expected
shortfall, scenario stress testing, historical backtesting with Kupiec test,
and Gemini AI chat. The original React project is not modified. Some original
React-only presentation elements and report-export features are not yet ported.
