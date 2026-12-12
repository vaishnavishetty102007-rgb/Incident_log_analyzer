import {
  AnalyzerPreferences,
  ChronologicalMilestone,
  ErrorGroup,
  LogSeverity,
  ParsedLogEntry,
  PreprocessedLogResult,
  SeverityCounts,
} from '../shared/types.js';

const MAX_LOG_CHARACTERS = 2_500_000; // ~2.5 MB safe processing ceiling
const MAX_STORED_STACK_TRACES = 12;

interface RedactionRule {
  category: string;
  pattern: RegExp;
  replacement: string;
}

const BASE_REDACTION_RULES: RedactionRule[] = [
  {
    category: 'API Key / Google Key',
    pattern: /\bAIza[0-9A-Za-z\-_]{20,}\b/g,
    replacement: '[REDACTED_GOOGLE_API_KEY]',
  },
  {
    category: 'Bearer / Auth Token',
    pattern: /\b(Bearer|Basic)\s+[A-Za-z0-9\-._~+/]+=*/gi,
    replacement: '$1 [REDACTED_AUTH_TOKEN]',
  },
  {
    category: 'JWT Token',
    pattern: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
    replacement: '[REDACTED_JWT]',
  },
  {
    category: 'AWS Access Key',
    pattern: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g,
    replacement: '[REDACTED_AWS_KEY]',
  },
  {
    category: 'OpenAI / Stripe Secret Key',
    pattern: /\b(sk|rk|pk)_(live|test|proj)?[A-Za-z0-9_-]{16,}\b/g,
    replacement: '[REDACTED_SECRET_KEY]',
  },
  {
    category: 'GitHub Token',
    pattern: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g,
    replacement: '[REDACTED_GITHUB_TOKEN]',
  },
  {
    category: 'Database Connection Credentials',
    pattern: /\b((?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^:\s]+:)([^@\s]+)(@[^\s]+)/gi,
    replacement: '$1[REDACTED_PASSWORD]$3',
  },
  {
    category: 'Key-Value Credential',
    pattern: /\b(password|passwd|pwd|secret|api_key|apikey|access_token|refresh_token|auth_token|client_secret|private_key|db_pass)\s*([=:])\s*("[^"]*"|'[^']*'|[^\s,;]+)/gi,
    replacement: '$1$2[REDACTED]',
  },
];

const EMAIL_REDACTION_RULE: RedactionRule = {
  category: 'Email Address',
  pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  replacement: '[REDACTED_EMAIL]',
};

/**
 * Redacts sensitive credentials, tokens, passwords, and API keys from raw log lines
 * BEFORE any aggregation, caching, or external LLM transmission.
 */
export function redactSensitiveData(
  line: string,
  options?: { redactEmails?: boolean; redactIpAddresses?: boolean }
): { redacted: string; count: number; categories: string[] } {
  let result = line;
  let count = 0;
  const matchedCategories = new Set<string>();

  const rules = [...BASE_REDACTION_RULES];
  if (options?.redactEmails) {
    rules.push(EMAIL_REDACTION_RULE);
  }

  for (const rule of rules) {
    const matches = result.match(rule.pattern);
    if (matches && matches.length > 0) {
      count += matches.length;
      matchedCategories.add(rule.category);
      result = result.replace(rule.pattern, rule.replacement);
    }
  }

  if (options?.redactIpAddresses) {
    const ipPattern = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
    const ipMatches = result.match(ipPattern);
    if (ipMatches && ipMatches.length > 0) {
      count += ipMatches.length;
      matchedCategories.add('IPv4 Address');
      result = result.replace(ipPattern, '[REDACTED_IP]');
    }
  }

  return {
    redacted: result,
    count,
    categories: Array.from(matchedCategories),
  };
}

/**
 * Extracts common production timestamp formats from a log line.
 */
function extractTimestamp(line: string): { timestamp: string | null; remainder: string } {
  // 1. ISO-8601 (2026-12-11T14:22:05.123Z or 2026-12-11 14:22:05,123)
  const isoMatch = line.match(
    /^\[?(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d{1,6})?(?:Z|[+-]\d{2}:?\d{2}|\s?UTC)?)\]?\s*(.*)$/
  );
  if (isoMatch) {
    return { timestamp: isoMatch[1].trim(), remainder: isoMatch[2].trim() };
  }

  // 2. Nginx error log (2026/12/11 14:22:05)
  const nginxErrMatch = line.match(/^(\d{4}\/\d{2}\/\d{2}\s+\d{2}:\d{2}:\d{2})\s+(.*)$/);
  if (nginxErrMatch) {
    return { timestamp: nginxErrMatch[1].trim(), remainder: nginxErrMatch[2].trim() };
  }

  // 3. Nginx / Apache access log ([11/Dec/2026:14:22:05 +0000])
  const accessMatch = line.match(/\[(\d{2}\/[A-Za-z]{3}\/\d{4}:\d{2}:\d{2}:\d{2}\s+[+-]\d{4})\]/);
  if (accessMatch) {
    return {
      timestamp: accessMatch[1].trim(),
      remainder: line.replace(accessMatch[0], '').trim(),
    };
  }

  // 4. Syslog (Dec 11 14:22:05)
  const syslogMatch = line.match(/^([A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})\s+(.*)$/);
  if (syslogMatch) {
    return { timestamp: syslogMatch[1].trim(), remainder: syslogMatch[2].trim() };
  }

  return { timestamp: null, remainder: line.trim() };
}

/**
 * Determines log severity using explicit tokens and HTTP status heuristics.
 */
function extractSeverity(text: string): LogSeverity {
  if (/\b(CRITICAL|FATAL|EMERG|PANIC|ALERT)\b|\[crit\]|\[emerg\]|\[alert\]/i.test(text)) {
    return 'CRITICAL';
  }
  if (/\b(ERROR|ERR|EXCEPTION|TRACEBACK)\b|\[error\]/i.test(text)) {
    return 'ERROR';
  }
  if (/\b(WARN|WARNING)\b|\[warn\]/i.test(text)) {
    return 'WARNING';
  }
  if (/\b(INFO|NOTICE)\b|\[info\]/i.test(text)) {
    return 'INFO';
  }
  if (/\b(DEBUG|TRACE)\b|\[debug\]/i.test(text)) {
    return 'DEBUG';
  }

  // Infer from HTTP status code in access logs (e.g., "HTTP/1.1" 502 552)
  const httpStatusMatch = text.match(/"\s+(5\d{2}|4\d{2}|[23]\d{2})\s+\d+/);
  if (httpStatusMatch) {
    const code = Number(httpStatusMatch[1]);
    if (code >= 500) return 'ERROR';
    if (code >= 400) return 'WARNING';
    return 'INFO';
  }

  return 'UNKNOWN';
}

/**
 * Extracts service/component identifier from structured or semi-structured logs.
 */
function extractService(line: string, remainder: string): string {
  // Explicit key=value: service=payment-api or component=pooler
  const kvMatch = remainder.match(/\b(?:service|svc|component|app|logger)=([a-zA-Z0-9_.-]+)/i);
  if (kvMatch) return kvMatch[1];

  // Nginx error format: [error] 1421#1421: *891 ...
  if (/\[(error|warn|crit|emerg|alert|info)\]\s+\d+#\d+:/i.test(line)) {
    return 'nginx';
  }

  // Nginx access log format
  if (/^\d{1,3}(?:\.\d{1,3}){3}\s+-\s+\S+/.test(line) && /HTTP\/\d\.\d"/.test(line)) {
    return 'nginx-access';
  }

  // Postgres format: [12345] [user@db] FATAL: ... or postgres[123]:
  if (/\b(?:postgresql|postgres|pgbouncer)\b/i.test(line) || /\[\d+\]\s+FATAL:/i.test(line)) {
    return 'postgresql';
  }

  // Bracketed service name: [auth-service] or [uvicorn.error]
  const bracketMatches = remainder.match(/\[([a-zA-Z][a-zA-Z0-9_.:-]{1,36})\]/g);
  if (bracketMatches) {
    for (const token of bracketMatches) {
      const inner = token.slice(1, -1);
      if (
        !/^(CRITICAL|FATAL|ERROR|ERR|WARN|WARNING|INFO|DEBUG|TRACE|UTC|GMT|crit|error|warn|info)$/i.test(
          inner
        )
      ) {
        return inner;
      }
    }
  }

  // Python logging format: - app.module - ERROR -
  const pyMatch = remainder.match(/(?:^|\s-\s)([a-zA-Z_][a-zA-Z0-9_.]{2,35})\s+-\s+(?:CRITICAL|ERROR|WARNING|INFO|DEBUG)\b/i);
  if (pyMatch) {
    return pyMatch[1];
  }

  // Syslog daemon[pid]:
  const daemonMatch = remainder.match(/\b([a-zA-Z0-9_-]{2,28})\[\d+\]:/);
  if (daemonMatch) {
    return daemonMatch[1];
  }

  return 'application';
}

/**
 * Normalizes variable tokens (timestamps, request IDs, UUIDs, IPs, PIDs, numbers)
 * so structurally identical errors cluster into a single group while retaining
 * the un-normalized original sample line as evidence.
 */
export function normalizeLogTemplate(message: string): string {
  return message
    .replace(/\b\d{4}[-/]\d{2}[-/]\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d+)?(?:Z|[+-]\d{2}:?\d{2})?\b/g, '<TS>')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<UUID>')
    .replace(/\b(?:req|trace|corr|span|cid|sid)[_-][a-zA-Z0-9]+\b/gi, '<REQ_ID>')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d{1,5})?\b/g, '<IP_ADDR>')
    .replace(/\b0x[0-9a-fA-F]+\b/g, '<HEX>')
    .replace(/\*?\d+#\d+/g, '<WORKER_PID>')
    .replace(/:\d{2,5}\b/g, ':<PORT>')
    .replace(/\b\d+(?:\.\d+)?\s*(?:ms|s|us|ns|MB|KB|GB)\b/gi, '<DURATION>')
    .replace(/\b\d+\b/g, '<NUM>')
    .replace(/\s+/g, ' ')
    .trim();
}

function isStackTraceLine(line: string): boolean {
  const trimmed = line.trim();
  return (
    /^Traceback \(most recent call last\):/i.test(trimmed) ||
    /^File\s+"[^"]+",\s+line\s+\d+/i.test(trimmed) ||
    /^\s+at\s+[\w.$<>]+\s*\(/.test(line) ||
    /^\s+at\s+\S+:\d+:\d+/.test(line) ||
    /^\s+\.\.\.\s+\d+\s+more/.test(line) ||
    /^Caused by:/i.test(trimmed) ||
    /^(?:[A-Za-z_][\w.]*(?:Error|Exception|Fault)):\s+/.test(trimmed) ||
    (/^\s{2,}\S/.test(line) && !/^\s*\d{4}[-/]/.test(line))
  );
}

function severityWeight(severity: LogSeverity): number {
  switch (severity) {
    case 'CRITICAL':
      return 5;
    case 'ERROR':
      return 4;
    case 'WARNING':
      return 3;
    case 'UNKNOWN':
      return 2;
    case 'INFO':
      return 1;
    case 'DEBUG':
      return 0;
  }
}

/**
 * Main Log Preprocessing Pipeline.
 * Executes deterministically before Gemini AI analysis to redact secrets,
 * remove duplicates, cluster similar errors, extract stack traces, and
 * condense noisy production logs into an evidence-preserving summary.
 */
export function preprocessLogs(
  rawInput: string,
  preferences?: Partial<AnalyzerPreferences>
): PreprocessedLogResult {
  const startedAt = Date.now();
  const maxGroups = preferences?.maxSummaryErrorGroups ?? 20;
  const includeInfoMilestones = preferences?.includeInfoMilestones ?? true;

  if (typeof rawInput !== 'string' || rawInput.trim().length === 0) {
    return {
      stats: {
        originalLines: 0,
        nonEmptyLines: 0,
        uniqueLines: 0,
        duplicatesRemoved: 0,
        errorGroupsCount: 0,
        errorsDetected: 0,
        criticalErrors: 0,
        missingTimestampCount: 0,
        malformedLineCount: 0,
        redactedSecretsCount: 0,
        redactionCategories: [],
        severityDistribution: {
          CRITICAL: 0,
          ERROR: 0,
          WARNING: 0,
          INFO: 0,
          DEBUG: 0,
          UNKNOWN: 0,
        },
        serviceCounts: {},
        processingTimeMs: Date.now() - startedAt,
      },
      errorGroups: [],
      topErrorPatterns: [],
      chronologicalContext: [],
      extractedStackTraces: [],
      condensedSummary: '',
    };
  }

  const boundedInput =
    rawInput.length > MAX_LOG_CHARACTERS
      ? rawInput.slice(0, MAX_LOG_CHARACTERS)
      : rawInput;

  const rawLines = boundedInput.split(/\r?\n/);
  const originalLines = rawLines.length;

  let nonEmptyLines = 0;
  let missingTimestampCount = 0;
  let malformedLineCount = 0;
  let redactedSecretsCount = 0;
  const redactionCategoriesSet = new Set<string>();

  const severityDistribution: SeverityCounts = {
    CRITICAL: 0,
    ERROR: 0,
    WARNING: 0,
    INFO: 0,
    DEBUG: 0,
    UNKNOWN: 0,
  };
  const serviceCounts: Record<string, number> = {};

  const parsedEntries: ParsedLogEntry[] = [];
  const seenExactLines = new Set<string>();
  let duplicatesRemoved = 0;

  // First pass: parse lines, attach multi-line stack traces, redact secrets, count exact duplicates
  for (let i = 0; i < rawLines.length; i++) {
    const rawLine = rawLines[i];
    if (!rawLine || rawLine.trim().length === 0) {
      continue;
    }
    nonEmptyLines++;

    const { redacted, count, categories } = redactSensitiveData(rawLine, {
      redactEmails: preferences?.redactEmails ?? false,
      redactIpAddresses: preferences?.redactIpAddresses ?? false,
    });
    if (count > 0) {
      redactedSecretsCount += count;
      categories.forEach((cat) => redactionCategoriesSet.add(cat));
    }

    // Attach stack trace continuation lines to the most recent parsed entry
    if (parsedEntries.length > 0 && isStackTraceLine(redacted)) {
      const prev = parsedEntries[parsedEntries.length - 1];
      prev.stackTrace = prev.stackTrace ? `${prev.stackTrace}\n${redacted}` : redacted;
      continue;
    }

    if (seenExactLines.has(redacted)) {
      duplicatesRemoved++;
    } else {
      seenExactLines.add(redacted);
    }

    const { timestamp, remainder } = extractTimestamp(redacted);
    if (!timestamp) {
      missingTimestampCount++;
    }

    const severity = extractSeverity(redacted);
    const service = extractService(redacted, remainder);

    const isMalformed =
      !timestamp &&
      severity === 'UNKNOWN' &&
      remainder.length > 0 &&
      !/[:=\[\]{}]/.test(remainder);

    if (isMalformed) {
      malformedLineCount++;
    }

    severityDistribution[severity]++;
    serviceCounts[service] = (serviceCounts[service] || 0) + 1;

    const normalizedTemplate = normalizeLogTemplate(remainder || redacted);

    parsedEntries.push({
      lineNumber: i + 1,
      rawLine,
      redactedLine: redacted,
      timestamp,
      severity,
      service,
      message: remainder || redacted,
      normalizedTemplate,
      isMalformed,
    });
  }

  // Second pass: group similar events by (severity, service, normalizedTemplate)
  const groupMap = new Map<string, ErrorGroup>();
  const stackTraceSet = new Set<string>();

  for (const entry of parsedEntries) {
    if (entry.stackTrace && stackTraceSet.size < MAX_STORED_STACK_TRACES) {
      // Compress deep stack traces (>10 frames) while keeping top & bottom frames
      const traceLines = entry.stackTrace.split('\n');
      const compressedTrace =
        traceLines.length > 12
          ? [
              ...traceLines.slice(0, 6),
              `  ... (${traceLines.length - 10} frames omitted) ...`,
              ...traceLines.slice(-4),
            ].join('\n')
          : entry.stackTrace;
      stackTraceSet.add(compressedTrace);
    }

    const key = `${entry.severity}::${entry.service}::${entry.normalizedTemplate}`;
    const existing = groupMap.get(key);
    if (existing) {
      existing.count++;
      if (entry.timestamp) {
        if (!existing.firstOccurrence) existing.firstOccurrence = entry.timestamp;
        existing.lastOccurrence = entry.timestamp;
      }
      if (!existing.stackTrace && entry.stackTrace) {
        existing.stackTrace = entry.stackTrace;
      }
    } else {
      groupMap.set(key, {
        id: `grp-${groupMap.size + 1}`,
        severity: entry.severity,
        service: entry.service,
        normalizedTemplate: entry.normalizedTemplate,
        sampleMessage: entry.message,
        sampleEvidence: entry.redactedLine,
        count: 1,
        firstOccurrence: entry.timestamp,
        lastOccurrence: entry.timestamp,
        stackTrace: entry.stackTrace,
      });
    }
  }

  const allGroups = Array.from(groupMap.values());
  const errorAndWarningGroups = allGroups
    .filter((g) => g.severity === 'CRITICAL' || g.severity === 'ERROR' || g.severity === 'WARNING')
    .sort((a, b) => {
      const weightDiff = severityWeight(b.severity) - severityWeight(a.severity);
      if (weightDiff !== 0) return weightDiff;
      return b.count - a.count;
    });

  const topErrorPatterns = errorAndWarningGroups.slice(0, maxGroups);

  // Build chronological context preserving severity transitions and key INFO baselines
  const chronologicalContext: ChronologicalMilestone[] = [];
  let infoKept = 0;

  for (const entry of parsedEntries) {
    if (entry.severity === 'DEBUG') continue;
    if (entry.severity === 'INFO') {
      if (!includeInfoMilestones || infoKept >= 2) continue;
      infoKept++;
    }

    const prev = chronologicalContext[chronologicalContext.length - 1];
    const summaryText = entry.message.slice(0, 95);
    if (
      prev &&
      prev.service === entry.service &&
      prev.severity === entry.severity &&
      normalizeLogTemplate(prev.summary) === normalizeLogTemplate(summaryText)
    ) {
      prev.occurrenceCount++;
    } else {
      chronologicalContext.push({
        timestamp: entry.timestamp,
        severity: entry.severity,
        service: entry.service,
        summary: summaryText,
        occurrenceCount: 1,
      });
    }
  }

  // Keep chronological context compact (up to 10 transition milestones)
  const compactTimeline =
    chronologicalContext.length <= 10
      ? chronologicalContext
      : [
          ...chronologicalContext.slice(0, 3),
          ...chronologicalContext
            .slice(3, -3)
            .filter((m) => m.severity === 'CRITICAL' || m.severity === 'ERROR')
            .slice(0, 4),
          ...chronologicalContext.slice(-3),
        ];

  const uniqueLines = seenExactLines.size;
  const errorsDetected = severityDistribution.CRITICAL + severityDistribution.ERROR;
  const criticalErrors = severityDistribution.CRITICAL;

  // Deduplicate stack traces so identical tracebacks are sent once and referenced by ID
  const traceIdByHash = new Map<string, string>();
  const uniqueTraces: { id: string; trace: string }[] = [];
  for (const grp of topErrorPatterns) {
    if (grp.stackTrace) {
      const normalizedTrace = grp.stackTrace.trim();
      if (!traceIdByHash.has(normalizedTrace)) {
        const traceId = `T${uniqueTraces.length + 1}`;
        traceIdByHash.set(normalizedTrace, traceId);
        const lines = normalizedTrace.split('\n');
        const compactTrace =
          lines.length > 6
            ? [...lines.slice(0, 3), `  ...(${lines.length - 5} frames)`, ...lines.slice(-2)].join('\n')
            : normalizedTrace;
        uniqueTraces.push({ id: traceId, trace: compactTrace });
      }
    }
  }

  const shortTs = (ts: string | null): string => {
    if (!ts) return 'NO_TS';
    const m = ts.match(/(\d{2}:\d{2}:\d{2})/);
    return m ? m[1] : ts;
  };

  // Build ultra-compact structured summary sent exclusively to Gemini
  const summaryLines: string[] = [
    `STATS: lines=${nonEmptyLines} unique=${uniqueLines} dupes=${duplicatesRemoved} crit=${severityDistribution.CRITICAL} err=${severityDistribution.ERROR} warn=${severityDistribution.WARNING} info=${severityDistribution.INFO} redacted=${redactedSecretsCount}`,
    `SVCS: ${Object.entries(serviceCounts)
      .map(([svc, cnt]) => `${svc}:${cnt}`)
      .join(', ')}`,
    'CLUSTERS:',
  ];

  if (topErrorPatterns.length === 0) {
    for (const grp of allGroups.slice(0, 6)) {
      summaryLines.push(`[${grp.severity}|${grp.service}|x${grp.count}] ${grp.sampleMessage.slice(0, 140)}`);
    }
  } else {
    for (const grp of topErrorPatterns) {
      const span =
        grp.firstOccurrence && grp.lastOccurrence
          ? grp.firstOccurrence === grp.lastOccurrence
            ? shortTs(grp.firstOccurrence)
            : `${shortTs(grp.firstOccurrence)}-${shortTs(grp.lastOccurrence)}`
          : 'NO_TS';
      const traceRef = grp.stackTrace ? ` trace=${traceIdByHash.get(grp.stackTrace.trim()) ?? ''}` : '';
      summaryLines.push(
        `[${grp.severity}|${grp.service}|x${grp.count}|${span}${traceRef}] ${grp.sampleMessage.slice(0, 150)}`
      );
    }
  }

  if (uniqueTraces.length > 0) {
    summaryLines.push('TRACES:');
    for (const t of uniqueTraces) {
      summaryLines.push(`${t.id}:\n${t.trace}`);
    }
  }

  summaryLines.push('TIMELINE:');
  for (const milestone of compactTimeline) {
    const repeatTag = milestone.occurrenceCount > 1 ? ` (x${milestone.occurrenceCount})` : '';
    summaryLines.push(
      `${shortTs(milestone.timestamp)} [${milestone.severity}|${milestone.service}]${repeatTag} ${milestone.summary}`
    );
  }

  const condensedSummary = summaryLines.join('\n');

  return {
    stats: {
      originalLines,
      nonEmptyLines,
      uniqueLines,
      duplicatesRemoved,
      errorGroupsCount: errorAndWarningGroups.length,
      errorsDetected,
      criticalErrors,
      missingTimestampCount,
      malformedLineCount,
      redactedSecretsCount,
      redactionCategories: Array.from(redactionCategoriesSet),
      severityDistribution,
      serviceCounts,
      processingTimeMs: Date.now() - startedAt,
    },
    errorGroups: errorAndWarningGroups,
    topErrorPatterns,
    chronologicalContext: compactTimeline,
    extractedStackTraces: Array.from(stackTraceSet),
    condensedSummary,
  };
}
