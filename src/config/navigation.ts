import {
  Calculator,
  FileText,
  LayoutDashboard,
  LineChart,
  ShieldAlert,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  /** Short label used in the top bar breadcrumb. */
  shortLabel: string;
  icon: LucideIcon;
  description: string;
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    label: 'Overview',
    items: [
      {
        to: '/',
        label: 'Dashboard',
        shortLabel: 'Dashboard',
        icon: LayoutDashboard,
        description: 'Key indicators, performance and alerts',
      },
    ],
  },
  {
    label: 'Risk analytics',
    items: [
      {
        to: '/var-calculator',
        label: 'VaR Calculator',
        shortLabel: 'VaR Calculator',
        icon: Calculator,
        description: 'Historical, parametric and Monte Carlo',
      },
      {
        to: '/stress-testing',
        label: 'Stress Testing',
        shortLabel: 'Stress Testing',
        icon: ShieldAlert,
        description: 'Scenario analysis and sensitivity',
      },
      {
        to: '/backtesting',
        label: 'Backtesting',
        shortLabel: 'Backtesting',
        icon: LineChart,
        description: 'Model validation and exceptions',
      },
    ],
  },
  {
    label: 'Reporting',
    items: [
      {
        to: '/reports',
        label: 'Risk Reports',
        shortLabel: 'Reports',
        icon: FileText,
        description: 'Consolidated risk summary and PDF export',
      },
    ],
  },
];

export const ALL_NAV_ITEMS = NAV_SECTIONS.flatMap((section) => section.items);
