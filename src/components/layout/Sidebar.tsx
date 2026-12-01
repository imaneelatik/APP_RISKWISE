import { NavLink } from 'react-router-dom';
import { Info, ShieldCheck, Sparkles, X } from 'lucide-react';
import { NAV_SECTIONS } from '../../config/navigation';
import { cn } from '../../lib/utils';
import { useAi } from '../../context/AiContext';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

export function Sidebar({ open, onClose }: SidebarProps) {
  const { openChat } = useAi();
  return (
    <>
      {/* Mobile overlay */}
      <div
        className={cn(
          'fixed inset-0 z-40 bg-navy-950/60 backdrop-blur-sm transition-opacity lg:hidden',
          open ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className={cn(
          'app-sidebar fixed inset-y-0 left-0 z-50 flex w-[268px] flex-col bg-navy-900 text-slate-300 transition-transform duration-300 lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        {/* Subtle radial highlight */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(80%_60%_at_30%_0%,rgba(37,99,235,0.22),transparent)]"
          aria-hidden="true"
        />

        {/* Brand */}
        <div className="relative flex items-center justify-between px-5 pb-5 pt-6">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-teal-500 shadow-lg shadow-brand-900/40">
              <ShieldCheck size={21} strokeWidth={2.2} className="text-white" />
            </div>
            <div>
              <p className="text-[17px] font-extrabold tracking-[0.08em] text-white">RISKWISE</p>
              <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-slate-400">
                Risk Analytics Suite
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation */}
        <nav className="relative flex-1 space-y-6 overflow-y-auto px-3 py-2 scrollbar-slim">
          {NAV_SECTIONS.map((section) => (
            <div key={section.label}>
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                {section.label}
              </p>
              <div className="space-y-1">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={onClose}
                      end={item.to === '/'}
                      className={({ isActive }) =>
                        cn(
                          'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
                          isActive
                            ? 'bg-white/10 text-white shadow-inner'
                            : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-100',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <span
                            className={cn(
                              'absolute left-0 h-5 w-0.5 rounded-full bg-teal-400 transition-opacity',
                              isActive ? 'opacity-100' : 'opacity-0',
                            )}
                          />
                          <Icon
                            size={18}
                            strokeWidth={2}
                            className={cn(
                              'shrink-0 transition-colors',
                              isActive ? 'text-teal-300' : 'text-slate-500 group-hover:text-slate-300',
                            )}
                          />
                          <span className="truncate">{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* AI Assistant quick action */}
        <div className="relative px-3 pb-2">
          <button
            onClick={() => {
              onClose();
              openChat();
            }}
            className="flex w-full items-center justify-between rounded-xl border border-teal-500/30 bg-teal-500/10 px-3 py-2.5 text-xs font-semibold text-teal-300 transition hover:bg-teal-500/20 hover:text-white"
          >
            <div className="flex items-center gap-2.5">
              <Sparkles size={16} className="text-teal-400" />
              <span>Ask AI Risk Analyst</span>
            </div>
            <span className="rounded-md bg-teal-500/20 px-1.5 py-0.5 text-[9px] font-bold text-teal-300">
              Gemini
            </span>
          </button>
        </div>

        {/* Data notice */}
        <div className="relative mx-4 mb-4 rounded-xl border border-white/10 bg-white/[0.04] p-3">
          <div className="flex items-center gap-2">
            <Info size={13} className="text-teal-300" />
            <p className="text-[11px] font-semibold text-slate-200">Illustrative data</p>
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
            Portfolio, prices and returns are simulated for academic demonstration. Not investment
            advice.
          </p>
        </div>

        {/* User */}
        <div className="relative border-t border-white/10 px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-teal-400 to-brand-500 text-[11px] font-bold text-navy-950">
              YA
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">Yassine Amrani</p>
              <p className="truncate text-[10px] text-slate-400">Finance student · ENCG</p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
