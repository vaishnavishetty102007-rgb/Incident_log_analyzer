# ENGINEERING NOTES — TRACEPOINT Incident Log Analyzer

This document explains the internal system architecture, algorithms, design rationale, edge cases, and future engineering improvements for **TRACEPOINT**.

---

## 1. System Architecture & Data Flow

TRACEPOINT follows a strict three-tier separation of concerns:

1. **Presentation Layer (`src/`)**: React + TypeScript single-page dashboard rendering the log terminal, KPI strip, interactive severity/frequency charts, connected vertical timeline, ranked root-cause cards, and automated test runner. Contains zero AI SDK imports and zero API keys.
2. **API & Orchestration Layer (`server.ts`, `src/server/sampleService.ts`, `src/server/testRunner.ts`)**: Express server running on port `3000` that validates incoming payloads, serves downloadable `.log` fixtures, tracks active session history, and delegates log processing and AI calls.
3. **Deterministic Preprocessing & AI Services (`src/server/preprocessor.ts`, `src/server/geminiService.ts`)**:
   - **Input** → Raw string from textarea, `.log`/`.txt` upload, or `/samples/*.log`.
   - **Step 1 (Redaction)** → `redactSensitiveData()` scrubs passwords, DB connection strings, JWTs, Bearer tokens, and API keys line-by-line.
   - **Step 2 (Parsing & Normalization)** → Extracts timestamps, severity, service names, multi-line stack frames, and builds normalized error templates.
   - **Step 3 (Aggregation & Condensation)** → Deduplicates identical lines, groups error clusters, deduplicates tracebacks, extracts transition milestones, and produces `condensedSummary`.
   - **Step 4 (Token Measurement)** → `measureTokenOptimization()` calls `ai.models.countTokens()` on both raw logs and `condensedSummary`.
   - **Step 5 (Structured Inference)** → `analyzeCondensedLogs()` sends **only** `condensedSummary` to `gemini-4-hydrogen` with a JSON `responseSchema`, validates the output, and returns `IncidentAnalysisResponse` to the browser.

---

## 2. Module & Function Walkthrough

### `src/shared/types.ts`
Defines the shared TypeScript contracts (`PreprocessedLogResult`, `ErrorGroup`, `TokenMetrics`, `GeminiAnalysisResult`, `IncidentAnalysisResponse`, `EdgeCaseTestResult`, `DatasetEvaluationResult`) imported by both `server.ts` and React components so API schema drift is caught at compile time.

### `src/server/preprocessor.ts`
- `redactSensitiveData(line, options)`: Runs ordered regex replacements (`AIza...`, `Bearer ...`, `eyJ...` JWTs, `AKIA...`, `sk_...`, `ghp_...`, `postgres://user:pass@...`, `password=...`, plus optional email and IPv4 masking).
- `extractTimestamp(line)`: Matches ISO-8601, Nginx error (`YYYY/MM/DD HH:MM:SS`), Nginx access (`[DD/Mon/YYYY:...]`), and Syslog timestamps; returns `null` safely when missing.
- `extractSeverity(text)`: Matches explicit severity tokens (`CRITICAL`/`FATAL`/`ERROR`/`WARNING`/`INFO`/`DEBUG`) and falls back to HTTP status-code inference (`5xx -> ERROR`, `4xx -> WARNING`).
- `extractService(line, remainder)`: Extracts `service=...`, Nginx markers, PostgreSQL markers, Python module loggers, bracketed names, or syslog daemons.
- `normalizeLogTemplate(message)`: Replaces volatile runtime values (`<TS>`, `<UUID>`, `<REQ_ID>`, `<IP_ADDR>`, `<HEX>`, `<WORKER_PID>`, `<PORT>`, `<DURATION>`, `<NUM>`) so thousands of unique request failures collapse into a single signature.
- `preprocessLogs(rawInput, preferences)`: Orchestrates single-pass parsing + stack-trace attachment, second-pass clustering, stack-trace deduplication (`T1`, `T2`), chronological milestone selection, and compact summary formatting.

### `src/server/geminiService.ts`
- `measureTokenOptimization(originalLogs, condensedSummary)`: Calls `ai.models.countTokens` in parallel for raw vs. condensed payloads and computes:
  $$\text{Token Reduction (\%)} = \frac{\text{Original Tokens} - \text{Condensed Tokens}}{\text{Original Tokens}} \times 100$$
- `analyzeCondensedLogs(preprocessed)`: Sends `preprocessed.condensedSummary` with `responseMimeType: 'application/json'` and `responseSchema` (`Type` enum from `@google/genai`), wraps transient retries (`withRetry`), parses JSON safely, and runs `validateAnalysisPayload()` to guarantee required arrays, clamped confidence scores (`0–100`), and epistemic disclaimers.

### `src/server/expectedCauses.ts` & `src/server/testRunner.ts`
- `EXPECTED_DATASET_TRUTHS` lives strictly outside the AI prompt pipeline.
- `runEdgeCaseTests()` tests empty inputs, malformed text, exact deduplication + template grouping, missing timestamps, secret redaction, a 2,400-line stress log, and Gemini empty-payload error boundaries.
- `runPlantedDatasetEvaluation(includeRawComparison)` runs all three `.log` datasets through live `countTokens` + `generateContent` and checks whether the top AI hypothesis matches planted root-cause indicators.

---

## 3. Why Preprocessing Runs Before Gemini Analysis

1. **Token Efficiency**: Repetitive `connect() failed` or `QueuePool TimeoutError` bursts plus repeated 15-line Python tracebacks waste 45%–95% of input tokens without adding diagnostic signal.
2. **Signal-to-Noise Ratio**: Counting occurrences (`x14`) and recording first/last timestamps (`08:11:51-08:12:25`) gives the model quantitative escalation context that is difficult to track manually across hundreds of raw lines.
3. **Security Hygiene**: Redacting credentials deterministically in Node.js ensures secrets never leave the application boundary.

---

## 4. Duplicate Detection, Error Grouping & Token Reduction Math

- **Exact Duplicates**: Stored in `seenExactLines: Set<string>` after secret redaction. If a redacted line already exists in the set, `duplicatesRemoved` increments.
- **Error Clustering**: Each parsed entry is keyed by `${severity}::${service}::${normalizedTemplate}` in `groupMap`. Even if timestamps, client IPs, and request IDs (`req-cc33dd44` vs `req-ee55ff66`) differ on every line, all matching errors merge into one `ErrorGroup` with an exact `count`, `firstOccurrence`, `lastOccurrence`, and one preserved redacted `sampleEvidence` line.
- **Stack Trace Deduplication**: Repeated multi-line tracebacks are hashed by trimmed content, compressed to top-3 + bottom-2 frames if longer than 6 lines, emitted once under `TRACES:`, and referenced by `trace=T1` inside `CLUSTERS:`.
- **Actual Token Measurement**: Token counts are never guessed when `GEMINI_API_KEY` is configured—they come directly from Gemini's `countTokens` endpoint. During development, our initial verbose summary format actually *increased* tokens (`-68%` on a 50-line log) because it echoed templates, raw evidence, and full timeline lines three times; switching to the terse `STATS / SVCS / CLUSTERS / TRACES / TIMELINE` layout flipped all three datasets to **45%–54% measured savings** on 50-line logs (and **>95% character compression** on 2,400-line logs) with **100% root-cause match rate**.

---

## 5. Beginner Code Walkthrough

1. Open `server.ts`: Express starts on port `3000` and registers `/api/*` endpoints before mounting Vite.
2. When you click **Analyze Incident** in `src/App.tsx`, `src/services/api.ts` sends `POST /api/analyze` with `{ logs, sourceName, preferences }`.
3. `server.ts` calls `preprocessLogs(rawLogs, preferences)` → gets back `condensedSummary` + `stats`.
4. `server.ts` calls `measureTokenOptimization(rawLogs, condensedSummary)` → gets exact token savings.
5. `server.ts` calls `analyzeCondensedLogs(preprocessing)` → Gemini returns structured JSON.
6. `server.ts` stores a summary in `incidentHistory` and returns the combined `IncidentAnalysisResponse` JSON.
7. React renders `KpiStrip`, `Visualizations`, `IncidentTimeline` (left column), and `RootCausePanel` (right column).

---

## 6. Edge Cases, Limitations & Five Meaningful Future Improvements

### Known Edge Cases & Limitations
- **In-memory History**: `incidentHistory` resets on server restart (`MAX_HISTORY_ITEMS = 50`).
- **Single-file Upload**: Current UI reads one `.log`/`.txt` file into the active buffer; multi-file correlation across simultaneous uploads is not yet supported.
- **Regex Heuristics**: Custom log formats without standard timestamps or severity keywords fall back to `UNKNOWN` severity and `application` service name.

### Five Meaningful Improvements
1. **Persistent Incident Store (SQLite / Firestore / PostgreSQL)**: Persist analyzed incidents, user feedback on hypothesis accuracy, and historical MTTR trends across restarts.
2. **Multi-File Correlation & Distributed Trace Linking**: Upload multiple service logs simultaneously and correlate shared `trace_id` / `req_id` spans across microservice boundaries before clustering.
3. **JSON / Logfmt Structured Parser**: Add native JSON-lines (`NDJSON`) and `logfmt` parsing so Kubernetes/ECS structured logs extract fields (`level`, `service`, `err`, `trace_id`) without regex heuristics.
4. **Streaming Analysis via Server-Sent Events (SSE)**: Stream preprocessing metrics immediately while Gemini generates partial timeline/root-cause sections for sub-second perceived responsiveness on large logs.
5. **Custom Redaction & Runbook Rules**: Allow teams to upload organization-specific regex redaction patterns and map known error signatures directly to internal SRE runbook URLs.
