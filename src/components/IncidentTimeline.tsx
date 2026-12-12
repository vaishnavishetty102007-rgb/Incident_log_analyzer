import { useState } from 'react';
import { ChevronDown, ChevronRight, CheckCircle2 } from 'lucide-react';
import { TimelineEvent } from '../shared/types';

interface IncidentTimelineProps {
  timeline: TimelineEvent[];
  confirmedObservations: string[];
  affectedServices: string[];
  incidentSummary: string;
}

function severityStyles(severity: TimelineEvent['severity']) {
  switch (severity) {
    case 'CRITICAL':
      return {
        node: 'bg-rose-500 border-rose-400',
        label: 'text-rose-400',
      };
    case 'ERROR':
      return {
        node: 'bg-orange-500 border-orange-400',
        label: 'text-orange-400',
      };
    case 'WARNING':
      return {
        node: 'bg-amber-400 border-amber-300',
        label: 'text-amber-300',
      };
    case 'INFO':
      return {
        node: 'bg-cyan-400 border-cyan-300',
        label: 'text-cyan-300',
      };
  }
}

export function IncidentTimeline({
  timeline,
  confirmedObservations,
  affectedServices,
  incidentSummary,
}: IncidentTimelineProps) {
  const [expandedIndexes, setExpandedIndexes] = useState<Record<number, boolean>>({ 0: true });

  const toggleIndex = (idx: number) => {
    setExpandedIndexes((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  return (
    <div className="space-y-4">
      <section className="bg-[#0E1420] border border-slate-800/80 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-100">Incident Summary</h2>
          <span className="text-xs text-slate-400">
            Affected Services:{' '}
            <span className="text-cyan-300 font-mono">
              {affectedServices.length > 0 ? affectedServices.join(', ') : 'None identified'}
            </span>
          </span>
        </div>
        <p className="text-sm text-slate-300 leading-relaxed">{incidentSummary}</p>

        {confirmedObservations.length > 0 && (
          <div className="pt-3 border-t border-slate-800/80 space-y-2">
            <div className="text-xs font-medium text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Confirmed Observations from Logs</span>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-300">
              {confirmedObservations.map((obs, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-emerald-400 font-mono shrink-0">·</span>
                  <span>{obs}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="bg-[#0E1420] border border-slate-800/80 rounded-lg p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Chronological Incident Timeline
            </h2>
            <p className="text-xs text-slate-500">
              Click any event to inspect quoted log evidence
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {timeline.length} events
          </span>
        </div>

        {timeline.length === 0 ? (
          <div className="text-xs text-slate-500 py-4">No timeline events extracted.</div>
        ) : (
          <div className="relative pl-5 space-y-3">
            <div
              className="absolute left-[7px] top-2 bottom-2 w-px bg-slate-800"
              aria-hidden="true"
            />
            {timeline.map((event, idx) => {
              const styles = severityStyles(event.severity);
              const isOpen = Boolean(expandedIndexes[idx]);
              return (
                <div key={idx} className="relative">
                  <span
                    className={`absolute -left-5 top-2.5 h-3 w-3 rounded-full border-2 border-[#0E1420] ${styles.node}`}
                    aria-hidden="true"
                  />
                  <div className="bg-[#0B101B] border border-slate-800/80 rounded-md overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleIndex(idx)}
                      className="w-full text-left px-3.5 py-2.5 flex items-start justify-between gap-3 hover:bg-slate-800/30 transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className={`font-mono font-semibold ${styles.label}`}>
                            {event.severity}
                          </span>
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span className="font-mono text-cyan-300">{event.service}</span>
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-slate-400">
                            {event.timestamp}
                          </span>
                        </div>
                        <div className="text-xs font-medium text-slate-100">{event.title}</div>
                      </div>
                      <span className="text-slate-500 shrink-0 mt-1">
                        {isOpen ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="px-3.5 pb-3 pt-2 border-t border-slate-800/70 space-y-2 text-xs">
                        <p className="text-slate-300 leading-relaxed">{event.detail}</p>
                        {event.evidence && (
                          <div className="p-2 rounded bg-[#070A10] border border-slate-800 font-mono text-[11px] text-slate-300 overflow-x-auto">
                            {event.evidence}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
