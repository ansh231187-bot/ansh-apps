import React, {useState} from 'react';
import {
  ArrowRight,
  Bot,
  FileText,
  FolderKanban,
  Power,
  Send,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type {DataBankFileMeta, NavSection, TransferHistoryEntry} from '../types';
import {formatBytes} from '../utils/format';
import {
  queryLocalAssistant,
  suggestFolderForFile,
  summarizeTextLocally,
  type LocalAssistantReply,
} from '../utils/localAssistant';

interface AssistantViewProps {
  enabled: boolean;
  onToggleEnabled: (next: boolean) => void;
  files: DataBankFileMeta[];
  history: TransferHistoryEntry[];
  connectedCount: number;
  onNavigate: (section: NavSection) => void;
  onPreviewFile: (file: DataBankFileMeta) => void;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  reply?: LocalAssistantReply;
  text: string;
}

const SUGGESTED_PROMPTS = [
  'Find my videos',
  'Organize my folders',
  'Explain last transfer error',
  'Why is Bluetooth not showing?',
  'How do I connect my Windows PC?',
  'How do I back up DataBank?',
];

export const AssistantView: React.FC<AssistantViewProps> = ({
  enabled,
  onToggleEnabled,
  files,
  history,
  connectedCount,
  onNavigate,
  onPreviewFile,
}) => {
  const [input, setInput] = useState('');
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hello! I am your on-device NOVA Assistant. I search your DataBank, suggest folders, explain transfer errors, and summarize pasted text 100% locally—your files never leave this device.',
    },
  ]);

  const [docText, setDocText] = useState('');
  const [summaryResult, setSummaryResult] = useState<{
    summary: string;
    wordCount: number;
    sentenceCount: number;
  } | null>(null);

  const runQuery = (raw: string) => {
    const prompt = raw.trim();
    if (!prompt || !enabled) return;
    const reply = queryLocalAssistant(prompt, files, history, connectedCount);
    setTurns((prev) => [
      ...prev,
      {id: `u-${Date.now()}`, role: 'user', text: prompt},
      {id: `a-${Date.now() + 1}`, role: 'assistant', text: reply.text, reply},
    ]);
    setInput('');
  };

  const handleSummarize = () => {
    const result = summarizeTextLocally(docText, 3);
    setSummaryResult(result);
  };

  const folderSuggestions = files.slice(0, 6).map((f) => ({
    file: f,
    suggested: suggestFolderForFile(f),
  }));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            NOVA Assistant
          </h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            On-device offline search, document summarization, folder suggestions, and error troubleshooting.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onToggleEnabled(!enabled)}
          className={`inline-flex min-h-[40px] items-center gap-2 self-start rounded-xl border px-3.5 text-xs font-semibold transition ${
            enabled
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : 'border-slate-300 bg-slate-100 text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300'
          }`}
        >
          <Power className="h-3.5 w-3.5" />
          {enabled ? 'Assistant Active (On-Device)' : 'Assistant Disabled'}
        </button>
      </div>

      {/* Honest privacy / model notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-4 text-xs text-cyan-900 dark:text-cyan-200">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-cyan-500" />
        <div>
          <p className="font-semibold">100% Local Processing — Zero Cloud Uploads</p>
          <p className="mt-0.5 text-cyan-800/90 dark:text-cyan-200/80">
            Personal files are never sent to external AI services. Open-ended generative LLM chat requires either an optional downloadable on-device model pack (native Android build) or an explicitly approved external service.
          </p>
        </div>
      </div>

      {!enabled ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-white/15 dark:bg-white/[0.02]">
          <Bot className="mx-auto h-10 w-10 text-slate-400" />
          <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
            AI Assistant is turned off
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Re-enable it any time using the toggle above.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Local assistant chat */}
          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#151923] lg:col-span-7">
            <div className="flex flex-wrap gap-1.5 pb-3 border-b border-slate-200 dark:border-white/10">
              {SUGGESTED_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => runQuery(p)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-cyan-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
                >
                  {p}
                </button>
              ))}
            </div>

            <div className="my-4 max-h-[340px] flex-1 space-y-3 overflow-y-auto pr-1">
              {turns.map((t) => (
                <div
                  key={t.id}
                  className={`rounded-2xl p-3.5 text-sm ${
                    t.role === 'user'
                      ? 'ml-auto max-w-[85%] bg-cyan-600 text-white'
                      : 'mr-auto max-w-[92%] border border-slate-200 bg-slate-50 text-slate-800 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200'
                  }`}
                >
                  <p className="leading-relaxed">{t.text}</p>
                  {t.reply?.requiresExternalModel && (
                    <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                      Requires optional downloadable AI model or approved external service.
                    </p>
                  )}
                  {t.reply?.matchedFiles && t.reply.matchedFiles.length > 0 && (
                    <div className="mt-2.5 space-y-1.5">
                      {t.reply.matchedFiles.map((mf) => (
                        <button
                          key={mf.id}
                          type="button"
                          onClick={() => onPreviewFile(mf)}
                          className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs hover:border-cyan-400 dark:border-white/10 dark:bg-[#050609]"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <FileText className="h-3.5 w-3.5 shrink-0 text-cyan-500" />
                            <span className="truncate font-medium">{mf.name}</span>
                          </span>
                          <span className="font-mono text-[10px] text-slate-500 shrink-0 ml-2">
                            {formatBytes(mf.size)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {t.reply?.suggestedNav && (
                    <button
                      type="button"
                      onClick={() => onNavigate(t.reply!.suggestedNav!.section)}
                      className="mt-2.5 inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-700 hover:bg-cyan-500/25 dark:text-[#FF174F]"
                    >
                      {t.reply.suggestedNav.label}
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runQuery(input);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask locally: find PDFs, explain errors, organize folders..."
                className="min-h-[42px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
              />
              <button
                type="submit"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-cyan-500 px-4 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                <Send className="h-3.5 w-3.5" />
                Ask
              </button>
            </form>
          </div>

          {/* Local Summarizer + Folder Suggester */}
          <div className="space-y-5 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#151923]">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-cyan-500" />
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Offline Document Summarizer
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Extracts the highest-signal sentences locally using word-frequency scoring. Works completely offline.
              </p>
              <textarea
                rows={4}
                value={docText}
                onChange={(e) => setDocText(e.target.value)}
                placeholder="Paste notes or document text to summarize locally..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
              />
              <button
                type="button"
                disabled={!docText.trim()}
                onClick={handleSummarize}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
              >
                <Wrench className="h-3.5 w-3.5" />
                Summarize Locally
              </button>
              {summaryResult && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-white/10 dark:bg-white/[0.03]">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-cyan-600 dark:text-[#32D9FF]">
                    Local Summary ({summaryResult.wordCount} words · {summaryResult.sentenceCount} sentences)
                  </p>
                  <p className="mt-1.5 leading-relaxed text-slate-800 dark:text-slate-200">
                    {summaryResult.summary}
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#151923]">
              <div className="flex items-center gap-2">
                <FolderKanban className="h-4 w-4 text-emerald-500" />
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Smart Folder Suggestions
                </h3>
              </div>
              {folderSuggestions.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add files to DataBank to see suggested categories.
                </p>
              ) : (
                <div className="space-y-2">
                  {folderSuggestions.map(({file, suggested}) => (
                    <div
                      key={file.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-white/[0.03]"
                    >
                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                        {file.name}
                      </span>
                      <span className="shrink-0 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        → {suggested}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
