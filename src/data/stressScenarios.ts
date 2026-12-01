/**
 * Predefined stress-test scenarios.
 *
 * Shocks are deliberate scenario assumptions (not statistical estimates).
 * For interest-rate scenarios, bond re-pricing is computed in `finance.ts`
 * with modified duration and convexity instead of using a hard-coded shock.
 */

import type { StressScenario } from '../types';

export const STRESS_SCENARIOS: StressScenario[] = [
  {
    id: 'market-crash',
    name: 'Market crash',
    subtitle: '2008-style systemic sell-off',
    description:
      'A severe global risk-off episode: equities fall 30–42%, credit spreads widen and government bonds rally as investors seek safety.',
    icon: 'crash',
    shocks: {
      atw: -0.38,
      iam: -0.3,
      bcp: -0.42,
      'gov-bond': 0.04, // flight to quality: yields fall, prices rise
      'corp-bond': -0.09,
      sp500: -0.35,
      gold: 0.08,
      cash: 0,
    },
  },
  {
    id: 'rates-200bp',
    name: 'Interest rates +200 bp',
    subtitle: 'Parallel upward shift of the yield curve',
    description:
      'An inflation surprise pushes yields up 200 basis points. Bond prices fall according to their modified duration and convexity; equities de-rate.',
    icon: 'rates',
    rateShock: 0.02,
    shocks: {
      atw: -0.06,
      iam: -0.05,
      bcp: -0.07,
      sp500: -0.08,
      gold: -0.04,
      cash: 0.004,
    },
  },
  {
    id: 'equity-decline',
    name: 'Asset price decline',
    subtitle: 'Local equity market −20%',
    description:
      'A domestic equity correction of 20% with limited contagion to credit and commodities. A realistic "bad year" for a balanced Moroccan portfolio.',
    icon: 'equity',
    shocks: {
      atw: -0.2,
      iam: -0.18,
      bcp: -0.22,
      'gov-bond': 0.01,
      'corp-bond': -0.02,
      sp500: -0.12,
      gold: -0.03,
      cash: 0,
    },
  },
];

export const DEFAULT_CUSTOM_SHOCKS: Record<string, number> = {
  'Moroccan Equity': -0.15,
  'International Equity': -0.1,
  'Government Bonds': -0.03,
  'Corporate Bonds': -0.04,
  Commodity: -0.08,
  Cash: 0,
};

export const CUSTOM_SCENARIO: StressScenario = {
  id: 'custom',
  name: 'Custom scenario',
  subtitle: 'User-defined shocks',
  description:
    'Build your own scenario by applying a price shock to each asset class. Useful for reverse stress testing and sensitivity analysis.',
  icon: 'custom',
  shocks: {},
};
