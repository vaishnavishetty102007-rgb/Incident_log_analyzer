export type LogSeverity =
  | 'CRITICAL'
  | 'ERROR'
  | 'WARNING'
  | 'INFO'
  | 'DEBUG'
  | 'UNKNOWN';

export interface ParsedLogEntry {
  lineNumber: number;
  rawLine: string;
  redactedLine: string;
  timestamp: string | null;
  severity: LogSeverity;
  service: string;
  message: string;
  normalizedTemplate: string;
  stackTrace?: string;
  isMalformed: boolean;
}

export interface ErrorGroup {
  id: string;
  severity: LogSeverity;
  service: string;
  normalizedTemplate: string;
  sampleMessage: string;
  sampleEvidence: string;
  count: number;
  firstOccurrence: string | null;
  lastOccurrence: string | null;
  stackTrace?: string;
}

export interface ChronologicalMilestone {
  timestamp: string | null;
  severity: LogSeverity;
  service: string;
  summary: string;
  occurrenceCount: number;
}

export interface SeverityCounts {
  CRITICAL: number;
  ERROR: number;
  WARNING: number;
  INFO: number;
  DEBUG: number;
  UNKNOWN: number;
}

export interface PreprocessingStats {
  originalLines: number;
  nonEmptyLines: number;
  uniqueLines: number;
  duplicatesRemoved: number;
  errorGroupsCount: number;
  errorsDetected: number;
  criticalErrors: number;
  missingTimestampCount: number;
  malformedLineCount: number;
  redactedSecretsCount: number;
  redactionCategories: string[];
  severityDistribution: SeverityCounts;
  serviceCounts: Record<string, number>;
  processingTimeMs: number;
}

export interface PreprocessedLogResult {
  stats: PreprocessingStats;
  errorGroups: ErrorGroup[];
  topErrorPatterns: ErrorGroup[];
  chronologicalContext: ChronologicalMilestone[];
  extractedStackTraces: string[];
  condensedSummary: string;
}

export interface TokenMetrics {
  originalTokens: number;
  condensedTokens: number;
  tokensSaved: number;
  reductionPercentage: number;
  measurementMethod: 'gemini_count_tokens' | 'character_estimate';
  model: string;
}

export interface TimelineEvent {
  timestamp: string;
  service: string;
  severity: 'CRITICAL' | 'ERROR' | 'WARNING' | 'INFO';
  title: string;
  detail: string;
  evidence: string;
}

export interface RootCauseHypothesis {
  rank: number;
  title: string;
  confidence: number;
  classification: 'HYPOTHESIS' | 'CORROBORATED_BY_EVIDENCE';
  explanation: string;
  supportingEvidence: string[];
  uncertaintyNote: string;
}

export interface DebuggingStep {
  priority: number;
  action: string;
  rationale: string;
  commandOrCheck: string;
}

export interface GeminiAnalysisResult {
  incidentSummary: string;
  affectedServices: string[];
  overallSeverity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  confirmedObservations: string[];
  timeline: TimelineEvent[];
  rootCauses: RootCauseHypothesis[];
  debuggingSteps: DebuggingStep[];
  disclaimer: string;
}

export interface IncidentAnalysisResponse {
  id: string;
  analyzedAt: string;
  sourceName: string;
  preprocessing: PreprocessedLogResult;
  tokenMetrics: TokenMetrics;
  analysis: GeminiAnalysisResult;
}

export interface SampleDatasetMeta {
  id: string;
  name: string;
  filename: string;
  description: string;
  lineCount: number;
  services: string[];
}

export interface SampleDatasetDetail extends SampleDatasetMeta {
  content: string;
}

export interface ExpectedDatasetTruth {
  id: string;
  expectedRootCause: string;
  expectedKeywords: string[];
  expectedService: string;
  expectedSeverity: 'CRITICAL' | 'HIGH';
}

export interface EdgeCaseTestResult {
  name: string;
  category: 'preprocessing' | 'security' | 'error_handling';
  passed: boolean;
  details: string;
  durationMs: number;
}

export interface DatasetEvaluationResult {
  datasetId: string;
  datasetName: string;
  expectedRootCause: string;
  actualTopRootCause: string;
  confidence: number;
  matchedExpected: boolean;
  explanation: string;
  tokenMetrics: TokenMetrics;
  rawComparison?: {
    rawTopRootCause: string;
    rawMatchedExpected: boolean;
    condensedMatchedExpected: boolean;
  };
  error?: string;
}

export interface HealthStatus {
  status: 'ok' | 'degraded';
  backendConnected: boolean;
  geminiConfigured: boolean;
  geminiReachable: boolean;
  model: string;
  timestamp: string;
  message: string;
}

export interface IncidentHistoryItem {
  id: string;
  analyzedAt: string;
  sourceName: string;
  overallSeverity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  incidentSummary: string;
  originalLines: number;
  errorsDetected: number;
  tokenReductionPct: number;
  topRootCause: string;
  topConfidence: number;
  fullResponse: IncidentAnalysisResponse;
}

export interface AnalyzerPreferences {
  redactEmails: boolean;
  redactIpAddresses: boolean;
  maxSummaryErrorGroups: number;
  includeInfoMilestones: boolean;
}
