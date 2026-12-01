import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { buildHistogram } from '../../lib/finance';
import { formatPercentPoints } from '../../lib/format';
import { CHART_COLORS, TooltipCard } from './TooltipCard';

interface RiskDistributionChartProps {
  returns: number[];
  /** VaR thresholds as positive decimals (0.0123 = 1.23%), matching `returns`. */
  var95: number;
  var99: number;
  height?: number | string;
  /** Horizon of the supplied returns — used only to label the tooltip. */
  horizon?: 1 | 10;
}

interface DistributionTooltipProps {
  active?: boolean;
  payload?: { payload: { from: number; to: number; count: number } }[];
  horizon?: 1 | 10;
  observations?: number;
}

function DistributionTooltip({ active, payload, horizon = 1, observations = 0 }: DistributionTooltipProps) {
  if (!active || !payload?.length) return null;
  const bin = payload[0].payload;
  return (
    <TooltipCard
      title={horizon === 1 ? 'Daily return bucket' : '10-day return bucket'}
      rows={[
        { label: 'Range', value: `${formatPercentPoints(bin.from * 100, 2)} → ${formatPercentPoints(bin.to * 100, 2)}` },
        { label: 'Observations', value: bin.count, color: CHART_COLORS.brand },
      ]}
      footer={
        horizon === 1
          ? `${observations} simulated trading days`
          : `${observations} overlapping 10-day windows`
      }
    />
  );
}

/**
 * Histogram of daily portfolio returns. Bars in the left tail (beyond VaR) are
 * highlighted in red so the tail-risk area is immediately visible.
 */
export function RiskDistributionChart({
  returns,
  var95,
  var99,
  height = 260,
  horizon = 1,
}: RiskDistributionChartProps) {
  const bins = useMemo(() => buildHistogram(returns, 26), [returns]);

  const labelFor = (threshold: number) => {
    const target = -threshold;
    // Use the closest bin centre so the reference line lands on a bar.
    const bin = bins.reduce(
      (best, entry) =>
        Math.abs(entry.mid - target) < Math.abs(best.mid - target) ? entry : best,
      bins[0],
    );
    return bin?.label;
  };

  const var95Label = labelFor(var95);
  const var99Label = labelFor(var99);

  return (
    <div style={{ width: '100%', height }} className="min-h-[240px]">
      <ResponsiveContainer>
        <BarChart data={bins} margin={{ top: 10, right: 8, left: 0, bottom: 0 }} barCategoryGap={1}>
          <CartesianGrid stroke={CHART_COLORS.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            interval={4}
            dy={4}
            tick={{ fontSize: 10 }}
          />
          <YAxis tickLine={false} axisLine={false} width={32} allowDecimals={false} />
          <Tooltip
            content={
              <DistributionTooltip horizon={horizon} observations={returns.length} />
            }
            cursor={{ fill: 'rgba(37,99,235,0.05)' }}
          />

          {var95Label ? (
            <ReferenceLine
              x={var95Label}
              stroke={CHART_COLORS.amber}
              strokeDasharray="4 3"
              strokeWidth={1.5}
            />
          ) : null}

          {var99Label ? (
            <ReferenceLine
              x={var99Label}
              stroke={CHART_COLORS.rose}
              strokeDasharray="4 3"
              strokeWidth={1.5}
            />
          ) : null}

          <Bar dataKey="count" radius={[3, 3, 0, 0]} isAnimationActive={false}>
            {bins.map((bin) => {
              const isVaR99Tail = bin.mid <= -var99;
              const isVaR95Tail = bin.mid <= -var95;
              return (
                <Cell
                  key={bin.label}
                  fill={
                    isVaR99Tail
                      ? CHART_COLORS.rose
                      : isVaR95Tail
                        ? '#FBBF24'
                        : bin.mid < 0
                          ? CHART_COLORS.brandLight
                          : CHART_COLORS.teal
                  }
                  fillOpacity={0.9}
                />
              );
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
