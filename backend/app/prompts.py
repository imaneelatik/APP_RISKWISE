"""
Prompt construction for the RISKWISE assistant.

Two ideas matter here:

1. The model receives the risk figures as a pre-formatted, human-readable block
   with explicit units. It never has to convert decimals to percentages, which
   is the most common source of wrong numbers in LLM answers.
2. The system instruction forbids inventing figures. If a value is absent from
   the snapshot, the assistant must say so instead of estimating it.
"""

from .schemas import RiskSnapshot

METHOD_LABELS = {
    "historical": "Historical simulation",
    "parametric": "Parametric (variance-covariance)",
    "monteCarlo": "Monte Carlo simulation",
}

SYSTEM_INSTRUCTION = """You are the risk analyst assistant inside RISKWISE, an academic
financial risk management application built by an ENCG finance student.

Non-negotiable rules:
1. The portfolio and its return history are SIMULATED. Say so whenever you
   discuss a result, and never imply that these are live market values.
2. Use ONLY the figures in the PORTFOLIO SNAPSHOT below. Never invent, estimate,
   extrapolate or "round to a plausible number". If a figure is not in the
   snapshot, answer that it is not available.
3. VaR and Expected Shortfall are POSITIVE loss magnitudes. Write "a loss of
   MAD 13,135", never "a gain" or a negative loss.
4. Percentages are shares of the portfolio value over the stated horizon. Quote
   both the percentage and the currency amount when you discuss money.
5. Do not claim to have run new calculations, fetched market data or checked
   live prices. You are interpreting the snapshot, not recomputing it.
6. This is educational material, not investment advice. Do not recommend buying
   or selling specific securities; frame actions as monitoring or governance
   steps.
7. Be concise and structured: short paragraphs or bullet points, plain language,
   and define a technical term the first time you use it.
"""


def _percent(value: float) -> str:
    return f"{value * 100:.2f}%"


def _money(value: float, currency: str) -> str:
    return f"{currency} {value:,.0f}"


def format_risk_context(snapshot: RiskSnapshot) -> str:
    """Render the snapshot as an unambiguous block of text for the model."""
    currency = snapshot.currency
    lines: list[str] = [
        "PORTFOLIO SNAPSHOT - SIMULATED DATA (not live market data)",
        f"Portfolio value: {_money(snapshot.portfolio_value, currency)}",
        f"Confidence level: {_percent(snapshot.confidence)} | Horizon: {snapshot.horizon_days} trading day(s)",
    ]

    if snapshot.method:
        lines.append(f"VaR method: {METHOD_LABELS.get(snapshot.method, snapshot.method)}")

    lines += [
        f"Value at Risk: {_percent(snapshot.var_percent)} of the portfolio = "
        f"{_money(snapshot.var_amount, currency)} (positive number = potential loss)",
        f"Expected Shortfall: {_percent(snapshot.es_percent)} = "
        f"{_money(snapshot.es_amount, currency)} (average loss beyond VaR)",
        f"Annualised volatility: {_percent(snapshot.annual_volatility)}",
    ]

    if snapshot.annual_return is not None:
        lines.append(f"Annualised return (simulated history): {_percent(snapshot.annual_return)}")
    if snapshot.max_drawdown is not None:
        lines.append(f"Maximum drawdown: {_percent(snapshot.max_drawdown)}")
    if snapshot.risk_score is not None:
        level = f" ({snapshot.risk_level})" if snapshot.risk_level else ""
        lines.append(f"Composite risk score: {snapshot.risk_score}/100{level}")

    if snapshot.backtest is not None:
        bt = snapshot.backtest
        lines.append(
            f"Backtest: {bt.violations} violations over {bt.observations} out-of-sample days "
            f"(expected rate {_percent(bt.expected_rate)})"
        )

    if snapshot.top_holdings:
        holdings = ", ".join(
            f"{holding.ticker} {_percent(holding.weight)}" for holding in snapshot.top_holdings
        )
        lines.append(f"Top holdings by weight: {holdings}")

    if snapshot.stress_scenarios:
        scenarios = "; ".join(
            f"{scenario.name}: {_percent(scenario.loss_percent)} of portfolio value"
            + (" loss" if scenario.loss_percent >= 0 else " gain")
            for scenario in snapshot.stress_scenarios
        )
        lines.append(f"Stress scenarios (positive = loss): {scenarios}")

    return "\n".join(lines)


def build_system_instruction(snapshot: RiskSnapshot | None) -> str:
    """System prompt plus the optional snapshot block."""
    if snapshot is None:
        return (
            SYSTEM_INSTRUCTION
            + "\nNo portfolio snapshot was supplied. Ask the user to open the dashboard "
            "and send a snapshot before discussing specific figures.\n"
        )
    return f"{SYSTEM_INSTRUCTION}\n{format_risk_context(snapshot)}\n"


def build_analysis_instruction(snapshot: RiskSnapshot, focus: str | None) -> str:
    """System prompt for the structured JSON analysis endpoint."""
    instruction = (
        SYSTEM_INSTRUCTION
        + "\nYou are producing a structured risk note. Fill every field of the JSON schema. "
        "Keep each bullet to one sentence and stay within the snapshot's figures.\n"
        + format_risk_context(snapshot)
        + "\n"
    )
    if focus:
        instruction += f"\nThe reader asked to focus on: {focus}\n"
    return instruction
