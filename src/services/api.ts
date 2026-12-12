import {
  AnalyzerPreferences,
  DatasetEvaluationResult,
  EdgeCaseTestResult,
  HealthStatus,
  IncidentAnalysisResponse,
  IncidentHistoryItem,
  PreprocessedLogResult,
  SampleDatasetDetail,
  SampleDatasetMeta,
  TokenMetrics,
} from '../shared/types';

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Server returned invalid JSON (HTTP ${res.status}).`);
  }

  if (!res.ok) {
    const errObj = data as { error?: string; code?: string };
    const msg = errObj?.error || `Request failed with HTTP ${res.status}`;
    const err = new Error(msg) as Error & { code?: string };
    err.code = errObj?.code;
    throw err;
  }
  return data as T;
}

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await fetch('/api/health');
  return parseJsonOrThrow<HealthStatus>(res);
}

export async function fetchSamples(): Promise<SampleDatasetMeta[]> {
  const res = await fetch('/api/samples');
  const data = await parseJsonOrThrow<{ samples: SampleDatasetMeta[] }>(res);
  return data.samples;
}

export async function fetchSampleDetail(id: string): Promise<SampleDatasetDetail> {
  const res = await fetch(`/api/samples/${encodeURIComponent(id)}`);
  return parseJsonOrThrow<SampleDatasetDetail>(res);
}

export async function preprocessLogInput(
  logs: string,
  preferences?: Partial<AnalyzerPreferences>
): Promise<{ preprocessing: PreprocessedLogResult; tokenMetrics: TokenMetrics }> {
  const res = await fetch('/api/preprocess', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ logs, preferences }),
  });
  return parseJsonOrThrow<{ preprocessing: PreprocessedLogResult; tokenMetrics: TokenMetrics }>(res);
}

export async function analyzeIncidentLogs(
  logs: string,
  sourceName: string,
  preferences?: Partial<AnalyzerPreferences>
): Promise<IncidentAnalysisResponse> {
  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ logs, sourceName, preferences }),
  });
  return parseJsonOrThrow<IncidentAnalysisResponse>(res);
}

export async function fetchHistory(): Promise<IncidentHistoryItem[]> {
  const res = await fetch('/api/history');
  const data = await parseJsonOrThrow<{ history: IncidentHistoryItem[] }>(res);
  return data.history;
}

export async function runEdgeCaseSuite(): Promise<{
  executedAt: string;
  geminiConfigured: boolean;
  edgeCases: EdgeCaseTestResult[];
}> {
  const res = await fetch('/api/test-suite/edge-cases', { method: 'POST' });
  return parseJsonOrThrow(res);
}

export async function runDatasetEvaluationSuite(includeRawComparison = false): Promise<{
  executedAt: string;
  geminiConfigured: boolean;
  datasetResults: DatasetEvaluationResult[];
}> {
  const res = await fetch('/api/test-suite/datasets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ includeRawComparison }),
  });
  return parseJsonOrThrow(res);
}
