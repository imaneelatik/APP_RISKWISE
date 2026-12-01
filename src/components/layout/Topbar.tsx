import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, CalendarDays, ChevronRight, Menu, Sparkles } from 'lucide-react';
import { ALL_NAV_ITEMS } from '../../config/navigation';
import { RISK_ALERTS } from '../../data/alerts';
import { cn } from '../../lib/utils';
import { useAi } from '../../context/AiContext';

interface TopbarProps {
  onMenu: () => void;
}

const SEVERITY_DOT: Record<string, string> = {
  critical: 'bg-rose-500',
  warning: 'bg-amber-500',
  info: 'bg-brand-500',
};

export function Topbar({ onMenu }: TopbarProps) {
  const { openChat } = useAi();
  const location = useLocation();
  const current = ALL_NAV_ITEMS.find((item) =>
    item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to),
  );
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setNotificationsOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) {
        setNotificationsOpen(false);
      }
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  return (
    <header className="app-topbar sticky top-0 z-30 flex h-[68px] items-center justify-between gap-4 border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          onClick={onMenu}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 lg:hidden"
          aria-label="Open navigation"
        >
          <Menu size={18} />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <span className="hidden sm:inline">Workspace</span>
            <ChevronRight size={12} className="hidden sm:inline" />
            <span className="truncate text-slate-500">{current?.label ?? 'Dashboard'}</span>
          </div>
          <p className="truncate text-sm font-semibold text-ink-900">
            {current?.description ?? 'Portfolio risk overview'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <span className="hidden items-center gap-1.5 rounded-full border border-amber-200/80 bg-amber-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-amber-700 md:inline-flex">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          Simulated data
        </span>

        <span className="hidden items-center gap-1.5 text-[11px] font-medium text-slate-500 lg:flex">
          <CalendarDays size={14} className="text-slate-400" />
          As of 13 Nov 2026
        </span>

        {/* AI Risk Analyst button */}
        <button
          onClick={() => openChat()}
          className="relative inline-flex h-9 items-center gap-1.5 rounded-lg border border-teal-200/90 bg-gradient-to-r from-teal-50 to-emerald-50 px-2.5 sm:px-3 text-xs font-semibold text-teal-800 shadow-2xs transition hover:border-teal-300 hover:from-teal-100/80 hover:to-emerald-100/80 hover:text-teal-950 active:scale-95"
          aria-label="Open AI Risk Analyst"
        >
          <Sparkles size={15} className="text-teal-600 animate-pulse" />
          <span className="hidden sm:inline">AI Risk Analyst</span>
          <span className="sm:hidden">AI</span>
          <span className="rounded-full bg-teal-200/80 px-1.5 py-0.5 text-[9px] font-bold text-teal-900">
            Gemini
          </span>
        </button>

        <div className="relative" ref={panelRef}>
          <button
            onClick={() => setNotificationsOpen((open) => !open)}
            className="relative grid h-9 w-9 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-ink-900"
            aria-label="Notifications"
            aria-expanded={notificationsOpen}
          >
            <Bell size={17} />
            <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-rose-500 ring-2 ring-white" />
          </button>

          {notificationsOpen ? (
            <div className="absolute right-0 top-11 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lifted animate-fade-in">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <p className="text-xs font-semibold text-ink-900">Risk alerts</p>
                <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-600">
                  2 open
                </span>
              </div>
              <ul className="divide-y divide-slate-100">
                {RISK_ALERTS.slice(0, 3).map((alert) => (
                  <li key={alert.id} className="flex gap-2.5 px-4 py-3">
                    <span
                      className={cn('mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full', SEVERITY_DOT[alert.severity])}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-ink-900">{alert.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-500">
                        {alert.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
              <Link
                to="/"
                className="block border-t border-slate-100 px-4 py-2.5 text-center text-[11px] font-semibold text-brand-600 transition hover:bg-brand-50"
              >
                View all risk alerts
              </Link>
            </div>
          ) : null}
        </div>

        <div className="hidden h-8 w-px bg-slate-200 sm:block" />

        <div className="flex items-center gap-2">
          <div className="grid h-8 w-8 place-items-center rounded-full bg-navy-900 text-[10px] font-bold text-white">
            YA
          </div>
          <div className="hidden xl:block">
            <p className="text-[11px] font-semibold leading-tight text-ink-900">Yassine Amrani</p>
            <p className="text-[10px] leading-tight text-slate-400">Portfolio analyst</p>
          </div>
        </div>
      </div>
    </header>
  );
}
