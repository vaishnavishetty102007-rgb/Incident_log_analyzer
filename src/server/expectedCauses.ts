import { ExpectedDatasetTruth } from '../shared/types.js';

/**
 * Ground-truth root causes for the three planted sample datasets.
 * Kept strictly separated from Gemini AI prompts and only evaluated
 * post-hoc inside the Test Suite & Accuracy Benchmark view.
 */
export const EXPECTED_DATASET_TRUTHS: Record<string, ExpectedDatasetTruth> = {
  'nginx-upstream-502': {
    id: 'nginx-upstream-502',
    expectedRootCause:
      'Upstream service payment-api crashed (OOMKilled / CrashLoopBackOff), causing Nginx connection refused errors and HTTP 502 Bad Gateway responses.',
    expectedKeywords: ['upstream', 'payment-api', 'oom', 'connection refused', '502'],
    expectedService: 'payment-api',
    expectedSeverity: 'CRITICAL',
  },
  'python-missing-config': {
    id: 'python-missing-config',
    expectedRootCause:
      'Missing required environment variable REDIS_CLUSTER_URI caused KeyError traceback during billing-service startup and Gunicorn worker boot failure.',
    expectedKeywords: ['redis_cluster_uri', 'keyerror', 'environment', 'config', 'startup'],
    expectedService: 'billing-service',
    expectedSeverity: 'CRITICAL',
  },
  'database-pool-exhaustion': {
    id: 'database-pool-exhaustion',
    expectedRootCause:
      'PostgreSQL connection pool exhaustion caused by unclosed idle-in-transaction sessions in batch_export_handler, triggering QueuePool TimeoutError and HTTP 503 failures.',
    expectedKeywords: ['pool', 'exhaust', 'timeout', 'connection', 'idle', 'transaction'],
    expectedService: 'order-api',
    expectedSeverity: 'CRITICAL',
  },
};
