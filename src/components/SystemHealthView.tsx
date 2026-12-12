import { RefreshCw, Server, Shield, Cpu } from 'lucide-react';
import { HealthStatus } from '../shared/types';

interface SystemHealthViewProps {
  health: HealthStatus | null;
  loading: boolean;
  onRefresh: () => void;
}

export function SystemHealthView({
  health,
  loading,
  onRefresh,
}: SystemHealthViewProps) {
  return (
    <div className="space-y-4">
      <section className="bg-[#0E1420] border border-slate-800/80 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Runtime & Service Diagnostics
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Live status polled directly from backend Express endpoint /api/health
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-100 bg-[#121927] hover:bg-slate-800 border border-slate-700/80 rounded-md transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-cyan-400' : ''}`} />
            <span>Re-check Health</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-[#0B101B] border border-slate-800/80 rounded-md p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Server className="h-4 w-4 text-cyan-400" />
              <span>Express Backend API</span>
            </div>
            <div className="text-lg font-semibold font-mono text-slate-100">
              {health?.backendConnected ? 'CONNECTED' : 'UNREACHABLE'}
            </div>
            <div className="text-xs text-slate-500">
              Last checked: {health ? health.timestamp.replace('T', ' ').slice(0, 19) + ' UTC' : '—'}
            </div>
          </div>

          <div className="bg-[#0B101B] border border-slate-800/80 rounded-md p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Cpu className="h-4 w-4 text-violet-400" />
              <span>Gemini AI Engine</span>
            </div>
            <div className="text-lg font-semibold font-mono text-slate-100">
              {health?.geminiReachable
                ? 'READY'
                : health?.geminiConfigured
                ? 'DEGRADED'
                : 'NOT CONFIGURED'}
            </div>
            <div className="text-xs text-slate-500">
              Model: <span className="font-mono text-slate-300">{health?.model ?? 'gemini-4-hydrogen'}</span>
            </div>
          </div>

          <div className="bg-[#0B101B] border border-slate-800/80 rounded-md p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Shield className="h-4 w-4 text-emerald-400" />
              <span>Secret Boundary</span>
            </div>
            <div className="text-lg font-semibold font-mono text-emerald-300">
              SERVER-ONLY
            </div>
            <div className="text-xs text-slate-500">
              API key stays in backend process.env; browser receives analysis JSON only.
            </div>
          </div>
        </div>

        {health?.message && (
          <div className="p-3 rounded-md bg-[#0B101B] border border-slate-800/80 text-xs text-slate-300 font-mono">
            Diagnostic detail: {health.message}
          </div>
        )}
      </section>
    </div>
  );
}
