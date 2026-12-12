import { ChangeEvent, useRef } from 'react';
import {
  FileText,
  Loader2,
  Play,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { SampleDatasetMeta } from '../shared/types';

interface LogWorkspaceProps {
  logText: string;
  sourceName: string;
  samples: SampleDatasetMeta[];
  selectedSampleId: string;
  isAnalyzing: boolean;
  isPreprocessing: boolean;
  onChangeLogText: (value: string, source?: string) => void;
  onSelectSample: (sampleId: string) => void;
  onAnalyze: () => void;
  onPreviewPreprocess: () => void;
  onClear: () => void;
}

export function LogWorkspace({
  logText,
  sourceName,
  samples,
  selectedSampleId,
  isAnalyzing,
  isPreprocessing,
  onChangeLogText,
  onSelectSample,
  onAnalyze,
  onPreviewPreprocess,
  onClear,
}: LogWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const lineCount = logText.length === 0 ? 0 : logText.split(/\r?\n/).length;
  const charCount = logText.length;

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onChangeLogText(text, file.name);
    e.target.value = '';
  };

  return (
    <section className="bg-[#0E1420] border border-slate-800/80 rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3 bg-[#0B101B]">
        <div className="flex items-center gap-3 min-w-0">
          <FileText className="h-4 w-4 text-cyan-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-100 truncate">
              Log Ingestion Terminal
            </div>
            <div className="text-xs text-slate-500 truncate">
              Source: {sourceName || 'Manual Input'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Load sample dataset"
            value={selectedSampleId}
            onChange={(e) => {
              if (e.target.value) onSelectSample(e.target.value);
            }}
            className="bg-[#121927] border border-slate-700/80 text-slate-200 text-xs rounded-md px-3 py-2 focus:outline-none focus:border-cyan-500/60"
          >
            <option value="">Load sample dataset...</option>
            {samples.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.lineCount} lines)
              </option>
            ))}
          </select>

          <input
            ref={fileInputRef}
            type="file"
            accept=".log,.txt,text/plain"
            onChange={handleFileUpload}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-[#121927] hover:bg-slate-800 border border-slate-700/80 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5 text-cyan-400" />
            <span>Upload .log / .txt</span>
          </button>

          {logText.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-400 hover:text-rose-300 bg-[#121927] border border-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
              title="Clear log buffer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      <div className="p-4">
        <div className="relative rounded-md border border-slate-800 bg-[#070A10] focus-within:border-cyan-500/60 transition-colors">
          <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-800/80 bg-[#0A0E17] text-[11px] font-mono text-slate-500">
            <span>raw-incident-stream.log</span>
            <span className="tabular-nums">
              {lineCount.toLocaleString()} lines · {charCount.toLocaleString()} chars
            </span>
          </div>
          <textarea
            value={logText}
            onChange={(e) => onChangeLogText(e.target.value, sourceName || 'Pasted Incident Logs')}
            placeholder="Paste raw application, Nginx, Python, or database logs here — or load a sample dataset / upload a .log file above..."
            rows={11}
            spellCheck={false}
            aria-label="Raw application and server logs input"
            className="w-full bg-transparent text-slate-200 placeholder-slate-600 font-mono text-xs leading-relaxed p-3.5 focus:outline-none resize-y min-h-[220px]"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-400">
            Secrets, passwords, API keys, and tokens are redacted on the backend before AI analysis.
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onPreviewPreprocess}
              disabled={isPreprocessing || isAnalyzing || logText.trim().length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-200 bg-[#121927] hover:bg-slate-800 border border-slate-700/80 rounded-md transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              {isPreprocessing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-400" />
              ) : (
                <SlidersHorizontal className="h-3.5 w-3.5 text-violet-400" />
              )}
              <span>Preview Preprocessing</span>
            </button>

            <button
              type="button"
              onClick={onAnalyze}
              disabled={isAnalyzing || logText.trim().length === 0}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-md transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Analyzing Incident...</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Analyze Incident</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
