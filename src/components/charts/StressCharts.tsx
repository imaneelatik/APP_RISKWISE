import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { StressResult } from '../../types';
import { formatCompactMAD, formatMAD, formatPercent } from '../../lib/format';
import { CHART_COLORS, TooltipCard } from './TooltipCard';

export interface ScenarioSummary {
  id: string;
  name: string;
  shortName?: string;
  lossAmount: number;
  /** Loss as a fraction of portfolio value (0.15 = 15%). */
  lossPercent: number;
}

interface StressComparisonChartProps {
  scenarios: ScenarioSummary[];
  height?: number;
}

interface ComparisonDatum extends ScenarioSummary {
  /** Loss in percentage points, used for plotting. */
  lossPoints: number;
  /** Short label for the category axis. */
  label: string;
}

interface ComparisonTooltipProps {
  active?: boolean;
  payload?: { payload: ComparisonDatum }[];
}

function ComparisonTooltip({ active, payload }: ComparisonTooltipProps) {
  if (!active || !payload?.length) return null;
  const scenario = payload[0].payload;
  return (
    <TooltipCard
      title={scenario.name}
      rows={[
        { label: 'Projected loss', value: formatMAD(scenario.lossAmount), color: CHART_COLORS.rose },
        { label: 'Loss / portfolio', value: formatPercent(scenario.lossPercent, 2) },
      ]}
      footer="Positive loss = portfolio depreciation"
    />
  );
}

interface CategoryTickProps {
  x?: number;
  y?: number;
  payload?: { value?: string };
}

/**
 * Category axis tick rendered by hand so labels stay on one line.
 * Recharts' default tick wraps on spaces when the axis is narrow, which
 * turned "Market crash" into two stacked lines inside the sidebar card.
 */
function CategoryTick({ x = 0, y = 0, payload }: CategoryTickProps) {
  const label = payload?.value ?? '';
  const text = label.length > 16 ? `${label.slice(0, 15)}…` : label;
  return (
    <text
      x={x}
      y={y}
      dx={-6}
      dy={3.5}
      textAnchor="end"
      fontSize={10}
      fontWeight={600}
      fill="#64748B"
    >
      {text}
    </text>
  );
}

/** Side-by-side projected losses of every predefined scenario. */
export function StressComparisonChart({ scenarios, height = 240 }: StressComparisonChartProps) {
  const data: ComparisonDatum[] = [...scenarios]
    .sort((a, b) => b.lossPercent - a.lossPercent)
    .map((scenario) => ({
      ...scenario,
      label: scenario.shortName ?? scenario.name,
      lossPoints: scenario.lossPercent * 100,
    }));

  // Round the loss axis to a clean multiple so ticks read 0%, 5%, 10%... instead
  // of Recharts' automatic 0 / 6 / 12 / 23 sequence.
  const maxPoints = data.reduce((max, datum) => Math.max(max, datum.lossPoints), 0);
  const tickStep = maxPoints > 24 ? 10 : 5;
  const axisMax = Math.max(tickStep, Math.ceil((maxPoints + 2) / tickStep) * tickStep);
  const percentTicks = Array.from(
    { length: Math.round(axisMax / tickStep) + 1 },
    (_, index) => index * tickStep,
  );

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 22, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={CHART_COLORS.grid} strokeDasharray="3 3" horizontal={false} />
          <XAxis
            type="number"
            tickFormatter={(value: number) => `${value.toFixed(0)}%`}
            tickLine={false}
            axisLine={false}
            domain={[0, axisMax]}
            ticks={percentTicks}
            tick={{ fontSize: 10 }}
          />
          <YAxis
            type="category"
            dataKey="label"
            tickLine={false}
            axisLine={false}
            width={100}
            interval={0}
            tick={<CategoryTick />}
          />
          <Tooltip content={<ComparisonTooltip />} cursor={{ fill: 'rgba(244,63,94,0.05)' }} />
          <Bar dataKey="lossPoints" radius={[0, 5, 5, 0]} barSize={18} isAnimationActive={false}>
            {data.map((scenario) => (
              <Cell
                key={scenario.id}
                fill={scenario.lossPoints > 15 ? CHART_COLORS.rose : scenario.lossPoints > 6 ? '#FB923C' : CHART_COLORS.amber}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

interface ContributionProps {
  result: StressResult;
  height?: number;
}

interface ContributionDatum {
  ticker: string;
  name: string;
  lossAmount: number;
  shock: number;
}

interface ContributionTooltipProps {
  active?: boolean;
  payload?: { payload: ContributionDatum }[];
}

function ContributionTooltip({ active, payload }: ContributionTooltipProps) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <TooltipCard
      title={row.name}
      rows={[
        { label: 'P&L impact', value: (row.lossAmount >= 0 ? '+' : '-') + formatMAD(Math.abs(row.lossAmount)), color: row.lossAmount >= 0 ? CHART_COLORS.rose : CHART_COLORS.teal },
        { label: 'Price shock', value: formatPercent(row.shock, 2) },
      ]}
    />
  );
}

/** Asset-level contribution to the loss of the selected scenario. */
export function StressContributionChart({ result, height }: ContributionProps) {
  const data: ContributionDatum[] = result.byAsset.map((row) => ({
    ticker: row.ticker,
    name: row.name,
    lossAmount: Math.round(row.lossAmount),
    shock: row.shock,
  }));

  return (
    <div style={{ width: '100%', height: height ?? Math.max(240, data.length * 32 + 40) }}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, left: 4, bottom: 0 }}>
          <CartesianGrid stroke={CHART_COLORS.grid} strokeDasharray="3 3" horizontal={false} />
          <XAxis
            type="number"
            tickFormatter={(value: number) => formatCompactMAD(value).replace('MAD ', '')}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 10 }}
          />
          <YAxis
            type="category"
            dataKey="ticker"
            tickLine={false}
            axisLine={false}
            width={54}
            tick={{ fontSize: 11, fontWeight: 600 }}
          />
          <Tooltip content={<ContributionTooltip />} cursor={{ fill: 'rgba(37,99,235,0.04)' }} />
          <Bar dataKey="lossAmount" radius={[0, 4, 4, 0]} barSize={16} isAnimationActive={false}>
            {data.map((row) => (
              <Cell key={row.ticker} fill={row.lossAmount >= 0 ? CHART_COLORS.rose : CHART_COLORS.teal} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
