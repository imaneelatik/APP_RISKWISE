import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Calculator,
  Gauge,
  LineChart,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
  Wallet,
} from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { PerformanceChart } from '../components/charts/PerformanceChart';
import { RiskDistributionChart } from '../components/charts/RiskDistributionChart';
import { RiskGauge, riskLevelColors } from '../components/charts/RiskGauge';
import { PortfolioValueControl } from '../components/PortfolioValueControl';
import { simulatedMarket, SIMULATED_PERIOD } from '../data/marketData';
import { ASSETS } from '../data/portfolio';
import { RISK_ALERTS } from '../data/alerts';
import { usePortfolio } from '../context/PortfolioContext';
import {
  annualizedReturn,
  annualizedVolatility,
  assessRisk,
  herfindahlIndex,
  historicalVaR,
  maxDrawdown,
  performanceSeries,
} from '../lib/finance';
import {
  formatCompactMAD,
  formatMAD,
  formatPercent,
  formatSignedMAD,
  formatSignedPercentPoints,
  formatDate,
} from '../lib/format';
import { cn } from '../lib/utils';
import type { AlertSeverity } from '../types';

const RANGES = [
  { label: '1Y', days: 252 },
  { label: '2Y', days: 504 },
  { label: '3Y', days: 756 },
];

const SEVERITY_STYLES: Record<AlertSeverity, { icon: typeof ShieldAlert; ring: string; bg: string; text: string }> = {
  critical: { icon: ShieldAlert, ring: 'ring-rose-100', bg: 'bg-rose-50', text: 'text-rose-600' },
  warning: { icon: TriangleAlert, ring: 'ring-amber-100', bg: 'bg-amber-50', text: 'text-amber-600' },
  info: { icon: ShieldCheck, ring: 'ring-brand-100', bg: 'bg-brand-50', text: 'text-brand-600' },
};

export function Dashboard() {
  const { totalValue, scale } = usePortfolio();
  const [rangeDays, setRangeDays] = useState(252);

  const data = simulatedMarket;
  const returns = data.portfolioReturns;
  const values = useMemo(
    () => data.portfolioValues.map((value) => value * scale),
    [data.portfolioValues, scale],
  );

  const annualVol = useMemo(() => annualizedVolatility(returns), [returns]);
  const var95 = useMemo(
    () => historicalVaR(returns, 0.95, 1, totalValue),
    [returns, totalValue],
  );
  const var99 = useMemo(
    () => historicalVaR(returns, 0.99, 1, totalValue),
    [returns, totalValue],
  );
  const drawdown = useMemo(() => maxDrawdown(values), [values]);
  const risk = useMemo(
    () => assessRisk(annualVol, var95.varPercent, drawdown, herfindahlIndex(ASSETS)),
    [annualVol, var95.varPercent, drawdown],
  );
  const performance = useMemo(
    () => performanceSeries(data.dates, values, rangeDays),
    [data.dates, values, rangeDays],
  );

  const lastValue = values[values.length - 1];
  const previousValue = values[values.length - 2];
  const dayChange = lastValue - previousValue;
  const dayChangePercent = (dayChange / previousValue) * 100;

  const periodStart = performance[0]?.value ?? 1;
  const periodReturn = (lastValue / periodStart - 1) * 100;
  const periodAnnualized = annualizedReturn(performance.map((point) => point.value));
  const periodDrawdown = maxDrawdown(performance.map((point) => point.value));

  const riskTone = riskLevelColors(risk.level);
  // Only critical and warning alerts count as "open"; informational notes do not.
  const openAlerts = RISK_ALERTS.filter((alert) => alert.severity !== 'info').length;
  const riskBadgeTone =
    risk.level === 'Low'
      ? 'teal'
      : risk.level === 'Moderate'
        ? 'brand'
        : risk.level === 'High'
          ? 'amber'
          : 'rose';

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Overview"
        title="Risk dashboard"
        description="Consolidated view of portfolio exposure, downside risk and model monitoring. All figures are computed from the simulated 3-year return history."
        actions={
          <>
            <PortfolioValueControl />
            <Link to="/var-calculator">
              <Button variant="primary" icon={<Calculator size={15} />}>
                Run VaR analysis
              </Button>
            </Link>
          </>
        }
      />

      {/* Key indicators */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total portfolio value"
          value={formatMAD(totalValue)}
          icon={Wallet}
          accent="navy"
          trend={dayChangePercent}
          trendLabel="vs previous close"
          footer={`${formatSignedMAD(dayChange)} today · 8 holdings`}
        />
        <StatCard
          label="Value at Risk (VaR)"
          value={formatMAD(var95.varAmount)}
          icon={ShieldAlert}
          accent="blue"
          subtitle={`95% · 1 day · ${formatPercent(var95.varPercent, 2)} of portfolio`}
          footer="Historical simulation over 756 simulated days"
        />
        <StatCard
          label="Expected Shortfall (95%)"
          value={formatMAD(var95.esAmount)}
          icon={Activity}
          accent="teal"
          subtitle={`${formatPercent(var95.esPercent, 2)} of portfolio`}
          footer="Average loss in the worst 5% of days"
        />
        <StatCard
          label="Portfolio volatility"
          value={formatPercent(annualVol, 1)}
          icon={Gauge}
          accent="amber"
          subtitle="annualised"
          footer={`Daily volatility ${formatPercent(var95.dailyVolatility, 2)} · 252 trading days`}
        />
      </div>

      {/* Performance + risk level */}
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="flex flex-col xl:col-span-2">
          <CardHeader
            title="Portfolio performance"
            subtitle={`Simulated equity curve · ${formatDate(data.dates[0])} → ${formatDate(SIMULATED_PERIOD.end)}`}
            action={
              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
                {RANGES.map((range) => (
                  <button
                    key={range.label}
                    onClick={() => setRangeDays(range.days)}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-[11px] font-semibold transition',
                      rangeDays === range.days
                        ? 'bg-white text-navy-900 shadow-sm'
                        : 'text-slate-500 hover:text-slate-700',
                    )}
                  >
                    {range.label}
                  </button>
                ))}
              </div>
            }
          />
          <CardContent className="flex min-h-[300px] flex-1 flex-col pb-3">
            <PerformanceChart data={performance} height="100%" />
          </CardContent>
          <div className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100">
            <div className="px-5 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Period return
              </p>
              <p className="mt-0.5 text-sm font-bold text-ink-900">
                {formatSignedPercentPoints(periodReturn)}
              </p>
            </div>
            <div className="px-5 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Annualised return
              </p>
              <p className={cn('mt-0.5 text-sm font-bold', periodAnnualized >= 0 ? 'text-emerald-600' : 'text-rose-600')}>
                {formatSignedPercentPoints(periodAnnualized * 100, 1)}
              </p>
            </div>
            <div className="px-5 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Max drawdown
              </p>
              <p className="mt-0.5 text-sm font-bold text-ink-900">
                -{formatPercent(periodDrawdown, 1)}
              </p>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Risk level"
            subtitle="Composite score (0–100)"
            action={<Badge tone={riskBadgeTone} dot>{risk.level}</Badge>}
          />
          <CardContent>
            <RiskGauge score={risk.score} level={risk.level} />
            <p className={cn('-mt-1 text-center text-sm font-semibold', riskTone.text)}>
              {risk.headline}
            </p>
            <p className="mt-1.5 text-center text-[11px] leading-relaxed text-slate-500">
              {risk.summary}
            </p>

            <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
              {risk.factors.map((factor) => (
                <div key={factor.label}>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-[11px] font-medium text-slate-600">{factor.label}</p>
                    <p className="text-[10px] font-semibold text-slate-400">{factor.description}</p>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-500',
                        factor.score < 30
                          ? 'bg-teal-500'
                          : factor.score < 55
                            ? 'bg-brand-500'
                            : factor.score < 75
                              ? 'bg-amber-500'
                              : 'bg-rose-500',
                      )}
                      style={{ width: `${Math.max(4, factor.score)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <Link
              to="/reports"
              className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-2 text-[11px] font-semibold text-slate-600 transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700"
            >
              Full risk assessment
              <ArrowRight size={12} />
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Distribution + alerts */}
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="flex flex-col xl:col-span-2">
          <CardHeader
            title="Risk distribution"
            subtitle="Histogram of daily portfolio returns over the last 756 trading days"
            action={
              <div className="flex flex-wrap items-center gap-3 text-[10px] font-medium text-slate-500">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-sm bg-amber-400" /> VaR 95% ({formatPercent(var95.varPercent, 2)})
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-sm bg-rose-500" /> VaR 99% ({formatPercent(var99.varPercent, 2)})
                </span>
              </div>
            }
          />
          <CardContent className="flex min-h-[280px] flex-1 flex-col pb-2">
            <RiskDistributionChart
              returns={returns}
              var95={var95.varPercent}
              var99={var99.varPercent}
              height="100%"
            />
          </CardContent>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-slate-100 px-5 py-3 text-[11px] text-slate-500">
            <span>
              Worst day <strong className="font-semibold text-rose-600">{formatPercent(Math.min(...returns), 2)}</strong>
            </span>
            <span>
              Best day <strong className="font-semibold text-emerald-600">{formatPercent(Math.max(...returns), 2)}</strong>
            </span>
            <span>
              Positive days <strong className="font-semibold text-ink-900">{formatPercent(returns.filter((value) => value > 0).length / returns.length, 1)}</strong>
            </span>
            <span className="ml-auto text-[10px] text-slate-400">Simulated data</span>
          </div>
        </Card>

        <Card className="flex flex-col">
          <CardHeader
            title="Recent risk alerts"
            subtitle="Monitoring feed"
            action={<Badge tone="rose">{openAlerts} open</Badge>}
          />
          <div className="flex-1 divide-y divide-slate-100">
            {RISK_ALERTS.slice(0, 4).map((alert) => {
              const style = SEVERITY_STYLES[alert.severity];
              const Icon = style.icon;
              return (
                <div key={alert.id} className="flex gap-3 px-5 py-3.5">
                  <span className={cn('mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ring-1', style.bg, style.ring, style.text)}>
                    <Icon size={15} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold leading-snug text-ink-900">{alert.title}</p>
                      <span className="shrink-0 text-[9px] font-medium uppercase tracking-wide text-slate-400">
                        {alert.category}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                      {alert.description}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-400">{formatDate(alert.date)}</p>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="border-t border-slate-100 px-5 py-3">
            <Link
              to="/backtesting"
              className="flex items-center justify-between text-[11px] font-semibold text-brand-600 transition hover:text-brand-700"
            >
              Model validation & exceptions
              <LineChart size={13} />
            </Link>
          </div>
        </Card>
      </div>

      {/* Holdings snapshot */}
      <Card className="mt-4 overflow-hidden">
        <CardHeader
          title="Portfolio holdings"
          subtitle={`${ASSETS.length} positions · value tracked at ${formatMAD(totalValue)}`}
          action={<Badge tone="slate">Illustrative allocation</Badge>}
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-[10px] uppercase tracking-[0.1em] text-slate-400">
                <th className="px-5 py-2.5 font-semibold">Holding</th>
                <th className="px-5 py-2.5 font-semibold">Asset class</th>
                <th className="px-5 py-2.5 text-right font-semibold">Weight</th>
                <th className="px-5 py-2.5 text-right font-semibold">Market value</th>
                <th className="px-5 py-2.5 text-right font-semibold">Annual vol.</th>
                <th className="px-5 py-2.5 text-right font-semibold">Beta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {ASSETS.map((asset) => (
                <tr key={asset.id} className="transition hover:bg-slate-50/70">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: asset.color }} />
                      <div>
                        <p className="font-semibold leading-tight text-ink-900">{asset.name}</p>
                        <p className="text-[10px] font-medium text-slate-400">{asset.ticker}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-500">{asset.assetClass}</td>
                  <td className="px-5 py-3 whitespace-nowrap text-right font-semibold tabular-nums text-ink-900">
                    {formatPercent(asset.weight, 1)}
                  </td>
                  <td className="px-5 py-3 whitespace-nowrap text-right tabular-nums text-slate-600">
                    {formatCompactMAD(asset.weight * totalValue)}
                  </td>
                  <td className="px-5 py-3 whitespace-nowrap text-right tabular-nums text-slate-600">
                    {formatPercent(asset.annualVolatility, 1)}
                  </td>
                  <td className="px-5 py-3 whitespace-nowrap text-right tabular-nums text-slate-600">
                    {asset.beta.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="mt-4 text-[10px] leading-relaxed text-slate-400">
        Illustrative portfolio and simulated market data (seed-based, reproducible). Risk measures are
        computed with the formulas documented in the source code; this dashboard is an academic
        demonstration and does not constitute investment advice.
      </p>
    </div>
  );
}
