import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BacktestPoint, ConfidenceLevel } from '../../types';
import { formatDate, formatMAD, formatPercent } from '../../lib/format';
import { formatDayMonth } from '../../lib/date';
import { CHART_COLORS, TooltipCard } from './TooltipCard';

interface BacktestChartProps {
  points: BacktestPoint[];
  confidence: ConfidenceLevel;
  height?: number;
}

interface BacktestDatum {
  date: string;
  actualPercent: number;
  thresholdPercent: number;
  varAmount: number;
  actualPnL: number;
  violation: boolean;
  varPercent: number;
}

interface BacktestTooltipProps {
  active?: boolean;
  payload?: { payload: BacktestDatum }[];
}

function BacktestTooltip({ active, payload }: BacktestTooltipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <TooltipCard
      title={formatDate(point.date)}
      rows={[
        {
          label: 'Realised P&L',
          value: formatMAD(point.actualPnL),
          color: point.violation ? CHART_COLORS.rose : CHART_COLORS.brand,
        },
        {
          label: 'Realised return',
          value: `${point.actualPercent >= 0 ? '+' : ''}${point.actualPercent.toFixed(2)}%`,
        },
        { label: 'VaR limit (loss)', value: `-${point.varPercent.toFixed(2)}%`, color: CHART_COLORS.amber },
      ]}
      footer={point.violation ? 'VaR exception — loss exceeded the forecast' : 'Within the VaR limit'}
    />
  );
}

/**
 * VaR backtest: bars are realised daily returns, the amber line is the negative
 * VaR forecast, and red bars mark the exceptions (actual loss > VaR).
 */
export function BacktestChart({ points, confidence, height = 320 }: BacktestChartProps) {
  const data: BacktestDatum[] = points.map((point) => ({
    date: point.date,
    actualPercent: point.actualReturn * 100,
    thresholdPercent: -point.varPercent * 100,
    varAmount: point.varAmount,
    actualPnL: point.actualPnL,
    violation: point.violation,
    varPercent: point.varPercent * 100,
  }));

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 12, right: 12, left: 0, bottom: 0 }} barCategoryGap={0}>
          <CartesianGrid stroke={CHART_COLORS.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={formatDayMonth}
            tickLine={false}
            axisLine={false}
            minTickGap={48}
            dy={6}
          />
          <YAxis
            tickFormatter={(value: number) => `${value.toFixed(1)}%`}
            tickLine={false}
            axisLine={false}
            width={48}
          />
          <Tooltip content={<BacktestTooltip />} cursor={{ fill: 'rgba(37,99,235,0.04)' }} />
          <ReferenceLine y={0} stroke="#CBD5E1" strokeWidth={1} />

          <Bar dataKey="actualPercent" isAnimationActive={false}>
            {data.map((point) => (
              <Cell
                key={point.date}
                fill={point.violation ? CHART_COLORS.rose : point.actualPercent < 0 ? '#93BAFD' : '#5EEAD4'}
              />
            ))}
          </Bar>

          <Line
            type="stepAfter"
            dataKey="thresholdPercent"
            stroke={CHART_COLORS.amber}
            strokeWidth={1.6}
            dot={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>

      <div className="mt-2 flex flex-wrap items-center justify-center gap-4 text-[11px] text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-brand-400" /> Loss within VaR
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-teal-300" /> Gain
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-rose-500" /> Exception
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded-full bg-amber-500" /> VaR {formatPercent(confidence, 0)} limit
        </span>
      </div>
    </div>
  );
}
