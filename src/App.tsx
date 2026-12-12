import { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, ArrowRight } from 'lucide-react';
import {
  AnalyzerPreferences,
  HealthStatus,
  IncidentAnalysisResponse,
  IncidentHistoryItem,
  PreprocessedLogResult,
  SampleDatasetMeta,
  TokenMetrics,
} from './shared/types';
import {
  analyzeIncidentLogs,
  fetchHealth,
  fetchHistory,
  fetchSampleDetail,
  fetchSamples,
  preprocessLogInput,
} from './services/api';
import { Sidebar, NavSection } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { KpiStrip } from './components/KpiStrip';
import { LogWorkspace } from './components/LogWorkspace';
import { Visualizations } from './components/Visualizations';
import { IncidentTimeline } from './components/IncidentTimeline';
import { RootCausePanel } from './components/RootCausePanel';
import { TestDatasetsView } from './components/TestDatasetsView';
import { HistoryView } from './components/HistoryView';
import { SystemHealthView } from './components/SystemHealthView';
import { SettingsView } from './components/SettingsView';

const DEFAULT_PREFERENCES: AnalyzerPreferences = {
  redactEmails: false,
  redactIpAddresses: false,
  maxSummaryErrorGroups: 20,
  includeInfoMilestones: true,
};

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);

  const [samples, setSamples] = useState<SampleDatasetMeta[]>([]);
  const [selectedSampleId, setSelectedSampleId] = useState('');
  const [logText, setLogText] = useState('');
  const [sourceName, setSourceName] = useState('Pasted Incident Logs');

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isPreprocessing, setIsPreprocessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [previewPreprocessing, setPreviewPreprocessing] = useState<{
    preprocessing: PreprocessedLogResult;
    tokenMetrics: TokenMetrics;
  } | null>(null);

  const [analysisResult, setAnalysisResult] = useState<IncidentAnalysisResponse | null>(null);
  const [history, setHistory] = useState<IncidentHistoryItem[]>([]);

  const [preferences, setPreferences] = useState<AnalyzerPreferences>(() => {
    try {
      const saved = localStorage.getItem('tracepoint_preferences');
      if (saved) return { ...DEFAULT_PREFERENCES, ...JSON.parse(saved) };
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_PREFERENCES;
  });

  const updatePreferences = (next: AnalyzerPreferences) => {
    setPreferences(next);
    try {
      localStorage.setItem('tracepoint_preferences', JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const loadHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const status = await fetchHealth();
      setHealth(status);
    } catch {
      setHealth({
        status: 'degraded',
        backendConnected: false,
        geminiConfigured: false,
        geminiReachable: false,
        model: 'gemini-4-hydrogen',
        timestamp: new Date().toISOString(),
        message: 'Unable to reach backend /api/health endpoint.',
      });
    } finally {
      setHealthLoading(false);
    }
  }, []);

  const loadInitialData = useCallback(async () => {
    try {
      const [sampleList, hist] = await Promise.all([fetchSamples(), fetchHistory()]);
      setSamples(sampleList);
      setHistory(hist);
    } catch {
      // Non-fatal on initial load
    }
  }, []);

  useEffect(() => {
    loadHealth();
    loadInitialData();
  }, [loadHealth, loadInitialData]);

  const handleSelectSample = async (sampleId: string, autoAnalyze = false) => {
    setErrorMessage(null);
    setSelectedSampleId(sampleId);
    try {
      const detail = await fetchSampleDetail(sampleId);
      setLogText(detail.content);
      setSourceName(detail.filename);
      setActiveSection('analyze');

      if (autoAnalyze) {
        await runFullAnalysis(detail.content, detail.filename);
      } else {
        const preview = await preprocessLogInput(detail.content, preferences);
        setPreviewPreprocessing(preview);
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load sample dataset.');
    }
  };

  const handlePreviewPreprocess = async () => {
    if (!logText.trim()) return;
    setErrorMessage(null);
    setIsPreprocessing(true);
    try {
      const preview = await preprocessLogInput(logText, preferences);
      setPreviewPreprocessing(preview);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Preprocessing failed.');
    } finally {
      setIsPreprocessing(false);
    }
  };

  const runFullAnalysis = async (logsToAnalyze: string, name: string) => {
    if (!logsToAnalyze.trim()) {
      setErrorMessage('Please paste logs, upload a file, or select a sample dataset first.');
      return;
    }

    setErrorMessage(null);
    setIsAnalyzing(true);
    try {
      const result = await analyzeIncidentLogs(logsToAnalyze, name, preferences);
      setAnalysisResult(result);
      setPreviewPreprocessing({
        preprocessing: result.preprocessing,
        tokenMetrics: result.tokenMetrics,
      });
      const updatedHistory = await fetchHistory();
      setHistory(updatedHistory);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Incident analysis failed unexpectedly.'
      );
      // Also run deterministic preprocessing preview so engineers still get local telemetry if Gemini fails
      try {
        const fallbackPreview = await preprocessLogInput(logsToAnalyze, preferences);
        setPreviewPreprocessing(fallbackPreview);
      } catch {
        // Ignore
      }
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleClear = () => {
    setLogText('');
    setSelectedSampleId('');
    setSourceName('Pasted Incident Logs');
    setErrorMessage(null);
    setPreviewPreprocessing(null);
    setAnalysisResult(null);
  };

  const activePreprocessing =
    analysisResult?.preprocessing ?? previewPreprocessing?.preprocessing ?? null;
  const activeTokens =
    analysisResult?.tokenMetrics ?? previewPreprocessing?.tokenMetrics ?? null;

  return (
    <div className="min-h-screen flex tracepoint-grid-bg text-slate-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        historyCount={history.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeSection={activeSection}
          health={health}
          healthLoading={healthLoading}
          onRefreshHealth={loadHealth}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto space-y-6">
          {/* Welcome Header on Overview & Analyze Views */}
          {(activeSection === 'overview' || activeSection === 'analyze') && (
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-xl lg:text-2xl font-bold tracking-tight text-slate-100">
                  Incident Intelligence Center
                </h2>
                <p className="text-sm text-slate-400 mt-0.5">
                  Detect patterns. Understand failures. Resolve faster.
                </p>
              </div>

              {activeSection === 'overview' && (
                <button
                  type="button"
                  onClick={() => setActiveSection('analyze')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Open Log Analyzer</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 rounded-md bg-rose-500/10 border border-rose-500/35 text-xs text-rose-200 flex items-start gap-2.5"
            >
              <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-rose-300">Analysis Error</div>
                <div className="mt-0.5">{errorMessage}</div>
              </div>
            </div>
          )}

          {activeSection === 'overview' && (
            <div className="space-y-6">
              <KpiStrip
                analysisResult={analysisResult}
                previewPreprocessing={previewPreprocessing}
              />

              {activePreprocessing && activeTokens ? (
                <Visualizations
                  preprocessing={activePreprocessing}
                  tokenMetrics={activeTokens}
                />
              ) : (
                <section className="bg-[#0E1420] border border-slate-800/80 rounded-lg p-6 space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      Quick-Start Incident Triage
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Load one of the planted production incident datasets or open the log terminal to paste your own logs.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {samples.map((sample) => (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => handleSelectSample(sample.id, true)}
                        className="text-left p-4 rounded-md bg-[#0B101B] hover:bg-slate-800/40 border border-slate-800/80 hover:border-cyan-500/40 transition-colors space-y-1.5"
                      >
                        <div className="text-xs font-mono text-cyan-300">{sample.filename}</div>
                        <div className="text-sm font-semibold text-slate-100">{sample.name}</div>
                        <div className="text-xs text-slate-400 line-clamp-2">
                          {sample.description}
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {analysisResult && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start"
                >
                  <div className="xl:col-span-6">
                    <IncidentTimeline
                      timeline={analysisResult.analysis.timeline}
                      confirmedObservations={analysisResult.analysis.confirmedObservations}
                      affectedServices={analysisResult.analysis.affectedServices}
                      incidentSummary={analysisResult.analysis.incidentSummary}
                    />
                  </div>
                  <div className="xl:col-span-6">
                    <RootCausePanel
                      rootCauses={analysisResult.analysis.rootCauses}
                      debuggingSteps={analysisResult.analysis.debuggingSteps}
                      disclaimer={analysisResult.analysis.disclaimer}
                    />
                  </div>
                </motion.div>
              )}
            </div>
          )}

          {activeSection === 'analyze' && (
            <div className="space-y-6">
              <KpiStrip
                analysisResult={analysisResult}
                previewPreprocessing={previewPreprocessing}
              />

              <LogWorkspace
                logText={logText}
                sourceName={sourceName}
                samples={samples}
                selectedSampleId={selectedSampleId}
                isAnalyzing={isAnalyzing}
                isPreprocessing={isPreprocessing}
                onChangeLogText={(val, src) => {
                  setLogText(val);
                  if (src) setSourceName(src);
                }}
                onSelectSample={(id) => handleSelectSample(id, false)}
                onAnalyze={() => runFullAnalysis(logText, sourceName)}
                onPreviewPreprocess={handlePreviewPreprocess}
                onClear={handleClear}
              />

              {activePreprocessing && activeTokens && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <Visualizations
                    preprocessing={activePreprocessing}
                    tokenMetrics={activeTokens}
                  />
                </motion.div>
              )}

              {analysisResult && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22 }}
                  className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start"
                >
                  <div className="xl:col-span-6">
                    <IncidentTimeline
                      timeline={analysisResult.analysis.timeline}
                      confirmedObservations={analysisResult.analysis.confirmedObservations}
                      affectedServices={analysisResult.analysis.affectedServices}
                      incidentSummary={analysisResult.analysis.incidentSummary}
                    />
                  </div>
                  <div className="xl:col-span-6">
                    <RootCausePanel
                      rootCauses={analysisResult.analysis.rootCauses}
                      debuggingSteps={analysisResult.analysis.debuggingSteps}
                      disclaimer={analysisResult.analysis.disclaimer}
                    />
                  </div>
                </motion.div>
              )}
            </div>
          )}

          {activeSection === 'history' && (
            <HistoryView
              history={history}
              onInspectIncident={(inc) => {
                setAnalysisResult(inc);
                setPreviewPreprocessing({
                  preprocessing: inc.preprocessing,
                  tokenMetrics: inc.tokenMetrics,
                });
                setSourceName(inc.sourceName);
                setActiveSection('analyze');
              }}
              onGoToAnalyze={() => setActiveSection('analyze')}
            />
          )}

          {activeSection === 'datasets' && (
            <TestDatasetsView
              samples={samples}
              onLoadSampleIntoAnalyzer={(id, auto) => handleSelectSample(id, auto)}
            />
          )}

          {activeSection === 'health' && (
            <SystemHealthView
              health={health}
              loading={healthLoading}
              onRefresh={loadHealth}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              preferences={preferences}
              onUpdatePreferences={updatePreferences}
              onResetDefaults={() => updatePreferences(DEFAULT_PREFERENCES)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
