import { useEffect, useState } from 'react';
import { Menu, RefreshCw, User } from 'lucide-react';
import { HealthStatus } from '../shared/types';
import { NavSection } from './Sidebar';

interface TopBarProps {
  activeSection: NavSection;
  health: HealthStatus | null;
  healthLoading: boolean;
  onRefreshHealth: () => void;
  onOpenMobileMenu: () => void;
}

const SECTION_TITLES: Record<NavSection, string> = {
  overview: 'Overview',
  analyze: 'Analyze Logs',
  history: 'Incident History',
  datasets: 'Test Datasets & Verification',
  health: 'System Health',
  settings: 'Analyzer Settings',
};

export function TopBar({
  activeSection,
  health,
  healthLoading,
  onRefreshHealth,
  onOpenMobileMenu,
}: TopBarProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formattedClock = now.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  const backendOk = health?.backendConnected ?? false;
  const geminiOk = health?.geminiReachable ?? false;

  return (
    <header className="h-16 shrink-0 border-b border-slate-800/80 bg-[#0B101B]/90 backdrop-blur-sm px-4 lg:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-md border border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800/50"
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="text-slate-500 hidden sm:inline whitespace-nowrap">TRACEPOINT</span>
          <span className="text-slate-600 hidden sm:inline" aria-hidden="true">/</span>
          <h1 className="font-semibold text-slate-100 truncate">
            {SECTION_TITLES[activeSection]}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-4 lg:gap-6 shrink-0">
        <div className="hidden md:flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span
              className={`h-2 w-2 rounded-full ${
                backendOk ? 'bg-emerald-400' : 'bg-rose-500'
              }`}
              aria-hidden="true"
            />
            <span className="text-slate-400">Backend:</span>
            <span className={backendOk ? 'text-emerald-300 font-medium' : 'text-rose-300 font-medium'}>
              {backendOk ? 'Connected' : 'Offline'}
            </span>
          </div>

          <span className="text-slate-700" aria-hidden="true">·</span>

          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span
              className={`h-2 w-2 rounded-full ${
                geminiOk
                  ? 'bg-cyan-400'
                  : health?.geminiConfigured
                  ? 'bg-amber-400'
                  : 'bg-rose-500'
              }`}
              aria-hidden="true"
            />
            <span className="text-slate-400">Gemini API:</span>
            <span
              className={
                geminiOk
                  ? 'text-cyan-300 font-medium'
                  : health?.geminiConfigured
                  ? 'text-amber-300 font-medium'
                  : 'text-rose-300 font-medium'
              }
            >
              {geminiOk
                ? 'Ready'
                : health?.geminiConfigured
                ? 'Degraded'
                : 'Not Configured'}
            </span>
          </div>

          <button
            type="button"
            onClick={onRefreshHealth}
            disabled={healthLoading}
            className="p-1 text-slate-400 hover:text-cyan-300 transition-colors disabled:opacity-50"
            title="Refresh backend & Gemini status"
            aria-label="Refresh backend and Gemini status"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${healthLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="hidden xl:block text-xs font-mono tabular-nums text-slate-400 whitespace-nowrap">
          {formattedClock}
        </div>

        <div className="flex items-center gap-2.5 pl-3 border-l border-slate-800/80 whitespace-nowrap shrink-0">
          <div className="h-7 w-7 rounded-md bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-300">
            <User className="h-3.5 w-3.5" />
          </div>
          <div className="hidden sm:block text-left leading-tight">
            <div className="text-xs font-medium text-slate-200">On-Call SRE</div>
            <div className="text-[11px] text-slate-500">Incident Response</div>
          </div>
        </div>
      </div>
    </header>
  );
}
