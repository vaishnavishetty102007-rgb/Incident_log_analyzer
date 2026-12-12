import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  GeminiAnalysisResult,
  PreprocessedLogResult,
  TokenMetrics,
} from '../shared/types.js';

export const GEMINI_MODEL = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function isGeminiConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('ECONNRESET') ||
        msg.includes('429');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 500 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

/**
 * Measures input tokens before and after preprocessing using Gemini's countTokens API.
 * Falls back to a labeled character estimate ONLY if the Gemini API is unconfigured or unreachable.
 */
export async function measureTokenOptimization(
  originalLogs: string,
  condensedSummary: string
): Promise<TokenMetrics> {
  const ai = getGeminiClient();

  if (ai) {
    try {
      const [origRes, condRes] = await Promise.all([
        withRetry(() =>
          ai.models.countTokens({
            model: GEMINI_MODEL,
            contents: originalLogs || ' ',
          })
        ),
        withRetry(() =>
          ai.models.countTokens({
            model: GEMINI_MODEL,
            contents: condensedSummary || ' ',
          })
        ),
      ]);

      const originalTokens = origRes.totalTokens ?? 0;
      const condensedTokens = condRes.totalTokens ?? 0;
      const tokensSaved = Math.max(0, originalTokens - condensedTokens);
      const reductionPercentage =
        originalTokens > 0
          ? Number((((originalTokens - condensedTokens) / originalTokens) * 100).toFixed(2))
          : 0;

      return {
        originalTokens,
        condensedTokens,
        tokensSaved,
        reductionPercentage,
        measurementMethod: 'gemini_count_tokens',
        model: GEMINI_MODEL,
      };
    } catch {
      // Fall through to deterministic estimate if countTokens fails
    }
  }

  const originalTokens = Math.max(1, Math.ceil(originalLogs.length / 4));
  const condensedTokens = Math.max(1, Math.ceil(condensedSummary.length / 4));
  const tokensSaved = Math.max(0, originalTokens - condensedTokens);
  const reductionPercentage =
    originalTokens > 0
      ? Number((((originalTokens - condensedTokens) / originalTokens) * 100).toFixed(2))
      : 0;

  return {
    originalTokens,
    condensedTokens,
    tokensSaved,
    reductionPercentage,
    measurementMethod: 'character_estimate',
    model: GEMINI_MODEL,
  };
}

const ANALYSIS_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    incidentSummary: {
      type: Type.STRING,
      description: 'Concise factual summary of the incident derived strictly from log evidence.',
    },
    affectedServices: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'List of affected services or components observed in the logs.',
    },
    overallSeverity: {
      type: Type.STRING,
      enum: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'],
      description: 'Assessed overall incident severity.',
    },
    confirmedObservations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Facts directly observed in the log lines (counts, error codes, timestamps).',
    },
    timeline: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          timestamp: { type: Type.STRING },
          service: { type: Type.STRING },
          severity: {
            type: Type.STRING,
            enum: ['CRITICAL', 'ERROR', 'WARNING', 'INFO'],
          },
          title: { type: Type.STRING },
          detail: { type: Type.STRING },
          evidence: { type: Type.STRING },
        },
        required: ['timestamp', 'service', 'severity', 'title', 'detail', 'evidence'],
      },
    },
    rootCauses: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          rank: { type: Type.INTEGER },
          title: { type: Type.STRING },
          confidence: { type: Type.INTEGER },
          classification: {
            type: Type.STRING,
            enum: ['HYPOTHESIS', 'CORROBORATED_BY_EVIDENCE'],
          },
          explanation: { type: Type.STRING },
          supportingEvidence: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          uncertaintyNote: { type: Type.STRING },
        },
        required: [
          'rank',
          'title',
          'confidence',
          'classification',
          'explanation',
          'supportingEvidence',
          'uncertaintyNote',
        ],
      },
    },
    debuggingSteps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          priority: { type: Type.INTEGER },
          action: { type: Type.STRING },
          rationale: { type: Type.STRING },
          commandOrCheck: { type: Type.STRING },
        },
        required: ['priority', 'action', 'rationale', 'commandOrCheck'],
      },
    },
    disclaimer: {
      type: Type.STRING,
      description: 'Clear distinction between observed log evidence and AI-inferred hypotheses.',
    },
  },
  required: [
    'incidentSummary',
    'affectedServices',
    'overallSeverity',
    'confirmedObservations',
    'timeline',
    'rootCauses',
    'debuggingSteps',
    'disclaimer',
  ],
};

function validateAnalysisPayload(raw: unknown): GeminiAnalysisResult {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Gemini returned a non-object JSON payload.');
  }
  const data = raw as Record<string, unknown>;
  if (typeof data.incidentSummary !== 'string' || !data.incidentSummary.trim()) {
    throw new Error('Missing incidentSummary in Gemini response.');
  }
  if (!Array.isArray(data.rootCauses) || !Array.isArray(data.timeline) || !Array.isArray(data.debuggingSteps)) {
    throw new Error('Gemini response missing required arrays (timeline, rootCauses, debuggingSteps).');
  }

  const validSeverity = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].includes(String(data.overallSeverity))
    ? (data.overallSeverity as GeminiAnalysisResult['overallSeverity'])
    : 'MEDIUM';

  return {
    incidentSummary: data.incidentSummary,
    affectedServices: Array.isArray(data.affectedServices)
      ? data.affectedServices.map((s) => String(s))
      : [],
    overallSeverity: validSeverity,
    confirmedObservations: Array.isArray(data.confirmedObservations)
      ? data.confirmedObservations.map((s) => String(s))
      : [],
    timeline: data.timeline.map((item) => {
      const t = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const sev = ['CRITICAL', 'ERROR', 'WARNING', 'INFO'].includes(String(t.severity))
        ? (t.severity as 'CRITICAL' | 'ERROR' | 'WARNING' | 'INFO')
        : 'INFO';
      return {
        timestamp: String(t.timestamp ?? 'Unknown'),
        service: String(t.service ?? 'application'),
        severity: sev,
        title: String(t.title ?? 'Log Event'),
        detail: String(t.detail ?? ''),
        evidence: String(t.evidence ?? ''),
      };
    }),
    rootCauses: data.rootCauses
      .map((item, idx) => {
        const r = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const conf = Math.max(0, Math.min(100, Math.round(Number(r.confidence ?? 50))));
        const cls =
          r.classification === 'CORROBORATED_BY_EVIDENCE'
            ? ('CORROBORATED_BY_EVIDENCE' as const)
            : ('HYPOTHESIS' as const);
        return {
          rank: Number(r.rank ?? idx + 1),
          title: String(r.title ?? 'Unclassified Root Cause Hypothesis'),
          confidence: conf,
          classification: cls,
          explanation: String(r.explanation ?? ''),
          supportingEvidence: Array.isArray(r.supportingEvidence)
            ? r.supportingEvidence.map((e) => String(e))
            : [],
          uncertaintyNote: String(
            r.uncertaintyNote ??
              'Requires engineer verification against live service state and host metrics.'
          ),
        };
      })
      .sort((a, b) => a.rank - b.rank),
    debuggingSteps: data.debuggingSteps
      .map((item, idx) => {
        const s = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return {
          priority: Number(s.priority ?? idx + 1),
          action: String(s.action ?? 'Inspect service logs'),
          rationale: String(s.rationale ?? ''),
          commandOrCheck: String(s.commandOrCheck ?? ''),
        };
      })
      .sort((a, b) => a.priority - b.priority),
    disclaimer: String(
      data.disclaimer ??
        'Root causes above are AI-generated diagnostic hypotheses ranked by log evidence; verify on host before remediation.'
    ),
  };
}

/**
 * Sends ONLY the condensed preprocessed summary (never raw unredacted logs)
 * to Gemini and validates the structured JSON response.
 */
export async function analyzeCondensedLogs(
  preprocessed: PreprocessedLogResult,
  overrideSummaryText?: string
): Promise<GeminiAnalysisResult> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new GeminiServiceError(
      'GEMINI_API_KEY is not configured on the backend server. Add GEMINI_API_KEY in Settings > Secrets.',
      503,
      'API_KEY_MISSING'
    );
  }

  const inputPayload = overrideSummaryText ?? preprocessed.condensedSummary;
  if (!inputPayload || inputPayload.trim().length === 0) {
    throw new GeminiServiceError('Cannot analyze empty log input.', 400, 'EMPTY_INPUT');
  }

  const systemInstruction = [
    'You are a Principal Site Reliability Engineer analyzing preprocessed production incident logs.',
    'STRICT EPISTEMIC RULES:',
    '1. Distinguish confirmed log observations (exact error messages, status codes, counts, timestamps) from AI-generated root cause hypotheses.',
    '2. NEVER claim an unverified root cause is definitively confirmed. Frame root causes as ranked hypotheses with realistic confidence scores (0-100) and include an explicit uncertaintyNote stating what must be verified outside the logs.',
    '3. Every timeline entry and root cause MUST cite exact log evidence lines from the provided summary.',
    '4. Provide prioritized, practical debugging steps with concrete CLI commands or checks.',
  ].join('\n');

  try {
    const response = await withRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Analyze the following condensed incident log summary and return structured JSON:\n\n${inputPayload}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: ANALYSIS_RESPONSE_SCHEMA,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      })
    );

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      throw new GeminiServiceError(
        'Gemini returned an empty response.',
        502,
        'EMPTY_AI_RESPONSE'
      );
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      throw new GeminiServiceError(
        'Gemini returned invalid JSON that could not be parsed.',
        502,
        'INVALID_JSON'
      );
    }

    return validateAnalysisPayload(parsedJson);
  } catch (err: unknown) {
    if (err instanceof GeminiServiceError) {
      throw err;
    }
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
      throw new GeminiServiceError(
        'Gemini API rejected the server API key (403/400). Verify GEMINI_API_KEY in Settings > Secrets.',
        403,
        'API_KEY_INVALID'
      );
    }
    if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
      throw new GeminiServiceError(
        'Gemini API rate limit or quota exceeded (429). Retry shortly or check API quota.',
        429,
        'RATE_LIMITED'
      );
    }
    throw new GeminiServiceError(
      `Gemini analysis request failed: ${msg}`,
      502,
      'UPSTREAM_AI_FAILURE'
    );
  }
}

export async function checkGeminiConnectivity(): Promise<{
  configured: boolean;
  reachable: boolean;
  message: string;
}> {
  if (!isGeminiConfigured()) {
    return {
      configured: false,
      reachable: false,
      message: 'GEMINI_API_KEY is not configured in server environment.',
    };
  }
  const ai = getGeminiClient();
  if (!ai) {
    return {
      configured: false,
      reachable: false,
      message: 'Gemini client initialization failed.',
    };
  }
  try {
    await ai.models.countTokens({
      model: GEMINI_MODEL,
      contents: 'healthcheck',
    });
    return {
      configured: true,
      reachable: true,
      message: `Connected to ${GEMINI_MODEL}`,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      configured: true,
      reachable: false,
      message: `API key present, connectivity check failed: ${msg.slice(0, 120)}`,
    };
  }
}

export class GeminiServiceError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 500, code = 'GEMINI_ERROR') {
    super(message);
    this.name = 'GeminiServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}
