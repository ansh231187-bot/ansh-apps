import {useEffect, useState} from 'react';
import {ArrowUpRight, Send, X} from 'lucide-react';
import type {NavSection, ThemePreset} from '../types';
import type {NovaGameId} from '../services/authService';
import {NovaOrb} from './NovaOrb';
import {planNovaCommand, type NovaExecutionContext} from '../utils/novaCommands';

interface NovaFloatingOrbProps {
  ctx: NovaExecutionContext;
  autoGreet: boolean;
  hidden?: boolean;
  onOpenFullNova: () => void;
  onNavigate: (section: NavSection) => void;
  onOpenGame: (gameId: NovaGameId) => void;
  onCreateFolder: (name: string) => void;
  onChangeThemePreset: (preset: ThemePreset) => void;
}

export function NovaFloatingOrb({
  ctx,
  autoGreet,
  hidden,
  onOpenFullNova,
  onNavigate,
  onOpenGame,
  onCreateFolder,
  onChangeThemePreset,
}: NovaFloatingOrbProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showGreet, setShowGreet] = useState(false);
  const [quickInput, setQuickInput] = useState('');
  const [quickReply, setQuickReply] = useState<string | null>(null);

  useEffect(() => {
    if (!autoGreet) return;
    const seenKey = `nova_greet_shown_${ctx.userName}`;
    if (sessionStorage.getItem(seenKey)) return;
    sessionStorage.setItem(seenKey, '1');
    setShowGreet(true);
    const t = window.setTimeout(() => setShowGreet(false), 6000);
    return () => window.clearTimeout(t);
  }, [autoGreet, ctx.userName]);

  if (hidden) return null;

  const runQuick = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInput.trim()) return;
    const plan = planNovaCommand(quickInput, ctx);
    setQuickInput('');
    if (plan.needsConfirmation) {
      setQuickReply(`${plan.summary} — open full NOVA to confirm.`);
      return;
    }
    setQuickReply(plan.reply);
    if (plan.intent === 'navigate' && plan.payload?.section) {
      onNavigate(plan.payload.section);
    } else if (plan.intent === 'open_game' && plan.payload?.gameId) {
      onOpenGame(plan.payload.gameId);
    } else if (plan.intent === 'create_folder' && plan.payload?.folderName) {
      onCreateFolder(plan.payload.folderName);
    } else if (plan.intent === 'switch_theme' && plan.payload?.themePreset) {
      onChangeThemePreset(plan.payload.themePreset);
    }
  };

  return (
    <div className="fixed right-[max(1rem,env(safe-area-inset-right))] bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 flex flex-col items-end gap-2 lg:bottom-6 lg:right-6">
      {showGreet && !drawerOpen && (
        <div className="max-w-xs rounded-2xl border border-[#FF174F]/40 bg-[#151923]/95 px-4 py-2.5 text-xs text-[#E2E8F0] shadow-xl backdrop-blur">
          <div className="flex items-start justify-between gap-2">
            <span>Hi {ctx.userName}, NOVA is standing by. Tap the orb for quick commands.</span>
            <button type="button" onClick={() => setShowGreet(false)} className="text-[#969EAF] hover:text-white">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {drawerOpen && (
        <div className="w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-[#FF174F]/35 bg-[#151923]/98 p-4 shadow-2xl backdrop-blur">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#FF174F]" />
              <span className="text-xs font-semibold tracking-wider text-white uppercase">NOVA Quick Bar</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenFullNova();
                }}
                className="flex items-center gap-1 rounded-lg bg-[#1D2330] px-2 py-1 text-[11px] font-medium text-[#32D9FF] hover:bg-[#242B3A]"
              >
                Full
                <ArrowUpRight className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1 text-[#969EAF] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {quickReply && (
            <p className="mt-3 max-h-24 overflow-y-auto rounded-xl border border-[#2A3142] bg-[#090A0E] p-2.5 text-xs text-[#D3D8E1] whitespace-pre-line">
              {quickReply}
            </p>
          )}

          <form onSubmit={runQuick} className="mt-3 flex gap-2">
            <input
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder="e.g. open chess, find pdfs"
              className="h-9 flex-1 rounded-xl border border-[#2A3142] bg-[#090A0E] px-3 text-xs text-white placeholder-[#667085] focus:border-[#FF174F] focus:outline-none"
            />
            <button
              type="submit"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FF174F] text-white hover:bg-[#C60035]"
              aria-label="Run command"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          setShowGreet(false);
          setDrawerOpen((o) => !o);
        }}
        aria-label="Open NOVA assistant"
        className="rounded-full p-1 transition hover:scale-105 focus:outline-none"
      >
        <NovaOrb state={drawerOpen ? 'thinking' : 'idle'} size="sm" />
      </button>
    </div>
  );
}
