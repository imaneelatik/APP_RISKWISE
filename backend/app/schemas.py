"""
Request/response contracts for the AI endpoints.

Design rule: the Python backend NEVER recomputes financial risk. The audited
TypeScript engine (`src/lib/finance.ts`) stays the single source of truth; the
front-end sends a snapshot of its results, and Gemini only explains them.

Unit convention (identical to the TypeScript engine):
  * percentages and rates are decimals  -> 0.0105 means 1.05%
  * VaR and Expected Shortfall are POSITIVE loss magnitudes
  * monetary amounts are expressed in `currency` (MAD by default)
"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

RiskMethod = Literal["historical", "parametric", "monteCarlo"]
RiskLevel = Literal["Low", "Moderate", "High", "Very High"]


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=8000)


class Holding(BaseModel):
    ticker: str = Field(min_length=1, max_length=16)
    weight: float = Field(ge=0, le=1, description="Share of the portfolio, decimal.")


class StressSummary(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    # Positive = loss, negative = gain, exactly like the front-end.
    loss_percent: float = Field(ge=-1, le=1)


class BacktestSummary(BaseModel):
    violations: int = Field(ge=0)
    observations: int = Field(ge=1)
    expected_rate: float = Field(ge=0, le=1)


class RiskSnapshot(BaseModel):
    """A validated copy of the numbers already displayed in the application."""

    model_config = ConfigDict(extra="ignore")

    portfolio_value: float = Field(gt=0, le=1_000_000_000_000)
    currency: str = Field(default="MAD", min_length=1, max_length=8)

    confidence: float = Field(ge=0.5, le=0.999, description="e.g. 0.95 for 95%.")
    horizon_days: int = Field(ge=1, le=250)
    method: RiskMethod | None = None

    var_percent: float = Field(ge=0, le=1)
    var_amount: float = Field(ge=0)
    es_percent: float = Field(ge=0, le=1)
    es_amount: float = Field(ge=0)

    annual_volatility: float = Field(ge=0, le=5)
    annual_return: float | None = Field(default=None, ge=-1, le=10)
    max_drawdown: float | None = Field(default=None, ge=0, le=1)
    risk_score: int | None = Field(default=None, ge=0, le=100)
    risk_level: RiskLevel | None = None

    backtest: BacktestSummary | None = None
    top_holdings: list[Holding] = Field(default_factory=list, max_length=20)
    stress_scenarios: list[StressSummary] = Field(default_factory=list, max_length=20)

    # Hard guard: the assistant must always describe simulated data.
    data_source: Literal["simulated"] = "simulated"

    @model_validator(mode="after")
    def check_internal_consistency(self) -> "RiskSnapshot":
        # By construction ES >= VaR. A violation means the caller mixed units
        # (e.g. sent 1.05 instead of 0.0105) or swapped the two fields.
        if self.es_percent + 1e-9 < self.var_percent:
            raise ValueError("es_percent must be greater than or equal to var_percent")

        # Percentages and amounts must describe the same loss.
        # Tolerance covers rounding to whole currency units on the client.
        expected = self.portfolio_value * self.var_percent
        if abs(self.var_amount - expected) > max(1.0, 0.01 * expected):
            raise ValueError(
                "var_amount is inconsistent with portfolio_value * var_percent "
                f"(expected about {expected:.0f} {self.currency})"
            )

        expected_es = self.portfolio_value * self.es_percent
        if abs(self.es_amount - expected_es) > max(1.0, 0.01 * expected_es):
            raise ValueError(
                "es_amount is inconsistent with portfolio_value * es_percent "
                f"(expected about {expected_es:.0f} {self.currency})"
            )
        return self


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=30)
    risk_snapshot: RiskSnapshot | None = None

    @model_validator(mode="after")
    def last_message_must_be_from_user(self) -> "ChatRequest":
        if self.messages[-1].role != "user":
            raise ValueError("the last message must have role 'user'")
        return self


class ChatResponse(BaseModel):
    reply: str
    model: str
    used_risk_context: bool


class RiskAnalysisRequest(BaseModel):
    risk_snapshot: RiskSnapshot
    focus: str | None = Field(
        default=None,
        max_length=500,
        description="Optional angle, e.g. 'board summary' or 'explain VaR to a student'.",
    )


class RiskAnalysis(BaseModel):
    """Schema Gemini must fill; also the body of /api/risk-analysis."""

    headline: str = Field(description="One sentence, at most 12 words.")
    summary: str = Field(description="Two to four short paragraphs of plain text.")
    key_risks: list[str] = Field(description="Three to five concrete risks, each one sentence.")
    recommendations: list[str] = Field(
        description="Three to five monitoring or mitigation actions, each one sentence."
    )
    data_caveat: str = Field(description="One sentence reminding the reader the data is simulated.")


class RiskAnalysisResponse(RiskAnalysis):
    model: str
