import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  CheckCircle2,
  Flame,
  Info,
  Landmark,
  Percent,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  TrendingDown,
} from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { RangeInput } from '../components/ui/Field';
import { PortfolioValueControl } from '../components/PortfolioValueControl';
import {
  StressComparisonChart,
  StressContributionChart,
} from '../components/charts/StressCharts';
import { ASSETS } from '../data/portfolio';
import {
  CUSTOM_SCENARIO,
  DEFAULT_CUSTOM_SHOCKS,
  STRESS_SCENARIOS,
} from '../data/stressScenarios';
import { usePortfolio } from '../context/PortfolioContext';
import { assetShock, computeStressResult } from '../lib/finance';
import {
  formatCompactMAD,
  formatMAD,
  formatPercent,
  formatSignedMAD,
} from '../lib/format';
import { cn } from '../lib/utils';
import type { StressScenario } from '../types';

const SCENARIO_ICONS = {
  crash: Flame,
  rates: Percent,
  equity: TrendingDown,
  custom: SlidersHorizontal,
};

const CUSTOM_CLASSES = [
  'Moroccan Equity',
  'International Equity',
  'Government Bonds',
  'Corporate Bonds',
  'Commodity',
  'Cash',
] as const;

function severityOf(lossPercent: number) {
  if (lossPercent >= 0.15) return { label: 'Severe', tone: 'rose' as const };
  if (lossPercent >= 0.07) return { label: 'Material', tone: 'amber' as const };
  if (lossPercent >= 0.02) return { label: 'Moderate', tone: 'brand' as const };
  return { label: 'Limited', tone: 'teal' as const };
}

export function StressTesting() {
  const { totalValue } = usePortfolio();
  const [selectedId, setSelectedId] = useState('market-crash');
  const [customShocks, setCustomShocks] = useState<Record<string, number>>(
    Object.fromEntries(
      Object.entries(DEFAULT_CUSTOM_SHOCKS).map(([assetClass, shock]) => [assetClass, shock * 100]),
    ),
  );

  // Build the custom scenario from asset-class sliders (values stored in %).
  const customScenario: StressScenario = useMemo(
    () => ({
      ...CUSTOM_SCENARIO,
      shocks: Object.fromEntries(
        ASSETS.map((asset) => [
          asset.id,
          asset.assetClass === 'Cash' ? 0 : (customShocks[asset.assetClass] ?? 0) / 100,
        ]),
      ),
    }),
    [customShocks],
  );

  const scenarios = useMemo(() => [...STRESS_SCENARIOS, customScenario], [customScenario]);

  const results = useMemo(
    () => scenarios.map((scenario) => computeStressResult(ASSETS, scenario, totalValue)),
    [scenarios, totalValue],
  );

  const selectedScenario = scenarios.find((scenario) => scenario.id === selectedId) ?? scenarios[0];
  const selectedResult = results.find((result) => result.scenarioId === selectedScenario.id) ?? results[0];
  const severity = severityOf(selectedResult.lossPercent);

  const losses = selectedResult.byAsset.filter((row) => row.lossAmount > 0);
  const gains = selectedResult.byAsset.filter((row) => row.lossAmount < 0);
  const largestLoss = losses[0];
  const largestGain = [...gains].sort((a, b) => a.lossAmount - b.lossAmount)[0];

  const comparison = results.map((result) => ({
    id: result.scenarioId,
    name: result.scenarioName,
    shortName:
      result.scenarioId === 'market-crash'
        ? 'Market crash'
        : result.scenarioId === 'rates-200bp'
          ? 'Rates +200bp'
          : result.scenarioId === 'equity-decline'
            ? 'Equity -20%'
            : 'Custom',
    lossAmount: result.totalLoss,
    lossPercent: result.lossPercent,
  }));

  const resetCustom = () => {
    setCustomShocks(
      Object.fromEntries(
        Object.entries(DEFAULT_CUSTOM_SHOCKS).map(([assetClass, shock]) => [assetClass, shock * 100]),
      ),
    );
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Risk analytics"
        title="Stress testing"
        description="Evaluate how the portfolio would behave under severe but plausible market scenarios. Bond re-pricing uses modified duration and convexity; other shocks are applied directly to market values."
        actions={<PortfolioValueControl />}
      />

      {/* Scenario cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {results.map((result) => {
          const scenario = scenarios.find((item) => item.id === result.scenarioId)!;
          const Icon = SCENARIO_ICONS[scenario.icon];
          const selected = scenario.id === selectedId;
          const level = severityOf(result.lossPercent);
          return (
            <button
              key={scenario.id}
              onClick={() => setSelectedId(scenario.id)}
              className={cn(
                'group relative overflow-hidden rounded-2xl border bg-white p-4 text-left shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lifted',
                selected ? 'border-brand-500 ring-2 ring-brand-500/20' : 'border-slate-200/80',
              )}
            >
              <div className="flex items-start justify-between">
                <span
                  className={cn(
                    'grid h-9 w-9 place-items-center rounded-xl',
                    selected ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500',
                  )}
                >
                  <Icon size={17} />
                </span>
                {selected ? (
                  <CheckCircle2 size={16} className="text-brand-600" />
                ) : (
                  <span className="text-[9px] font-semibold uppercase tracking-wide text-slate-300">
                    Select
                  </span>
                )}
              </div>
              <p className="mt-3 text-sm font-semibold text-ink-900">{scenario.name}</p>
              <p className="mt-0.5 line-clamp-1 text-[10px] text-slate-400">{scenario.subtitle}</p>
              <p className="mt-2.5 text-lg font-bold tracking-tight text-rose-600">
                -{formatCompactMAD(result.totalLoss).replace('MAD ', 'MAD ')}
              </p>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-[10px] font-semibold text-slate-500">
                  -{formatPercent(result.lossPercent, 2)}
                </span>
                <Badge tone={level.tone} className="px-1.5 py-0.5 text-[9px]">
                  {level.label}
                </Badge>
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          {/* Summary */}
          <div className="relative overflow-hidden rounded-2xl bg-navy-900 p-6 text-white shadow-lifted">
            <div
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_90%_at_90%_0%,rgba(244,63,94,0.25),transparent),radial-gradient(60%_80%_at_0%_100%,rgba(37,99,235,0.28),transparent)]"
              aria-hidden="true"
            />
            <div className="relative">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                    Projected impact · {selectedScenario.name}
                  </p>
                  <p className="mt-2 text-[38px] font-extrabold leading-none tracking-tight text-white">
                    -{formatMAD(selectedResult.totalLoss)}
                  </p>
                  <p className="mt-2 text-xs text-slate-300">
                    <span className="font-semibold text-rose-300">
                      -{formatPercent(selectedResult.lossPercent, 2)}
                    </span>{' '}
                    of the portfolio value
                  </p>
                </div>
                <Badge tone="rose" className="bg-white/10 text-rose-200 ring-white/15">
                  <ShieldAlert size={11} /> {severity.label} impact
                </Badge>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3">
                <div className="rounded-xl bg-white/[0.06] px-3 py-2.5 ring-1 ring-inset ring-white/10">
                  <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Pre-shock value</p>
                  <p className="mt-0.5 text-xs font-semibold">{formatMAD(totalValue)}</p>
                </div>
                <div className="rounded-xl bg-white/[0.06] px-3 py-2.5 ring-1 ring-inset ring-white/10">
                  <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Post-shock value</p>
                  <p className="mt-0.5 text-xs font-semibold">{formatMAD(selectedResult.postShockValue)}</p>
                </div>
                <div className="rounded-xl bg-white/[0.06] px-3 py-2.5 ring-1 ring-inset ring-white/10">
                  <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Largest loss</p>
                  <p className="mt-0.5 truncate text-xs font-semibold">
                    {largestLoss ? `${largestLoss.ticker} · -${formatCompactMAD(largestLoss.lossAmount)}` : '—'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <Card>
            <CardHeader
              title="Contribution by holding"
              subtitle="P&L impact of the scenario on each position (positive = loss)"
              action={<Badge tone="slate">{ASSETS.length} positions</Badge>}
            />
            <CardContent>
              <StressContributionChart result={selectedResult} />
            </CardContent>
          </Card>

          <Card className="border-brand-100 bg-brand-50/40">
            <div className="flex gap-3 p-4">
              <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-brand-600 shadow-sm">
                <Info size={15} />
              </span>
              <div>
                <p className="text-xs font-semibold text-ink-900">Reading the scenario</p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  Under the <strong>{selectedScenario.name}</strong> scenario, the portfolio would lose{' '}
                  <strong>{formatMAD(selectedResult.totalLoss)}</strong>, or{' '}
                  <strong>{formatPercent(selectedResult.lossPercent, 2)}</strong> of its value, bringing it to{' '}
                  <strong>{formatMAD(selectedResult.postShockValue)}</strong>.
                  {largestLoss ? (
                    <>
                      {' '}The largest contribution comes from <strong>{largestLoss.name}</strong> (
                      {formatSignedMAD(-largestLoss.lossAmount)}, shock {formatPercent(largestLoss.shock, 1)}).
                    </>
                  ) : null}
                  {largestGain ? (
                    <>
                      {' '}Diversification helps: <strong>{largestGain.name}</strong> would gain{' '}
                      {formatMAD(-largestGain.lossAmount)}.
                    </>
                  ) : null}
                </p>
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          {/* Assumptions */}
          <Card>
            <CardHeader
              title="Scenario assumptions"
              subtitle={selectedScenario.subtitle}
              action={<Badge tone="slate">{selectedScenario.id === 'custom' ? 'Custom' : 'Predefined'}</Badge>}
            />
            <CardContent className="space-y-4">
              <p className="text-[11px] leading-relaxed text-slate-600">{selectedScenario.description}</p>

              {selectedScenario.id === 'custom' ? (
                <div className="space-y-3 border-t border-slate-100 pt-3">
                  {CUSTOM_CLASSES.map((assetClass) => {
                    const value = customShocks[assetClass] ?? 0;
                    const disabled = assetClass === 'Cash';
                    return (
                      <div key={assetClass}>
                        <div className="mb-1 flex items-center justify-between">
                          <label className="text-[11px] font-medium text-slate-600" htmlFor={`shock-${assetClass}`}>
                            {assetClass}
                          </label>
                          <span
                            className={cn(
                              'text-[11px] font-bold tabular-nums',
                              value < 0 ? 'text-rose-600' : value > 0 ? 'text-emerald-600' : 'text-slate-400',
                            )}
                          >
                            {value > 0 ? '+' : ''}{value.toFixed(0)}%
                          </span>
                        </div>
                        <RangeInput
                          id={`shock-${assetClass}`}
                          value={disabled ? 0 : value}
                          min={-50}
                          max={20}
                          step={1}
                          disabled={disabled}
                          onChange={(next) =>
                            setCustomShocks((current) => ({ ...current, [assetClass]: next }))
                          }
                          // Cash is a capital-preservation bucket: no shock.
                        />
                        {disabled ? <p className="mt-1 text-[9px] text-slate-400">Cash is assumed stable.</p> : null}
                      </div>
                    );
                  })}
                  <Button variant="outline" size="sm" icon={<RotateCcw size={13} />} onClick={resetCustom} className="w-full">
                    Reset assumptions
                  </Button>
                </div>
              ) : (
                <div className="border-t border-slate-100 pt-3">
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Price shocks applied
                  </p>
                  <div className="space-y-1.5">
                    {ASSETS.map((asset) => {
                      const shock = assetShock(asset, selectedScenario);
                      return (
                        <div key={asset.id} className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-500">
                            {asset.ticker}
                            {asset.modifiedDuration ? (
                              <span className="ml-1 text-[9px] text-slate-400">
                                (D {asset.modifiedDuration})
                              </span>
                            ) : null}
                          </span>
                          <span
                            className={cn(
                              'font-semibold tabular-nums',
                              shock < 0 ? 'text-rose-600' : shock > 0 ? 'text-emerald-600' : 'text-slate-400',
                            )}
                          >
                            {shock > 0 ? '+' : ''}{formatPercent(shock, 2)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {selectedScenario.rateShock ? (
                    <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-2 text-[10px] leading-relaxed text-amber-700">
                      <Landmark size={12} className="mt-0.5 shrink-0" />
                      Bonds re-priced with ΔP/P ≈ −D·Δy + ½·C·Δy², Δy = +
                      {(selectedScenario.rateShock * 10000).toFixed(0)} bp.
                    </p>
                  ) : null}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="All scenarios"
              subtitle="Loss as % of portfolio value"
              action={<ArrowDownRight size={15} className="text-rose-500" />}
            />
            <CardContent>
              <StressComparisonChart scenarios={comparison} height={230} />
              <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
                The custom scenario reflects the current slider settings and updates in real time.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Asset-level table */}
      <Card className="mt-4 overflow-hidden">
        <CardHeader
          title="Asset-level impact"
          subtitle={`${selectedScenario.name} · pre-shock portfolio value ${formatMAD(totalValue)}`}
          action={<Badge tone={severity.tone}>{severity.label}</Badge>}
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-[10px] uppercase tracking-[0.1em] text-slate-400">
                <th className="px-5 py-2.5 font-semibold">Holding</th>
                <th className="px-5 py-2.5 font-semibold">Asset class</th>
                <th className="px-5 py-2.5 text-right font-semibold">Market value</th>
                <th className="px-5 py-2.5 text-right font-semibold">Shock</th>
                <th className="px-5 py-2.5 text-right font-semibold">P&L impact</th>
                <th className="px-5 py-2.5 text-right font-semibold">Post-shock value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {selectedResult.byAsset.map((row) => (
                <tr key={row.assetId} className="transition hover:bg-slate-50/70">
                  <td className="px-5 py-3">
                    <p className="font-semibold leading-tight text-ink-900">{row.name}</p>
                    <p className="text-[10px] font-medium text-slate-400">{row.ticker}</p>
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-500">{row.assetClass}</td>
                  <td className="px-5 py-3 whitespace-nowrap text-right tabular-nums text-slate-600">{formatMAD(row.value)}</td>
                  <td
                    className={cn(
                      'px-5 py-3 whitespace-nowrap text-right font-semibold tabular-nums',
                      row.shock < 0 ? 'text-rose-600' : row.shock > 0 ? 'text-emerald-600' : 'text-slate-400',
                    )}
                  >
                    {row.shock > 0 ? '+' : ''}{formatPercent(row.shock, 2)}
                  </td>
                  <td
                    className={cn(
                      'px-5 py-3 whitespace-nowrap text-right font-semibold tabular-nums',
                      row.lossAmount > 0 ? 'text-rose-600' : row.lossAmount < 0 ? 'text-emerald-600' : 'text-slate-500',
                    )}
                  >
                    {formatSignedMAD(-row.lossAmount)}
                  </td>
                  <td className="px-5 py-3 whitespace-nowrap text-right tabular-nums text-slate-600">
                    {formatMAD(row.postShockValue)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 bg-slate-50/70">
                <td className="px-5 py-3 font-semibold text-ink-900" colSpan={2}>
                  Total portfolio
                </td>
                <td className="px-5 py-3 whitespace-nowrap text-right font-semibold tabular-nums text-ink-900">
                  {formatMAD(totalValue)}
                </td>
                <td className="px-5 py-3 whitespace-nowrap text-right font-semibold tabular-nums text-slate-500">
                  -{formatPercent(selectedResult.lossPercent, 2)}
                </td>
                <td
                  className={cn(
                    'px-5 py-3 text-right font-bold tabular-nums',
                    selectedResult.totalLoss > 0 ? 'text-rose-600' : 'text-emerald-600',
                  )}
                >
                  {formatSignedMAD(-selectedResult.totalLoss)}
                </td>
                <td className="px-5 py-3 whitespace-nowrap text-right font-semibold tabular-nums text-ink-900">
                  {formatMAD(selectedResult.postShockValue)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      <p className="mt-4 text-[10px] leading-relaxed text-slate-400">
        Scenario shocks are hypothetical assumptions used for illustration, not forecasts. Duration-based
        bond re-pricing uses modified duration and convexity from the illustrative portfolio definition.
      </p>
    </div>
  );
}
