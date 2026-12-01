import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PerformancePoint } from '../../types';
import { formatCompactMAD, formatMAD, formatSignedPercentPoints } from '../../lib/format';
import { formatShortMonthYear } from '../../lib/date';
import { CHART_COLORS, TooltipCard } from './TooltipCard';

interface PerformanceChartProps {
  data: PerformancePoint[];
  height?: number | string;
}

interface PerformanceTooltipProps {
  active?: boolean;
  payload?: { payload: PerformancePoint }[];
  label?: string;
}

function PerformanceTooltip({ active, payload }: PerformanceTooltipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <TooltipCard
      title={formatShortMonthYear(point.date)}
      rows={[
        { label: 'Portfolio value', value: formatMAD(point.value), color: CHART_COLORS.brand },
        {
          label: 'Return since start',
          value: formatSignedPercentPoints(point.returnSinceStart),
          color: CHART_COLORS.teal,
        },
      ]}
      footer="Simulated portfolio equity curve"
    />
  );
}

/** Portfolio equity curve — area chart with a soft blue gradient. */
export function PerformanceChart({ data, height = 300 }: PerformanceChartProps) {
  return (
    <div style={{ width: '100%', height }} className="min-h-[260px]">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="performanceFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={CHART_COLORS.brand} stopOpacity={0.24} />
              <stop offset="70%" stopColor={CHART_COLORS.brand} stopOpacity={0.06} />
              <stop offset="100%" stopColor={CHART_COLORS.brand} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={CHART_COLORS.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={formatShortMonthYear}
            tickLine={false}
            axisLine={false}
            minTickGap={56}
            dy={6}
          />
          <YAxis
            tickFormatter={(value: number) => `${(value / 1_000_000).toFixed(2)}M`}
            tickLine={false}
            axisLine={false}
            width={54}
            domain={['auto', 'auto']}
          />
          <Tooltip content={<PerformanceTooltip />} cursor={{ stroke: '#CBD5E1', strokeDasharray: '4 4' }} />
          <Area
            type="monotone"
            dataKey="value"
            stroke={CHART_COLORS.brand}
            strokeWidth={2.4}
            fill="url(#performanceFill)"
            isAnimationActive={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff', fill: CHART_COLORS.brand }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
