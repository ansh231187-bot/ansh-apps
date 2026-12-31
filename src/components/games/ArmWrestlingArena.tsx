import {useEffect, useRef, useState} from 'react';
import {Play, RotateCcw, Shield, Trophy, Zap} from 'lucide-react';
import type {GameRoomSession} from '../../types';

interface ArmWrestlingArenaProps {
  myPeerId?: string;
  roomSession?: GameRoomSession | null;
  onSyncState?: (state: Record<string, unknown>) => void;
  onMatchEnd: (outcome: 'win' | 'loss' | 'draw', score: number) => void;
}

export function ArmWrestlingArena({
  myPeerId,
  roomSession,
  onSyncState,
  onMatchEnd,
}: ArmWrestlingArenaProps) {
  const [phase, setPhase] = useState<'ready' | 'active' | 'roundover' | 'matchover'>('ready');
  const [armPos, setArmPos] = useState(0); // -100 (P1 wins pin) to +100 (P2 wins pin)
  const [rounds, setRounds] = useState({p1: 0, p2: 0});
  const [stamina, setStamina] = useState({p1: 100, p2: 100});
  const [guarding, setGuarding] = useState({p1: false, p2: false});
  const [needle, setNeedle] = useState(0); // 0..100 timing needle
  const [sweetCenter, setSweetCenter] = useState(50);
  const [stats, setStats] = useState({perfects: 0, blocks: 0});
  const [feedback, setFeedback] = useState('Hit Strike inside the glowing zone — Guard to recover stamina!');
  const [roundWinner, setRoundWinner] = useState<string | null>(null);
  const dirRef = useRef(1);
  const lastRemoteRef = useRef(0);

  const isMulti = Boolean(roomSession && roomSession.gameId === 'armwrestling' && roomSession.players.length >= 2);
  const isP2 = isMulti && roomSession && roomSession.hostId !== myPeerId;

  // Apply remote state sync in multiplayer
  useEffect(() => {
    if (!roomSession || roomSession.gameId !== 'armwrestling') return;
    if (roomSession.updatedAt <= lastRemoteRef.current) return;
    lastRemoteRef.current = roomSession.updatedAt;
    const st = roomSession.state;
    if (typeof st?.armPos === 'number') setArmPos(st.armPos);
    if (st?.rounds && typeof st.rounds === 'object') {
      const r = st.rounds as {p1?: number; p2?: number};
      if (typeof r.p1 === 'number' && typeof r.p2 === 'number') setRounds({p1: r.p1, p2: r.p2});
    }
  }, [roomSession]);

  // Smooth timing needle loop + stamina regen + solo AI opponent when local
  useEffect(() => {
    if (phase !== 'active') return;
    const id = window.setInterval(() => {
      setNeedle((prev) => {
        let next = prev + dirRef.current * 3.1;
        if (next >= 100) {
          next = 100;
          dirRef.current = -1;
        } else if (next <= 0) {
          next = 0;
          dirRef.current = 1;
        }
        return next;
      });
      setStamina((s) => ({
        p1: Math.min(100, s.p1 + (guarding.p1 ? 2.4 : 0.7)),
        p2: Math.min(100, s.p2 + (guarding.p2 ? 2.4 : 0.7)),
      }));
      // AI challenger exerts steady strategic pressure in single-player local mode
      if (!isMulti) {
        setArmPos((pos) => {
          const push = guarding.p1 ? 0.25 : 0.62;
          const next = Math.min(100, pos + push);
          if (next >= 100) {
            finishRound('p2');
          }
          return next;
        });
      }
    }, 45);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, guarding.p1, guarding.p2, isMulti]);

  const finishRound = (winner: 'p1' | 'p2') => {
    setRoundWinner(winner === 'p1' ? 'You pinned the challenger!' : 'Challenger won the round!');
    setRounds((prev) => {
      const next = {...prev, [winner]: prev[winner] + 1};
      if (next.p1 >= 2 || next.p2 >= 2) {
        setPhase('matchover');
        const youWon = (!isP2 && next.p1 >= 2) || (isP2 && next.p2 >= 2);
        onMatchEnd(youWon ? 'win' : 'loss', stats.perfects * 20 + stats.blocks * 10 + 30);
      } else {
        setPhase('roundover');
      }
      return next;
    });
  };

  const startRound = () => {
    setArmPos(0);
    setStamina({p1: 100, p2: 100});
    setGuarding({p1: false, p2: false});
    setSweetCenter(28 + Math.round(Math.random() * 44));
    setRoundWinner(null);
    setFeedback('Time your Strike in the crimson/gold zone!');
    setPhase('active');
  };

  const performStrike = (side: 'p1' | 'p2') => {
    if (phase !== 'active') return;
    const curStam = stamina[side];
    if (curStam < 14) {
      setFeedback('Low stamina! Hold Guard to recover energy.');
      return;
    }

    const dist = Math.abs(needle - sweetCenter);
    let power = 0;
    let label = '';
    if (dist <= 6) {
      power = 24;
      label = 'PERFECT SURGE! +24 power';
      setStats((s) => ({...s, perfects: s.perfects + 1}));
    } else if (dist <= 16) {
      power = 13;
      label = 'GOOD timing! +13 power';
    } else {
      power = -4;
      label = 'Mistimed! Lost balance';
    }

    const oppSide = side === 'p1' ? 'p2' : 'p1';
    if (guarding[oppSide] && power > 0) {
      power = Math.round(power * 0.45);
      label += ' (blocked)';
    }

    setStamina((s) => ({...s, [side]: Math.max(0, s[side] - 18)}));
    setSweetCenter(22 + Math.round(Math.random() * 56));
    setFeedback(label);

    setArmPos((prev) => {
      const next = Math.max(-100, Math.min(100, prev + (side === 'p1' ? -power : power)));
      if (isMulti && onSyncState) onSyncState({armPos: next, rounds});
      if (next <= -100) finishRound('p1');
      else if (next >= 100) finishRound('p2');
      return next;
    });
  };

  const toggleGuard = (side: 'p1' | 'p2', active: boolean) => {
    setGuarding((g) => ({...g, [side]: active}));
    if (active) {
      setStats((s) => ({...s, blocks: s.blocks + 1}));
      setFeedback('Guarding — regenerating stamina & absorbing push.');
    }
  };

  const armAngle = (armPos / 100) * 56;
  const p1AdvantagePct = Math.round(((100 - armPos) / 200) * 100);

  return (
    <div className="space-y-5">
      {/* Top Score & Round Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#1D2330] px-4 py-3 text-xs tabular-nums">
        <span className="font-semibold text-[#FF174F]">You (P1): {rounds.p1} / 2</span>
        <span className="text-[#969EAF]">
          Perfects: {stats.perfects} · Guards: {stats.blocks}
        </span>
        <span className="font-semibold text-[#32D9FF]">
          {isMulti ? 'Opponent (P2)' : 'Rival AI'}: {rounds.p2} / 2
        </span>
      </div>

      {/* Animated Cartoon Strength Arena */}
      <div className="relative overflow-hidden rounded-2xl border border-[#FF174F]/35 bg-[#090A0E] p-4">
        <svg viewBox="0 0 600 220" className="mx-auto w-full max-w-xl" aria-label="Arm Wrestling Arena">
          <defs>
            <linearGradient id="arenaFloor" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FF174F" stopOpacity="0.35" />
              <stop offset="50%" stopColor="#151923" />
              <stop offset="100%" stopColor="#32D9FF" stopOpacity="0.35" />
            </linearGradient>
          </defs>
          {/* Glow lights */}
          <circle cx="110" cy="70" r="90" fill="#FF174F" fillOpacity="0.12" />
          <circle cx="490" cy="70" r="90" fill="#32D9FF" fillOpacity="0.12" />
          {/* Table */}
          <rect x="80" y="170" width="440" height="36" rx="10" fill="url(#arenaFloor)" stroke="#2B3345" strokeWidth="2" />
          {/* Left cartoon competitor torso & head */}
          <g>
            <circle cx="145" cy="96" r="24" fill="#D3D8E1" />
            <rect x="130" y="88" width="30" height="10" rx="5" fill="#FF174F" />
            <path d="M112 170 L122 122 L170 122 L180 170 Z" fill="#1D2330" stroke="#FF174F" strokeWidth="2.5" />
          </g>
          {/* Right cartoon competitor torso & head */}
          <g>
            <circle cx="455" cy="96" r="24" fill="#D3D8E1" />
            <rect x="440" y="88" width="30" height="10" rx="5" fill="#32D9FF" />
            <path d="M420 170 L430 122 L478 122 L488 170 Z" fill="#1D2330" stroke="#32D9FF" strokeWidth="2.5" />
          </g>
          {/* Locked dynamic arms pivoting from center of table */}
          <g transform={`rotate(${armAngle} 300 170)`}>
            <line x1="175" y1="145" x2="300" y2="92" stroke="#FF174F" strokeWidth="18" strokeLinecap="round" />
            <line x1="425" y1="145" x2="300" y2="92" stroke="#32D9FF" strokeWidth="18" strokeLinecap="round" />
            <circle cx="300" cy="92" r="20" fill="#151923" stroke="#FFFFFF" strokeWidth="3.5" />
            <circle cx="300" cy="92" r="8" fill={Math.abs(armPos) > 65 ? '#FF174F' : '#FBBF24'} />
          </g>
        </svg>

        {(phase === 'roundover' || phase === 'matchover') && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#050609]/82 backdrop-blur-sm">
            <Trophy className="h-9 w-9 text-amber-400" />
            <p className="text-lg font-bold text-white">
              {phase === 'matchover'
                ? rounds.p1 >= 2
                  ? 'Victory! Champion of Strength Arena'
                  : 'Match Lost — Try a sharper rhythm!'
                : roundWinner}
            </p>
          </div>
        )}
      </div>

      {/* Central Balance Indicator */}
      <div className="space-y-1">
        <div className="flex justify-between text-[11px] text-[#969EAF]">
          <span>P1 Pin Zone</span>
          <span>Balance</span>
          <span>P2 Pin Zone</span>
        </div>
        <div className="h-3.5 w-full overflow-hidden rounded-full bg-[#32D9FF]/30">
          <div
            className="h-full bg-gradient-to-r from-[#FF174F] to-[#C60035] transition-all duration-100"
            style={{width: `${p1AdvantagePct}%`}}
          />
        </div>
      </div>

      {/* Timing Sweet-Spot Meter */}
      <div className="space-y-1.5 rounded-xl border border-white/10 bg-[#151923] p-4">
        <div className="flex justify-between text-xs text-[#D3D8E1]">
          <span>Timing Sweet-Spot</span>
          <span className="text-[#32D9FF]">{feedback}</span>
        </div>
        <div className="relative h-6 overflow-hidden rounded-full bg-[#090A0E] border border-white/10">
          {/* Good zone */}
          <div
            className="absolute inset-y-0 bg-[#FF174F]/35"
            style={{left: `${Math.max(0, sweetCenter - 16)}%`, width: '32%'}}
          />
          {/* Perfect overdrive core */}
          <div
            className="absolute inset-y-0 bg-amber-400/75"
            style={{left: `${Math.max(0, sweetCenter - 6)}%`, width: '12%'}}
          />
          {/* Moving needle */}
          <div
            className="absolute inset-y-0 w-1.5 -translate-x-1/2 rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.9)]"
            style={{left: `${needle}%`}}
          />
        </div>
        {/* Stamina bar */}
        <div className="flex items-center gap-2 pt-2 text-[11px] text-[#969EAF]">
          <span>Stamina</span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#090A0E]">
            <div
              className="h-full bg-emerald-400 transition-all"
              style={{width: `${Math.round(isP2 ? stamina.p2 : stamina.p1)}%`}}
            />
          </div>
          <span className="font-mono text-[#D3D8E1] tabular-nums">
            {Math.round(isP2 ? stamina.p2 : stamina.p1)}%
          </span>
        </div>
      </div>

      {/* Controls */}
      {phase === 'active' ? (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onPointerDown={() => performStrike(isP2 ? 'p2' : 'p1')}
            className="flex h-16 items-center justify-center gap-2 rounded-2xl bg-[#FF174F] text-sm font-bold text-white shadow-[0_0_24px_rgba(255,23,79,0.35)] transition hover:bg-[#C60035] active:scale-95"
          >
            <Zap className="h-5 w-5" />
            STRIKE NOW
          </button>
          <button
            type="button"
            onPointerDown={() => toggleGuard(isP2 ? 'p2' : 'p1', true)}
            onPointerUp={() => toggleGuard(isP2 ? 'p2' : 'p1', false)}
            onPointerLeave={() => toggleGuard(isP2 ? 'p2' : 'p1', false)}
            className={`flex h-16 items-center justify-center gap-2 rounded-2xl border text-sm font-bold transition active:scale-95 ${
              (isP2 ? guarding.p2 : guarding.p1)
                ? 'border-[#32D9FF] bg-[#32D9FF]/25 text-white'
                : 'border-white/15 bg-[#1D2330] text-[#D3D8E1] hover:border-[#32D9FF]/60'
            }`}
          >
            <Shield className="h-5 w-5 text-[#32D9FF]" />
            HOLD GUARD
          </button>
        </div>
      ) : (
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (phase === 'matchover') {
                setRounds({p1: 0, p2: 0});
                setStats({perfects: 0, blocks: 0});
              }
              startRound();
            }}
            className="flex items-center gap-2 rounded-xl bg-[#FF174F] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#C60035]"
          >
            {phase === 'matchover' ? <RotateCcw className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {phase === 'ready' ? 'Start Arena' : phase === 'roundover' ? 'Next Round' : 'Rematch'}
          </button>
        </div>
      )}
    </div>
  );
}
