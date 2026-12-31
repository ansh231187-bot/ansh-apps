import React from 'react';
import {
  ArrowRight,
  Camera,
  KeyRound,
  Music,
  Radio,
  Sparkles,
  Timer,
  Wifi,
  WifiOff,
  Workflow,
} from 'lucide-react';
import type {NavSection} from '../types';

interface ExperienceHubViewProps {
  isOnline: boolean;
  connectedPeersCount: number;
  savedWorkflowsCount: number;
  focusSessionsCount: number;
  escapeWinsCount: number;
  onNavigate: (section: NavSection) => void;
}

interface HubCardDef {
  id: NavSection;
  number: string;
  title: string;
  subtitle: string;
  description: string;
  badge: string;
  accent: 'crimson' | 'cyan' | 'silver';
  icon: React.FC<{className?: string}>;
  highlights: string[];
}

export const ExperienceHubView: React.FC<ExperienceHubViewProps> = ({
  isOnline,
  connectedPeersCount,
  savedWorkflowsCount,
  focusSessionsCount,
  escapeWinsCount,
  onNavigate,
}) => {
  const cards: HubCardDef[] = [
    {
      id: 'novavision',
      number: '01',
      title: 'NOVA VISION',
      subtitle: 'Intelligent Camera Assistant',
      description:
        'Activate your camera or pick an image to identify objects, read documents verbatim, explain diagrams, and ask NOVA questions by voice or text.',
      badge: isOnline ? 'AI Vision Ready' : 'Local Scan Only',
      accent: 'crimson',
      icon: Camera,
      highlights: ['Camera & Gallery', 'Voice Questions', 'On-Device Metadata'],
    },
    {
      id: 'escaperoom',
      number: '02',
      title: 'OBSIDIAN ESCAPE ROOM',
      subtitle: 'Multiplayer Mystery Puzzles',
      description:
        'Cooperative 2–4 player missions with asymmetric clues. Combine ciphers, Morse signals, logic tables, and UV dossiers to unlock the vault.',
      badge: escapeWinsCount > 0 ? `${escapeWinsCount} Solved` : '3 Scenarios',
      accent: 'cyan',
      icon: KeyRound,
      highlights: ['QR Room Join', '3 Difficulties', 'Team Clue Sync'],
    },
    {
      id: 'pulsewall',
      number: '05',
      title: 'PULSE WALL',
      subtitle: 'Multi-Device Visual Sync',
      description:
        'Link nearby phones into one synchronized canvas—display Unified Walls, traveling Pulse Waves, live Sync Art, or Event Mode banners.',
      badge: connectedPeersCount > 0 ? `${connectedPeersCount} Peer(s)` : 'Solo / LAN Sync',
      accent: 'crimson',
      icon: Radio,
      highlights: ['Clock-Synced Waves', 'Shared Canvas Art', 'Brightness Controls'],
    },
    {
      id: 'beatlab',
      number: '06',
      title: 'NOVA BEAT LAB',
      subtitle: 'Collaborative Music Studio',
      description:
        'Original Web Audio drum sequencer, synthesizer, bass line, and FX pad. Assign roles across devices, record loops, and export real audio.',
      badge: 'Original Synth Engine',
      accent: 'cyan',
      icon: Music,
      highlights: ['16-Step Sequencer', 'Role Assignment', 'Audio Recording'],
    },
    {
      id: 'focusarena',
      number: '07',
      title: 'FOCUS ARENA',
      subtitle: 'Multiplayer Productivity',
      description:
        'Study or work together with server-synced 15/25/45/60m timers, personal and team goals, shared checklists, daily stats, and completion badges.',
      badge: focusSessionsCount > 0 ? `${focusSessionsCount} Sessions` : 'Synced Timers',
      accent: 'silver',
      icon: Timer,
      highlights: ['4 Focus Modes', 'Team Checklists', 'Progress Badges'],
    },
    {
      id: 'commandchains',
      number: '08',
      title: 'NOVA COMMAND CHAINS',
      subtitle: 'Intelligent Automation',
      description:
        'Build safe, multi-step workflows from natural language or voice commands—validated against an approved action catalog with cancel & retry.',
      badge: `${savedWorkflowsCount} Workflows`,
      accent: 'crimson',
      icon: Workflow,
      highlights: ['Safe Allowlist', 'Voice Triggers', 'Run Logs & Retry'],
    },
  ];

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-[#1D2330] bg-gradient-to-br from-[#0B0D14] via-[#090A0E] to-[#1A0810] p-6 sm:p-8 shadow-2xl">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[#FF174F]/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-[#32D9FF]/10 blur-3xl" />

        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#FF174F]/30 bg-[#FF174F]/10 px-3 py-1 text-[11px] font-semibold tracking-[0.2em] text-[#FF4D77] uppercase">
              <Sparkles className="h-3.5 w-3.5" />
              ANSH APPS • POWERED BY NOVA
            </div>
            <h1 className="font-['Outfit'] text-2xl sm:text-4xl font-bold tracking-tight text-white">
              OBSIDIAN <span className="text-[#FF174F]">EXPERIENCE</span> HUB
            </h1>
            <p className="text-sm text-[#969EAF] leading-relaxed">
              Six next-generation modules built directly into OBSIDIAN X—camera intelligence,
              cooperative puzzles, multi-device visual walls, live music production, synchronized
              focus arenas, and safe automation chains.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-medium ${
                isOnline
                  ? 'border-[#32D9FF]/30 bg-[#32D9FF]/10 text-[#8CEBFF]'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              }`}
            >
              {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {isOnline ? 'Online + LAN Sync Ready' : 'Offline Mode Active'}
            </div>
            <div className="inline-flex items-center gap-2 rounded-2xl border border-[#1D2330] bg-[#151923]/80 px-3.5 py-2 text-xs font-medium text-[#D3D8E1]">
              <span className={`h-2 w-2 rounded-full ${connectedPeersCount > 0 ? 'bg-[#32D9FF] animate-pulse' : 'bg-[#64748B]'}`} />
              {connectedPeersCount} Nearby Peer{connectedPeersCount === 1 ? '' : 's'}
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          const borderAccent =
            card.accent === 'crimson'
              ? 'hover:border-[#FF174F]/60 hover:shadow-[#FF174F]/10'
              : card.accent === 'cyan'
                ? 'hover:border-[#32D9FF]/60 hover:shadow-[#32D9FF]/10'
                : 'hover:border-[#969EAF]/60 hover:shadow-white/5';
          const iconStyle =
            card.accent === 'crimson'
              ? 'bg-[#FF174F]/15 text-[#FF3B6B] border-[#FF174F]/30'
              : card.accent === 'cyan'
                ? 'bg-[#32D9FF]/15 text-[#32D9FF] border-[#32D9FF]/30'
                : 'bg-white/10 text-[#D3D8E1] border-white/15';
          const badgeStyle =
            card.accent === 'crimson'
              ? 'bg-[#FF174F]/10 text-[#FF6B8E] border-[#FF174F]/25'
              : card.accent === 'cyan'
                ? 'bg-[#32D9FF]/10 text-[#7CE6FF] border-[#32D9FF]/25'
                : 'bg-white/5 text-[#C5CCD9] border-white/10';

          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onNavigate(card.id)}
              className={`group flex flex-col justify-between rounded-3xl border border-[#1D2330] bg-[#0B0E15]/90 p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#10141F] hover:shadow-xl ${borderAccent}`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${iconStyle}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-['JetBrains_Mono'] text-[11px] font-semibold text-[#5E6779]">
                      {card.number}
                    </span>
                    <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold tracking-wide ${badgeStyle}`}>
                      {card.badge}
                    </span>
                  </div>
                </div>

                <div className="mt-4 space-y-1">
                  <h2 className="font-['Outfit'] text-lg font-bold tracking-wide text-white group-hover:text-white">
                    {card.title}
                  </h2>
                  <p className="text-[11px] font-semibold tracking-[0.14em] text-[#7D879A] uppercase">
                    {card.subtitle}
                  </p>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-[#969EAF]">
                  {card.description}
                </p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {card.highlights.map((h) => (
                    <span
                      key={h}
                      className="rounded-lg border border-[#1D2330] bg-[#151923]/70 px-2 py-0.5 text-[10px] font-medium text-[#B8C0CF]"
                    >
                      {h}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-[#1D2330]/80 pt-3.5 text-xs font-semibold text-[#D3D8E1] group-hover:text-white">
                <span>Launch Module</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
