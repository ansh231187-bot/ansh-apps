import {useEffect, useMemo, useRef, useState} from 'react';
import {
  CheckCircle2,
  Mic,
  MicOff,
  Play,
  Send,
  ShieldAlert,
  Sliders,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import type {NavSection, ThemePreset} from '../types';
import type {NovaGameId} from '../services/authService';
import type {CampusActionCommand} from '../campus/campusTypes';
import {NovaOrb, type NovaVisualState} from './NovaOrb';
import {
  planNovaCommand,
  type NovaCommandPlan,
  type NovaExecutionContext,
  type NovaRouteCategory,
} from '../utils/novaCommands';
import {
  buildOnlineHistoryPayload,
  clearNovaMemory,
  loadNovaMemory,
  saveNovaMemory,
  type StoredNovaMessage,
} from '../utils/novaMemory';
import {
  getGreetingText,
  getSortedPreferredVoices,
  loadNovaVoicePrefs,
  saveNovaVoicePrefs,
  speakNovaText,
  stopNovaSpeech,
  type NovaVoicePrefs,
} from '../utils/novaVoice';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: {error: string}) => void) | null;
  onend: (() => void) | null;
}

interface NovaViewProps {
  ctx: NovaExecutionContext;
  autoGreet: boolean;
  onToggleAutoGreet: (val: boolean) => void;
  onNavigate: (section: NavSection) => void;
  onOpenGame: (gameId: NovaGameId) => void;
  onCreateFolder: (name: string) => void;
  onSendGameInvite: (gameId: NovaGameId, peerId: string, peerName: string) => void;
  onChangeThemePreset: (preset: ThemePreset) => void;
  onCampusCommand?: (action: CampusActionCommand) => void;
}

const QUICK_PROMPTS = [
  'What is my name?',
  'What is my username?',
  'What is 2 + 2?',
  'What is 25% of 200?',
  "What is today's date?",
  'What is my battery percentage?',
  'Who developed OBSIDIAN X?',
  'Open Arcade Racing',
];

const ROUTE_LABELS: Record<NovaRouteCategory | string, string> = {
  profile: 'Local Profile',
  math: 'Local Calculator',
  device: 'Device Info',
  command: 'App Command',
  app_help: 'Local Help',
  online_ai: 'Online AI',
};

function makeWelcome(userName: string, autoGreet: boolean, lang: 'en-IN' | 'hi-IN'): StoredNovaMessage {
  return {
    id: 'welcome',
    role: 'nova',
    text: autoGreet
      ? getGreetingText(userName, lang)
      : 'NOVA ready. Profile, math, device info, and app commands run locally with zero delay; complex questions stream online.',
    mode: typeof navigator !== 'undefined' && navigator.onLine ? 'online' : 'offline',
    status: 'ok',
    route: 'app_help',
    createdAt: Date.now(),
  };
}

export function NovaView({
  ctx,
  autoGreet,
  onToggleAutoGreet,
  onNavigate,
  onOpenGame,
  onCreateFolder,
  onSendGameInvite,
  onChangeThemePreset,
  onCampusCommand,
}: NovaViewProps) {
  const userKey = ctx.userId || ctx.username || 'guest';
  const [mode, setMode] = useState<'offline' | 'online'>(
    typeof navigator !== 'undefined' && navigator.onLine ? 'online' : 'offline',
  );
  const [visualState, setVisualState] = useState<NovaVisualState>('idle');
  const [input, setInput] = useState('');
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const [voicePrefs, setVoicePrefs] = useState<NovaVoicePrefs>(() => ({
    ...loadNovaVoicePrefs(),
    autoGreet,
  }));
  const [installedVoices, setInstalledVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [pendingPlan, setPendingPlan] = useState<NovaCommandPlan | null>(null);
  const [entries, setEntries] = useState<StoredNovaMessage[]>(() => {
    const saved = loadNovaMemory(userKey);
    if (saved.length > 0) return saved;
    return [makeWelcome(ctx.userName, autoGreet, loadNovaVoicePrefs().lang)];
  });
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const lastUserKeyRef = useRef<string>(userKey);

  // Isolate conversation memory whenever the signed-in user changes
  useEffect(() => {
    if (lastUserKeyRef.current !== userKey) {
      lastUserKeyRef.current = userKey;
      const saved = loadNovaMemory(userKey);
      setEntries(saved.length > 0 ? saved : [makeWelcome(ctx.userName, autoGreet, voicePrefs.lang)]);
      setPendingPlan(null);
    }
  }, [userKey, ctx.userName, autoGreet, voicePrefs.lang]);

  // Persist current user's conversation history
  useEffect(() => {
    saveNovaMemory(userKey, entries);
  }, [userKey, entries]);

  useEffect(() => {
    const refresh = () => setInstalledVoices(getSortedPreferredVoices(voicePrefs.lang));
    refresh();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = refresh;
    }
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.onvoiceschanged = null;
      }
    };
  }, [voicePrefs.lang]);

  useEffect(() => {
    endRef.current?.scrollIntoView({behavior: 'smooth'});
  }, [entries, pendingPlan]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      stopNovaSpeech();
    };
  }, []);

  const enrichedCtx = useMemo<NovaExecutionContext>(
    () => ({
      ...ctx,
      preferredLang: voicePrefs.lang,
      autoGreet: voicePrefs.autoGreet,
    }),
    [ctx, voicePrefs.lang, voicePrefs.autoGreet],
  );

  const updateVoicePrefs = (patch: Partial<NovaVoicePrefs>) => {
    setVoicePrefs((prev) => {
      const next = {...prev, ...patch};
      saveNovaVoicePrefs(next);
      if (patch.autoGreet !== undefined) onToggleAutoGreet(patch.autoGreet);
      return next;
    });
  };

  const indianVoices = useMemo(
    () =>
      installedVoices.filter((v) => {
        const l = v.lang.toLowerCase();
        return l.includes('-in') || l.includes('_in') || l.startsWith('hi') || l.startsWith('en');
      }),
    [installedVoices],
  );

  const speak = (text: string, force = false) => {
    speakNovaText(
      text,
      voicePrefs,
      {
        onStart: () => setVisualState('speaking'),
        onEnd: () => setVisualState('idle'),
        onError: () => setVisualState('idle'),
      },
      force,
    );
  };

  const appendEntry = (entry: Omit<StoredNovaMessage, 'id' | 'createdAt'>): string => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setEntries((prev) => [...prev.slice(-39), {...entry, id, createdAt: Date.now()}]);
    return id;
  };

  const patchEntry = (id: string, patch: Partial<StoredNovaMessage>) => {
    setEntries((prev) => prev.map((e) => (e.id === id ? {...e, ...patch} : e)));
  };

  const handleClearChat = () => {
    stopNovaSpeech();
    clearNovaMemory(userKey);
    setPendingPlan(null);
    setEntries([makeWelcome(ctx.userName, voicePrefs.autoGreet, voicePrefs.lang)]);
  };

  const applyPlan = (plan: NovaCommandPlan, startMs: number) => {
    setVisualState('executing');
    if (plan.intent === 'navigate' && plan.payload?.section) {
      onNavigate(plan.payload.section);
    } else if (plan.intent === 'open_game' && plan.payload?.gameId) {
      onOpenGame(plan.payload.gameId);
    } else if (plan.intent === 'create_folder' && plan.payload?.folderName) {
      onCreateFolder(plan.payload.folderName);
    } else if (
      plan.intent === 'invite_game' &&
      plan.payload?.gameId &&
      plan.payload?.peerId &&
      plan.payload?.peerName
    ) {
      onSendGameInvite(plan.payload.gameId, plan.payload.peerId, plan.payload.peerName);
    } else if (plan.intent === 'switch_theme' && plan.payload?.themePreset) {
      onChangeThemePreset(plan.payload.themePreset);
    } else if (plan.intent === 'campus_guide' && plan.payload?.campusAction) {
      if (onCampusCommand) {
        onCampusCommand(plan.payload.campusAction);
      } else {
        onNavigate('campus3d');
      }
    }
    appendEntry({
      role: 'nova',
      text: plan.reply,
      mode: 'offline',
      status: 'ok',
      route: plan.route,
      latencyMs: Math.max(0, Math.round(performance.now() - startMs)),
    });
    speak(plan.reply);
    window.setTimeout(() => setVisualState((s) => (s === 'executing' ? 'idle' : s)), 350);
  };

  const handleSubmit = async (rawText?: string) => {
    const text = (rawText ?? input).trim();
    if (!text) return;
    const t0 = performance.now();
    const historySnapshot = buildOnlineHistoryPayload(entries, 8);

    setInput('');
    setVoiceNote(null);
    setPendingPlan(null);
    appendEntry({role: 'user', text, mode});

    // Priority router: 1.Profile -> 2.Math -> 3.Device -> 4.Help -> 5.Commands -> 6.Online AI
    const plan = planNovaCommand(text, enrichedCtx);
    if (plan.intent !== 'unknown') {
      if (plan.needsConfirmation) {
        setPendingPlan(plan);
        setVisualState('idle');
        appendEntry({
          role: 'nova',
          text: plan.reply,
          mode: 'offline',
          status: 'pending',
          route: plan.route,
          latencyMs: Math.max(0, Math.round(performance.now() - t0)),
        });
        speak(plan.reply);
        return;
      }
      applyPlan(plan, t0);
      return;
    }

    if (mode === 'offline') {
      appendEntry({
        role: 'nova',
        text: plan.reply,
        mode: 'offline',
        status: 'ok',
        route: 'app_help',
        latencyMs: Math.max(0, Math.round(performance.now() - t0)),
      });
      speak(plan.reply);
      return;
    }

    if (!navigator.onLine) {
      appendEntry({
        role: 'nova',
        text: 'No internet connection detected. Switched to Offline Mode — profile, math, date, battery, and local app commands continue working.',
        mode: 'offline',
        status: 'error',
        route: 'device',
      });
      setMode('offline');
      return;
    }

    const streamId = appendEntry({
      role: 'nova',
      text: '',
      mode: 'online',
      status: 'streaming',
      route: 'online_ai',
    });
    setVisualState('thinking');

    const safeProfile = {
      displayName: enrichedCtx.userName && enrichedCtx.userName !== 'OBSIDIAN X User' ? enrichedCtx.userName : '',
      username: enrichedCtx.username || '',
      netbankId: enrichedCtx.netbankId || '',
      preferredLang: voicePrefs.lang,
    };

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 14000);

    try {
      const res = await fetch('/api/nova/stream', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        signal: controller.signal,
        body: JSON.stringify({
          prompt: text,
          lang: voicePrefs.lang === 'hi-IN' ? 'hi' : 'en',
          history: historySnapshot,
          userProfile: safeProfile,
          contextSummary: `${ctx.files.length} files, ${ctx.peers.length} peers.`,
        }),
      });

      if (!res.ok || !res.body) {
        const fallbackRes = await fetch('/api/nova/chat', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            prompt: text,
            lang: voicePrefs.lang === 'hi-IN' ? 'hi' : 'en',
            history: historySnapshot,
            userProfile: safeProfile,
          }),
        });
        const data = (await fallbackRes.json()) as {reply?: string; text?: string; error?: string};
        const reply = data.reply || data.text;
        if (!fallbackRes.ok || !reply) throw new Error(data.error || 'Online AI unavailable');
        patchEntry(streamId, {
          text: reply,
          status: 'ok',
          route: 'online_ai',
          latencyMs: Math.round(performance.now() - t0),
        });
        setVisualState('idle');
        speak(reply);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let assembled = '';

      while (true) {
        const {value, done} = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, {stream: true});
        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() || '';
        for (const chunk of chunks) {
          const line = chunk.trim();
          if (!line.startsWith('data:')) continue;
          const payload = JSON.parse(line.slice(5).trim()) as {
            delta?: string;
            done?: boolean;
            error?: string;
          };
          if (payload.error) throw new Error(payload.error);
          if (payload.delta) {
            assembled += payload.delta;
            patchEntry(streamId, {text: assembled, status: 'streaming'});
          }
        }
      }

      const finalText = assembled.trim() || 'I processed your request, but no text was returned.';
      patchEntry(streamId, {
        text: finalText,
        status: 'ok',
        route: 'online_ai',
        latencyMs: Math.round(performance.now() - t0),
      });
      setVisualState('idle');
      speak(finalText);
    } catch (err) {
      patchEntry(streamId, {
        text: `Online AI unavailable: ${err instanceof Error ? err.message : 'Service error'}. Profile, math, device info, and app commands still work instantly offline.`,
        status: 'error',
        route: 'online_ai',
      });
      setVisualState('idle');
    } finally {
      window.clearTimeout(timeout);
    }
  };

  const toggleMic = () => {
    if (visualState === 'listening') {
      recognitionRef.current?.stop();
      setVisualState('idle');
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNote('Speech recognition is not supported by this browser. Use text input below.');
      return;
    }
    setVoiceNote(`Listening (${voicePrefs.lang === 'hi-IN' ? 'Hindi India' : 'English India'})...`);
    const rec = new SpeechRec();
    rec.lang = voicePrefs.lang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
      setVisualState('idle');
      setVoiceNote(null);
      if (transcript) void handleSubmit(transcript);
    };
    rec.onerror = (ev) => {
      setVisualState('idle');
      setVoiceNote(`Voice input stopped (${ev.error}).`);
    };
    rec.onend = () => {
      setVisualState((s) => (s === 'listening' ? 'idle' : s));
    };
    recognitionRef.current = rec;
    setVisualState('listening');
    try {
      rec.start();
    } catch {
      setVisualState('idle');
      setVoiceNote('Could not start microphone permission.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#FF174F]/30 bg-[#151923] p-5">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#FF174F]" />
            <h1 className="text-xl font-semibold text-white">NOVA Intelligence</h1>
            <span className="text-xs text-[#969EAF]">
              · {mode === 'online' ? 'Hybrid Local + Online AI' : 'Instant Local Engine'}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#969EAF]">
            Profile, math, date, battery, and app commands execute locally with zero API delay. Complex questions stream online with conversation memory.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMode((m) => (m === 'online' ? 'offline' : 'online'))}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#1D2330] px-3 py-2 text-xs font-medium text-[#D3D8E1] hover:border-[#FF174F]/50 whitespace-nowrap"
          >
            {mode === 'online' ? <Wifi className="h-4 w-4 text-[#32D9FF]" /> : <WifiOff className="h-4 w-4 text-[#FF174F]" />}
            {mode === 'online' ? 'Online AI' : 'Offline Only'}
          </button>
          <button
            type="button"
            onClick={() => updateVoicePrefs({enabled: !voicePrefs.enabled})}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#1D2330] px-3 py-2 text-xs font-medium text-[#D3D8E1] hover:border-[#FF174F]/50 whitespace-nowrap"
          >
            {voicePrefs.enabled ? <Volume2 className="h-4 w-4 text-[#32D9FF]" /> : <VolumeX className="h-4 w-4 text-[#969EAF]" />}
            {voicePrefs.enabled ? 'Voice On' : 'Voice Off'}
          </button>
          <button
            type="button"
            onClick={() => setShowVoiceSettings((v) => !v)}
            className={`flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold whitespace-nowrap transition ${
              showVoiceSettings
                ? 'border-[#FF174F] bg-[#FF174F]/15 text-[#FF174F]'
                : 'border-white/10 bg-[#1D2330] text-[#D3D8E1] hover:border-[#FF174F]/50'
            }`}
          >
            <Sliders className="h-4 w-4" />
            Voice Settings
          </button>
          <button
            type="button"
            onClick={handleClearChat}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#1D2330] px-3 py-2 text-xs font-medium text-[#969EAF] hover:border-[#FF174F]/50 hover:text-white whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      {/* Dedicated NOVA Voice Settings Panel */}
      {showVoiceSettings && (
        <div className="rounded-2xl border border-[#FF174F]/30 bg-[#151923] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">NOVA Voice Settings</h2>
              <p className="text-xs text-[#969EAF]">
                Prefers natural Indian female voices installed by your browser or Android TTS engine.
              </p>
            </div>
            <button
              type="button"
              onClick={() => speak(getGreetingText(ctx.userName, voicePrefs.lang), true)}
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#FF174F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#C60035]"
            >
              <Play className="h-3.5 w-3.5" />
              Preview Voice
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-[#D3D8E1]">Language &amp; Accent</label>
              <div className="flex gap-2">
                {([
                  ['en-IN', 'English (India)'],
                  ['hi-IN', 'Hindi (India)'],
                ] as const).map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => updateVoicePrefs({lang: code, voiceURI: ''})}
                    className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      voicePrefs.lang === code
                        ? 'border-[#FF174F] bg-[#FF174F]/15 text-white'
                        : 'border-white/10 bg-[#1D2330] text-[#969EAF] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="nova-voice-select" className="block text-xs font-medium text-[#D3D8E1]">
                Installed Voice ({indianVoices.length} available on this device)
              </label>
              <select
                id="nova-voice-select"
                value={voicePrefs.voiceURI}
                onChange={(e) => updateVoicePrefs({voiceURI: e.target.value})}
                className="h-10 w-full rounded-xl border border-white/10 bg-[#090A0E] px-3 text-xs text-white focus:border-[#FF174F] focus:outline-none"
              >
                <option value="">Auto (best Indian female match)</option>
                {indianVoices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="flex justify-between text-xs text-[#D3D8E1]">
                <span>Speaking Speed</span>
                <span className="font-mono text-[#32D9FF] tabular-nums">{voicePrefs.rate.toFixed(2)}x</span>
              </label>
              <input
                type="range"
                min={0.7}
                max={1.35}
                step={0.05}
                value={voicePrefs.rate}
                onChange={(e) => updateVoicePrefs({rate: Number(e.target.value)})}
                className="w-full accent-[#FF174F]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="flex justify-between text-xs text-[#D3D8E1]">
                <span>Volume</span>
                <span className="font-mono text-[#32D9FF] tabular-nums">{Math.round(voicePrefs.volume * 100)}%</span>
              </label>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={voicePrefs.volume}
                onChange={(e) => updateVoicePrefs({volume: Number(e.target.value)})}
                className="w-full accent-[#FF174F]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-1 text-xs text-[#D3D8E1]">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={voicePrefs.autoGreet}
                onChange={(e) => updateVoicePrefs({autoGreet: e.target.checked})}
                className="accent-[#FF174F]"
              />
              Automatic greeting on launch
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={voicePrefs.enabled}
                onChange={(e) => updateVoicePrefs({enabled: e.target.checked})}
                className="accent-[#FF174F]"
              />
              Speak replies aloud
            </label>
          </div>
          {indianVoices.length === 0 && (
            <p className="text-xs text-amber-300">
              Your browser has not reported any installed speech voices yet. Android WebView/APK uses the phone’s installed Google TTS en-IN / hi-IN voice packs.
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Reactor Panel */}
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#151923] p-6 lg:col-span-4">
          <NovaOrb state={visualState} size="lg" showWaveform />
          <p className="mt-2 text-xs font-semibold tracking-wider text-[#D3D8E1] uppercase">
            {visualState}
          </p>
          <p className="mt-1 text-center text-xs text-[#969EAF]">
            Memory isolated for {ctx.username || 'current session'} · Mic starts only on click
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {QUICK_PROMPTS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => void handleSubmit(chip)}
                className="rounded-lg border border-white/10 bg-[#1D2330] px-2.5 py-1.5 text-[11px] font-medium text-[#D3D8E1] transition hover:border-[#FF174F]/60 hover:text-white"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        {/* Conversation & Command Log */}
        <div className="flex flex-col rounded-2xl border border-white/10 bg-[#151923] lg:col-span-8">
          <div className="flex-1 space-y-3 overflow-y-auto p-5 max-h-[430px]">
            {entries.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'bg-[#FF174F]/20 text-white border border-[#FF174F]/45'
                      : msg.status === 'error'
                        ? 'bg-red-950/40 text-red-200 border border-red-500/40'
                        : 'bg-[#1D2330] text-[#D3D8E1] border border-white/10'
                  }`}
                >
                  {msg.text || (msg.status === 'streaming' ? '…' : '')}
                  <div className="mt-1 flex items-center gap-2 text-[10px] text-[#969EAF] tabular-nums">
                    <span>{msg.route ? ROUTE_LABELS[msg.route] || msg.route : msg.mode === 'online' ? 'Online AI' : 'Local Engine'}</span>
                    {msg.latencyMs !== undefined && (
                      <>
                        <span>·</span>
                        <span>{msg.latencyMs}ms</span>
                      </>
                    )}
                    <span>·</span>
                    <span>{new Date(msg.createdAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}</span>
                  </div>
                </div>
              </div>
            ))}

            {pendingPlan && (
              <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-amber-100">Confirmation required</p>
                    <p className="mt-0.5 text-xs text-amber-200/80">{pendingPlan.summary}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const plan = pendingPlan;
                          setPendingPlan(null);
                          applyPlan(plan, performance.now());
                        }}
                        className="flex items-center gap-1.5 rounded-lg bg-[#FF174F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C60035]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {pendingPlan.confirmLabel || 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingPlan(null);
                          appendEntry({
                            role: 'nova',
                            text: 'Action cancelled.',
                            mode: 'offline',
                            status: 'ok',
                            route: 'command',
                          });
                        }}
                        className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#1D2330] px-3 py-1.5 text-xs font-medium text-[#D3D8E1]"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <div className="border-t border-white/10 p-4">
            {voiceNote && <p className="mb-2 text-xs text-[#32D9FF]">{voiceNote}</p>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmit();
              }}
              className="flex items-center gap-2"
            >
              <button
                type="button"
                onClick={toggleMic}
                aria-label={visualState === 'listening' ? 'Stop listening' : 'Start voice command'}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition ${
                  visualState === 'listening'
                    ? 'border-[#32D9FF] bg-[#32D9FF]/20 text-[#32D9FF]'
                    : 'border-white/10 bg-[#1D2330] text-[#D3D8E1] hover:border-[#FF174F]/60 hover:text-white'
                }`}
              >
                {visualState === 'listening' ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask your name, 25% of 200, battery, date, or any question..."
                className="h-11 flex-1 rounded-xl border border-white/10 bg-[#090A0E] px-4 text-sm text-white placeholder-[#667085] focus:border-[#FF174F] focus:outline-none"
              />
              <button
                type="submit"
                className="flex h-11 items-center gap-1.5 rounded-xl bg-[#FF174F] px-4 text-sm font-semibold text-white transition hover:bg-[#C60035]"
              >
                <Send className="h-4 w-4" />
                Send
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
