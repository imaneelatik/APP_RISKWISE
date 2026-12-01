import { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Calculator,
  CheckCircle2,
  Dices,
  History,
  Info,
  Sigma,
  Sparkles,
  TrendingDown,
} from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Field, SegmentedControl, TextInput } from '../components/ui/Field';
import { PortfolioValueControl } from '../components/PortfolioValueControl';
import { RiskDistributionChart } from '../components/charts/RiskDistributionChart';
import { simulatedMarket } from '../data/marketData';
import { usePortfolio } from '../context/PortfolioContext';
import {
  compareVaRMethods,
  computeVaR,
  historicalVaR,
  holdingPeriodReturns,
  METHOD_LABELS,
} from '../lib/finance';
import { formatMAD, formatPercent } from '../lib/format';
import { cn } from '../lib/utils';
import type { ConfidenceLevel, InvestmentHorizon, VarMethod } from '../types';

const METHODS: {
  id: VarMethod;
  icon: typeof History;
  title: string;
  tagline: string;
}[] = [
  {
    id: 'historical',
    icon: History,
    title: 'Historical simulation',
    tagline: 'Empirical quantile of the observed return history',
  },
  {
    id: 'parametric',
    icon: Sigma,
    title: 'Parametric VaR',
    tagline: 'Variance–covariance, normal return assumption',
  },
  {
    id: 'monteCarlo',
    icon: Dices,
    title: 'Monte Carlo simulation',
    tagline: '10,000 simulated return paths',
  },
];

export function VaRCalculator() {
  const { totalValue } = usePortfolio();
  const returns = simulatedMarket.portfolioReturns;

  const [method, setMethod] = useState<VarMethod>('historical');
  const [confidence, setConfidence] = useState<ConfidenceLevel>(0.95);
  const [horizon, setHorizon] = useState<InvestmentHorizon>(1);
  const [applied, setApplied] = useState({
    method: 'historical' as VarMethod,
    confidence: 0.95 as ConfidenceLevel,
    horizon: 1 as InvestmentHorizon,
  });
  const [running, setRunning] = useState(false);

  const result = useMemo(
    () =>
      computeVaR(
        applied.method,
        returns,
        applied.confidence,
        applied.horizon,
        totalValue,
      ),
    [applied, returns, totalValue],
  );

  const comparison = useMemo(
    () => compareVaRMethods(returns, applied.confidence, applied.horizon, totalValue),
    [applied.confidence, applied.horizon, totalValue, returns],
  );

  const var95Threshold = useMemo(
    () => historicalVaR(returns, 0.95, applied.horizon, totalValue).varPercent,
    [applied.horizon, totalValue, returns],
  );
  const var99Threshold = useMemo(
    () => historicalVaR(returns, 0.99, applied.horizon, totalValue).varPercent,
    [applied.horizon, totalValue, returns],
  );

  // The histogram must use the same horizon as the thresholds, otherwise the
  // reference lines and the bars would describe two different distributions.
  const distributionReturns = useMemo(
    () => holdingPeriodReturns(returns, applied.horizon),
    [returns, applied.horizon],
  );

  const isDirty =
    method !== applied.method ||
    confidence !== applied.confidence ||
    horizon !== applied.horizon;

  const runCalculation = () => {
    setRunning(true);
    window.setTimeout(() => {
      setApplied({ method, confidence, horizon });
      setRunning(false);
    }, 420);
  };

  const confidencePct = Math.round(applied.confidence * 100);
  const horizonLabel = applied.horizon === 1 ? 'one trading day' : 'ten trading days';
  const tailPct = 100 - confidencePct;
  const methodLabel = METHOD_LABELS[applied.method];

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Risk analytics"
        title="Value at Risk calculator"
        description="Estimate the maximum expected loss of the portfolio over a given horizon and confidence level, using three complementary methodologies."
        actions={<PortfolioValueControl />}
      />

      <div className="grid gap-4 xl:grid-cols-12">
        {/* ------------------------------ Parameters ------------------------------ */}
        <Card className="xl:col-span-4 xl:self-start">
          <CardHeader
            title="Parameters"
            subtitle="Configure the risk engine"
            action={<Badge tone="slate">Step 1</Badge>}
          />
          <CardContent className="space-y-5">
            <div>
              <p className="label-caps mb-2">Valuation method</p>
              <div className="space-y-2">
                {METHODS.map((option) => {
                  const Icon = option.icon;
                  const selected = method === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setMethod(option.id)}
                      className={cn(
                        'flex w-full items-start gap-3 rounded-xl border p-3 text-left transition',
                        selected
                          ? 'border-brand-500 bg-brand-50/60 ring-1 ring-brand-500'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50',
                      )}
                    >
                      <span
                        className={cn(
                          'mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg',
                          selected ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500',
                        )}
                      >
                        <Icon size={15} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-ink-900">{option.title}</span>
                          {selected ? <CheckCircle2 size={13} className="text-brand-600" /> : null}
                        </span>
                        <span className="mt-0.5 block text-[10px] leading-snug text-slate-500">
                          {option.tagline}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <Field label="Confidence level" hint="Probability that the loss will not exceed VaR.">
              <SegmentedControl
                options={[
                  { value: 0.9, label: '90%' },
                  { value: 0.95, label: '95%' },
                  { value: 0.99, label: '99%' },
                ]}
                value={confidence}
                onChange={(value) => setConfidence(value as ConfidenceLevel)}
              />
            </Field>

            <Field
              label="Investment horizon"
              hint="10-day figures use overlapping compounded returns (historical) or square-root-of-time scaling (parametric / Monte Carlo)."
            >
              <SegmentedControl
                options={[
                  { value: 1, label: '1 day' },
                  { value: 10, label: '10 days' },
                ]}
                value={horizon}
                onChange={(value) => setHorizon(value as InvestmentHorizon)}
              />
            </Field>

            <Field label="Portfolio value" hint="Monetary results are scaled linearly with this amount.">
              <TextInput prefix="MAD" value={totalValue.toLocaleString('en-US')} readOnly className="bg-slate-50 text-slate-600" />
            </Field>

            <Button
              onClick={runCalculation}
              loading={running}
              icon={<Calculator size={16} />}
              className="w-full"
            >
              {running ? 'Computing…' : 'Run calculation'}
            </Button>
            <p className={cn('text-center text-[10px]', isDirty ? 'font-medium text-amber-600' : 'text-slate-400')}>
              {isDirty ? 'Inputs changed — run to refresh the results.' : 'Results reflect the applied parameters.'}
            </p>
          </CardContent>
        </Card>

        {/* ------------------------------- Results -------------------------------- */}
        <div className="space-y-4 xl:col-span-8">
          <div className="relative overflow-hidden rounded-2xl bg-navy-900 p-6 text-white shadow-lifted">
            <div
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_90%_at_85%_0%,rgba(20,184,166,0.28),transparent),radial-gradient(60%_80%_at_0%_100%,rgba(37,99,235,0.35),transparent)]"
              aria-hidden="true"
            />
            <div className="relative">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                    Value at Risk · {confidencePct}% · {applied.horizon}-day
                  </p>
                  <p className="mt-2 text-[38px] font-extrabold leading-none tracking-tight">
                    {formatMAD(result.varAmount)}
                  </p>
                  <p className="mt-2 text-xs text-slate-300">
                    <span className="font-semibold text-teal-300">{formatPercent(result.varPercent, 2)}</span>{' '}
                    of the portfolio value ({formatMAD(totalValue)})
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[10px] font-semibold text-slate-200 ring-1 ring-inset ring-white/15">
                  <BadgeCheck size={13} className="text-teal-300" />
                  {methodLabel}
                </span>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { label: 'Confidence', value: `${confidencePct}%` },
                  { label: 'Horizon', value: applied.horizon === 1 ? '1 day' : '10 days' },
                  { label: 'Expected Shortfall', value: formatMAD(result.esAmount) },
                  { label: 'Observations', value: result.simulations ? `${result.simulations.toLocaleString('en-US')} paths` : `${result.observations} days` },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl bg-white/[0.06] px-3 py-2.5 ring-1 ring-inset ring-white/10">
                    <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                      {item.label}
                    </p>
                    <p className="mt-0.5 truncate text-xs font-semibold text-white">{item.value}</p>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex gap-2 rounded-xl bg-white/[0.06] p-3 ring-1 ring-inset ring-white/10">
                <Info size={14} className="mt-0.5 shrink-0 text-teal-300" />
                <p className="text-[11px] leading-relaxed text-slate-300">
                  At the <strong className="text-white">{confidencePct}% confidence level</strong>, the
                  portfolio is expected not to lose more than{' '}
                  <strong className="text-white">{formatMAD(result.varAmount)}</strong> over {horizonLabel}. In
                  the worst {tailPct}% of outcomes, the average loss is{' '}
                  <strong className="text-white">{formatMAD(result.esAmount)}</strong>.
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {[
              {
                label: 'Expected Shortfall',
                value: formatMAD(result.esAmount),
                sub: `${formatPercent(result.esPercent, 2)} · mean tail loss`,
              },
              {
                label: 'Daily volatility',
                value: formatPercent(result.dailyVolatility, 2),
                sub: 'standard deviation of daily returns',
              },
              {
                label: 'Annualised volatility',
                value: formatPercent(result.annualVolatility, 1),
                sub: 'daily σ × √252',
              },
            ].map((item) => (
              <Card key={item.label} className="p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{item.label}</p>
                <p className="mt-1.5 text-xl font-bold tracking-tight text-ink-900">{item.value}</p>
                <p className="mt-0.5 text-[10px] text-slate-500">{item.sub}</p>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader
              title="Method comparison"
              subtitle={`Same inputs — ${confidencePct}% confidence, ${applied.horizon}-day horizon`}
              action={<Badge tone="brand">Selected: {methodLabel.split(' ')[0]}</Badge>}
            />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] uppercase tracking-[0.1em] text-slate-400">
                    <th className="px-5 py-2.5 font-semibold">Method</th>
                    <th className="px-5 py-2.5 text-right font-semibold">VaR amount</th>
                    <th className="px-5 py-2.5 text-right font-semibold">VaR %</th>
                    <th className="px-5 py-2.5 text-right font-semibold">ES amount</th>
                    <th className="px-5 py-2.5 text-right font-semibold">ES %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {comparison.map((row) => {
                    const selected = row.method === applied.method;
                    return (
                      <tr key={row.method} className={cn(selected && 'bg-brand-50/50')}>
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                'h-1.5 w-1.5 rounded-full',
                                selected ? 'bg-brand-600' : 'bg-slate-300',
                              )}
                            />
                            <span className={cn('text-xs', selected ? 'font-semibold text-brand-700' : 'text-slate-600')}>
                              {row.methodLabel}
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-3 text-right font-semibold tabular-nums text-ink-900">
                          {formatMAD(row.varAmount)}
                        </td>
                        <td className="px-5 py-3 text-right tabular-nums text-slate-600">
                          {formatPercent(row.varPercent, 2)}
                        </td>
                        <td className="px-5 py-3 text-right tabular-nums text-slate-600">
                          {formatMAD(row.esAmount)}
                        </td>
                        <td className="px-5 py-3 text-right tabular-nums text-slate-600">
                          {formatPercent(row.esPercent, 2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex items-start gap-2 border-t border-slate-100 px-5 py-3">
              <Sparkles size={13} className="mt-0.5 shrink-0 text-amber-500" />
              <p className="text-[11px] leading-relaxed text-slate-500">
                Differences across methods stem from distributional assumptions and horizon effects.
                Historical simulation reflects the empirical shape of the sample, including fat tails at
                short horizons, whereas parametric and Monte Carlo impose normal returns and scale risk
                with √h.
              </p>
            </div>
          </Card>
        </div>
      </div>

      {/* --------------------------- Loss distribution --------------------------- */}
      <Card className="mt-4">
        <CardHeader
          title="Loss distribution & VaR thresholds"
          subtitle={
            applied.horizon === 1
              ? `${distributionReturns.length} simulated daily portfolio returns`
              : `${distributionReturns.length} overlapping 10-day compounded returns`
          }
          action={
            <div className="flex flex-wrap items-center gap-3 text-[10px] font-medium text-slate-500">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm bg-amber-400" /> Historical VaR 95% ·{' '}
                {formatPercent(var95Threshold, 2)}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm bg-rose-500" /> Historical VaR 99% ·{' '}
                {formatPercent(var99Threshold, 2)}
              </span>
            </div>
          }
        />
        <CardContent>
          <RiskDistributionChart
            returns={distributionReturns}
            var95={var95Threshold}
            var99={var99Threshold}
            horizon={applied.horizon}
            height={280}
          />
        </CardContent>
      </Card>

      {/* ------------------------------ Methodology ------------------------------ */}
      <Card className="mt-4">
        <CardHeader
          title="Methodology & assumptions"
          subtitle="Formulas implemented in src/lib/finance.ts"
          action={<Badge tone="slate">Academic documentation</Badge>}
        />
        <CardContent className="space-y-3">
          <details className="group rounded-xl border border-slate-200 px-4 py-3" open>
            <summary className="cursor-pointer list-none text-xs font-semibold text-ink-900">
              1. Historical simulation
              <span className="ml-2 font-normal text-slate-400">no distribution assumption</span>
            </summary>
            <div className="mt-2 space-y-2 text-[11px] leading-relaxed text-slate-600">
              <p>
                VaR is the empirical quantile of the return distribution:{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-brand-700">
                  VaR = −Quantile₁₋α(r₁ … rₙ) × V
                </code>
                . Expected Shortfall is the average of the returns below that quantile.
              </p>
              <p>
                For a 10-day horizon the calculator compounds overlapping 10-day windows, which keeps the
                actual shape of the tail instead of scaling by √h.
              </p>
            </div>
          </details>

          <details className="rounded-xl border border-slate-200 px-4 py-3">
            <summary className="cursor-pointer list-none text-xs font-semibold text-ink-900">
              2. Parametric (variance–covariance) VaR
              <span className="ml-2 font-normal text-slate-400">normal returns</span>
            </summary>
            <div className="mt-2 space-y-2 text-[11px] leading-relaxed text-slate-600">
              <p>
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-brand-700">
                  VaR = z<sub>α</sub> · σ · √h − μ · h
                </code>{' '}
                where z is the normal quantile (1.645 at 95%, 2.326 at 99%), σ the daily volatility and h
                the horizon.
              </p>
              <p>
                Expected Shortfall uses the closed-form normal formula{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-brand-700">
                  ES = σ√h · φ(z) / (1 − α) − μh
                </code>
                .
              </p>
            </div>
          </details>

          <details className="rounded-xl border border-slate-200 px-4 py-3">
            <summary className="cursor-pointer list-none text-xs font-semibold text-ink-900">
              3. Monte Carlo simulation
              <span className="ml-2 font-normal text-slate-400">10,000 paths</span>
            </summary>
            <div className="mt-2 space-y-2 text-[11px] leading-relaxed text-slate-600">
              <p>
                Daily returns are drawn from N(μ, σ), compounded over the horizon and repeated 10,000
                times with a fixed seed for reproducibility. VaR and ES are then read directly from the
                simulated distribution.
              </p>
            </div>
          </details>

          <div className="rounded-xl border border-amber-200/70 bg-amber-50/60 p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
              <TrendingDown size={13} /> Key limitations
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[11px] leading-relaxed text-amber-800/90">
              <li>VaR is not a worst-case loss: losses beyond the threshold can be far larger.</li>
              <li>Historical simulation assumes the past is representative of the future.</li>
              <li>Parametric VaR underestimates risk when returns exhibit fat tails and volatility clustering.</li>
              <li>Square-root-of-time scaling assumes independent and identically distributed returns.</li>
              <li>All market data in RISKWISE is simulated for academic purposes.</li>
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
