"""Prompt tests: units, completeness and the anti-hallucination rules."""

from app.prompts import (
    SYSTEM_INSTRUCTION,
    build_analysis_instruction,
    build_system_instruction,
    format_risk_context,
)
from app.schemas import RiskSnapshot

from conftest import RISK_SNAPSHOT


def test_context_states_the_data_is_simulated():
    context = format_risk_context(RiskSnapshot(**RISK_SNAPSHOT))
    assert "SIMULATED DATA" in context
    assert "not live market data" in context


def test_context_uses_readable_percentages_and_amounts():
    context = format_risk_context(RiskSnapshot(**RISK_SNAPSHOT))
    assert "1.05% of the portfolio" in context
    assert "MAD 13,135" in context
    assert "1.46% = MAD 18,244" in context
    assert "10.34%" in context


def test_context_explains_the_sign_convention():
    context = format_risk_context(RiskSnapshot(**RISK_SNAPSHOT))
    assert "positive number = potential loss" in context
    assert "positive = loss" in context


def test_context_includes_backtest_holdings_and_stress():
    context = format_risk_context(RiskSnapshot(**RISK_SNAPSHOT))
    assert "26 violations over 506" in context
    assert "ATW 17.00%" in context
    assert "Market crash: 19.29% of portfolio value loss" in context


def test_context_omits_optional_fields_instead_of_printing_none():
    minimal = {
        "portfolio_value": 1_000_000,
        "confidence": 0.99,
        "horizon_days": 10,
        "var_percent": 0.02,
        "var_amount": 20_000,
        "es_percent": 0.03,
        "es_amount": 30_000,
        "annual_volatility": 0.15,
    }
    context = format_risk_context(RiskSnapshot(**minimal))
    assert "None" not in context
    assert "Annualised return" not in context
    assert "Maximum drawdown" not in context


def test_system_instruction_forbids_inventing_figures():
    assert "Never invent" in SYSTEM_INSTRUCTION
    assert "not investment advice" in SYSTEM_INSTRUCTION
    assert "SIMULATED" in SYSTEM_INSTRUCTION


def test_system_instruction_without_snapshot_asks_for_one():
    instruction = build_system_instruction(None)
    assert "No portfolio snapshot was supplied" in instruction


def test_analysis_instruction_includes_focus():
    instruction = build_analysis_instruction(RiskSnapshot(**RISK_SNAPSHOT), "board summary")
    assert "board summary" in instruction
    assert "MAD 13,135" in instruction
