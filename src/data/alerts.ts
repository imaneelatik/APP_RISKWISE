/**
 * Illustrative risk alerts for the dashboard feed.
 * The wording is realistic but the alerts are simulated for the academic demo.
 */

import type { RiskAlert } from '../types';

export const RISK_ALERTS: RiskAlert[] = [
  {
    id: 'alert-1',
    title: 'VaR utilisation at 94% of limit',
    description:
      'The 1-day 99% VaR now stands at 94% of the 1.75% internal risk limit. The risk committee should review equity exposure.',
    date: '2026-11-12',
    severity: 'critical',
    category: 'Limit monitoring',
  },
  {
    id: 'alert-2',
    title: 'Volatility regime shift detected',
    description:
      'Rolling 20-day volatility is 23% above its 90-day average. Parametric VaR may understate current risk.',
    date: '2026-11-10',
    severity: 'warning',
    category: 'Market risk',
  },
  {
    id: 'alert-3',
    title: 'Concentration in Moroccan equities',
    description:
      'Moroccan equities represent 42% of the portfolio. A single-sector shock would drive most of the aggregate loss.',
    date: '2026-11-06',
    severity: 'warning',
    category: 'Concentration',
  },
  {
    id: 'alert-4',
    title: 'Backtesting exceptions within tolerance',
    description:
      '3 exceptions over the last 60 trading days versus 3.0 expected at 95%. The model remains statistically valid.',
    date: '2026-11-03',
    severity: 'info',
    category: 'Model validation',
  },
  {
    id: 'alert-5',
    title: 'Quarterly stress-test pack due',
    description:
      'The Q4 2026 regulatory stress-testing pack must be submitted by 30 November 2026.',
    date: '2026-10-28',
    severity: 'info',
    category: 'Reporting',
  },
];
