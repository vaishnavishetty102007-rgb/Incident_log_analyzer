import { IncidentAnalysisResponse, PreprocessedLogResult, TokenMetrics } from '../shared/types';

interface KpiStripProps {
  analysisResult: IncidentAnalysisResponse | null;
  previewPreprocessing: {
    preprocessing: PreprocessedLogResult;
    tokenMetrics: TokenMetrics;
  } | null;
}

export function KpiStrip({ analysisResult, previewPreprocessing }: KpiStripProps) {
  const stats =
    analysisResult?.preprocessing.stats ?? previewPreprocessing?.preprocessing.stats ?? null;
  const tokens = analysisResult?.tokenMetrics ?? previewPreprocessing?.tokenMetrics ?? null;

  const cards = [
    {
      label: 'Total Events',
      value: stats ? stats.nonEmptyLines.toLocaleString() : '—',
      detail: stats
        ? `${stats.uniqueLines.toLocaleString()} unique · ${stats.duplicatesRemoved.toLocaleString()} duplicates removed`
        : 'Awaiting log input',
      accent: 'text-slate-100',
    },
    {
      label: 'Error Clusters',
      value: stats ? stats.errorGroupsCount.toLocaleString() : '—',
      detail: stats
        ? `${stats.errorsDetected.toLocaleString()} errors across ${Object.keys(stats.serviceCounts).length} services`
        : 'Normalized error signatures',
      accent: 'text-violet-300',
    },
    {
      label: 'Critical Incidents',
      value: stats ? stats.criticalErrors.toLocaleString() : '—',
      detail: analysisResult
        ? `Assessed severity: ${analysisResult.analysis.overallSeverity}`
        : stats
        ? `${stats.redactedSecretsCount} sensitive value(s) redacted`
        : 'CRITICAL / FATAL detections',
      accent: stats && stats.criticalErrors > 0 ? 'text-rose-400' : 'text-slate-100',
    },
    {
      label: 'Token Reduction',
      value: tokens ? `${tokens.reductionPercentage.toFixed(1)}%` : '—',
      detail: tokens
        ? `${tokens.tokensSaved.toLocaleString()} tokens saved (${tokens.originalTokens.toLocaleString()} → ${tokens.condensedTokens.toLocaleString()})`
        : 'Measured via Gemini countTokens',
      accent: tokens && tokens.reductionPercentage > 0 ? 'text-cyan-300' : 'text-slate-100',
    },
  ];

  return (
    <section
      aria-label="Key Incident Metrics"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
    >
      {cards.map((card) => (
        <div
          key={card.label}
          className="bg-[#0E1420] border border-slate-800/80 rounded-lg p-4 flex flex-col justify-between gap-2"
        >
          <div className="text-xs font-medium text-slate-400">{card.label}</div>
          <div className={`text-2xl font-semibold font-mono tabular-nums tracking-tight ${card.accent}`}>
            {card.value}
          </div>
          <div className="text-xs text-slate-500 truncate" title={card.detail}>
            {card.detail}
          </div>
        </div>
      ))}
    </section>
  );
}
