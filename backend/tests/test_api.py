"""API tests: validation, error mapping, secret hygiene and response shape."""

import copy

from app.config import Settings, get_settings
from app.main import app
from app.services.gemini import GeminiNotConfigured, GeminiUpstreamError

from conftest import ANALYSIS, RISK_SNAPSHOT


def snapshot(**overrides):
    data = copy.deepcopy(RISK_SNAPSHOT)
    data.update(overrides)
    return data


# --------------------------------------------------------------------- health
def test_health_reports_missing_key_without_leaking_anything(client):
    app.dependency_overrides[get_settings] = lambda: Settings(
        _env_file=None, gemini_api_key=None
    )
    response = client.get("/api/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["gemini_configured"] is False
    assert body["data_mode"] == "simulated"
    assert "api_key" not in response.text.lower()


def test_health_never_echoes_the_key(client):
    secret = "AIza" + "TESTKEY" * 6
    app.dependency_overrides[get_settings] = lambda: Settings(
        _env_file=None, gemini_api_key=secret
    )
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json()["gemini_configured"] is True
    assert secret not in response.text


def test_root_health_alias(client):
    app.dependency_overrides[get_settings] = lambda: Settings(
        _env_file=None, gemini_api_key=None
    )
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


# ----------------------------------------------------------------------- chat
def test_chat_returns_the_service_reply(client, use_service):
    response = client.post(
        "/api/chat",
        json={"messages": [{"role": "user", "content": "What is VaR?"}]},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["reply"] == "Simulated-data answer."
    assert body["used_risk_context"] is False
    assert body["model"]


def test_chat_forwards_the_snapshot(client, use_service):
    response = client.post(
        "/api/chat",
        json={
            "messages": [{"role": "user", "content": "Explain my risk."}],
            "risk_snapshot": snapshot(),
        },
    )

    assert response.status_code == 200
    assert response.json()["used_risk_context"] is True
    method, messages, forwarded = use_service.calls[0]
    assert method == "chat"
    assert forwarded.var_percent == RISK_SNAPSHOT["var_percent"]
    assert forwarded.portfolio_value == 1_250_000


def test_chat_requires_at_least_one_message(client):
    response = client.post("/api/chat", json={"messages": []})
    assert response.status_code == 422


def test_chat_rejects_blank_message(client):
    response = client.post(
        "/api/chat", json={"messages": [{"role": "user", "content": ""}]}
    )
    assert response.status_code == 422


def test_chat_rejects_more_than_thirty_messages(client):
    messages = [{"role": "user", "content": "hi"} for _ in range(31)]
    response = client.post("/api/chat", json={"messages": messages})
    assert response.status_code == 422


def test_chat_requires_the_last_turn_to_be_the_user(client):
    response = client.post(
        "/api/chat",
        json={
            "messages": [
                {"role": "user", "content": "Hi"},
                {"role": "assistant", "content": "Hello"},
            ]
        },
    )
    assert response.status_code == 422


def test_chat_returns_503_when_the_key_is_missing(client, use_service):
    use_service.error = GeminiNotConfigured("GEMINI_API_KEY is not configured.")

    response = client.post(
        "/api/chat", json={"messages": [{"role": "user", "content": "Hi"}]}
    )

    assert response.status_code == 503
    assert response.json()["code"] == "gemini_not_configured"


def test_chat_maps_rate_limit_to_429(client, use_service):
    use_service.error = GeminiUpstreamError("Free-tier quota reached.", 429)

    response = client.post(
        "/api/chat", json={"messages": [{"role": "user", "content": "Hi"}]}
    )

    assert response.status_code == 429
    assert response.json()["code"] == "gemini_upstream_error"


# --------------------------------------------------------------- risk analysis
def test_risk_analysis_returns_structured_fields(client, use_service):
    response = client.post("/api/risk-analysis", json={"risk_snapshot": snapshot()})

    assert response.status_code == 200
    body = response.json()
    assert body["headline"] == ANALYSIS.headline
    assert body["key_risks"] == ANALYSIS.key_risks
    assert body["data_caveat"]
    assert body["model"]


def test_risk_analysis_forwards_the_focus(client, use_service):
    response = client.post(
        "/api/risk-analysis",
        json={"risk_snapshot": snapshot(), "focus": "board summary"},
    )

    assert response.status_code == 200
    _, _, focus = use_service.calls[0]
    assert focus == "board summary"


def test_risk_analysis_requires_a_snapshot(client):
    response = client.post("/api/risk-analysis", json={})
    assert response.status_code == 422


# ---------------------------------------------------------- snapshot validation
def test_snapshot_rejects_es_below_var(client):
    response = client.post(
        "/api/risk-analysis",
        json={"risk_snapshot": snapshot(es_percent=0.005, es_amount=6250)},
    )
    assert response.status_code == 422


def test_snapshot_rejects_amount_inconsistent_with_percentage(client):
    response = client.post(
        "/api/risk-analysis",
        json={"risk_snapshot": snapshot(var_amount=1_000_000)},
    )
    assert response.status_code == 422


def test_snapshot_rejects_percentage_sent_as_percentage_points(client):
    # 1.05 instead of 0.0105 must not pass silently.
    response = client.post(
        "/api/risk-analysis",
        json={"risk_snapshot": snapshot(var_percent=1.05)},
    )
    assert response.status_code == 422


def test_snapshot_rejects_invalid_confidence(client):
    response = client.post(
        "/api/risk-analysis",
        json={"risk_snapshot": snapshot(confidence=1.5)},
    )
    assert response.status_code == 422


def test_snapshot_rejects_live_data_label(client):
    response = client.post(
        "/api/risk-analysis",
        json={"risk_snapshot": snapshot(data_source="live")},
    )
    assert response.status_code == 422


# --------------------------------------------------------------------- routes
def test_unknown_route_returns_404(client):
    assert client.get("/api/does-not-exist").status_code == 404


def test_openapi_schema_is_served(client):
    response = client.get("/api/openapi.json")
    assert response.status_code == 200
    assert "/api/chat" in response.json()["paths"]
