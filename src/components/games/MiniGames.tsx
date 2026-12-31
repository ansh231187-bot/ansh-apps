import {useEffect, useRef, useState} from 'react';
import {Play, RotateCcw} from 'lucide-react';
import type {GameRoomSession} from '../../types';

interface SharedGameProps {
  onMatchEnd: (outcome: 'win' | 'loss' | 'draw', score: number) => void;
  myPeerId?: string;
  roomSession?: GameRoomSession | null;
  onSyncState?: (state: Record<string, unknown>) => void;
}

/* ---------------- 1. TIC-TAC-TOE (Best of 3 + Multiplayer Sync) ---------------- */
const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkWinner(board: ('' | 'X' | 'O')[]): {winner: '' | 'X' | 'O' | 'draw'; line: number[]} {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return {winner: board[a], line: [a, b, c]};
    }
  }
  if (board.every(Boolean)) return {winner: 'draw', line: []};
  return {winner: '', line: []};
}

export function TicTacToeGame({onMatchEnd, myPeerId, roomSession, onSyncState}: SharedGameProps) {
  const [board, setBoard] = useState<('' | 'X' | 'O')[]>(Array(9).fill(''));
  const [turn, setTurn] = useState<'X' | 'O'>('X');
  const [scores, setScores] = useState({X: 0, O: 0, draws: 0});
  const [roundHistory, setRoundHistory] = useState<string[]>([]);
  const lastRemoteRef = useRef(0);

  const isMulti = Boolean(roomSession && roomSession.gameId === 'tictactoe' && roomSession.players.length >= 2);
  const myMark: 'X' | 'O' | 'both' = isMulti && roomSession ? (roomSession.hostId === myPeerId ? 'X' : 'O') : 'both';

  useEffect(() => {
    if (!roomSession || roomSession.gameId !== 'tictactoe') return;
    if (roomSession.updatedAt <= lastRemoteRef.current) return;
    lastRemoteRef.current = roomSession.updatedAt;
    const remoteBoard = roomSession.state?.board;
    if (Array.isArray(remoteBoard) && remoteBoard.length === 9) {
      setBoard(remoteBoard as ('' | 'X' | 'O')[]);
      setTurn(roomSession.state?.turn === 'O' ? 'O' : 'X');
    }
  }, [roomSession]);

  const {winner, line} = checkWinner(board);

  const handleCell = (i: number) => {
    if (winner || board[i]) return;
    if (myMark !== 'both' && turn !== myMark) return;
    const next = [...board];
    next[i] = turn;
    const res = checkWinner(next);
    const nextTurn = turn === 'X' ? 'O' : 'X';
    setBoard(next);
    setTurn(nextTurn);
    if (isMulti && onSyncState) onSyncState({board: next, turn: nextTurn});

    if (res.winner) {
      if (res.winner === 'draw') {
        setScores((s) => ({...s, draws: s.draws + 1}));
        setRoundHistory((h) => ['Draw', ...h.slice(0, 7)]);
        onMatchEnd('draw', 10);
      } else {
        const w = res.winner as 'X' | 'O';
        setScores((s) => ({...s, [w]: s[w] + 1}));
        setRoundHistory((h) => [`${w} won`, ...h.slice(0, 7)]);
        onMatchEnd(myMark === 'both' || w === myMark ? 'win' : 'loss', 30);
      }
    }
  };

  const nextRound = () => {
    const empty = Array(9).fill('') as ('' | 'X' | 'O')[];
    setBoard(empty);
    setTurn('X');
    if (isMulti && onSyncState) onSyncState({board: empty, turn: 'X'});
  };

  const seriesWinner = scores.X >= 2 ? 'Player X wins Best-of-3!' : scores.O >= 2 ? 'Player O wins Best-of-3!' : null;

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex w-full max-w-md items-center justify-between rounded-xl border border-white/10 bg-[#1D2330] px-4 py-3 text-xs tabular-nums">
        <span className="font-semibold text-[#FF174F]">X: {scores.X}</span>
        <span className="text-[#969EAF]">Draws: {scores.draws}</span>
        <span className="font-semibold text-[#32D9FF]">O: {scores.O}</span>
      </div>

      <p className="text-sm font-medium text-white">
        {seriesWinner
          ? seriesWinner
          : winner === 'draw'
            ? 'Round ended in a draw!'
            : winner
              ? `Player ${winner} wins this round!`
              : `Turn: ${turn}${myMark !== 'both' ? ` (You are ${myMark})` : ''}`}
      </p>

      <div className="grid w-full max-w-xs grid-cols-3 gap-2.5">
        {board.map((cell, idx) => {
          const lit = line.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleCell(idx)}
              className={`aspect-square rounded-2xl border text-4xl font-bold transition ${
                lit
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                  : 'border-white/10 bg-[#1D2330] hover:border-[#FF174F]/60'
              } ${cell === 'X' ? 'text-[#FF174F]' : 'text-[#32D9FF]'}`}
            >
              {cell}
            </button>
          );
        })}
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={nextRound}
          className="flex items-center gap-1.5 rounded-xl bg-[#FF174F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C60035]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Next Round
        </button>
        <button
          type="button"
          onClick={() => {
            setScores({X: 0, O: 0, draws: 0});
            setRoundHistory([]);
            nextRound();
          }}
          className="rounded-xl border border-white/10 bg-[#1D2330] px-4 py-2 text-xs font-medium text-[#D3D8E1]"
        >
          Reset Match
        </button>
      </div>

      {roundHistory.length > 0 && (
        <div className="flex flex-wrap justify-center gap-2 text-[11px] text-[#969EAF]">
          {roundHistory.map((h, i) => (
            <span key={i}>{h}{i < roundHistory.length - 1 ? ' ·' : ''}</span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------- 2. WHACK-A-MOLE (Cartoon SVG Moles, Golden Bonus, Decoy Hazard & Streak) ---------------- */
type MoleKind = 'normal' | 'golden' | 'decoy';

function CartoonMoleIcon({kind}: {kind: MoleKind}) {
  if (kind === 'decoy') {
    return (
      <svg viewBox="0 0 64 64" className="h-14 w-14" aria-hidden="true">
        <circle cx="32" cy="34" r="20" fill="#2A1219" stroke="#FF174F" strokeWidth="3.5" />
        <path d="M23 25 L41 43 M41 25 L23 43" stroke="#FF174F" strokeWidth="4.5" strokeLinecap="round" />
      </svg>
    );
  }
  const fur = kind === 'golden' ? '#FBBF24' : '#9B6B4F';
  const rim = kind === 'golden' ? '#FFFBEB' : '#32D9FF';
  return (
    <svg viewBox="0 0 64 64" className="h-14 w-14" aria-hidden="true">
      {/* Body popping up */}
      <ellipse cx="32" cy="40" rx="20" ry="22" fill={fur} stroke={kind === 'golden' ? '#F59E0B' : '#5C3A28'} strokeWidth="2.5" />
      {/* Goggles */}
      <rect x="14" y="22" width="36" height="12" rx="6" fill="#151923" />
      <circle cx="24" cy="28" r="6" fill={rim} />
      <circle cx="40" cy="28" r="6" fill={rim} />
      <circle cx="24" cy="28" r="2.6" fill="#050609" />
      <circle cx="40" cy="28" r="2.6" fill="#050609" />
      {/* Nose & cheerful teeth */}
      <ellipse cx="32" cy="39" rx="5" ry="3.5" fill="#FF174F" />
      <rect x="27" y="45" width="4.5" height="5" rx="1" fill="#FFFFFF" />
      <rect x="32.5" y="45" width="4.5" height="5" rx="1" fill="#FFFFFF" />
    </svg>
  );
}

export function WhackAMoleGame({onMatchEnd}: SharedGameProps) {
  const [difficulty, setDifficulty] = useState<'easy' | 'normal' | 'hard'>('normal');
  const [mode2P, setMode2P] = useState(false);
  const [turn, setTurn] = useState<'p1' | 'p2'>('p1');
  const [active, setActive] = useState(false);
  const [timeLeft, setTimeLeft] = useState(25);
  const [scores, setScores] = useState({p1: 0, p2: 0});
  const [combo, setCombo] = useState(0);
  const [mole, setMole] = useState<{idx: number; kind: MoleKind} | null>(null);
  const [finished, setFinished] = useState(false);

  const speedMs = difficulty === 'easy' ? 1050 : difficulty === 'normal' ? 760 : 540;

  useEffect(() => {
    if (!active) return;
    if (timeLeft <= 0) {
      setActive(false);
      setMole(null);
      if (mode2P && turn === 'p1') {
        setTurn('p2');
        setTimeLeft(25);
        setCombo(0);
        return;
      }
      setFinished(true);
      onMatchEnd(!mode2P || scores.p1 >= scores.p2 ? 'win' : 'loss', Math.max(scores.p1, scores.p2));
      return;
    }
    const timer = window.setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [active, timeLeft, mode2P, turn, scores, onMatchEnd]);

  useEffect(() => {
    if (!active) return;
    const pop = window.setInterval(() => {
      const roll = Math.random();
      const kind: MoleKind = roll > 0.84 ? 'golden' : roll < 0.17 ? 'decoy' : 'normal';
      setMole({idx: Math.floor(Math.random() * 9), kind});
    }, speedMs);
    return () => window.clearInterval(pop);
  }, [active, speedMs]);

  const start = (nextTurn: 'p1' | 'p2' = 'p1') => {
    if (nextTurn === 'p1') setScores({p1: 0, p2: 0});
    setTurn(nextTurn);
    setCombo(0);
    setTimeLeft(25);
    setFinished(false);
    setActive(true);
  };

  const whack = (idx: number) => {
    if (!active || !mole || mole.idx !== idx) return;
    if (mole.kind === 'decoy') {
      setScores((s) => ({...s, [turn]: Math.max(0, s[turn] - 2)}));
      setCombo(0);
    } else {
      const nextCombo = combo + 1;
      const mult = nextCombo >= 5 ? 2 : 1;
      const pts = (mole.kind === 'golden' ? 3 : 1) * mult;
      setScores((s) => ({...s, [turn]: s[turn] + pts}));
      setCombo(nextCombo);
    }
    setMole(null);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex w-full max-w-md flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#1D2330] px-4 py-2.5 text-xs">
        <div className="flex gap-1">
          {(['easy', 'normal', 'hard'] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              disabled={active}
              onClick={() => setDifficulty(lvl)}
              className={`rounded-lg px-2 py-1 capitalize ${
                difficulty === lvl ? 'bg-[#FF174F] text-white' : 'bg-[#151923] text-[#969EAF]'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1.5 text-[#D3D8E1]">
          <input
            type="checkbox"
            disabled={active}
            checked={mode2P}
            onChange={(e) => setMode2P(e.target.checked)}
            className="accent-[#FF174F]"
          />
          2P Mode
        </label>
        <span className="font-mono text-sm font-bold text-white tabular-nums">{timeLeft}s</span>
      </div>

      <div className="flex flex-wrap justify-center gap-5 text-xs font-semibold tabular-nums">
        <span className="text-[#FF174F]">P1: {scores.p1}</span>
        {mode2P && <span className="text-[#32D9FF]">P2: {scores.p2}</span>}
        <span className="text-amber-300">Streak: {combo}{combo >= 5 ? ' (x2!)' : ''}</span>
      </div>

      <div className="grid w-full max-w-sm grid-cols-3 gap-3">
        {Array.from({length: 9}).map((_, idx) => {
          const isUp = mole?.idx === idx;
          return (
            <button
              key={idx}
              type="button"
              onPointerDown={() => whack(idx)}
              className={`aspect-square rounded-2xl border transition flex items-center justify-center select-none ${
                isUp
                  ? mole.kind === 'golden'
                    ? 'border-amber-300 bg-amber-400/20 scale-105'
                    : mole.kind === 'decoy'
                      ? 'border-[#FF174F] bg-[#FF174F]/20 scale-105'
                      : 'border-[#32D9FF] bg-[#32D9FF]/15 scale-105'
                  : 'border-white/10 bg-[#090A0E]'
              }`}
              aria-label={isUp ? `Mole ${mole.kind}` : 'Empty hole'}
            >
              {isUp ? <CartoonMoleIcon kind={mole.kind} /> : <span className="h-4 w-12 rounded-full bg-[#151923]" />}
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-[#969EAF]">
        Tap brown/cyan moles (+1) and golden moles (+3). Avoid red X decoys (-2)!
      </p>

      {!active && mode2P && turn === 'p2' && !finished && (
        <button
          type="button"
          onClick={() => start('p2')}
          className="rounded-xl bg-[#32D9FF] px-5 py-2 text-xs font-bold text-[#050609]"
        >
          Start Player 2 Turn
        </button>
      )}

      {finished && (
        <p className="text-sm font-semibold text-emerald-300">
          {mode2P
            ? scores.p1 === scores.p2
              ? 'Tie match!'
              : scores.p1 > scores.p2
                ? `Player 1 wins (${scores.p1} vs ${scores.p2})!`
                : `Player 2 wins (${scores.p2} vs ${scores.p1})!`
            : `Score: ${scores.p1} points!`}
        </p>
      )}

      <button
        type="button"
        onClick={() => start('p1')}
        className="flex items-center gap-2 rounded-xl bg-[#FF174F] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#C60035]"
      >
        <Play className="h-3.5 w-3.5" />
        {finished ? 'Rematch' : 'Start Whack-a-Mole'}
      </button>
    </div>
  );
}
