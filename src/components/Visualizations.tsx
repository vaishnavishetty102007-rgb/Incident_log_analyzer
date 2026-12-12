import { useState } from 'react';
import { ChevronDown, ChevronUp, ShieldCheck } from 'lucide-react';
import { PreprocessedLogResult, TokenMetrics } from '../shared/types';

interface VisualizationsProps {
  preprocessing: PreprocessedLogResult;
  tokenMetrics: TokenMetrics;
}

const SEVERITY_META = [
  { key: 'CRITICAL' as const, label: 'CRITICAL', barColor: 'bg-rose-500', textColor: 'text-rose-400' },
  { key: 'ERROR' as const, label: 'ERROR', barColor: 'bg-orange-500', textColor: 'text-orange-400' },
  { key: 'WARNING' as const, label: 'WARNING', barColor: 'bg-amber-400', textColor: 'text-amber-300' },
  { key: 'INFO' as const, label: 'INFO', barColor: 'bg-cyan-400', textColor: 'text-cyan-300' },
  { key: 'DEBUG' as const, label: 'DEBUG', barColor: 'bg-slate-500', textColor: 'text-slate-400' },
  { key: 'UNKNOWN' as const, label: 'UNKNOWN', barColor: 'bg-slate-600', textColor: 'text-slate-400' },
];

export function Visualizations({ preprocessing, tokenMetrics }: VisualizationsProps) {
  const [showSummary, setShowSummary] = useState(false);
  const { stats, topErrorPatterns, condensedSummary } = preprocessing;
  const total = Math.max(1, stats.nonEmptyLines);
  const maxPatternCount = Math.max(1, ...topErrorPatterns.map((p) => p.count));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Horizontal Incident Severity Distribution Chart */}
        <section className="bg-[#0E1420] border border-slate-800/80 rounded-lg p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Severity Distribution
              </h2>
              <p className="text-xs text-slate-500">
                Breakdown across {stats.nonEmptyLines.toLocaleString()} parsed log lines
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {stats.errorsDetected.toLocaleString()} errors
            </span>
          </div>

          <div
            className="h-3.5 w-full rounded-sm overflow-hidden bg-slate-900 flex border border-slate-800"
            role="img"
            aria-label="Horizontal severity distribution bar"
          >
            {SEVERITY_META.map((item) => {
              const count = stats.severityDistribution[item.key];
              if (count === 0) return null;
              const widthPct = (count / total) * 100;
              return (
                <div
                  key={item.key}
                  style={{ width: `${widthPct}%` }}
                  className={`${item.barColor} h-full transition-all duration-300`}
                  title={`${item.label}: ${count} (${widthPct.toFixed(1)}%)`}
                />
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 pt-1">
            {SEVERITY_META.map((item) => {
              const count = stats.severityDistribution[item.key];
              const pct = ((count / total) * 100).toFixed(1);
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between text-xs py-1 border-b border-slate-800/50"
                >
                  <span className="flex items-center gap-2 text-slate-300">
                    <span className={`h-2 w-2 rounded-xs ${item.barColor}`} aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  <span className={`font-mono tabular-nums ${count > 0 ? item.textColor : 'text-slate-600'}`}>
                    {count} <span className="text-slate-500">({pct}%)</span>
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Error-Frequency Visualization */}
        <section className="bg-[#0E1420] border border-slate-800/80 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Top Recurring Error Patterns
              </h2>
              <p className="text-xs text-slate-500">
                Clustered by normalized template & service
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-violet-300">
              {stats.errorGroupsCount} clusters
            </span>
          </div>

          {topErrorPatterns.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-md">
              No CRITICAL, ERROR, or WARNING clusters detected in this log stream.
            </div>
          ) : (
            <div className="space-y-2.5">
              {topErrorPatterns.slice(0, 5).map((grp) => {
                const barWidth = Math.max(8, (grp.count / maxPatternCount) * 100);
                const sevColor =
                  grp.severity === 'CRITICAL'
                    ? 'bg-rose-500'
                    : grp.severity === 'ERROR'
                    ? 'bg-violet-500'
                    : 'bg-amber-400';

                return (
                  <div key={grp.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`font-mono text-[11px] font-semibold shrink-0 ${
                            grp.severity === 'CRITICAL'
                              ? 'text-rose-400'
                              : grp.severity === 'ERROR'
                              ? 'text-orange-400'
                              : 'text-amber-300'
                          }`}
                        >
                          {grp.severity}
                        </span>
                        <span className="text-slate-500 shrink-0">·</span>
                        <span className="text-cyan-300 font-mono text-[11px] shrink-0">
                          {grp.service}
                        </span>
                        <span className="text-slate-400 truncate font-mono text-[11px]" title={grp.sampleMessage}>
                          {grp.sampleMessage}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-slate-200 font-semibold shrink-0">
                        x{grp.count}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-900 rounded-xs overflow-hidden">
                      <div
                        style={{ width: `${barWidth}%` }}
                        className={`h-full ${sevColor} transition-all duration-300`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Token Optimization & Preprocessing Statistics Panel */}
      <section className="bg-[#0E1420] border border-slate-800/80 rounded-lg p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Token Optimization & Preprocessing Statistics
            </h2>
            <p className="text-xs text-slate-500">
              Only the condensed, secret-redacted summary below is transmitted to Gemini ({tokenMetrics.model})
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span className="font-mono tabular-nums">{stats.redactedSecretsCount}</span> redacted
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-slate-400 font-mono">
              {tokenMetrics.measurementMethod === 'gemini_count_tokens'
                ? 'Measured via Gemini countTokens API'
                : 'Character-based estimate (API unconfigured)'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 pt-1">
          <div className="bg-[#0B101B] border border-slate-800/80 rounded-md p-3">
            <div className="text-[11px] text-slate-500">Original Tokens</div>
            <div className="text-base font-semibold font-mono tabular-nums text-slate-100 mt-1">
              {tokenMetrics.originalTokens.toLocaleString()}
            </div>
          </div>
          <div className="bg-[#0B101B] border border-slate-800/80 rounded-md p-3">
            <div className="text-[11px] text-slate-500">Condensed Tokens</div>
            <div className="text-base font-semibold font-mono tabular-nums text-cyan-300 mt-1">
              {tokenMetrics.condensedTokens.toLocaleString()}
            </div>
          </div>
          <div className="bg-[#0B101B] border border-slate-800/80 rounded-md p-3">
            <div className="text-[11px] text-slate-500">Tokens Saved</div>
            <div className="text-base font-semibold font-mono tabular-nums text-emerald-300 mt-1">
              {tokenMetrics.tokensSaved.toLocaleString()}
            </div>
          </div>
          <div className="bg-[#0B101B] border border-cyan-500/30 rounded-md p-3">
            <div className="text-[11px] text-cyan-300">Token Reduction</div>
            <div className="text-base font-semibold font-mono tabular-nums text-cyan-300 mt-1">
              {tokenMetrics.reductionPercentage.toFixed(1)}%
            </div>
          </div>
          <div className="bg-[#0B101B] border border-slate-800/80 rounded-md p-3">
            <div className="text-[11px] text-slate-500">Original Lines</div>
            <div className="text-base font-semibold font-mono tabular-nums text-slate-200 mt-1">
              {stats.nonEmptyLines.toLocaleString()}
            </div>
          </div>
          <div className="bg-[#0B101B] border border-slate-800/80 rounded-md p-3">
            <div className="text-[11px] text-slate-500">Unique Lines</div>
            <div className="text-base font-semibold font-mono tabular-nums text-slate-200 mt-1">
              {stats.uniqueLines.toLocaleString()}
            </div>
          </div>
          <div className="bg-[#0B101B] border border-slate-800/80 rounded-md p-3">
            <div className="text-[11px] text-slate-500">Duplicates Removed</div>
            <div className="text-base font-semibold font-mono tabular-nums text-violet-300 mt-1">
              {stats.duplicatesRemoved.toLocaleString()}
            </div>
          </div>
        </div>

        {(stats.missingTimestampCount > 0 || stats.malformedLineCount > 0) && (
          <div className="text-xs text-slate-400 flex flex-wrap gap-3">
            {stats.missingTimestampCount > 0 && (
              <span>
                Lines without timestamps handled gracefully:{' '}
                <strong className="font-mono tabular-nums text-slate-200">
                  {stats.missingTimestampCount}
                </strong>
              </span>
            )}
            {stats.malformedLineCount > 0 && (
              <span>
                Malformed lines isolated:{' '}
                <strong className="font-mono tabular-nums text-slate-200">
                  {stats.malformedLineCount}
                </strong>
              </span>
            )}
          </div>
        )}

        <div className="border-t border-slate-800/80 pt-3">
          <button
            type="button"
            onClick={() => setShowSummary((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200 transition-colors"
          >
            {showSummary ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            <span>
              {showSummary
                ? 'Hide Condensed Summary Sent to Gemini'
                : 'Inspect Condensed Summary Sent to Gemini'}
            </span>
          </button>

          {showSummary && (
            <pre className="mt-3 p-3.5 rounded-md bg-[#070A10] border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-72 leading-relaxed">
              {condensedSummary || 'Empty summary'}
            </pre>
          )}
        </div>
      </section>
    </div>
  );
}
