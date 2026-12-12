import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  AnalyzerPreferences,
  IncidentAnalysisResponse,
  IncidentHistoryItem,
} from './src/shared/types.js';
import {
  analyzeCondensedLogs,
  checkGeminiConnectivity,
  GEMINI_MODEL,
  GeminiServiceError,
  isGeminiConfigured,
  measureTokenOptimization,
} from './src/server/geminiService.js';
import { preprocessLogs } from './src/server/preprocessor.js';
import { getSampleDatasetById, listSampleDatasets } from './src/server/sampleService.js';
import {
  runEdgeCaseTests,
  runPlantedDatasetEvaluation,
} from './src/server/testRunner.js';

const PORT = Number(process.env.PORT) || 3000;
const MAX_HISTORY_ITEMS = 50;
const incidentHistory: IncidentHistoryItem[] = [];

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use(express.text({ limit: '5mb', type: 'text/plain' }));

  // Health & live Gemini connectivity endpoint
  app.get('/api/health', async (_req: Request, res: Response) => {
    const gemini = await checkGeminiConnectivity();
    res.json({
      status: gemini.reachable ? 'ok' : 'degraded',
      backendConnected: true,
      geminiConfigured: gemini.configured,
      geminiReachable: gemini.reachable,
      model: GEMINI_MODEL,
      timestamp: new Date().toISOString(),
      message: gemini.message,
    });
  });

  // List available realistic sample .log datasets
  app.get('/api/samples', (_req: Request, res: Response) => {
    res.json({ samples: listSampleDatasets() });
  });

  // Load sample dataset content
  app.get('/api/samples/:id', (req: Request, res: Response) => {
    const id = String(req.params.id ?? '');
    const sample = getSampleDatasetById(id);
    if (!sample) {
      res.status(404).json({ error: 'Sample dataset not found.' });
      return;
    }
    res.json(sample);
  });

  // Download sample dataset as a standalone .log file
  app.get('/api/samples/:id/download', (req: Request, res: Response) => {
    const id = String(req.params.id ?? '');
    const sample = getSampleDatasetById(id);
    if (!sample) {
      res.status(404).json({ error: 'Sample dataset not found.' });
      return;
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${sample.filename}"`);
    res.send(sample.content);
  });

  // Deterministic preprocessing-only endpoint (fast preview + token measurement)
  app.post('/api/preprocess', async (req: Request, res: Response) => {
    const rawLogs = typeof req.body === 'string' ? req.body : req.body?.logs;
    const preferences =
      typeof req.body === 'object' && req.body !== null
        ? (req.body.preferences as Partial<AnalyzerPreferences> | undefined)
        : undefined;

    if (typeof rawLogs !== 'string' || rawLogs.trim().length === 0) {
      res.status(400).json({ error: 'Log input cannot be empty.' });
      return;
    }

    const preprocessing = preprocessLogs(rawLogs, preferences);
    const tokenMetrics = await measureTokenOptimization(
      rawLogs,
      preprocessing.condensedSummary
    );

    res.json({ preprocessing, tokenMetrics });
  });

  // Full end-to-end analysis: Preprocess -> Measure Tokens -> Send Condensed Summary to Gemini -> Validate JSON
  app.post('/api/analyze', async (req: Request, res: Response) => {
    const rawLogs = typeof req.body === 'string' ? req.body : req.body?.logs;
    const sourceName =
      typeof req.body === 'object' && req.body !== null && typeof req.body.sourceName === 'string'
        ? req.body.sourceName.slice(0, 120)
        : 'Pasted Incident Logs';
    const preferences =
      typeof req.body === 'object' && req.body !== null
        ? (req.body.preferences as Partial<AnalyzerPreferences> | undefined)
        : undefined;

    if (typeof rawLogs !== 'string' || rawLogs.trim().length === 0) {
      res.status(400).json({ error: 'Please paste or upload non-empty logs before analyzing.' });
      return;
    }

    const preprocessing = preprocessLogs(rawLogs, preferences);
    if (preprocessing.stats.nonEmptyLines === 0) {
      res.status(400).json({ error: 'No analyzable log lines were found in the input.' });
      return;
    }

    try {
      const tokenMetrics = await measureTokenOptimization(
        rawLogs,
        preprocessing.condensedSummary
      );
      const analysis = await analyzeCondensedLogs(preprocessing);

      const payload: IncidentAnalysisResponse = {
        id: `inc-${Date.now().toString(36)}`,
        analyzedAt: new Date().toISOString(),
        sourceName,
        preprocessing,
        tokenMetrics,
        analysis,
      };

      const topCause = analysis.rootCauses[0];
      incidentHistory.unshift({
        id: payload.id,
        analyzedAt: payload.analyzedAt,
        sourceName: payload.sourceName,
        overallSeverity: analysis.overallSeverity,
        incidentSummary: analysis.incidentSummary,
        originalLines: preprocessing.stats.nonEmptyLines,
        errorsDetected: preprocessing.stats.errorsDetected,
        tokenReductionPct: tokenMetrics.reductionPercentage,
        topRootCause: topCause?.title ?? 'None identified',
        topConfidence: topCause?.confidence ?? 0,
        fullResponse: payload,
      });

      if (incidentHistory.length > MAX_HISTORY_ITEMS) {
        incidentHistory.pop();
      }

      res.json(payload);
    } catch (err: unknown) {
      if (err instanceof GeminiServiceError) {
        res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          preprocessing,
        });
        return;
      }
      const message = err instanceof Error ? err.message : 'Unexpected server error during analysis.';
      res.status(500).json({ error: message, preprocessing });
    }
  });

  // Incident session history
  app.get('/api/history', (_req: Request, res: Response) => {
    res.json({ history: incidentHistory });
  });

  // Edge-case automated verification suite
  app.post('/api/test-suite/edge-cases', async (_req: Request, res: Response) => {
    const edgeCases = await runEdgeCaseTests();
    res.json({
      executedAt: new Date().toISOString(),
      geminiConfigured: isGeminiConfigured(),
      edgeCases,
    });
  });

  // Live planted-dataset evaluation against expected root causes
  app.post('/api/test-suite/datasets', async (req: Request, res: Response) => {
    const includeRawComparison = Boolean(req.body?.includeRawComparison);
    const datasetResults = await runPlantedDatasetEvaluation(includeRawComparison);
    res.json({
      executedAt: new Date().toISOString(),
      geminiConfigured: isGeminiConfigured(),
      datasetResults,
    });
  });

  // Mount Vite middleware in development or serve production build from dist/
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TRACEPOINT server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
