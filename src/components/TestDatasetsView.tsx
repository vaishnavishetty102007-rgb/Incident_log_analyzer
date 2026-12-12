import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  FlaskConical,
  Loader2,
  Play,
  XCircle,
} from 'lucide-react';
import {
  DatasetEvaluationResult,
  EdgeCaseTestResult,
  SampleDatasetMeta,
} from '../shared/types';
import {
  fetchSampleDetail,
  runDatasetEvaluationSuite,
  runEdgeCaseSuite,
} from '../services/api';

interface TestDatasetsViewProps {
  samples: SampleDatasetMeta[];
  onLoadSampleIntoAnalyzer: (sampleId: string, autoAnalyze?: boolean) => void;
}

export function TestDatasetsView({
  samples,
  onLoadSampleIntoAnalyzer,
}: TestDatasetsViewProps) {
  const [previewSampleId, setPreviewSampleId] = useState<string | null>(null);
  const [previewContent, setPreviewContent] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState(false);

  const [edgeCases, setEdgeCases] = useState<EdgeCaseTestResult[] | null>(null);
  const [edgeLoading, setEdgeLoading] = useState(false);
  const [edgeError, setEdgeError] = useState<string | null>(null);

  const [datasetResults, setDatasetResults] = useState<DatasetEvaluationResult[] | null>(null);
  const [datasetLoading, setDatasetLoading] = useState(false);
  const [datasetError, setDatasetError] = useState<string | null>(null);
  const [includeRawComparison, setIncludeRawComparison] = useState(false);

  const handleTogglePreview = async (sampleId: string) => {
    if (previewSampleId === sampleId) {
      setPreviewSampleId(null);
      return;
    }
    setPreviewLoading(true);
    try {
      const detail = await fetchSampleDetail(sampleId);
      setPreviewContent(detail.content);
      setPreviewSampleId(sampleId);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleRunEdgeCases = async () => {
    setEdgeLoading(true);
    setEdgeError(null);
    try {
      const res = await runEdgeCaseSuite();
      setEdgeCases(res.edgeCases);
    } catch (err: unknown) {
      setEdgeError(err instanceof Error ? err.message : 'Failed to execute edge-case suite.');
    } finally {
      setEdgeLoading(false);
    }
  };

  const handleRunDatasetBenchmark = async () => {
    setDatasetLoading(true);
    setDatasetError(null);
    try {
      const res = await runDatasetEvaluationSuite(includeRawComparison);
      setDatasetResults(res.datasetResults);
    } catch (err: unknown) {
      setDatasetError(
        err instanceof Error ? err.message : 'Failed to evaluate planted datasets.'
      );
    } finally {
      setDatasetLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sample Datasets Catalog */}
      <section className="bg-[#0E1420] border border-slate-800/80 rounded-lg p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            Realistic Sample Incident Datasets
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Standalone .log files stored on the server with mixed INFO/WARNING/ERROR/CRITICAL streams, duplicates, and planted root causes.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {samples.map((sample) => (
            <div
              key={sample.id}
              className="bg-[#0B101B] border border-slate-800/80 rounded-md p-4 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="text-xs font-mono text-cyan-300">{sample.filename}</div>
                <div className="text-sm font-semibold text-slate-100">{sample.name}</div>
                <p className="text-xs text-slate-400 leading-relaxed">{sample.description}</p>
                <div className="text-xs text-slate-500 pt-1">
                  <span className="font-mono tabular-nums text-slate-300">{sample.lineCount}</span> lines ·{' '}
                  {sample.services.join(', ')}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/70">
                <button
                  type="button"
                  onClick={() => onLoadSampleIntoAnalyzer(sample.id, true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded transition-colors whitespace-nowrap"
                >
                  <Play className="h-3 w-3 fill-current" />
                  <span>Load & Analyze</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTogglePreview(sample.id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-[#121927] hover:bg-slate-800 border border-slate-700/80 rounded transition-colors whitespace-nowrap"
                >
                  <Eye className="h-3 w-3" />
                  <span>{previewSampleId === sample.id ? 'Hide' : 'Preview'}</span>
                </button>
                <a
                  href={`/api/samples/${encodeURIComponent(sample.id)}/download`}
                  download={sample.filename}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-cyan-300 bg-[#121927] border border-slate-800 rounded transition-colors whitespace-nowrap"
                >
                  <Download className="h-3 w-3" />
                  <span>.log</span>
                </a>
              </div>
            </div>
          ))}
        </div>

        {previewLoading && (
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />
            <span>Loading raw log dataset...</span>
          </div>
        )}

        {previewSampleId && !previewLoading && (
          <div className="space-y-2 pt-2">
            <div className="text-xs font-mono text-slate-400">
              Raw file preview: {previewSampleId}.log
            </div>
            <pre className="p-3.5 rounded-md bg-[#070A10] border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-72 leading-relaxed">
              {previewContent}
            </pre>
          </div>
        )}
      </section>

      {/* Automated Edge-Case Test Suite */}
      <section className="bg-[#0E1420] border border-slate-800/80 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Preprocessing & Security Edge-Case Verification
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Executes live backend tests for empty inputs, malformed formats, duplicate removal, missing timestamps, secret redaction, 2,400-line compression, and API error boundaries.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRunEdgeCases}
            disabled={edgeLoading}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {edgeLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FlaskConical className="h-3.5 w-3.5" />
            )}
            <span>{edgeLoading ? 'Running Tests...' : 'Run Edge-Case Suite'}</span>
          </button>
        </div>

        {edgeError && (
          <div className="p-3 rounded-md bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
            {edgeError}
          </div>
        )}

        {edgeCases && (
          <div className="overflow-x-auto border border-slate-800/80 rounded-md">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0B101B] text-slate-400 border-b border-slate-800/80">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Test Case</th>
                  <th className="py-2.5 px-3 font-medium">Category</th>
                  <th className="py-2.5 px-3 font-medium">Result</th>
                  <th className="py-2.5 px-3 font-medium">Observed Behavior</th>
                  <th className="py-2.5 px-3 font-medium text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {edgeCases.map((tc) => (
                  <tr key={tc.name} className="hover:bg-slate-800/25">
                    <td className="py-2.5 px-3 font-medium text-slate-200">{tc.name}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-400">{tc.category}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center gap-1 font-mono font-semibold ${
                          tc.passed ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {tc.passed ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                        {tc.passed ? 'PASS' : 'FAIL'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">{tc.details}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-400 text-right">
                      {tc.durationMs}ms
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Planted Dataset Evaluation & Accuracy Benchmark */}
      <section className="bg-[#0E1420] border border-slate-800/80 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Planted-Incident Accuracy & Token Reduction Benchmark
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Runs all 3 sample datasets through preprocessing and live Gemini analysis, then compares actual AI root causes against ground-truth expectations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeRawComparison}
                onChange={(e) => setIncludeRawComparison(e.target.checked)}
                className="rounded border-slate-700 bg-[#0B101B] text-cyan-400 focus:ring-cyan-500"
              />
              <span>Compare Raw vs Condensed Accuracy</span>
            </label>

            <button
              type="button"
              onClick={handleRunDatasetBenchmark}
              disabled={datasetLoading}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-100 bg-violet-600 hover:bg-violet-500 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {datasetLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" />
              )}
              <span>
                {datasetLoading ? 'Evaluating 3 Datasets...' : 'Evaluate All 3 Datasets'}
              </span>
            </button>
          </div>
        </div>

        {datasetError && (
          <div className="p-3 rounded-md bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
            {datasetError}
          </div>
        )}

        {datasetResults && (
          <div className="space-y-3">
            {datasetResults.map((item) => (
              <div
                key={item.datasetId}
                className="bg-[#0B101B] border border-slate-800/80 rounded-md p-4 space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-sm text-slate-100">{item.datasetName}</div>
                  <div className="flex items-center gap-3 font-mono tabular-nums">
                    <span className="text-cyan-300">
                      {item.tokenMetrics.originalTokens} → {item.tokenMetrics.condensedTokens} tokens (
                      {item.tokenMetrics.reductionPercentage.toFixed(1)}% saved)
                    </span>
                    <span
                      className={`font-semibold ${
                        item.matchedExpected ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {item.matchedExpected ? 'MATCHED EXPECTED' : 'MISMATCH / ERROR'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="p-3 rounded bg-[#070A10] border border-slate-800/80 space-y-1">
                    <div className="text-[11px] text-slate-500">Expected Root Cause (Ground Truth)</div>
                    <div className="text-slate-300 leading-relaxed">{item.expectedRootCause}</div>
                  </div>
                  <div className="p-3 rounded bg-[#070A10] border border-slate-800/80 space-y-1">
                    <div className="text-[11px] text-slate-500">
                      Actual Gemini Top Hypothesis ({item.confidence}% confidence)
                    </div>
                    <div className="text-slate-200 font-medium leading-relaxed">
                      {item.actualTopRootCause}
                    </div>
                  </div>
                </div>

                <div className="text-slate-400">{item.explanation}</div>

                {item.rawComparison && (
                  <div className="pt-2 border-t border-slate-800/70 flex flex-wrap gap-4 text-[11px] text-slate-300">
                    <span>
                      Raw Logs Accuracy:{' '}
                      <strong
                        className={
                          item.rawComparison.rawMatchedExpected ? 'text-emerald-400' : 'text-rose-400'
                        }
                      >
                        {item.rawComparison.rawMatchedExpected ? 'Matched' : 'Missed'}
                      </strong>{' '}
                      ({item.rawComparison.rawTopRootCause})
                    </span>
                    <span>
                      Condensed Logs Accuracy:{' '}
                      <strong
                        className={
                          item.rawComparison.condensedMatchedExpected
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                        }
                      >
                        {item.rawComparison.condensedMatchedExpected ? 'Matched' : 'Missed'}
                      </strong>
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
