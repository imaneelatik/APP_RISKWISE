import type { RiskLevel } from '../../types';

const LEVEL_COLORS: Record<RiskLevel, string> = {
  Low: '#14B8A6',
  Moderate: '#2563EB',
  High: '#F59E0B',
  'Very High': '#F43F5E',
};

const LEVEL_TRACK: Record<RiskLevel, string> = {
  Low: '#CCFBF1',
  Moderate: '#DBEAFE',
  High: '#FEF3C7',
  'Very High': '#FFE4E6',
};

function polar(cx: number, cy: number, radius: number, angle: number) {
  const radians = (angle * Math.PI) / 180;
  return { x: cx + radius * Math.cos(radians), y: cy - radius * Math.sin(radians) };
}

function arcPath(cx: number, cy: number, radius: number, startAngle: number, endAngle: number) {
  const start = polar(cx, cy, radius, startAngle);
  const end = polar(cx, cy, radius, endAngle);
  const largeArc = Math.abs(endAngle - startAngle) > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

/**
 * Semicircular composite risk gauge.
 * The score (0–100) is mapped onto a 180° arc; colour reflects the risk band.
 */
export function RiskGauge({ score, level }: { score: number; level: RiskLevel }) {
  const clamped = Math.min(100, Math.max(0, score));
  const angle = 180 - (clamped / 100) * 180;
  const color = LEVEL_COLORS[level];
  const track = LEVEL_TRACK[level];
  const endPoint = polar(110, 112, 84, angle);

  return (
    <div className="mx-auto w-full max-w-[236px]">
      <svg viewBox="0 0 220 140" className="w-full overflow-visible" role="img" aria-label={`Risk score ${clamped} out of 100, ${level}`}>
        <defs>
          <linearGradient id="gaugeProgress" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={color} stopOpacity={0.65} />
            <stop offset="100%" stopColor={color} />
          </linearGradient>
        </defs>

        <path
          d={arcPath(110, 112, 84, 180, 0)}
          fill="none"
          stroke={track}
          strokeWidth={14}
          strokeLinecap="round"
        />
        {clamped > 0.5 ? (
          <path
            d={arcPath(110, 112, 84, 180, angle)}
            fill="none"
            stroke="url(#gaugeProgress)"
            strokeWidth={14}
            strokeLinecap="round"
          />
        ) : null}

        <circle cx={endPoint.x} cy={endPoint.y} r={7} fill="#fff" stroke={color} strokeWidth={3.5} />

        <text x="110" y="94" textAnchor="middle" fontSize="36" fontWeight="800" fill="#0B1220">
          {clamped}
        </text>
        <text x="110" y="110" textAnchor="middle" fontSize="10" fontWeight="600" fill="#94A3B8">
          OUT OF 100
        </text>

        <text x="18" y="136" textAnchor="middle" fontSize="9" fill="#94A3B8" fontWeight="600">
          0
        </text>
        <text x="110" y="136" textAnchor="middle" fontSize="9" fill="#94A3B8" fontWeight="600">
          50
        </text>
        <text x="202" y="136" textAnchor="middle" fontSize="9" fill="#94A3B8" fontWeight="600">
          100
        </text>
      </svg>
    </div>
  );
}

export function riskLevelColors(level: RiskLevel): { text: string; bg: string; dot: string } {
  switch (level) {
    case 'Low':
      return { text: 'text-teal-700', bg: 'bg-teal-50', dot: 'bg-teal-500' };
    case 'Moderate':
      return { text: 'text-brand-700', bg: 'bg-brand-50', dot: 'bg-brand-500' };
    case 'High':
      return { text: 'text-amber-700', bg: 'bg-amber-50', dot: 'bg-amber-500' };
    default:
      return { text: 'text-rose-700', bg: 'bg-rose-50', dot: 'bg-rose-500' };
  }
}
