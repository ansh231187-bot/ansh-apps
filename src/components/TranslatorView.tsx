import React, {useState} from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bookmark,
  ClipboardCopy,
  Download,
  Languages,
  Trash2,
} from 'lucide-react';
import type {TranslationEntry} from '../types';
import {BUILT_IN_PHRASE_COUNT, translateOfflineDictionary} from '../utils/offlineTranslator';

interface TranslatorViewProps {
  saved: TranslationEntry[];
  onSaveTranslation: (entry: TranslationEntry) => void;
  onDeleteTranslation: (id: string) => void;
  onToast: (msg: string) => void;
}

const LANGUAGE_PACKS = [
  {
    code: 'en-hi-dict',
    name: 'English ↔ Hindi Core Dictionary',
    size: 'Built-in (< 10 KB)',
    installed: true,
    note: `${BUILT_IN_PHRASE_COUNT} verified emergency, sharing, and daily phrases.`,
  },
  {
    code: 'en-hi-nmt',
    name: 'English ↔ Hindi Neural Model (Full Sentences)',
    size: '~38 MB (External Download)',
    installed: false,
    note: 'Requires downloading ML Kit / Opus-MT model in the native Android build.',
  },
  {
    code: 'en-mr-nmt',
    name: 'Marathi / Regional Packs',
    size: '~35 MB each',
    installed: false,
    note: 'Planned extensible slot — not yet bundled in web build.',
  },
];

export const TranslatorView: React.FC<TranslatorViewProps> = ({
  saved,
  onSaveTranslation,
  onDeleteTranslation,
  onToast,
}) => {
  const [sourceLang, setSourceLang] = useState<'en' | 'hi'>('en');
  const [targetLang, setTargetLang] = useState<'en' | 'hi'>('hi');
  const [sourceText, setSourceText] = useState('');
  const [result, setResult] = useState<ReturnType<typeof translateOfflineDictionary> | null>(null);

  const handleSwap = () => {
    setSourceLang(targetLang);
    setTargetLang(sourceLang);
    setResult(null);
  };

  const handleTranslate = () => {
    if (!sourceText.trim()) return;
    const out = translateOfflineDictionary(sourceText, sourceLang, targetLang);
    setResult(out);
  };

  const handleSave = () => {
    if (!result || !sourceText.trim()) return;
    onSaveTranslation({
      id: `tr-${Date.now()}`,
      sourceLang,
      targetLang,
      sourceText: sourceText.trim(),
      translatedText: result.translated,
      mode: result.mode,
      createdAt: Date.now(),
    });
    onToast('Translation saved offline.');
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast('Copied translation.');
    } catch {
      onToast('Clipboard access was blocked by the browser.');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Universal Translator
        </h2>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
          Honest offline English ↔ Hindi translation using the built-in phrase dictionary. Missing neural models are clearly marked.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#151923] lg:col-span-7">
          <div className="flex items-center gap-2">
            <select
              value={sourceLang}
              onChange={(e) => setSourceLang(e.target.value as 'en' | 'hi')}
              className="min-h-[40px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
            >
              <option value="en">English</option>
              <option value="hi">Hindi (हिन्दी)</option>
            </select>
            <button
              type="button"
              onClick={handleSwap}
              aria-label="Swap languages"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-cyan-600 hover:border-cyan-400 dark:border-white/10 dark:bg-[#050609] dark:text-[#32D9FF]"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>
            <select
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value as 'en' | 'hi')}
              className="min-h-[40px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
            >
              <option value="hi">Hindi (हिन्दी)</option>
              <option value="en">English</option>
            </select>
          </div>

          <textarea
            rows={4}
            value={sourceText}
            onChange={(e) => setSourceText(e.target.value)}
            placeholder={
              sourceLang === 'en'
                ? 'Try: "i need help", "send file", "battery low", "offline mode"...'
                : 'उदाहरण: "नमस्ते", "मदद", "फ़ाइल भेजें"...'
            }
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!sourceText.trim()}
              onClick={handleTranslate}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-cyan-500 px-4 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              <Languages className="h-4 w-4" />
              Translate Offline
            </button>
            {result && (
              <>
                <button
                  type="button"
                  onClick={handleSave}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]"
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy(result.translated)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]"
                >
                  <ClipboardCopy className="h-3.5 w-3.5" />
                  Copy
                </button>
              </>
            )}
          </div>

          {result && (
            <div className="space-y-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold text-cyan-800 dark:text-[#FF174F]">
                <span>Offline Dictionary Result</span>
                <span>Coverage: {result.coveragePct}%</span>
              </div>
              <p className="text-base font-medium text-slate-900 dark:text-white">
                {result.translated}
              </p>
              {result.mode === 'partial-dictionary' && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Full neural translation model is not installed in this browser build. Unmatched words ({result.unmatchedWords.join(', ')}) were kept unchanged rather than guessed.
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Language packs */}
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#151923] lg:col-span-5">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Language Packs
          </h3>
          {LANGUAGE_PACKS.map((pack) => (
            <div
              key={pack.code}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-white/10 dark:bg-white/[0.03]"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">{pack.name}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{pack.size}</p>
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                    pack.installed
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {pack.installed ? 'Installed' : 'Not Installed'}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300">{pack.note}</p>
              {!pack.installed && (
                <button
                  type="button"
                  onClick={() =>
                    onToast('Downloadable neural packs require the native Android ML Kit / Opus-MT build.')
                  }
                  className="mt-2 inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:border-white/15 dark:text-slate-300"
                >
                  <Download className="h-3 w-3" />
                  Requires Android APK
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Saved translations */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#151923]">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Saved Translations ({saved.length})
        </h3>
        {saved.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Save any translation above for quick offline reference.
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {saved.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-white/10 dark:bg-white/[0.03]"
              >
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase text-cyan-600 dark:text-[#32D9FF]">
                    {item.sourceLang} → {item.targetLang} · {item.mode}
                  </p>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">{item.sourceText}</p>
                  <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                    {item.translatedText}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteTranslation(item.id)}
                  aria-label="Delete saved translation"
                  className="rounded p-1 text-slate-400 hover:text-red-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
