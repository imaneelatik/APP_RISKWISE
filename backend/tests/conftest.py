"""Shared pytest fixtures.

The tests never call Google: a fake service is injected through FastAPI's
dependency-override mechanism, so the suite runs offline and without a key.
"""

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.deps import get_gemini_service  # noqa: E402
from app.main import app  # noqa: E402
from app.schemas import RiskAnalysis  # noqa: E402

# Real figures produced by the audited TypeScript engine (MAD 1,250,000).
RISK_SNAPSHOT = {
    "portfolio_value": 1_250_000,
    "currency": "MAD",
    "confidence": 0.95,
    "horizon_days": 1,
    "method": "historical",
    "var_percent": 0.010508387621070262,
    "var_amount": 13135.484526337828,
    "es_percent": 0.014595594176232496,
    "es_amount": 18244.49272029062,
    "annual_volatility": 0.10337857615945485,
    "annual_return": 0.059675606010811455,
    "max_drawdown": 0.16309405549082867,
    "risk_score": 35,
    "risk_level": "Moderate",
    "backtest": {"violations": 26, "observations": 506, "expected_rate": 0.05},
    "top_holdings": [
        {"ticker": "ATW", "weight": 0.17},
        {"ticker": "IAM", "weight": 0.14},
    ],
    "stress_scenarios": [{"name": "Market crash", "loss_percent": 0.1929}],
    "data_source": "simulated",
}

ANALYSIS = RiskAnalysis(
    headline="Moderate risk with a concentrated equity exposure",
    summary="The simulated portfolio loses at most 1.05% on a normal day at 95% confidence.",
    key_risks=["42% of the portfolio sits in Moroccan equities."],
    recommendations=["Review the equity limit monthly."],
    data_caveat="All figures come from simulated data.",
)


class FakeGeminiService:
    def __init__(self, reply="Simulated-data answer.", analysis=ANALYSIS, error=None):
        self.reply = reply
        self.analysis = analysis
        self.error = error
        self.calls = []

    async def chat(self, messages, snapshot):
        if self.error is not None:
            raise self.error
        self.calls.append(("chat", messages, snapshot))
        return self.reply

    async def analyze_risk(self, snapshot, focus=None):
        if self.error is not None:
            raise self.error
        self.calls.append(("analysis", snapshot, focus))
        return self.analysis


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def fake_service():
    return FakeGeminiService()


@pytest.fixture
def use_service(client, fake_service):
    app.dependency_overrides[get_gemini_service] = lambda: fake_service
    return fake_service
