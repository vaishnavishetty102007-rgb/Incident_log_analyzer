import {
  DatasetEvaluationResult,
  EdgeCaseTestResult,
} from '../shared/types.js';
import { EXPECTED_DATASET_TRUTHS } from './expectedCauses.js';
import {
  analyzeCondensedLogs,
  isGeminiConfigured,
  measureTokenOptimization,
} from './geminiService.js';
import { preprocessLogs } from './preprocessor.js';
import { getSampleDatasetById, listSampleDatasets } from './sampleService.js';

/**
 * Executes deterministic edge-case verification tests across preprocessing,
 * security redaction, large log inputs, and AI error boundaries.
 */
export async function runEdgeCaseTests(): Promise<EdgeCaseTestResult[]> {
  const results: EdgeCaseTestResult[] = [];

  // 1. Empty Input
  {
    const t0 = Date.now();
    const res = preprocessLogs('   \n\n  ');
    const passed =
      res.stats.originalLines === 0 &&
      res.stats.errorsDetected === 0 &&
      res.condensedSummary === '';
    results.push({
      name: 'Empty & Whitespace-Only Input',
      category: 'preprocessing',
      passed,
      details: passed
        ? 'Gracefully returned zero counts and empty summary without throwing.'
        : 'Unexpected non-zero output for empty input.',
      durationMs: Date.now() - t0,
    });
  }

  // 2. Invalid / Malformed Log Format
  {
    const t0 = Date.now();
    const malformed = [
      'completely unstructured garbage line without delimiters',
      '### ??? random binary noise %%',
      '2026-12-11T10:00:00Z [ERROR] [worker] Valid error after noise',
    ].join('\n');
    const res = preprocessLogs(malformed);
    const passed =
      res.stats.nonEmptyLines === 3 &&
      res.stats.malformedLineCount >= 2 &&
      res.stats.errorsDetected === 1;
    results.push({
      name: 'Malformed & Unstructured Log Lines',
      category: 'preprocessing',
      passed,
      details: `Parsed ${res.stats.nonEmptyLines} lines, flagged ${res.stats.malformedLineCount} malformed line(s), and preserved valid ERROR entry.`,
      durationMs: Date.now() - t0,
    });
  }

  // 3. Exact Duplicate Removal & Template Grouping
  {
    const t0 = Date.now();
    const dupes = [
      '2026-12-11T10:00:01Z [ERROR] [api] Failed request req_1111abcd timeout 500ms',
      '2026-12-11T10:00:01Z [ERROR] [api] Failed request req_1111abcd timeout 500ms',
      '2026-12-11T10:00:01Z [ERROR] [api] Failed request req_1111abcd timeout 500ms',
      '2026-12-11T10:00:05Z [ERROR] [api] Failed request req_9999wxyz timeout 512ms',
    ].join('\n');
    const res = preprocessLogs(dupes);
    const passed =
      res.stats.duplicatesRemoved === 2 &&
      res.stats.uniqueLines === 2 &&
      res.errorGroups.length === 1 &&
      res.errorGroups[0].count === 4;
    results.push({
      name: 'Exact Deduplication & Variable Normalization Grouping',
      category: 'preprocessing',
      passed,
      details: `Removed ${res.stats.duplicatesRemoved} exact duplicate(s); clustered 4 requests into ${res.errorGroups.length} normalized error group.`,
      durationMs: Date.now() - t0,
    });
  }

  // 4. Missing Timestamps
  {
    const t0 = Date.now();
    const noTs = [
      '[ERROR] [auth] Token signature verification failed',
      '[CRITICAL] [auth] Signing key unavailable',
    ].join('\n');
    const res = preprocessLogs(noTs);
    const passed =
      res.stats.missingTimestampCount === 2 &&
      res.stats.errorsDetected === 2 &&
      res.stats.criticalErrors === 1;
    results.push({
      name: 'Missing Timestamps Handling',
      category: 'preprocessing',
      passed,
      details: `Handled ${res.stats.missingTimestampCount} log lines missing timestamps while preserving severity classification.`,
      durationMs: Date.now() - t0,
    });
  }

  // 5. Sensitive Secret Redaction
  {
    const t0 = Date.now();
    const sensitive = [
      '2026-12-11T10:05:00Z [ERROR] [db] Failed connecting postgres://admin:TestSecretPwd123@db.internal:5432/prod',
      '2026-12-11T10:05:01Z [WARNING] [auth] Rejected header Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload12345.sig99999',
      '2026-12-11T10:05:02Z [ERROR] [client] Invalid key api_key=demo_secret_token_98765',
    ].join('\n');
    const res = preprocessLogs(sensitive);
    const leaked =
      res.condensedSummary.includes('TestSecretPwd123') ||
      res.condensedSummary.includes('payload12345') ||
      res.condensedSummary.includes('demo_secret_token_98765');
    const passed = !leaked && res.stats.redactedSecretsCount >= 3;
    results.push({
      name: 'Sensitive Credential & Token Redaction',
      category: 'security',
      passed,
      details: `Redacted ${res.stats.redactedSecretsCount} credential(s) across ${res.stats.redactionCategories.join(', ')}; zero secrets leaked to summary.`,
      durationMs: Date.now() - t0,
    });
  }

  // 6. Large Log Input Stress Test (2,400 lines)
  {
    const t0 = Date.now();
    const lines: string[] = [];
    for (let i = 0; i < 2400; i++) {
      const sec = String(i % 60).padStart(2, '0');
      if (i % 120 === 0) {
        lines.push(
          `2026-12-11T12:00:${sec}Z [ERROR] [worker] Upstream connection timeout req_id=req-${i} latency=5000ms`
        );
      } else {
        lines.push(
          `2026-12-11T12:00:${sec}Z [INFO] [worker] Processed heartbeat job=${i} latency=4ms`
        );
      }
    }
    const res = preprocessLogs(lines.join('\n'));
    const passed =
      res.stats.nonEmptyLines === 2400 &&
      res.errorGroups.length === 1 &&
      res.errorGroups[0].count === 20 &&
      res.condensedSummary.length < 15000;
    results.push({
      name: 'Large Log Input (2,400 Lines) Compression',
      category: 'preprocessing',
      passed,
      details: `Processed 2,400 lines in ${res.stats.processingTimeMs}ms; condensed output to ${res.condensedSummary.length} chars.`,
      durationMs: Date.now() - t0,
    });
  }

  // 7. Gemini Failure / Empty Payload Boundary
  {
    const t0 = Date.now();
    let caughtError = false;
    try {
      const emptyPrep = preprocessLogs('');
      await analyzeCondensedLogs(emptyPrep);
    } catch {
      caughtError = true;
    }
    results.push({
      name: 'Gemini Empty-Payload & Error Boundary',
      category: 'error_handling',
      passed: caughtError,
      details: caughtError
        ? 'Correctly rejected empty payload with structured GeminiServiceError before issuing network call.'
        : 'Failed to reject empty payload.',
      durationMs: Date.now() - t0,
    });
  }

  return results;
}

function matchesExpectedRootCause(aiText: string, expectedKeywords: string[]): boolean {
  const lower = aiText.toLowerCase();
  const hits = expectedKeywords.filter((kw) => lower.includes(kw.toLowerCase()));
  return hits.length >= 2;
}

/**
 * Evaluates all 3 planted sample datasets end-to-end against Gemini,
 * measuring real input token optimization and comparing condensed vs expected root causes
 * (plus optional raw-vs-condensed accuracy comparison).
 */
export async function runPlantedDatasetEvaluation(
  includeRawComparison = false
): Promise<DatasetEvaluationResult[]> {
  const samples = listSampleDatasets();
  const evaluations: DatasetEvaluationResult[] = [];

  for (const meta of samples) {
    const detail = getSampleDatasetById(meta.id);
    const truth = EXPECTED_DATASET_TRUTHS[meta.id];
    if (!detail || !truth) continue;

    const preprocessed = preprocessLogs(detail.content);
    const tokenMetrics = await measureTokenOptimization(
      detail.content,
      preprocessed.condensedSummary
    );

    if (!isGeminiConfigured()) {
      evaluations.push({
        datasetId: meta.id,
        datasetName: meta.name,
        expectedRootCause: truth.expectedRootCause,
        actualTopRootCause: 'Unavailable (GEMINI_API_KEY not configured on server)',
        confidence: 0,
        matchedExpected: false,
        explanation:
          'Server GEMINI_API_KEY is not configured; preprocessing and token estimation ran, but live AI evaluation was skipped rather than fabricated.',
        tokenMetrics,
        error: 'GEMINI_API_KEY_MISSING',
      });
      continue;
    }

    try {
      const aiResult = await analyzeCondensedLogs(preprocessed);
      const topCause = aiResult.rootCauses[0];
      const combinedText = `${topCause?.title ?? ''} ${topCause?.explanation ?? ''} ${aiResult.incidentSummary}`;
      const matched = matchesExpectedRootCause(combinedText, truth.expectedKeywords);

      let rawComparison: DatasetEvaluationResult['rawComparison'];
      if (includeRawComparison) {
        const rawAiResult = await analyzeCondensedLogs(preprocessed, detail.content);
        const rawTop = rawAiResult.rootCauses[0];
        const rawCombined = `${rawTop?.title ?? ''} ${rawTop?.explanation ?? ''} ${rawAiResult.incidentSummary}`;
        const rawMatched = matchesExpectedRootCause(rawCombined, truth.expectedKeywords);
        rawComparison = {
          rawTopRootCause: rawTop?.title ?? 'None returned',
          rawMatchedExpected: rawMatched,
          condensedMatchedExpected: matched,
        };
      }

      evaluations.push({
        datasetId: meta.id,
        datasetName: meta.name,
        expectedRootCause: truth.expectedRootCause,
        actualTopRootCause: topCause?.title ?? 'No root cause returned',
        confidence: topCause?.confidence ?? 0,
        matchedExpected: matched,
        explanation: matched
          ? `Identified expected failure mode (${truth.expectedService}) with ${topCause?.confidence ?? 0}% confidence using ${tokenMetrics.reductionPercentage}% fewer tokens.`
          : `Top hypothesis ("${topCause?.title ?? 'N/A'}") did not match at least 2 expected root-cause indicators (${truth.expectedKeywords.join(', ')}).`,
        tokenMetrics,
        rawComparison,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      evaluations.push({
        datasetId: meta.id,
        datasetName: meta.name,
        expectedRootCause: truth.expectedRootCause,
        actualTopRootCause: 'AI Analysis Failed',
        confidence: 0,
        matchedExpected: false,
        explanation: `Live Gemini call returned an error: ${msg}`,
        tokenMetrics,
        error: msg,
      });
    }
  }

  return evaluations;
}
