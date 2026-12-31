import React, {useEffect, useMemo, useState} from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  HelpCircle,
  History,
  KeyRound,
  Lock,
  Power,
  QrCode,
  Send,
  Sparkles,
  Trophy,
  Unlock,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  ConnectedPeerMeta,
  EscapeRoomMatchRecord,
  ExpInvitePacket,
  ExpRoomSession,
} from '../../types';

interface EscapeRoomViewProps {
  userId: string;
  myPeerId: string;
  myName: string;
  peers: ConnectedPeerMeta[];
  session: ExpRoomSession | null;
  incomingInvite: ExpInvitePacket | null;
  onJoinRoom: (roomCode: string, state?: Record<string, unknown>) => boolean;
  onLeaveRoom: (roomCode: string) => void;
  onUpdateState: (roomCode: string, state: Record<string, unknown>) => void;
  onSendInvite: (toPeerId: string, roomCode: string, title?: string) => void;
  onAcceptInvite: (invite: ExpInvitePacket) => void;
  onDismissInvite: () => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}

interface PuzzleStage {
  id: string;
  title: string;
  type: 'cipher' | 'switches' | 'riddle' | 'morse' | 'uv_inspect' | 'sequence' | 'logic' | 'anagram' | 'confirm';
  prompt: string;
  hint: string;
  answer: string;
  /** Distinct clue shard for Seat 0..3 so players MUST collaborate */
  seatClues: [string, string, string, string];
  placeholder?: string;
  hiddenUvText?: string;
  options?: string[];
}

interface EscapeScenario {
  id: string;
  title: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  timeLimitSec: number;
  synopsis: string;
  stages: PuzzleStage[];
}

const SCENARIOS: EscapeScenario[] = [
  {
    id: 'relay-vault',
    title: 'The Locked Relay Vault',
    difficulty: 'beginner',
    timeLimitSec: 600,
    synopsis: 'A local relay server locked itself during a storm. Combine your team’s fragmented access sheets to restore power and unlock the vault.',
    stages: [
      {
        id: 'rv-1',
        title: 'Caesar Shift Header',
        type: 'cipher',
        prompt: 'Decode the 4-letter relay command printed on the vault badge: "QRYD" (enter plain word).',
        hint: 'Shift every letter backward by 3 steps in the alphabet (or rotate using Player 2’s key).',
        answer: 'NOVA',
        placeholder: '4-letter word',
        seatClues: [
          'Seat 1 Log: Encrypted badge reads Q-R-Y-D.',
          'Seat 2 Key: Cipher wheel offset is BACK by 3 (-3).',
          'Seat 3 Memo: The decoded word is the name of OBSIDIAN X’s AI assistant.',
          'Seat 4 Check: Alphabet check — Q(-3)=N, R(-3)=O.',
        ],
      },
      {
        id: 'rv-2',
        title: 'Breaker Sequence',
        type: 'switches',
        prompt: 'Flip the 4 power breakers in the exact safe order (click switches in order or enter digits like 1234).',
        hint: 'Core comes first, Relay second, Cooling third, Lamp last.',
        answer: '3142',
        options: ['1: Relay', '2: Lamp', '3: Core', '4: Cooling'],
        seatClues: [
          'Seat 1 Manual: Always energize Core (3) first before anything else.',
          'Seat 2 Manual: Relay (1) must follow immediately after Core.',
          'Seat 3 Manual: Cooling (4) activates right before the Lamp indicator.',
          'Seat 4 Manual: Status Lamp (2) is strictly the final breaker.',
        ],
      },
      {
        id: 'rv-3',
        title: 'Vault Warden Riddle',
        type: 'riddle',
        prompt: 'Speak the missing key word to unseal the obsidian door.',
        hint: 'It reflects what you hold up, yet disappears when you turn off the light.',
        answer: 'SHADOW',
        placeholder: 'Single word',
        seatClues: [
          'Seat 1 Fragment: "I follow every move you make..."',
          'Seat 2 Fragment: "...yet vanish in total darkness..."',
          'Seat 3 Fragment: "...and stretch longest at dusk and dawn."',
          'Seat 4 Fragment: Six letters. Starts with S, ends with W.',
        ],
      },
    ],
  },
  {
    id: 'signal-zero',
    title: 'Signal Zero',
    difficulty: 'intermediate',
    timeLimitSec: 720,
    synopsis: 'An anonymous emergency beacon bounced across the rooftop mesh. Decode Morse bursts, inspect hidden UV ink, and reconstruct the launch sequence.',
    stages: [
      {
        id: 'sz-1',
        title: 'Morse Burst Intercept',
        type: 'morse',
        prompt: 'Translate the intercepted 5-letter distress token: "... .. --. -. .- .-.." -> First word is 6 letters.',
        hint: 'Map dots and dashes using the seat guide: ... = S, .. = I, --. = G, -. = N, .- = A, .-.. = L.',
        answer: 'SIGNAL',
        placeholder: '6-letter word',
        seatClues: [
          'Seat 1 Audio: First two letters are ... (S) and .. (I).',
          'Seat 2 Audio: Middle letters are --. (G) and -. (N).',
          'Seat 3 Audio: Final two letters are .- (A) and .-.. (L).',
          'Seat 4 Chart: Standard ITU Morse confirms no digit characters.',
        ],
      },
      {
        id: 'sz-2',
        title: 'UV Dossier Inspection',
        type: 'uv_inspect',
        prompt: 'Toggle the UV Blacklight scanner below to reveal the hidden lab frequency etched on the dossier.',
        hint: 'Activate UV scan and combine with your teammates’ band multiplier.',
        answer: '418',
        placeholder: '3-digit number',
        hiddenUvText: 'HIDDEN UV INK: Base 400 + Delta 18 (verified channel)',
        seatClues: [
          'Seat 1 Film: Paper contains ultraviolet-reactive ink on the top margin.',
          'Seat 2 Scope: Base frequency band starts at 400 MHz.',
          'Seat 3 Scope: Drift offset is +18 MHz above base.',
          'Seat 4 Rule: Enter the final 3-digit frequency without units.',
        ],
      },
      {
        id: 'sz-3',
        title: 'Incident Timeline Order',
        type: 'sequence',
        prompt: 'Enter the 4-digit chronological order of events from earliest to latest (e.g., 1234).',
        hint: 'Power drop happens before the backup switch, which precedes the ping, and vault seal is last.',
        answer: '2413',
        options: ['1: Beacon Ping', '2: Grid Drop', '3: Vault Seal', '4: Backup Switch'],
        seatClues: [
          'Seat 1 Log: Beacon Ping (1) fired AFTER Backup Switch stabilized.',
          'Seat 2 Log: Grid Drop (2) was the very first anomaly at 02:14.',
          'Seat 3 Log: Vault Seal (3) closed automatically as the final action at 02:19.',
          'Seat 4 Log: Backup Switch (4) tripped 12 seconds after Grid Drop.',
        ],
      },
    ],
  },
  {
    id: 'obsidian-mirror',
    title: 'Project Obsidian Mirror',
    difficulty: 'advanced',
    timeLimitSec: 900,
    synopsis: 'Two mirrored bunker terminals demand synchronized logic verification, anagram triangulation, and team lock confirmation before countdown zero.',
    stages: [
      {
        id: 'om-1',
        title: 'Boolean Gate Terminal',
        type: 'logic',
        prompt: 'Compute the 4-bit output for gates [A, B, C, D] using your seat inputs (enter 4 binary digits like 1010).',
        hint: 'Evaluate each gate strictly: 1 AND 1 = 1, 1 XOR 1 = 0, 0 OR 1 = 1, NOT 0 = 1.',
        answer: '1011',
        placeholder: '4 binary digits',
        seatClues: [
          'Seat 1 Gate A: (1 AND 1) = first bit.',
          'Seat 2 Gate B: (1 XOR 1) = second bit.',
          'Seat 3 Gate C: (0 OR 1) = third bit.',
          'Seat 4 Gate D: (NOT 0) = fourth bit.',
        ],
      },
      {
        id: 'om-2',
        title: 'Anagram Coordinate Key',
        type: 'anagram',
        prompt: 'Unscramble "C R I M O S N" to unlock the red mirror prism.',
        hint: 'It is OBSIDIAN X’s signature red accent color.',
        answer: 'CRIMSON',
        placeholder: '7-letter word',
        seatClues: [
          'Seat 1 Shard: Letters are C, R, I, M, O, S, N.',
          'Seat 2 Shard: Starts with "CR" and ends with "ON".',
          'Seat 3 Shard: Describes a deep electric red shade.',
          'Seat 4 Shard: Opposite of cyan in the Blackout Edition palette.',
        ],
      },
      {
        id: 'om-3',
        title: 'Synchronized Team Seal',
        type: 'confirm',
        prompt: 'Every connected teammate must arm the Mirror Override key (or press Arm twice in Solo practice) to finalize the escape.',
        hint: 'Enter the mirror checksum "OX-99" to confirm extraction.',
        answer: 'OX-99',
        placeholder: 'OX-99',
        seatClues: [
          'Seat 1 Protocol: Prefix is the initials of OBSIDIAN X.',
          'Seat 2 Protocol: Include a hyphen between letters and digits.',
          'Seat 3 Protocol: Mirror checksum digit pair is 99.',
          'Seat 4 Protocol: Full seal code format is LL-DD.',
        ],
      },
    ],
  },
];

function getHistoryKey(userId: string): string {
  return `obsidianx_escape_history_${userId || 'guest'}`;
}

function loadHistory(userId: string): EscapeRoomMatchRecord[] {
  try {
    const raw = localStorage.getItem(getHistoryKey(userId));
    return raw ? (JSON.parse(raw) as EscapeRoomMatchRecord[]) : [];
  } catch {
    return [];
  }
}

export const EscapeRoomView: React.FC<EscapeRoomViewProps> = ({
  userId,
  myPeerId,
  myName,
  peers,
  session,
  incomingInvite,
  onJoinRoom,
  onLeaveRoom,
  onUpdateState,
  onSendInvite,
  onAcceptInvite,
  onDismissInvite,
  onBack,
  onToast,
}) => {
  const [joinCode, setJoinCode] = useState(`ESC-${Math.random().toString(36).slice(2, 5).toUpperCase()}`);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(SCENARIOS[0].id);
  const [answerInput, setAnswerInput] = useState('');
  const [switchSeq, setSwitchSeq] = useState<string[]>([]);
  const [uvActive, setUvActive] = useState(false);
  const [soloInspectAll, setSoloInspectAll] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [feedback, setFeedback] = useState<{ok: boolean; text: string} | null>(null);
  const [history, setHistory] = useState<EscapeRoomMatchRecord[]>(() => loadHistory(userId));
  const [nowTick, setNowTick] = useState(Date.now());

  // Local fallback state when practicing offline/solo
  const [localState, setLocalState] = useState<{
    started: boolean;
    scenarioId: string;
    stageIdx: number;
    score: number;
    hintsUsed: number;
    hintShown: boolean;
    startedAt: number;
    endsAt: number;
    completed: boolean;
    won: boolean;
    decisions: string[];
  }>({
    started: false,
    scenarioId: SCENARIOS[0].id,
    stageIdx: 0,
    score: 1000,
    hintsUsed: 0,
    hintShown: false,
    startedAt: 0,
    endsAt: 0,
    completed: false,
    won: false,
    decisions: [],
  });

  const isJoined = Boolean(session && session.module === 'escape');
  const activeState = useMemo(() => {
    if (isJoined && session?.state && typeof session.state.started === 'boolean') {
      return {
        started: Boolean(session.state.started),
        scenarioId: String(session.state.scenarioId || SCENARIOS[0].id),
        stageIdx: Number(session.state.stageIdx) || 0,
        score: Number(session.state.score ?? 1000),
        hintsUsed: Number(session.state.hintsUsed) || 0,
        hintShown: Boolean(session.state.hintShown),
        startedAt: Number(session.state.startedAt) || Date.now(),
        endsAt: Number(session.state.endsAt) || Date.now() + 600000,
        completed: Boolean(session.state.completed),
        won: Boolean(session.state.won),
        decisions: Array.isArray(session.state.decisions) ? (session.state.decisions as string[]) : [],
      };
    }
    return localState;
  }, [isJoined, session, localState]);

  const scenario = SCENARIOS.find((s) => s.id === activeState.scenarioId) || SCENARIOS[0];
  const currentStage = scenario.stages[Math.min(activeState.stageIdx, scenario.stages.length - 1)];
  const participants = isJoined && session ? session.participants : [];
  const connectedCount = participants.filter((p) => p.connected).length;
  const mySeatIdx = Math.max(0, participants.findIndex((p) => p.id === myPeerId)) % 4;
  const remainingSec = activeState.started && !activeState.completed
    ? Math.max(0, Math.round((activeState.endsAt - nowTick) / 1000))
    : scenario.timeLimitSec;

  useEffect(() => {
    const t = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (showQr) {
      const url = `${window.location.origin}/?escape=${encodeURIComponent(session?.roomCode || joinCode)}`;
      void QRCode.toDataURL(url, {width: 220, margin: 1, color: {dark: '#FFFFFF', light: '#050609'}}).then(setQrDataUrl);
    }
  }, [showQr, session?.roomCode, joinCode]);

  const pushState = (patch: Partial<typeof localState>) => {
    const merged = {...activeState, ...patch};
    setLocalState(merged);
    if (isJoined && session) {
      onUpdateState(session.roomCode, merged);
    }
  };

  const recordMatch = (won: boolean, score: number, hintsUsed: number) => {
    const rec: EscapeRoomMatchRecord = {
      id: `er-${Date.now()}`,
      scenarioId: scenario.id,
      scenarioTitle: scenario.title,
      difficulty: scenario.difficulty,
      players: participants.length > 0 ? participants.map((p) => p.name) : [myName],
      score,
      hintsUsed,
      durationSec: Math.max(1, Math.round((Date.now() - activeState.startedAt) / 1000)),
      won,
      completedAt: Date.now(),
    };
    const next = [rec, ...history].slice(0, 20);
    setHistory(next);
    try {
      localStorage.setItem(getHistoryKey(userId), JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleStartMission = (scenId: string = selectedScenarioId) => {
    const s = SCENARIOS.find((x) => x.id === scenId) || SCENARIOS[0];
    const now = Date.now();
    setSwitchSeq([]);
    setAnswerInput('');
    setUvActive(false);
    setFeedback(null);
    pushState({
      started: true,
      scenarioId: s.id,
      stageIdx: 0,
      score: 1000,
      hintsUsed: 0,
      hintShown: false,
      startedAt: now,
      endsAt: now + s.timeLimitSec * 1000,
      completed: false,
      won: false,
      decisions: [`${myName} initiated "${s.title}"`],
    });
  };

  const handleSubmitAnswer = (override?: string) => {
    const submitted = (override ?? answerInput).trim().toUpperCase();
    if (!submitted) return;
    if (submitted === currentStage.answer.toUpperCase()) {
      const nextIdx = activeState.stageIdx + 1;
      const bonus = 150;
      const nextDecisions = [...activeState.decisions, `${myName} solved "${currentStage.title}" (+${bonus})`].slice(-8);
      setAnswerInput('');
      setSwitchSeq([]);
      setUvActive(false);
      if (nextIdx >= scenario.stages.length) {
        const finalScore = activeState.score + bonus;
        setFeedback({ok: true, text: 'Mission Complete! All vault locks disengaged.'});
        pushState({
          completed: true,
          won: true,
          score: finalScore,
          decisions: nextDecisions,
        });
        recordMatch(true, finalScore, activeState.hintsUsed);
      } else {
        setFeedback({ok: true, text: `Correct! Advancing to Stage ${nextIdx + 1}: ${scenario.stages[nextIdx].title}`});
        pushState({
          stageIdx: nextIdx,
          score: activeState.score + bonus,
          hintShown: false,
          decisions: nextDecisions,
        });
      }
    } else {
      const penalty = 40;
      setFeedback({ok: false, text: `Access denied ("${submitted}"). Team score -${penalty}. Check clues with teammates!`});
      pushState({
        score: Math.max(0, activeState.score - penalty),
        decisions: [...activeState.decisions, `${myName} tried "${submitted}" (denied)`].slice(-8),
      });
    }
  };

  const handleRevealHint = () => {
    if (activeState.hintShown) return;
    pushState({
      hintShown: true,
      hintsUsed: activeState.hintsUsed + 1,
      score: Math.max(0, activeState.score - 120),
      decisions: [...activeState.decisions, `${myName} requested a hint (-120)`].slice(-8),
    });
  };

  const handleSwitchTap = (digit: string) => {
    if (switchSeq.includes(digit)) {
      setSwitchSeq((prev) => prev.filter((d) => d !== digit));
      return;
    }
    const next = [...switchSeq, digit];
    setSwitchSeq(next);
    setAnswerInput(next.join(''));
  };

  const fmtTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#1D2330] bg-[#0B0E15] text-[#D3D8E1] hover:border-[#FF174F]/50"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="font-['Outfit'] text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-[#32D9FF]" />
              OBSIDIAN ESCAPE ROOM
            </h1>
            <p className="text-xs text-[#969EAF]">
              Cooperative 2–4 player mystery missions with split team clues.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowQr((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1D2330] bg-[#0B0E15] px-3 py-2 text-xs font-semibold text-[#D3D8E1] hover:border-[#32D9FF]/50"
          >
            <QrCode className="h-3.5 w-3.5 text-[#32D9FF]" />
            QR Join
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF174F]/30 bg-[#FF174F]/10 px-3 py-1.5 text-[11px] font-semibold text-[#FF6B8E]">
            <Users className="h-3.5 w-3.5" />
            {isJoined ? `${connectedCount}/4 Online` : 'Solo / Lobby'}
          </span>
        </div>
      </div>

      {incomingInvite && incomingInvite.module === 'escape' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#32D9FF]/40 bg-[#32D9FF]/10 p-3.5">
          <p className="text-xs text-white">
            <strong>{incomingInvite.fromPeerName}</strong> invited you to Escape Room{' '}
            <span className="font-['JetBrains_Mono'] text-[#7CE6FF]">{incomingInvite.roomCode}</span>
            {incomingInvite.title ? ` — ${incomingInvite.title}` : ''}.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onAcceptInvite(incomingInvite)}
              className="inline-flex items-center gap-1 rounded-xl bg-[#32D9FF] px-3 py-1.5 text-xs font-bold text-[#050609]"
            >
              <Check className="h-3.5 w-3.5" /> Join Team
            </button>
            <button
              type="button"
              onClick={onDismissInvite}
              className="inline-flex items-center gap-1 rounded-xl border border-[#1D2330] bg-[#0B0E15] px-3 py-1.5 text-xs text-[#969EAF]"
            >
              <X className="h-3.5 w-3.5" /> Dismiss
            </button>
          </div>
        </div>
      )}

      {showQr && qrDataUrl && (
        <div className="flex flex-col items-center gap-2 rounded-3xl border border-[#32D9FF]/30 bg-[#0B0E15] p-5 text-center sm:flex-row sm:text-left sm:gap-5">
          <img src={qrDataUrl} alt="Escape room join QR" className="h-36 w-36 rounded-xl border border-white/10" />
          <div className="space-y-1.5">
            <p className="font-['Outfit'] text-sm font-bold text-white">Scan to Join Room</p>
            <p className="font-['JetBrains_Mono'] text-lg font-bold text-[#32D9FF]">
              {session?.roomCode || joinCode}
            </p>
            <p className="text-xs text-[#969EAF]">
              Share this code with up to 3 teammates inside OBSIDIAN X on your local room.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Main Mission Area */}
        <div className="lg:col-span-8 space-y-4">
          {!activeState.started ? (
            <div className="space-y-4 rounded-3xl border border-[#1D2330] bg-[#0B0E15] p-5">
              <h2 className="font-['Outfit'] text-base font-bold text-white">Select an Original Scenario</h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {SCENARIOS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedScenarioId(s.id)}
                    className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                      selectedScenarioId === s.id
                        ? 'border-[#FF174F] bg-[#FF174F]/10'
                        : 'border-[#1D2330] bg-[#0E121B] hover:border-[#32D9FF]/40'
                    }`}
                  >
                    <div>
                      <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        s.difficulty === 'beginner'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : s.difficulty === 'intermediate'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-[#FF174F]/20 text-[#FF6B8E]'
                      }`}>
                        {s.difficulty}
                      </span>
                      <h3 className="mt-2 font-['Outfit'] text-sm font-bold text-white">{s.title}</h3>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-[#969EAF]">{s.synopsis}</p>
                    </div>
                    <p className="mt-3 text-[10px] font-['JetBrains_Mono'] text-[#7CE6FF]">
                      {s.stages.length} Stages • {Math.round(s.timeLimitSec / 60)} min
                    </p>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <p className="text-xs text-[#969EAF]">
                  {isJoined ? 'Starting will synchronize all connected players in the room.' : 'Play solo now or join a room code to split clues across teammates.'}
                </p>
                <button
                  type="button"
                  onClick={() => handleStartMission(selectedScenarioId)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#FF174F] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#E01045]"
                >
                  <Unlock className="h-4 w-4" />
                  Launch Escape Mission
                </button>
              </div>
            </div>
          ) : activeState.completed ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-[#32D9FF]/40 bg-gradient-to-br from-[#0B0E15] via-[#091820] to-[#1A0810] p-8 text-center space-y-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[#32D9FF]/50 bg-[#32D9FF]/15 text-[#32D9FF] animate-bounce">
                <Trophy className="h-8 w-8" />
              </div>
              <h2 className="font-['Outfit'] text-2xl font-bold text-white">
                {activeState.won ? 'VAULT UNLOCKED — MISSION CLEARED!' : 'TIME EXPIRED'}
              </h2>
              <p className="text-sm text-[#969EAF]">
                {scenario.title} ({scenario.difficulty.toUpperCase()}) • Team Score:{' '}
                <strong className="text-[#32D9FF]">{activeState.score}</strong> • Hints used:{' '}
                <strong>{activeState.hintsUsed}</strong>
              </p>
              <button
                type="button"
                onClick={() => pushState({started: false, completed: false})}
                className="inline-flex items-center gap-2 rounded-xl bg-[#FF174F] px-5 py-2.5 text-xs font-bold text-white"
              >
                <Sparkles className="h-4 w-4" />
                Choose Next Scenario
              </button>
            </div>
          ) : (
            <div className="space-y-4 rounded-3xl border border-[#1D2330] bg-[#0B0E15] p-5">
              {/* Top Mission HUD */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1D2330] pb-4">
                <div>
                  <p className="text-[10px] font-bold tracking-[0.18em] text-[#FF6B8E] uppercase">
                    {scenario.title} • Stage {activeState.stageIdx + 1} / {scenario.stages.length}
                  </p>
                  <h2 className="font-['Outfit'] text-lg font-bold text-white flex items-center gap-2">
                    <Lock className="h-4 w-4 text-[#FF174F]" />
                    {currentStage.title}
                  </h2>
                </div>
                <div className="flex items-center gap-3">
                  <div className="rounded-xl border border-[#1D2330] bg-[#06080D] px-3 py-1.5 text-xs font-['JetBrains_Mono'] text-[#7CE6FF] flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" />
                    {fmtTime(remainingSec)}
                  </div>
                  <div className="rounded-xl border border-[#1D2330] bg-[#06080D] px-3 py-1.5 text-xs font-['JetBrains_Mono'] text-white">
                    Score: {activeState.score}
                  </div>
                </div>
              </div>

              <div className="flex gap-1.5">
                {scenario.stages.map((st, idx) => (
                  <div
                    key={st.id}
                    className={`h-2 flex-1 rounded-full ${
                      idx < activeState.stageIdx
                        ? 'bg-[#32D9FF]'
                        : idx === activeState.stageIdx
                          ? 'bg-[#FF174F] animate-pulse'
                          : 'bg-[#1D2330]'
                    }`}
                  />
                ))}
              </div>

              <p className="text-sm text-[#D3D8E1] leading-relaxed">{currentStage.prompt}</p>

              {/* Interactive UV Scanner */}
              {currentStage.type === 'uv_inspect' && (
                <div className="space-y-2 rounded-2xl border border-[#1D2330] bg-[#06080D] p-4">
                  <button
                    type="button"
                    onClick={() => setUvActive((u) => !u)}
                    className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      uvActive
                        ? 'bg-violet-600 text-white shadow-lg shadow-violet-500/30'
                        : 'border border-violet-500/40 bg-violet-500/10 text-violet-200'
                    }`}
                  >
                    <Eye className="h-4 w-4" />
                    {uvActive ? 'UV Blacklight ON' : 'Toggle UV Blacklight'}
                  </button>
                  <div className={`mt-2 rounded-xl border p-3 font-['JetBrains_Mono'] text-xs transition ${
                    uvActive
                      ? 'border-violet-400/50 bg-violet-950/60 text-violet-200'
                      : 'border-[#1D2330] bg-[#0B0E15] text-[#1A202E] select-none'
                  }`}>
                    {uvActive ? currentStage.hiddenUvText : '██████████████████████████████████'}
                  </div>
                </div>
              )}

              {/* Interactive Switches / Timeline Order */}
              {(currentStage.type === 'switches' || currentStage.type === 'sequence') && currentStage.options && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {currentStage.options.map((opt) => {
                      const digit = opt.split(':')[0];
                      const orderIdx = switchSeq.indexOf(digit);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => handleSwitchTap(digit)}
                          className={`rounded-xl border p-3 text-left text-xs font-semibold transition ${
                            orderIdx !== -1
                              ? 'border-[#32D9FF] bg-[#32D9FF]/15 text-white'
                              : 'border-[#1D2330] bg-[#0E121B] text-[#C5CCD9] hover:border-[#FF174F]/40'
                          }`}
                        >
                          <div className="flex justify-between">
                            <span>{opt}</span>
                            {orderIdx !== -1 && (
                              <span className="rounded bg-[#32D9FF] px-1.5 text-[10px] font-bold text-[#050609]">
                                #{orderIdx + 1}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Asymmetric Team Clues */}
              <div className="rounded-2xl border border-[#1D2330] bg-[#0E121B] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold tracking-[0.14em] text-[#32D9FF] uppercase">
                    {connectedCount > 1 ? `Your Asymmetric Clue (Seat ${mySeatIdx + 1})` : 'Investigation Clue Shards'}
                  </span>
                  {connectedCount <= 1 && (
                    <button
                      type="button"
                      onClick={() => setSoloInspectAll((v) => !v)}
                      className="text-[10px] font-semibold text-[#FF6B8E] hover:underline"
                    >
                      {soloInspectAll ? 'Show single seat view' : 'Show all 4 shards (Solo mode)'}
                    </button>
                  )}
                </div>
                <div className="space-y-1.5">
                  {connectedCount > 1 || !soloInspectAll ? (
                    <p className="rounded-xl border border-[#32D9FF]/25 bg-[#32D9FF]/10 px-3 py-2 text-xs text-white">
                      {currentStage.seatClues[mySeatIdx]}
                    </p>
                  ) : (
                    currentStage.seatClues.map((clue) => (
                      <p key={clue} className="rounded-xl border border-[#1D2330] bg-[#06080D] px-3 py-2 text-xs text-[#C5CCD9]">
                        {clue}
                      </p>
                    ))
                  )}
                </div>
              </div>

              {activeState.hintShown && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                  <strong>Hint:</strong> {currentStage.hint}
                </div>
              )}

              {feedback && (
                <div className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                  feedback.ok
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                    : 'border-red-500/30 bg-red-500/10 text-red-200'
                }`}>
                  {feedback.text}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSubmitAnswer();
                }}
                className="flex flex-wrap gap-2"
              >
                <input
                  type="text"
                  value={answerInput}
                  onChange={(e) => setAnswerInput(e.target.value)}
                  placeholder={currentStage.placeholder || 'Enter solution'}
                  className="flex-1 min-w-[160px] rounded-xl border border-[#1D2330] bg-[#06080D] px-3.5 py-2.5 font-['JetBrains_Mono'] text-sm uppercase text-white focus:border-[#FF174F]/60 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF174F] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#E01045]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Submit
                </button>
                <button
                  type="button"
                  onClick={handleRevealHint}
                  disabled={activeState.hintShown}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#1D2330] bg-[#151923] px-3.5 py-2.5 text-xs font-semibold text-[#D3D8E1] disabled:opacity-40"
                >
                  <HelpCircle className="h-4 w-4 text-amber-400" />
                  Hint (-120)
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Right: Team Lobby, Decisions & History */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-3xl border border-[#1D2330] bg-[#0B0E15] p-5 space-y-4">
            <h2 className="font-['Outfit'] text-sm font-bold text-white">Room & Team (2–4 Players)</h2>
            {!isJoined ? (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  className="flex-1 rounded-xl border border-[#1D2330] bg-[#06080D] px-3 py-2 font-['JetBrains_Mono'] text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    const ok = onJoinRoom(joinCode.trim().toUpperCase(), localState);
                    if (ok) onToast(`Joined Escape Room ${joinCode}.`);
                    else onToast('Room server offline — playing solo mode.');
                  }}
                  className="rounded-xl bg-[#32D9FF] px-3.5 py-2 text-xs font-bold text-[#050609]"
                >
                  Create / Join
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-2xl border border-[#32D9FF]/30 bg-[#32D9FF]/10 px-3 py-2">
                <span className="font-['JetBrains_Mono'] text-sm font-bold text-white">{session?.roomCode}</span>
                <button
                  type="button"
                  onClick={() => session && onLeaveRoom(session.roomCode)}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-500/20 px-2 py-1 text-[10px] font-semibold text-red-200"
                >
                  <Power className="h-3 w-3" /> Leave
                </button>
              </div>
            )}

            {participants.length > 0 && (
              <div className="space-y-1.5">
                {participants.map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-[#1D2330] bg-[#0E121B] px-3 py-2 text-xs"
                  >
                    <span className="flex items-center gap-2 text-white">
                      {p.connected ? (
                        <span className="h-2 w-2 rounded-full bg-emerald-400" />
                      ) : (
                        <WifiOff className="h-3 w-3 text-amber-400" />
                      )}
                      {p.name}
                    </span>
                    <span className="text-[10px] font-['JetBrains_Mono'] text-[#7CE6FF]">
                      {p.connected ? `Seat ${idx + 1}` : 'Reconnecting'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {peers.length > 0 && (
              <div className="space-y-1.5 border-t border-[#1D2330] pt-3">
                <p className="text-[10px] font-bold tracking-wider text-[#7D879A] uppercase">Invite Nearby Friends</p>
                {peers.map((p) => (
                  <div key={p.peer.id} className="flex items-center justify-between rounded-xl border border-[#1D2330] bg-[#0E121B] px-3 py-2 text-xs">
                    <span className="truncate text-[#D3D8E1]">{p.peer.name}</span>
                    <button
                      type="button"
                      onClick={() => {
                        const code = session?.roomCode || joinCode.trim().toUpperCase();
                        if (!isJoined) onJoinRoom(code, localState);
                        onSendInvite(p.peer.id, code, scenario.title);
                        onToast(`Invited ${p.peer.name} to Escape Room.`);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#FF174F]/20 px-2.5 py-1 text-[10px] font-semibold text-[#FF6B8E] hover:bg-[#FF174F] hover:text-white"
                    >
                      <Send className="h-3 w-3" /> Invite
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {activeState.decisions.length > 0 && (
            <div className="rounded-3xl border border-[#1D2330] bg-[#0B0E15] p-4 space-y-2">
              <p className="text-[11px] font-bold tracking-wider text-[#969EAF] uppercase">Team Activity Log</p>
              <div className="space-y-1 max-h-32 overflow-y-auto text-[11px] text-[#C5CCD9]">
                {activeState.decisions.slice().reverse().map((d, i) => (
                  <p key={`${d}-${i}`} className="border-b border-[#1D2330]/60 pb-1 last:border-0">{d}</p>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-3xl border border-[#1D2330] bg-[#0B0E15] p-4 space-y-2">
            <p className="text-[11px] font-bold tracking-wider text-[#969EAF] uppercase flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 text-[#32D9FF]" />
              Match History ({history.length})
            </p>
            {history.length === 0 ? (
              <p className="text-[11px] text-[#64748B]">No completed escape runs yet.</p>
            ) : (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {history.slice(0, 6).map((h) => (
                  <div key={h.id} className="rounded-xl border border-[#1D2330] bg-[#0E121B] px-3 py-2 text-[11px]">
                    <div className="flex justify-between font-semibold text-white">
                      <span>{h.scenarioTitle}</span>
                      <span className="text-[#32D9FF]">{h.score} pts</span>
                    </div>
                    <p className="text-[10px] text-[#7D879A]">
                      {h.difficulty} • {h.players.length} player(s) • {h.durationSec}s
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
