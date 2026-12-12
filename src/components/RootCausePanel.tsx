import { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Copy,
  Check,
  Terminal,
} from 'lucide-react';
import { DebuggingStep, RootCauseHypothesis } from '../shared/types';

interface RootCausePanelProps {
  rootCauses: RootCauseHypothesis[];
  debuggingSteps: DebuggingStep[];
  disclaimer: string;
}

export function RootCausePanel({
  rootCauses,
  debuggingSteps,
  disclaimer,
}: RootCausePanelProps) {
  const [expandedMap, setExpandedMap] = useState<Record<number, boolean>>({ 0: true });
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const toggleCard = (idx: number) => {
    setExpandedMap((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const copyCommand = async (cmd: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1500);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return (
    <div className="space-y-4">
      <section className="bg-[#0E1420] border border-slate-800/80 rounded-lg p-4 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Ranked Root Cause Hypotheses
            </h2>
            <p className="text-xs text-slate-500">
              AI-generated hypotheses calibrated by log evidence; verify before production remediation
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
            {rootCauses.length} ranked
          </span>
        </div>

        <div className="space-y-3">
          {rootCauses.map((cause, idx) => {
            const isTop = idx === 0;
            const isExpanded = Boolean(expandedMap[idx]);

            return (
              <div
                key={cause.rank}
                className={`rounded-md border overflow-hidden transition-colors ${
                  isTop
                    ? 'bg-[#0B1420] border-cyan-500/45'
                    : 'bg-[#0B101B] border-slate-800/80'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleCard(idx)}
                  className="w-full text-left p-3.5 space-y-2.5 hover:bg-slate-800/25 transition-colors"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-slate-200">
                        #{cause.rank}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span
                        className={
                          cause.classification === 'CORROBORATED_BY_EVIDENCE'
                            ? 'text-cyan-300 font-medium'
                            : 'text-violet-300 font-medium'
                        }
                      >
                        {cause.classification === 'CORROBORATED_BY_EVIDENCE'
                          ? 'Corroborated by Log Evidence'
                          : 'AI Hypothesis'}
                      </span>
                      {isTop && (
                        <>
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span className="text-cyan-400 font-medium">
                            Highest Confidence
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono tabular-nums text-xs font-semibold text-slate-100">
                        {cause.confidence}%
                      </span>
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      )}
                    </div>
                  </div>

                  <div className="text-sm font-medium text-slate-100 leading-snug">
                    {cause.title}
                  </div>

                  <div className="h-1.5 w-full bg-slate-900 rounded-xs overflow-hidden">
                    <div
                      style={{ width: `${cause.confidence}%` }}
                      className={`h-full transition-all duration-300 ${
                        isTop ? 'bg-cyan-400' : 'bg-violet-400'
                      }`}
                    />
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-3.5 pb-3.5 pt-2.5 border-t border-slate-800/70 space-y-3 text-xs">
                    <p className="text-slate-300 leading-relaxed">{cause.explanation}</p>

                    {cause.supportingEvidence.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-medium text-slate-400">
                          Supporting Log Evidence
                        </div>
                        <div className="space-y-1">
                          {cause.supportingEvidence.map((ev, evIdx) => (
                            <div
                              key={evIdx}
                              className="p-2 rounded bg-[#070A10] border border-slate-800 font-mono text-[11px] text-slate-300 overflow-x-auto"
                            >
                              {ev}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex items-start gap-2 p-2.5 rounded bg-amber-500/5 border border-amber-500/20 text-amber-200/90">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        <strong className="font-medium">Verification Needed:</strong>{' '}
                        {cause.uncertaintyNote}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-800/80">
          {disclaimer}
        </div>
      </section>

      <section className="bg-[#0E1420] border border-slate-800/80 rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Suggested Next Steps
            </h2>
            <p className="text-xs text-slate-500">
              Prioritized on-call debugging actions
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {debuggingSteps.length} actions
          </span>
        </div>

        <div className="space-y-2.5">
          {debuggingSteps.map((step, idx) => (
            <div
              key={step.priority}
              className="bg-[#0B101B] border border-slate-800/80 rounded-md p-3.5 space-y-2"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-semibold text-cyan-400 mt-0.5 shrink-0">
                    P{step.priority}
                  </span>
                  <div>
                    <div className="text-xs font-semibold text-slate-100">{step.action}</div>
                    <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                      {step.rationale}
                    </p>
                  </div>
                </div>
              </div>

              {step.commandOrCheck && (
                <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded bg-[#070A10] border border-slate-800">
                  <div className="flex items-center gap-2 min-w-0 font-mono text-[11px] text-cyan-200 overflow-x-auto">
                    <Terminal className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                    <code className="whitespace-nowrap">{step.commandOrCheck}</code>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyCommand(step.commandOrCheck, idx)}
                    className="p-1 text-slate-400 hover:text-cyan-300 shrink-0"
                    title="Copy command"
                    aria-label="Copy debugging command"
                  >
                    {copiedIdx === idx ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
