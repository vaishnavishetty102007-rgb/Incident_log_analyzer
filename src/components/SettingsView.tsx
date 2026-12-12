import { AnalyzerPreferences } from '../shared/types';

interface SettingsViewProps {
  preferences: AnalyzerPreferences;
  onUpdatePreferences: (next: AnalyzerPreferences) => void;
  onResetDefaults: () => void;
}

export function SettingsView({
  preferences,
  onUpdatePreferences,
  onResetDefaults,
}: SettingsViewProps) {
  return (
    <div className="space-y-4 max-w-3xl">
      <section className="bg-[#0E1420] border border-slate-800/80 rounded-lg p-5 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Preprocessing & Privacy Preferences
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Controls applied by the backend preprocessor before token counting and Gemini analysis.
            </p>
          </div>
          <button
            type="button"
            onClick={onResetDefaults}
            className="px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-[#121927] border border-slate-700/80 rounded-md"
          >
            Reset Defaults
          </button>
        </div>

        <div className="space-y-3 divide-y divide-slate-800/70">
          <label className="flex items-start justify-between gap-4 pt-3 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-slate-200">Redact Email Addresses</div>
              <div className="text-xs text-slate-400">
                Replace user emails in log payloads with [REDACTED_EMAIL] in addition to API keys, JWTs, and passwords.
              </div>
            </div>
            <input
              type="checkbox"
              checked={preferences.redactEmails}
              onChange={(e) =>
                onUpdatePreferences({ ...preferences, redactEmails: e.target.checked })
              }
              className="mt-1 h-4 w-4 rounded border-slate-700 bg-[#0B101B] text-cyan-400"
            />
          </label>

          <label className="flex items-start justify-between gap-4 pt-3 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-slate-200">Redact IPv4 Addresses</div>
              <div className="text-xs text-slate-400">
                Replace raw IPv4 host addresses with [REDACTED_IP] before sending summary context to Gemini.
              </div>
            </div>
            <input
              type="checkbox"
              checked={preferences.redactIpAddresses}
              onChange={(e) =>
                onUpdatePreferences({ ...preferences, redactIpAddresses: e.target.checked })
              }
              className="mt-1 h-4 w-4 rounded border-slate-700 bg-[#0B101B] text-cyan-400"
            />
          </label>

          <label className="flex items-start justify-between gap-4 pt-3 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-slate-200">
                Include INFO Milestones in Chronological Context
              </div>
              <div className="text-xs text-slate-400">
                Retain startup and healthcheck INFO events alongside ERROR/CRITICAL lines for sequence clarity.
              </div>
            </div>
            <input
              type="checkbox"
              checked={preferences.includeInfoMilestones}
              onChange={(e) =>
                onUpdatePreferences({ ...preferences, includeInfoMilestones: e.target.checked })
              }
              className="mt-1 h-4 w-4 rounded border-slate-700 bg-[#0B101B] text-cyan-400"
            />
          </label>

          <div className="pt-3 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-slate-200">
                Max Error Clusters in Condensed Summary
              </div>
              <div className="text-xs text-slate-400">
                Upper bound on top recurring error templates sent per Gemini call.
              </div>
            </div>
            <select
              value={preferences.maxSummaryErrorGroups}
              onChange={(e) =>
                onUpdatePreferences({
                  ...preferences,
                  maxSummaryErrorGroups: Number(e.target.value),
                })
              }
              className="bg-[#121927] border border-slate-700/80 text-slate-200 text-xs font-mono rounded-md px-3 py-1.5"
            >
              <option value={10}>10 clusters</option>
              <option value={20}>20 clusters</option>
              <option value={35}>35 clusters</option>
            </select>
          </div>
        </div>
      </section>
    </div>
  );
}
