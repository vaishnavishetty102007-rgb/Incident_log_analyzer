# TRACEPOINT — Incident Log Analyzer

An AI-powered incident log triage and root-cause analysis workbench built for on-call engineers. TRACEPOINT deterministically preprocesses noisy production logs on the backend—redacting credentials, removing duplicates, clustering similar error signatures, extracting compressed stack traces, and measuring input tokens before and after compression—before sending only a compact, evidence-preserving summary to Google Gemini for structured diagnostic analysis.

---

## 1. Project Objective

Reduce Mean Time to Understand (MTTU) during production incidents by turning raw, repetitive multi-service log streams into a structured incident timeline, ranked root-cause hypotheses with explicit evidence citations, and actionable debugging commands—while minimizing LLM token consumption and keeping sensitive credentials off external AI payloads.

## 2. Problem Being Solved

During an outage, on-call engineers are flooded with thousands of repetitive log lines across ingress proxies, application workers, and databases. Pasting raw logs directly into an LLM introduces three problems:
1. **Token bloat & context dilution**: Repeated identical errors and noisy `INFO` healthchecks inflate input token counts and obscure root-cause transitions.
2. **Credential exposure**: Production logs frequently contain database passwords, JWTs, Bearer headers, or API keys.
3. **Overconfident hallucinations**: Unstructured AI summaries often blur confirmed log observations with speculative root causes.

TRACEPOINT solves all three via a deterministic backend preprocessing pipeline paired with schema-enforced Gemini structured output.

## 3. Architecture & Workflow

```text
[ Browser UI (React + TypeScript + Tailwind CSS) ]
   │  Paste logs / Upload .log|.txt / Select Sample Dataset
   ▼
[ Express Backend API (/api/preprocess, /api/analyze, /api/samples, /api/test-suite/*) ]
   │
   ├─► 1. Sensitive Data Redaction (DB URIs, JWTs, Bearer tokens, API keys, passwords)
   ├─► 2. Timestamp, Severity & Service Extraction + Multi-line Stack Trace Binding
   ├─► 3. Exact Duplicate Removal & Variable Normalization (<TS>, <UUID>, <REQ_ID>, <IP_ADDR>, <NUM>)
   ├─► 4. Error Clustering, Chronological Transition Extraction & Summary Generation
   ├─► 5. Token Measurement (Gemini countTokens API on raw vs. condensed summary)
   │
   ▼  (Transmits ONLY condensed, redacted summary)
[ Google Gemini API (@google/genai · gemini-4-hydrogen) ]
   │  Schema-enforced JSON (Timeline, Hypotheses, Evidence, Debugging Steps)
   ▼
[ TRACEPOINT Command Center Dashboard ]
```

## 4. Technology Stack & Justification

| Layer | Technology | Technical Justification |
| :--- | :--- | :--- |
| Frontend | **React 19 + TypeScript** | Component modularity and compile-time type safety shared directly with backend API contracts (`src/shared/types.ts`). |
| Styling | **Tailwind CSS v4** | Utility-first dark DevOps design system with zero runtime CSS overhead and crisp responsive breakpoints. |
| Icons & Motion | **Lucide React + Motion** | Lightweight tree-shakable vector icons and subtle GPU-composited transitions when analysis results mount. |
| Backend | **Node.js + Express.js** | Low-latency single-runtime server hosting both REST APIs and Vite/static assets while isolating `GEMINI_API_KEY` exclusively on the server. |
| AI SDK | **@google/genai (`gemini-4-hydrogen`)** | Official Google GenAI TypeScript SDK supporting native `countTokens` measurement and `responseSchema` structured JSON enforcement. |
| Version Control | **GitHub** | Standard source control with `.gitignore` protecting `.env*` secrets while tracking `/samples/*.log` datasets. |

## 5. Preprocessing Algorithm

Implemented in `src/server/preprocessor.ts` (`preprocessLogs`):
1. **Bounding & Redaction**: Enforces a 2.5 MB character ceiling and runs regex redaction rules over every raw line before any parsing or storage.
2. **Parsing & Stack Binding**: Extracts timestamps (ISO-8601, Nginx error/access, Python logging, Syslog), severities (`CRITICAL`, `ERROR`, `WARNING`, `INFO`, `DEBUG`, HTTP 5xx/4xx inference), and service identifiers; attaches indented/traceback continuation lines to their parent entry.
3. **Exact Deduplication**: Tracks seen redacted lines in a `Set` to count and strip exact repeats.
4. **Template Normalization & Clustering**: Replaces volatile tokens (`<TS>`, `<UUID>`, `<REQ_ID>`, `<IP_ADDR>`, `<HEX>`, `<WORKER_PID>`, `<PORT>`, `<DURATION>`, `<NUM>`) and groups entries by `(severity, service, normalizedTemplate)` while preserving a representative un-normalized redacted sample line, occurrence count, and first/last timestamps.
5. **Summary Emission**: Deduplicates repeated stack traces by reference ID (`T1`, `T2`, ...), preserves chronological severity transitions, and outputs a high-density structured summary (`STATS`, `SVCS`, `CLUSTERS`, `TRACES`, `TIMELINE`).

## 6. Gemini Integration

Implemented in `src/server/geminiService.ts`:
- Uses `GoogleGenAI` initialized strictly from `process.env.GEMINI_API_KEY`.
- Measures token reduction using `ai.models.countTokens` on both the original raw input and the condensed summary (`((Original - Condensed) / Original) * 100`).
- Calls `ai.models.generateContent` with `responseMimeType: 'application/json'`, a strict `responseSchema`, `ThinkingLevel.LOW`, and exponential backoff retries for transient `429`/`503` responses.
- Instructs the model to separate `confirmedObservations` from `HYPOTHESIS` / `CORROBORATED_BY_EVIDENCE` root-cause items, each carrying a confidence percentage and an explicit `uncertaintyNote`.

## 7. Security Measures

- **Server-Only API Key**: `GEMINI_API_KEY` is read exclusively in `src/server/geminiService.ts`; zero frontend exposure and no UI input for API keys.
- **Credential Redaction**: Passwords, database connection credentials, JWTs, Bearer tokens, AWS keys, GitHub tokens, and key-value secrets are masked before aggregation or AI transmission.
- **Input Validation & Path Confinement**: Non-empty string checks, request body size caps (`5mb`), safe sample-path resolution (`path.resolve` prefix check), and structured HTTP error codes.
- **`.env.example` & `.gitignore`**: Excludes `.env*` files from Git tracking while documenting required environment variables.

## 8. Installation & Execution

### Prerequisites
- Node.js `>= 20.0.0`
- A valid `GEMINI_API_KEY`

### Local Setup
```bash
npm install
cp .env.example .env
# Set GEMINI_API_KEY inside .env
npm run dev
```
Open `http://localhost:3000`.

### Production Build
```bash
npm run build
NODE_ENV=production npm start
```

## 9. Observed Testing Results

All results below were executed directly against the running backend modules (`src/server/testRunner.ts`).

### Edge-Case & Security Suite (`7 / 7 Passed`)
| Test Case | Outcome | Measured Result |
| :--- | :--- | :--- |
| Empty & Whitespace-Only Input | PASS | Returned zero counts and empty summary without throwing (`0ms`). |
| Malformed & Unstructured Log Lines | PASS | Flagged 2 malformed lines, preserved valid `ERROR` entry (`9ms`). |
| Exact Deduplication & Variable Normalization | PASS | Removed 2 exact duplicates; clustered 4 varied requests into 1 group (`1ms`). |
| Missing Timestamps Handling | PASS | Processed 2 timestamp-less entries while preserving severity (`0ms`). |
| Sensitive Credential & Token Redaction | PASS | Redacted 3 credentials (DB URI, JWT Bearer, API key); 0 leaked (`1ms`). |
| Large Log Input (2,400 Lines) Compression | PASS | Processed 2,400 lines in `58ms`; condensed output to `502 chars` (`61ms`). |
| Gemini Empty-Payload & Error Boundary | PASS | Rejected empty payload with structured `GeminiServiceError` (`2ms`). |

### Planted Sample Dataset Evaluation (`gemini-4-hydrogen` + `countTokens`)
| Dataset | Expected Root Cause | Gemini Top Hypothesis (Condensed) | Confidence | Original Tokens | Condensed Tokens | Token Reduction | Matched Expected? | Raw vs. Condensed Match |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `nginx-upstream-502.log` | `payment-api` crash causing Nginx `connect() failed` & HTTP 502 | Java heap exhaustion and OOMKill in `payment-api` | `92%` | `4,444` | `2,058` | **`53.69%`** | Yes | Raw: Yes · Condensed: Yes |
| `python-missing-config.log` | Missing `REDIS_CLUSTER_URI` env var causing `KeyError` boot loop | Missing `REDIS_CLUSTER_URI` in ConfigMap/Secret mount | `92%` | `2,479` | `1,131` | **`54.38%`** | Yes | Raw: Yes · Condensed: Yes |
| `database-pool-exhaustion.log` | Unclosed transactions exhausting `QueuePool` & Postgres slots | Unclosed transactions in `order-api` (`batch_export_handler`) causing pool/DB exhaustion | `85%` | `2,792` | `1,531` | **`45.16%`** | Yes | Raw: Yes · Condensed: Yes |

## 10. Deployment & GitHub Publishing Steps

> **Note:** GitHub publishing and external hosting have **not** been executed automatically from this workspace.

1. Initialize Git (if needed) and verify `.env` is ignored:
   ```bash
   git status
   ```
2. Commit source code, `samples/*.log`, `README.md`, and `ENGINEERING_NOTES.md`:
   ```bash
   git add .
   git commit -m "Initial commit: TRACEPOINT Incident Log Analyzer"
   ```
3. Push to a GitHub repository (`git remote add origin <repo-url> && git push -u origin main`).
4. Deploy to any Node.js container host (Cloud Run, Render, Railway, Fly.io):
   - Build command: `npm install && npm run build`
   - Start command: `NODE_ENV=production npm start`
   - Environment variable: `GEMINI_API_KEY=<your-server-side-key>`, `PORT=3000`
