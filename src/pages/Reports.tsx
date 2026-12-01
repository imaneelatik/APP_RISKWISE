import { useMemo } from 'react';
import {
  BadgeCheck,
  Building2,
  CalendarDays,
  CheckCircle2,
  Download,
  FileText,
  Info,
  Printer,
  ShieldAlert,
  Sigma,
  Sparkles,
  Wallet,
  XCircle,
} from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { PortfolioValueControl } from '../components/PortfolioValueControl';
import { simulatedMarket, SIMULATED_PERIOD } from '../data/marketData';
import { ASSETS, RISK_FREE_RATE, TOTAL_WEIGHT } from '../data/portfolio';
import { STRESS_SCENARIOS } from '../data/stressScenarios';
import { usePortfolio } from '../context/PortfolioContext';
import { useAi } from '../context/AiContext';
import { AiReportCommentary } from '../components/ai/AiReportCommentary';
import {
  annualizedReturn,
  annualizedVolatility,
  assessRisk,
  compareVaRMethods,
  CONFIDENCE_LEVELS,
  herfindahlIndex,
  historicalVaR,
  HORIZONS,
  maxDrawdown,
  runBacktest,
  sharpeRatio,
  computeStressResult,
  METHOD_LABELS,
} from '../lib/finance';
import {
  formatDate,
  formatMAD,
  formatPercent,
  formatSignedPercentPoints,
} from '../lib/format';
import { downloadCsv } from '../lib/download';
import type { VarMethod } from '../types';

const METHOD_ORDER: VarMethod[] = ['historical', 'parametric', 'monteCarlo'];

const STATUS_TONE = {
  ok: 'emerald',
  breach: 'rose',
  watch: 'amber',
} as const;

export function Reports() {
  const { totalValue, scale } = usePortfolio();
  const { generateAnalysis, isAnalyzing } = useAi();
  const returns = simulatedMarket.portfolioReturns;

  const values = useMemo(
    () => simulatedMarket.portfolioValues.map((value) => value * scale),
    [simulatedMarket.portfolioValues, scale],
  );

  const annualVol = useMemo(() => annualizedVolatility(returns), [returns]);
  const annReturn = useMemo(() => annualizedReturn(values), [values]);
  const drawdown = useMemo(() => maxDrawdown(values), [values]);
  const hhi = useMemo(() => herfindahlIndex(ASSETS), []);
  const var95 = useMemo(() => historicalVaR(returns, 0.95, 1, totalValue), [returns, totalValue]);
  const var99 = useMemo(() => historicalVaR(returns, 0.99, 1, totalValue), [returns, totalValue]);
  const risk = useMemo(
    () => assessRisk(annualVol, var95.varPercent, drawdown, hhi),
    [annualVol, var95.varPercent, drawdown, hhi],
  );
  const sharpe = sharpeRatio(annReturn, annualVol, RISK_FREE_RATE);
  const backtest = useMemo(
    () => runBacktest(returns, simulatedMarket.dates, 0.95, totalValue, 250),
    [returns, totalValue],
  );
  const stressResults = useMemo(
    () => STRESS_SCENARIOS.map((scenario) => computeStressResult(ASSETS, scenario, totalValue)),
    [totalValue],
  );

  const varMatrix = useMemo(
    () =>
      CONFIDENCE_LEVELS.flatMap((confidence) =>
        HORIZONS.map((horizon) => {
          const rows = compareVaRMethods(returns, confidence, horizon, totalValue);
          return {
            confidence,
            horizon,
            historical: rows.find((row) => row.method === 'historical')!,
            parametric: rows.find((row) => row.method === 'parametric')!,
            monteCarlo: rows.find((row) => row.method === 'monteCarlo')!,
          };
        }),
      ),
    [returns, totalValue],
  );

  const cumulativeReturn = values[values.length - 1] / values[0] - 1;
  const moroccanEquity = ASSETS.filter(
    (asset) => asset.assetClass === 'Moroccan Equity',
  ).reduce((sum, asset) => sum + asset.weight, 0);
  const internationalEquity = ASSETS.filter(
    (asset) => asset.assetClass === 'International Equity',
  ).reduce((sum, asset) => sum + asset.weight, 0);
  const bondExposure = ASSETS.filter((asset) => asset.assetClass.includes('Bond')).reduce(
    (sum, asset) => sum + asset.weight,
    0,
  );
  const commodityExposure = ASSETS.filter((asset) => asset.assetClass === 'Commodity').reduce(
    (sum, asset) => sum + asset.weight,
    0,
  );
  const cashExposure = ASSETS.filter((asset) => asset.assetClass === 'Cash').reduce(
    (sum, asset) => sum + asset.weight,
    0,
  );
  const largestPosition = [...ASSETS].sort((a, b) => b.weight - a.weight)[0];
  const expectedExceptions = backtest.observations * backtest.expectedRate;

  const crash = stressResults.find((result) => result.scenarioId === 'market-crash')!;
  const crashDriver = crash.byAsset.find((row) => row.lossAmount > 0);

  const indicators = [
    {
      label: 'Annualised volatility',
      value: formatPercent(annualVol, 2),
      limit: '< 15.00%',
      ok: annualVol < 0.15,
      watch: annualVol < 0.18,
    },
    {
      label: '1-day VaR (95%)',
      value: formatPercent(var95.varPercent, 2),
      limit: '< 1.25%',
      ok: var95.varPercent < 0.0125,
      watch: var95.varPercent < 0.015,
    },
    {
      label: '1-day VaR (99%)',
      value: formatPercent(var99.varPercent, 2),
      limit: '< 1.75%',
      ok: var99.varPercent < 0.0175,
      watch: var99.varPercent < 0.02,
    },
    {
      label: 'Expected Shortfall (95%)',
      value: formatPercent(var95.esPercent, 2),
      limit: '< 1.75%',
      ok: var95.esPercent < 0.0175,
      watch: var95.esPercent < 0.022,
    },
    {
      label: 'Maximum drawdown (3 years)',
      value: `-${formatPercent(drawdown, 2)}`,
      limit: '< 25.00%',
      ok: drawdown < 0.25,
      watch: drawdown < 0.32,
    },
    {
      label: 'Concentration (HHI)',
      value: hhi.toFixed(3),
      limit: '< 0.250',
      ok: hhi < 0.25,
      watch: hhi < 0.32,
    },
    {
      label: 'Largest single position',
      value: formatPercent(largestPosition.weight, 1),
      limit: '< 30.0%',
      ok: largestPosition.weight < 0.3,
      watch: largestPosition.weight < 0.4,
    },
    {
      label: 'Backtest exceptions',
      value: `${backtest.violations} / ${backtest.observations}`,
      limit: `< ${(expectedExceptions * 1.5).toFixed(0)} (${formatPercent(backtest.expectedRate, 0)} expected)`,
      ok: backtest.verdict === 'pass',
      watch: backtest.violations <= expectedExceptions * 1.5,
    },
    {
      label: 'Sharpe ratio (3 years)',
      value: sharpe.toFixed(2),
      limit: '> 0.50',
      ok: sharpe > 0.5,
      watch: sharpe > 0.25,
    },
  ];

  const breaches = indicators.filter((indicator) => !indicator.ok && !indicator.watch).length;
  const watches = indicators.filter((indicator) => !indicator.ok && indicator.watch).length;

  const riskBadgeTone =
    risk.level === 'Low'
      ? 'teal'
      : risk.level === 'Moderate'
        ? 'brand'
        : risk.level === 'High'
          ? 'amber'
          : 'rose';

  const exportCsv = () => {
    const rows: (string | number)[][] = [
      ['RISKWISE — Portfolio risk report'],
      ['Generated', '15 Nov 2026'],
      ['Portfolio value (MAD)', Math.round(totalValue)],
      ['Data', 'Simulated (illustrative academic dataset)'],
      [],
      ['Key risk indicators', 'Value', 'Limit', 'Status'],
      ...indicators.map((indicator) => [
        indicator.label,
        indicator.value,
        indicator.limit,
        indicator.ok ? 'Within limit' : indicator.watch ? 'Watch' : 'Breach',
      ]),
      [],
      ['VaR matrix', 'Horizon', ...METHOD_ORDER.map((method) => METHOD_LABELS[method])],
      ...varMatrix.map((row) => [
        `${Math.round(row.confidence * 100)}%`,
        `${row.horizon} day(s)`,
        row.historical.varAmount.toFixed(2),
        row.parametric.varAmount.toFixed(2),
        row.monteCarlo.varAmount.toFixed(2),
      ]),
      [],
      ['Stress scenarios', 'Loss (MAD)', 'Loss (%)', 'Post-shock value (MAD)'],
      ...stressResults.map((result) => [
        result.scenarioName,
        result.totalLoss.toFixed(2),
        (result.lossPercent * 100).toFixed(2),
        result.postShockValue.toFixed(2),
      ]),
      [],
      ['Backtesting', 'Value'],
      ['Observations', backtest.observations],
      ['Violations', backtest.violations],
      ['Violation rate (%)', (backtest.violationRate * 100).toFixed(2)],
      ['Expected rate (%)', (backtest.expectedRate * 100).toFixed(2)],
      ['Kupiec LR', backtest.kupiecLR.toFixed(4)],
      ['Kupiec p-value', backtest.kupiecPValue.toFixed(4)],
      ['Verdict', backtest.verdict],
    ];
    downloadCsv('riskwise-risk-report.csv', rows);
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Reporting"
        title="Risk report"
        description={
          <>
            Consolidated risk indicators, scenario analysis and model validation for the illustrative
            portfolio.{' '}
            <span className="print-hide">
              Use “Export PDF” to save this page as an A4 document.
            </span>
          </>
        }
        actions={
          <>
            <PortfolioValueControl />
            <div className="flex items-center gap-2">
              <Button
                variant="primary"
                className="bg-teal-600 hover:bg-teal-700 text-white print-hide"
                icon={<Sparkles size={15} />}
                onClick={() => generateAnalysis()}
                disabled={isAnalyzing}
              >
                {isAnalyzing ? 'Analyzing...' : 'Generate AI Commentary'}
              </Button>
              <Button variant="outline" icon={<Download size={15} />} onClick={exportCsv} className="print-hide">
                CSV
              </Button>
              <Button icon={<Printer size={15} />} onClick={() => window.print()} className="print-hide">
                Export PDF
              </Button>
            </div>
          </>
        }
      />

      {/* ----------------------------- Report header ----------------------------- */}
      <Card className="print-break">
        <div className="flex flex-col gap-5 border-b border-slate-100 p-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-brand-600 to-teal-500 text-white shadow-md print-logo">
              <FileText size={20} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold tracking-tight text-ink-900">Portfolio risk report</h2>
                <Badge tone="slate">Q4 2026</Badge>
                <Badge tone="amber" dot>
                  Academic
                </Badge>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Comprehensive market-risk assessment of a diversified Moroccan portfolio
              </p>
              <p className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-400">
                <CalendarDays size={12} />
                Reporting date 15 November 2026 · Data as of {formatDate(SIMULATED_PERIOD.end)}
              </p>
            </div>
          </div>

          <div className="shrink-0 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
            <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Overall risk assessment
            </p>
            <div className="mt-1 flex items-center gap-2">
              <span className="text-2xl font-extrabold tracking-tight text-ink-900">{risk.score}</span>
              <span className="text-[10px] font-medium text-slate-400">/ 100</span>
              <Badge tone={riskBadgeTone} dot>
                {risk.level}
              </Badge>
            </div>
            <p className="mt-1 text-[10px] text-slate-500">{risk.headline}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 sm:grid-cols-4 sm:divide-y-0">
          {[
            { label: 'Portfolio value', value: formatMAD(totalValue), icon: Wallet },
            { label: 'Annualised volatility', value: formatPercent(annualVol, 2), icon: Sigma },
            {
              label: '1-day VaR (95%)',
              value: formatMAD(var95.varAmount),
              icon: ShieldAlert,
            },
            { label: 'Sharpe ratio', value: sharpe.toFixed(2), icon: BadgeCheck },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="px-5 py-4">
                <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                  <Icon size={12} /> {item.label}
                </p>
                <p className="mt-1 text-base font-bold tracking-tight text-ink-900">{item.value}</p>
              </div>
            );
          })}
        </div>
      </Card>

      {/* --------------------------- AI Risk Commentary --------------------------- */}
      <AiReportCommentary />

      {/* --------------------------- Executive summary --------------------------- */}
      <Card className="mt-4 print-break">
        <CardHeader
          title="Executive summary"
          subtitle="Auto-generated from the current portfolio and simulated market history"
          action={<Badge tone="brand">Report summary</Badge>}
        />
        <CardContent className="space-y-3 text-[12px] leading-relaxed text-slate-600">
          <p>
            Over the three-year simulated period, the portfolio delivered a cumulative return of{' '}
            <strong className="text-ink-900">{formatSignedPercentPoints(cumulativeReturn * 100)}</strong>{' '}
            ({formatSignedPercentPoints(annReturn * 100, 1)} annualised) with an annualised volatility of{' '}
            <strong className="text-ink-900">{formatPercent(annualVol, 2)}</strong>, resulting in a Sharpe
            ratio of <strong className="text-ink-900">{sharpe.toFixed(2)}</strong> against a{' '}
            {formatPercent(RISK_FREE_RATE, 1)} risk-free rate.
          </p>
          <p>
            The one-day 95% Value at Risk is{' '}
            <strong className="text-ink-900">{formatMAD(var95.varAmount)}</strong> (
            {formatPercent(var95.varPercent, 2)} of portfolio value) and the corresponding Expected
            Shortfall is <strong className="text-ink-900">{formatMAD(var95.esAmount)}</strong> (
            {formatPercent(var95.esPercent, 2)}). At 99% confidence, VaR rises to{' '}
            {formatMAD(var99.varAmount)} ({formatPercent(var99.varPercent, 2)}), i.e. a VaR ratio of{' '}
            {(var99.varPercent / var95.varPercent).toFixed(2)}× — consistent with the negative skew and fat
            tails of the simulated return series.
          </p>
          <p>
            The portfolio has {breaches} limit breach{breaches === 1 ? '' : 'es'} and {watches} indicator
            under watch. Its maximum observed drawdown is{' '}
            <strong className="text-ink-900">-{formatPercent(drawdown, 2)}</strong>. Moroccan equities
            represent {formatPercent(moroccanEquity, 0)} of assets, alongside{' '}
            {formatPercent(bondExposure, 0)} in fixed income. The composite risk score of{' '}
            {risk.score}/100 classifies the portfolio as <strong>{risk.level.toLowerCase()} risk</strong>.
          </p>
          <p>
            Model validation over the last {backtest.observations} out-of-sample days produced{' '}
            {backtest.violations} VaR exceptions ({formatPercent(backtest.violationRate, 2)}) against{' '}
            {expectedExceptions.toFixed(1)} expected at 95%. The Kupiec test (LR{' '}
            {backtest.kupiecLR.toFixed(2)}, p-value {backtest.kupiecPValue.toFixed(3)}) indicates the model{' '}
            {backtest.verdict === 'pass' ? 'is correctly calibrated' : 'under-estimates risk'} at the 5%
            significance level.
          </p>
          <p>
            In the severe market-crash scenario, the portfolio would lose{' '}
            <strong className="text-ink-900">
              {formatMAD(crash.totalLoss)} ({formatPercent(crash.lossPercent, 2)})
            </strong>
            {crashDriver ? (
              <>
                , mainly driven by {crashDriver.name} (−{formatMAD(crashDriver.lossAmount)})
              </>
            ) : null}
            . Government bonds act as a partial hedge through the flight-to-quality effect.
          </p>
        </CardContent>
      </Card>

      {/* ---------------------------- Risk indicators ---------------------------- */}
      <Card className="mt-4 overflow-hidden print-break">
        <CardHeader
          title="Key risk indicators"
          subtitle={`Limits are illustrative internal thresholds · aggregate exposure ${formatPercent(TOTAL_WEIGHT, 0)}`}
          action={
            <div className="flex items-center gap-2">
              <Badge tone="rose">
                {breaches} breach{breaches === 1 ? '' : 'es'}
              </Badge>
              <Badge tone="amber">
                {watches} watch{watches === 1 ? '' : 'es'}
              </Badge>
              <Badge tone="emerald">
                {indicators.length - breaches - watches} within limit
              </Badge>
            </div>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-[10px] uppercase tracking-[0.1em] text-slate-400">
                <th className="px-5 py-2.5 font-semibold">Indicator</th>
                <th className="px-5 py-2.5 text-right font-semibold">Current value</th>
                <th className="px-5 py-2.5 text-right font-semibold">Internal limit</th>
                <th className="px-5 py-2.5 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {indicators.map((indicator) => {
                const status = indicator.ok ? 'Within limit' : indicator.watch ? 'Watch' : 'Breach';
                const tone = indicator.ok
                  ? STATUS_TONE.ok
                  : indicator.watch
                    ? STATUS_TONE.watch
                    : STATUS_TONE.breach;
                return (
                  <tr key={indicator.label} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3 text-xs font-medium text-slate-700">{indicator.label}</td>
                    <td className="px-5 py-3 whitespace-nowrap text-right font-semibold tabular-nums text-ink-900">
                      {indicator.value}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap text-right tabular-nums text-slate-500">{indicator.limit}</td>
                    <td className="px-5 py-3 text-right">
                      <Badge tone={tone} className="justify-end">
                        {indicator.ok ? <CheckCircle2 size={11} /> : <XCircle size={11} />}
                        {status}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ------------------------------- VaR matrix ------------------------------ */}
      <Card className="mt-4 overflow-hidden print-break">
        <CardHeader
          title="VaR matrix"
          subtitle="Value at Risk by methodology, confidence level and horizon — amounts in MAD"
          action={<Badge tone="slate">6 configurations</Badge>}
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-[10px] uppercase tracking-[0.1em] text-slate-400">
                <th className="px-5 py-2.5 font-semibold">Confidence</th>
                <th className="px-5 py-2.5 font-semibold">Horizon</th>
                {METHOD_ORDER.map((method) => (
                  <th key={method} className="px-5 py-2.5 text-right font-semibold">
                    {METHOD_LABELS[method]}
                  </th>
                ))}
                <th className="px-5 py-2.5 text-right font-semibold">VaR % (historical)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {varMatrix.map((row) => (
                <tr
                  key={`${row.confidence}-${row.horizon}`}
                  className="transition hover:bg-slate-50/70"
                >
                  <td className="px-5 py-3">
                    <span className="text-xs font-semibold text-ink-900">
                      {Math.round(row.confidence * 100)}%
                    </span>
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-500">{row.horizon} day{row.horizon > 1 ? 's' : ''}</td>
                  <td className="px-5 py-3 whitespace-nowrap text-right font-semibold tabular-nums text-ink-900">
                    {formatMAD(row.historical.varAmount)}
                  </td>
                  <td className="px-5 py-3 whitespace-nowrap text-right tabular-nums text-slate-600">
                    {formatMAD(row.parametric.varAmount)}
                  </td>
                  <td className="px-5 py-3 whitespace-nowrap text-right tabular-nums text-slate-600">
                    {formatMAD(row.monteCarlo.varAmount)}
                  </td>
                  <td className="px-5 py-3 whitespace-nowrap text-right tabular-nums text-slate-500">
                    {formatPercent(row.historical.varPercent, 2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-slate-100 px-5 py-2.5 text-[10px] text-slate-400">
          Historical figures use overlapping compounded returns for the 10-day horizon; parametric and
          Monte Carlo use square-root-of-time scaling.
        </p>
      </Card>

      {/* --------------------------- Stress and backtest -------------------------- */}
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card className="overflow-hidden print-break">
          <CardHeader
            title="Stress test results"
            subtitle="Projected loss under each predefined scenario"
            action={<Badge tone="amber">Scenario analysis</Badge>}
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-[10px] uppercase tracking-[0.1em] text-slate-400">
                  <th className="px-5 py-2.5 font-semibold">Scenario</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Loss</th>
                  <th className="px-5 py-2.5 text-right font-semibold">% of value</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Post-shock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {stressResults.map((result) => (
                  <tr key={result.scenarioId} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3 text-xs font-medium text-slate-700">{result.scenarioName}</td>
                    <td className="px-5 py-3 whitespace-nowrap text-right font-semibold tabular-nums text-rose-600">
                      -{formatMAD(result.totalLoss)}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap text-right tabular-nums text-slate-600">
                      -{formatPercent(result.lossPercent, 2)}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap text-right tabular-nums text-slate-600">
                      {formatMAD(result.postShockValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-slate-100 px-5 py-2.5 text-[10px] leading-relaxed text-slate-400">
            Interest-rate scenario uses duration/convexity re-pricing. Shocks are assumptions, not
            forecasts.
          </p>
        </Card>

        <Card className="print-break">
          <CardHeader
            title="Backtesting summary"
            subtitle="95% one-day historical VaR · 250-day rolling window"
            action={
              <Badge tone={backtest.verdict === 'pass' ? 'emerald' : 'rose'} dot>
                {backtest.verdict === 'pass' ? 'Model validated' : 'Model rejected'}
              </Badge>
            }
          />
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Observations', value: String(backtest.observations) },
                { label: 'Exceptions', value: String(backtest.violations) },
                {
                  label: 'Violation rate',
                  value: formatPercent(backtest.violationRate, 2),
                },
                { label: 'Expected rate', value: formatPercent(backtest.expectedRate, 1) },
                { label: 'Kupiec LR', value: backtest.kupiecLR.toFixed(2) },
                { label: 'p-value', value: backtest.kupiecPValue.toFixed(3) },
              ].map((item) => (
                <div key={item.label} className="rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2">
                  <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                    {item.label}
                  </p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-ink-900">{item.value}</p>
                </div>
              ))}
            </div>
            <p className="text-[11px] leading-relaxed text-slate-600">
              {backtest.violations} exceptions were recorded against {expectedExceptions.toFixed(1)} expected
              at the 95% level. The Kupiec proportion-of-failures test yields a p-value of{' '}
              {backtest.kupiecPValue.toFixed(3)}, {backtest.verdict === 'pass' ? 'above' : 'below'} the 5%
              threshold, so the null hypothesis of correct coverage is{' '}
              {backtest.verdict === 'pass' ? 'not rejected' : 'rejected'}.
            </p>
            <div className="flex items-start gap-2 rounded-lg bg-brand-50/60 p-3 text-[10px] leading-relaxed text-brand-800">
              <Info size={12} className="mt-0.5 shrink-0" />
              Backtesting only validates the frequency of exceptions. It does not assess the magnitude of
              losses beyond VaR — that is the role of Expected Shortfall and stress testing.
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ----------------------------- Conclusions ------------------------------ */}
      <Card className="mt-4 print-break">
        <CardHeader
          title="Conclusion & recommendations"
          subtitle="Academic analysis — not investment advice"
          action={<Badge tone={riskBadgeTone}>{risk.level} risk</Badge>}
        />
        <CardContent className="space-y-4">
          <p className="text-[12px] leading-relaxed text-slate-600">
            The illustrative portfolio carries a <strong>{risk.level.toLowerCase()}</strong> risk profile.
            Diversification between Moroccan equities ({formatPercent(moroccanEquity, 0)}), international
            equity ({formatPercent(internationalEquity, 0)}), government and corporate bonds (
            {formatPercent(bondExposure, 0)}), gold ({formatPercent(commodityExposure, 0)}) and cash (
            {formatPercent(cashExposure, 0)}) keeps aggregate volatility below the level of its riskiest
            holdings. However, the concentration in domestic equities means that a local market correction
            is the dominant driver of losses, as confirmed by the stress tests.
          </p>
          <ul className="grid gap-2 text-[11px] leading-relaxed text-slate-600 sm:grid-cols-2">
            <li className="flex gap-2 rounded-lg border border-slate-100 bg-slate-50/50 p-3">
              <ShieldAlert size={14} className="mt-0.5 shrink-0 text-brand-600" />
              <span>
                Maintain the 95% one-day VaR below 1.25% of portfolio value and the 99% measure below
                1.75%; at {formatPercent(var95.varPercent, 2)} and {formatPercent(var99.varPercent, 2)} the
                portfolio has headroom but the 99% limit is closely monitored.
              </span>
            </li>
            <li className="flex gap-2 rounded-lg border border-slate-100 bg-slate-50/50 p-3">
              <Sigma size={14} className="mt-0.5 shrink-0 text-brand-600" />
              <span>
                Fat tails are heavier than normal: the 99% VaR is{' '}
                {(var99.varPercent / var95.varPercent).toFixed(2)}× the 95% measure (1.41× under a
                normal distribution), so normal-based parametric VaR should not be used alone for limit
                setting.
              </span>
            </li>
            <li className="flex gap-2 rounded-lg border border-slate-100 bg-slate-50/50 p-3">
              <Building2 size={14} className="mt-0.5 shrink-0 text-brand-600" />
              <span>
                Reduce single-name concentration: {largestPosition.name} represents{' '}
                {formatPercent(largestPosition.weight, 1)} of the portfolio.
              </span>
            </li>
            <li className="flex gap-2 rounded-lg border border-slate-100 bg-slate-50/50 p-3">
              <BadgeCheck size={14} className="mt-0.5 shrink-0 text-brand-600" />
              <span>
                Re-run the backtest monthly and add a volatility-scaling overlay when the rolling 20-day
                volatility exceeds its long-run average.
              </span>
            </li>
          </ul>

          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Disclaimer</p>
            <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
              This report was produced as an academic project for ENCG using an illustrative portfolio and
              simulated market data (seed-based, reproducible). It does not reflect live market conditions,
              does not constitute investment research or advice, and must not be used for trading decisions.
              Risk measures rely on historical data and model assumptions that may not hold in the future.
            </p>
          </div>

          <div className="grid gap-6 border-t border-slate-100 pt-5 sm:grid-cols-2">
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Prepared by</p>
              <div className="mt-6 border-t border-slate-300 pt-1.5">
                <p className="text-xs font-semibold text-ink-900">Yassine Amrani</p>
                <p className="text-[10px] text-slate-500">Finance student · ENCG Casablanca</p>
              </div>
            </div>
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Reviewed by</p>
              <div className="mt-6 border-t border-slate-300 pt-1.5">
                <p className="text-xs font-semibold text-ink-900">Faculty supervisor</p>
                <p className="text-[10px] text-slate-500">Finance department · ENCG</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <p className="mt-4 text-center text-[10px] text-slate-400">
        RISKWISE v1.0 · Generated 15 Nov 2026 · Simulated data
        <span className="print-hide">
          {' '}
          · Use “Export PDF” in the browser print dialog (destination: Save as PDF).
        </span>
      </p>
    </div>
  );
}
