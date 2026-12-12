import { ArrowUpRight, History } from 'lucide-react';
import { IncidentAnalysisResponse, IncidentHistoryItem } from '../shared/types';

interface HistoryViewProps {
  history: IncidentHistoryItem[];
  onInspectIncident: (incident: IncidentAnalysisResponse) => void;
  onGoToAnalyze: () => void;
}

export function HistoryView({
  history,
  onInspectIncident,
  onGoToAnalyze,
}: HistoryViewProps) {
  if (history.length === 0) {
    return (
      <section className="bg-[#0E1420] border border-slate-800/80 rounded-lg p-10 text-center space-y-3">
        <History className="h-8 w-8 text-slate-500 mx-auto" />
        <h2 className="text-sm font-semibold text-slate-200">No Incident Analyses Recorded Yet</h2>
        <p className="text-xs text-slate-400 max-w-md mx-auto">
          Run an incident analysis from a pasted log stream, uploaded file, or sample dataset to inspect past runs here.
        </p>
        <button
          type="button"
          onClick={onGoToAnalyze}
          className="mt-2 inline-flex items-center px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-md transition-colors"
        >
          Analyze First Incident
        </button>
      </section>
    );
  }

  return (
    <section className="bg-[#0E1420] border border-slate-800/80 rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">Session Incident History</h2>
          <p className="text-xs text-slate-500">
            Completed backend analyses stored in active server session
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-400">
          {history.length} incident(s)
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#0B101B] text-slate-400 border-b border-slate-800/80">
            <tr>
              <th className="py-3 px-4 font-medium">Timestamp (UTC)</th>
              <th className="py-3 px-4 font-medium">Source</th>
              <th className="py-3 px-4 font-medium">Severity</th>
              <th className="py-3 px-4 font-medium">Top Root Cause Hypothesis</th>
              <th className="py-3 px-4 font-medium text-right">Lines</th>
              <th className="py-3 px-4 font-medium text-right">Token Saved</th>
              <th className="py-3 px-4 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {history.map((item) => {
              const sevColor =
                item.overallSeverity === 'CRITICAL'
                  ? 'text-rose-400'
                  : item.overallSeverity === 'HIGH'
                  ? 'text-orange-400'
                  : item.overallSeverity === 'MEDIUM'
                  ? 'text-amber-300'
                  : 'text-cyan-300';

              return (
                <tr key={item.id} className="hover:bg-slate-800/25 transition-colors">
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                    {item.analyzedAt.replace('T', ' ').slice(0, 19)}
                  </td>
                  <td className="py-3 px-4 text-slate-200 font-medium">{item.sourceName}</td>
                  <td className={`py-3 px-4 font-mono font-semibold ${sevColor}`}>
                    {item.overallSeverity}
                  </td>
                  <td className="py-3 px-4 text-slate-300 max-w-md truncate" title={item.topRootCause}>
                    {item.topRootCause}{' '}
                    <span className="font-mono text-slate-500">({item.topConfidence}%)</span>
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-300 text-right">
                    {item.originalLines.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-cyan-300 text-right">
                    {item.tokenReductionPct.toFixed(1)}%
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => onInspectIncident(item.fullResponse)}
                      className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 font-medium whitespace-nowrap"
                    >
                      <span>Inspect</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
