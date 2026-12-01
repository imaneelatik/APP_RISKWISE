# RISKWISE — Financial Risk Management Dashboard

RISKWISE is a modern market-risk analytics front-end built as an academic project for an
ENCG finance student. It implements the standard market-risk toolkit — Value at Risk,
Expected Shortfall, stress testing and VaR backtesting — on a clearly labelled, reproducible
**simulated** portfolio.

> **Academic disclaimer** — the portfolio, prices and return series are simulated for
> demonstration. RISKWISE is not investment advice and must not be used for trading decisions.

## Stack

| Layer      | Technology                                  |
| ---------- | ------------------------------------------- |
| UI         | React 18 + TypeScript                       |
| Build      | Vite 5                                      |
| Styling    | Tailwind CSS 3.4                            |
| Charts     | Recharts 2                                  |
| Icons      | Lucide React                                |
| Routing    | React Router 6                              |
| PDF export | Browser print stylesheet (`window.print`) — A4 layout |
| AI backend | FastAPI + official `google-genai` SDK (optional, Python) |

## Getting started

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # type-check + production build
npm run preview   # preview the production build
npm test          # 83 unit tests (Vitest)
npm run test:watch
```

Node.js 18+ is required. In this workspace a portable Node 22 toolchain is available in
`.tools/`; `run.cmd` prepends it to `PATH` automatically on Windows.

## AI assistant backend (optional)

The financial app runs on its own. The Gemini assistant is a separate FastAPI
service in `backend/`; the browser never receives the API key.

```powershell
cd backend
copy .env.example .env          # then paste your key
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

`GEMINI_API_KEY` and `GEMINI_MODEL` are read from `backend/.env` only. The Vite
dev server proxies `/api` to `http://127.0.0.1:8000`, so front-end code can call
`/api/chat` without any secret. Free-tier AI Studio keys work; the project never
calls a billing API.

Full setup, endpoint contracts, tests and troubleshooting: [`backend/README.md`](backend/README.md).

## Features

### 1. Dashboard (`/`)
- Total portfolio value with daily P&L and editable portfolio amount
- One-day 95% VaR and Expected Shortfall (historical simulation)
- Annualised volatility, drawdown and period performance
- Composite risk score / gauge (volatility, tail risk, drawdown, concentration)
- Portfolio equity curve (1Y / 2Y / 3Y), return histogram with VaR thresholds
- Recent risk alerts and holdings snapshot

### 2. VaR Calculator (`/var-calculator`)
- Three methods: historical simulation, parametric variance–covariance, Monte Carlo (10,000 paths)
- Confidence levels 90 / 95 / 99%, horizons 1 and 10 days
- Portfolio value input, method comparison, ES, interpretation and methodology notes

### 3. Stress Testing (`/stress-testing`)
- Market crash, interest-rate +200 bp and equity decline −20% scenarios
- Bond re-pricing through modified duration and convexity: `ΔP/P ≈ −D·Δy + ½·C·Δy²`
- Asset-level impact table, scenario comparison and a custom scenario builder (sliders)

### 4. Backtesting (`/backtesting`)
- Rolling-window historical VaR with no look-ahead bias
- Violation log, violation rate with a 95% binomial band, Kupiec proportion-of-failures test and p-value
- Realised returns versus VaR forecast chart with highlighted exceptions

### 5. Risk Reports (`/reports`)
- Executive summary generated from the live calculations
- Key risk indicators with internal limits and status
- VaR matrix (confidence × horizon × method), stress-test and backtest summaries
- **Export PDF** (print dialog → Save as PDF) and **CSV** export

## Project structure

```
src/
├── components/
│   ├── charts/          Recharts wrappers and the risk gauge
│   ├── layout/          Sidebar, top bar, application shell
│   ├── ui/              Reusable primitives (Card, StatCard, Badge, Button, fields)
│   └── PortfolioValueControl.tsx
├── config/navigation.ts   Navigation and page metadata
├── context/              Portfolio value context
├── data/
│   ├── marketData.ts     Seeded simulation of 756 business days
│   ├── portfolio.ts      Illustrative 8-position portfolio
│   ├── stressScenarios.ts
│   └── alerts.ts
├── lib/
│   ├── finance.ts        VaR, ES, volatility, backtesting, stress, risk scoring
│   ├── __tests__/        Vitest suites for every financial formula
│   ├── format.ts         MAD / percentage / date formatting
│   └── download.ts       CSV export
├── pages/                Dashboard, VaR, Stress, Backtesting, Reports
└── types/                Shared domain types

scripts/
└── ui-audit.mjs          Puppeteer smoke test of navigation and controls
```

## Financial methodology (implemented in `src/lib/finance.ts`)

All formulas are commented in the source code.

- **Historical VaR** — empirical quantile of the return distribution:
  `VaR = −Quantile_{1−α}(r) × V`. The 10-day horizon compounds overlapping 10-day windows.
- **Parametric VaR** — `VaR = z_α · σ · √h − μ · h`; normal ES:
  `ES = σ√h · φ(z)/(1−α) − μh`.
- **Monte Carlo** — 10,000 seeded normal paths compounded over the horizon.
- **Expected Shortfall** — average loss of observations beyond the VaR threshold.
- **Volatility** — sample standard deviation of daily returns × √252.
- **Backtesting** — day-by-day rolling 250-day estimation window; violations counted when the
  realised loss exceeds VaR. Kupiec LR statistic with χ²(1) p-value via `erfc`, plus a Wald
  95% binomial band around the observed violation rate.
- **Risk score** — 40% volatility, 30% tail risk, 18% drawdown, 12% concentration (HHI).
- **Stress testing** — direct price shocks plus duration/convexity bond re-pricing.

## Testing

`npm test` runs 83 unit tests in seven suites. They check the engine against
hand-computed and closed-form references rather than against its own output:

| Suite | What it verifies |
| ----- | ---------------- |
| `statistics` | mean, sample σ (n−1), type-7 quantiles, z-scores (0.90/0.95/0.975/0.99), φ, erfc, χ²(1) p-values |
| `var` | historical quantile & ES on a hand-checked sample, parametric `zσ√h − μh` and normal ES, Monte Carlo reproducibility and convergence, horizon compounding, unit consistency |
| `backtest` | rolling window, no look-ahead bias, strict violation test, Kupiec LR closed form (x = 0, x = n), binomial band |
| `stress` | duration/convexity re-pricing, aggregation, sign convention (loss positive, hedge gain negative), zero-value guard |
| `portfolio` | drawdown, CAGR, Sharpe, HHI, risk score bounds and monotonicity, histogram and chart helpers |
| `marketData` | 756 business days, weighted portfolio returns, equity-curve reconciliation, calibration and fat tails |
| `format` | MAD, percentage and percentage-point formatting (unit conventions) |

A browser-level smoke test is also provided. With the dev server running:

```bash
node scripts/ui-audit.mjs
```

It drives the installed Chrome through Puppeteer and checks 30 behaviours (navigation,
confidence/horizon switches, method switching, portfolio input, all four stress scenarios,
slider interaction, backtest selectors, print/PDF, 404 page, mobile overflow, console errors).

## Data note

`src/data/marketData.ts` generates a deterministic 3-year history using a seeded Mulberry32
PRNG, a single-factor market model (`r_i = β_i·r_m + ε_i`) and occasional negative jumps to
reproduce fat tails. Changing the seed produces a different but equally reproducible dataset.

## License

Academic use. No warranty.
