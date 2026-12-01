import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  CalendarRange,
  CheckCircle2,
  FlaskConical,
  Info,
  LineChart,
  ShieldX,
  Target,
  XCircle,
} from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Field, SelectInput } from '../components/ui/Field';
import { PortfolioValueControl } from '../components/PortfolioValueControl';
import { BacktestChart } from '../components/charts/BacktestChart';
import { simulatedMarket } from '../data/marketData';
import { usePortfolio } from '../context/PortfolioContext';
import { binomialConfidenceInterval, runBacktest } from '../lib/finance';
import {
  formatDate,
  formatMAD,
  formatPercent,
  formatPercentPoints,
  formatSignedMAD,
} from '../lib/format';
import { cn } from '../lib/utils';
import type { ConfidenceLevel } from '../types';

const CONFIDENCE_OPTIONS: { value: ConfidenceLevel; label: string }[] = [
  { value: 0.9, label: '90% confidence' },
  { value: 0.95, label: '95% confidence' },
  { value: 0.99, label: '99% confidence' },
];

const WINDOW_OPTIONS = [
  { value: 125, label: '125 days (6 months)' },
  { value: 250, label: '250 days (1 year)' },
  { value: 500, label: '500 days (2 years)' },
];

export function Backtesting() {
  const { totalValue } = usePortfolio();
  const [confidence, setConfidence] = useState<ConfidenceLevel>(0.95);
  const [window, setWindow] = useState(250);

  const result = useMemo(
    () =>
      runBacktest(
        simulatedMarket.portfolioReturns,
        simulatedMarket.dates,
        confidence,
        totalValue,
        window,
      ),
    [confidence, totalValue, window],
  );

  const expectedExceptions = result.observations * result.expectedRate;
  const recentViolations = [...result.points]
    .filter((point) => point.violation)
    .reverse()
    .slice(0, 10);

  const averageExceptionLoss =
    result.violations > 0
      ? result.points
          .filter((point) => point.violation)
          .reduce((sum, point) => sum + Math.abs(point.actualReturn), 0) / result.violations
      : 0;

  const passes = result.verdict === 'pass';
  const firstDate = result.points[0]?.date;
  const lastDate = result.points[result.points.length - 1]?.date;
  const rateBand = binomialConfidenceInterval(result.violations, result.observations, 0.95);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Risk analytics"
        title="VaR backtesting"
        description="Validate the VaR model against realised returns. Each day's forecast is estimated on the preceding window only, then compared with the actual portfolio loss."
        actions={<PortfolioValueControl />}
      />

      {/* Configuration */}
      <Card className="mb-4">
        <div className="flex flex-wrap items-end gap-4 px-5 py-4">
          <Field label="Confidence level" className="w-full sm:w-56">
            <SelectInput
              value={confidence}
              onChange={(event) => setConfidence(Number(event.target.value) as ConfidenceLevel)}
            >
              {CONFIDENCE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label="Estimation window" className="w-full sm:w-56">
            <SelectInput value={window} onChange={(event) => setWindow(Number(event.target.value))}>
              {WINDOW_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </SelectInput>
          </Field>
          <div className="sm:ml-auto">
            <p className="label-caps mb-1">Out-of-sample period</p>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-900">
              <CalendarRange size={14} className="text-slate-400" />
              {firstDate ? formatDate(firstDate) : '—'} → {lastDate ? formatDate(lastDate) : '—'}
            </p>
          </div>
        </div>
      </Card>

      {/* Statistics */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Observations"
          value={result.observations.toLocaleString('en-US')}
          icon={LineChart}
          accent="navy"
          subtitle="out-of-sample days"
          footer={`Rolling ${window}-day historical VaR`}
        />
        <StatCard
          label="VaR exceptions"
          value={String(result.violations)}
          icon={ShieldX}
          accent="rose"
          subtitle={`expected ${expectedExceptions.toFixed(1)}`}
          footer={`Average exception loss ${formatPercent(averageExceptionLoss, 2)}`}
        />
        <StatCard
          label="Violation rate"
          value={formatPercent(result.violationRate, 2)}
          icon={Target}
          accent="amber"
          subtitle={`vs ${formatPercent(result.expectedRate, 1)} expected`}
          footer={`95% binomial band ${formatPercent(rateBand.lower, 1)} – ${formatPercent(rateBand.upper, 1)}`}
        />
        <StatCard
          label="Kupiec p-value"
          value={result.kupiecPValue.toFixed(3)}
          icon={FlaskConical}
          accent="teal"
          subtitle={`LR statistic ${result.kupiecLR.toFixed(2)}`}
          footer="Unconditional coverage test (1 degree of freedom)"
        />
      </div>

      {/* Verdict */}
      <div
        className={cn(
          'mt-4 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center',
          passes ? 'border-emerald-200 bg-emerald-50/70' : 'border-rose-200 bg-rose-50/70',
        )}
      >
        <span
          className={cn(
            'grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white',
            passes ? 'bg-emerald-500' : 'bg-rose-500',
          )}
        >
          {passes ? <CheckCircle2 size={19} /> : <XCircle size={19} />}
        </span>
        <div className="flex-1">
          <p className={cn('text-sm font-semibold', passes ? 'text-emerald-900' : 'text-rose-900')}>
            {passes ? 'Model validated — coverage is statistically acceptable' : 'Model rejected — VaR is mis-calibrated'}
          </p>
          <p className={cn('mt-0.5 text-[11px] leading-relaxed', passes ? 'text-emerald-800/90' : 'text-rose-800/90')}>
            {result.violations} exceptions over {result.observations} days ({formatPercent(result.violationRate, 2)})
            versus {expectedExceptions.toFixed(1)} expected at {Math.round(confidence * 100)}%. The Kupiec
            likelihood-ratio statistic is {result.kupiecLR.toFixed(2)} with a p-value of{' '}
            {result.kupiecPValue.toFixed(3)} — the null hypothesis of correct coverage is{' '}
            {passes ? 'not rejected' : 'rejected'} at the 5% significance level.
          </p>
        </div>
        <Badge tone={passes ? 'emerald' : 'rose'} dot className="self-start sm:self-center">
          {passes ? 'Pass' : 'Fail'}
        </Badge>
      </div>

      {/* Chart */}
      <Card className="mt-4">
        <CardHeader
          title="Realised losses vs VaR forecast"
          subtitle={`${Math.round(confidence * 100)}% one-day VaR · rolling ${window}-day estimation window`}
          action={
            <Badge tone={result.violations > 0 ? 'rose' : 'emerald'}>
              <AlertTriangle size={11} /> {result.violations} exceptions
            </Badge>
          }
        />
        <CardContent className="pb-3">
          <BacktestChart points={result.points} confidence={confidence} height={330} />
        </CardContent>
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        {/* Exception log */}
        <Card className="xl:col-span-2 overflow-hidden">
          <CardHeader
            title="Exception log"
            subtitle="Most recent days where the realised loss exceeded the VaR forecast"
            action={<Badge tone="slate">Showing {recentViolations.length} of {result.violations}</Badge>}
          />
          {recentViolations.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
              <BadgeCheck size={26} className="text-emerald-500" />
              <p className="text-sm font-semibold text-ink-900">No exceptions in this period</p>
              <p className="max-w-sm text-[11px] text-slate-500">
                The VaR limit was never breached. Consider checking whether the model is too conservative.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] uppercase tracking-[0.1em] text-slate-400">
                    <th className="px-5 py-2.5 font-semibold">Date</th>
                    <th className="px-5 py-2.5 text-right font-semibold">Realised return</th>
                    <th className="px-5 py-2.5 text-right font-semibold">Realised P&L</th>
                    <th className="px-5 py-2.5 text-right font-semibold">VaR limit</th>
                    <th className="px-5 py-2.5 text-right font-semibold">Excess loss</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {recentViolations.map((point) => {
                    const excess = Math.abs(point.actualPnL) - point.varAmount;
                    return (
                      <tr key={point.date} className="bg-rose-50/20 transition hover:bg-rose-50/50">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2">
                            <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                            <span className="text-xs font-semibold text-ink-900">{formatDate(point.date)}</span>
                          </div>
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap text-right font-semibold tabular-nums text-rose-600">
                          {formatPercentPoints(point.actualReturn * 100, 2)}
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap text-right tabular-nums text-slate-600">
                          {formatSignedMAD(point.actualPnL)}
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap text-right tabular-nums text-slate-600">
                          -{formatMAD(point.varAmount)}
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap text-right font-semibold tabular-nums text-rose-600">
                          -{formatMAD(excess)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* Methodology */}
        <Card>
          <CardHeader
            title="How the test works"
            subtitle="Kupiec proportion-of-failures test"
            action={<Info size={15} className="text-slate-400" />}
          />
          <CardContent className="space-y-3 text-[11px] leading-relaxed text-slate-600">
            <p>
              For every day <em>t</em>, the model estimates a one-day VaR using only the previous{' '}
              {window} returns (no look-ahead bias). The realised return is then compared with the
              forecast.
            </p>
            <p>
              A violation (exception) occurs when the realised loss exceeds VaR. Under a correctly
              calibrated model, the expected violation rate equals {formatPercent(result.expectedRate, 0)}.
            </p>
            <div className="rounded-xl bg-slate-50 p-3 font-mono text-[10px] leading-relaxed text-slate-700">
              LR = −2 ln[ (1−p)<sup>n−x</sup> p<sup>x</sup> ]<br />
              &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;+ 2 ln[ (1−x/n)<sup>n−x</sup> (x/n)<sup>x</sup> ]
            </div>
            <p>
              The statistic follows a χ²(1) distribution. A p-value above 0.05 means the null hypothesis
              of correct coverage cannot be rejected.
            </p>
            <div className="rounded-xl border border-amber-200/70 bg-amber-50/60 p-3 text-[10px] leading-relaxed text-amber-800">
              <p className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle size={12} /> Interpretation caveats
              </p>
              <p className="mt-1">
                Passing the test does not prove the model is correct: violations cluster during stress
                periods and the test has limited power on short samples. Use it together with stress
                testing and expert judgement.
              </p>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-[10px]">
              <span className="text-slate-500">Data source</span>
              <span className="font-semibold text-slate-700">Simulated returns · 756 days</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <p className="mt-4 text-[10px] leading-relaxed text-slate-400">
        Backtesting uses historical simulation with a rolling window. Monetary values are scaled to the
        current portfolio value; the simulated return history is illustrative and reproducible.
      </p>
    </div>
  );
}
