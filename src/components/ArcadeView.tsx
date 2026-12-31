import React, {useMemo, useState} from 'react';
import {Gamepad2, Grid3x3, RotateCcw, Sparkles, Timer, Trophy} from 'lucide-react';
import type {ArcadeMovePacket, NavSection} from '../types';

interface ArcadeViewProps {
  arcadeState: ArcadeMovePacket | null;
  isRoomOnline: boolean;
  onArcadeMove: (board: ('' | 'X' | 'O')[], turn: 'X' | 'O', winner: '' | 'X' | 'O' | 'draw') => void;
  onArcadeReset: () => void;
  onNavigate: (section: NavSection) => void;
}

type ArcadeTab = 'ttt' | 'memory' | 'reaction' | 'sudoku';

const EMPTY_BOARD: ('' | 'X' | 'O')[] = ['', '', '', '', '', '', '', '', ''];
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

function checkWinner(board: ('' | 'X' | 'O')[]): '' | 'X' | 'O' | 'draw' {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  return board.every(Boolean) ? 'draw' : '';
}

const SYMBOLS = ['⚡', '🛰️', '🔐', '🎧', '📦', '🚀'];
function createDeck() {
  return [...SYMBOLS, ...SYMBOLS]
    .map((symbol, idx) => ({id: idx, symbol, key: Math.random()}))
    .sort((a, b) => a.key - b.key)
    .map((item, idx) => ({id: idx, symbol: item.symbol}));
}

const SUDOKU_PUZZLE: number[][] = [
  [1, 0, 0, 4],
  [0, 4, 1, 0],
  [0, 1, 4, 0],
  [4, 0, 0, 1],
];
const SUDOKU_SOLUTION: number[][] = [
  [1, 2, 3, 4],
  [3, 4, 1, 2],
  [2, 1, 4, 3],
  [4, 3, 2, 1],
];

export const ArcadeView: React.FC<ArcadeViewProps> = ({
  arcadeState,
  isRoomOnline,
  onArcadeMove,
  onArcadeReset,
  onNavigate,
}) => {
  const [tab, setTab] = useState<ArcadeTab>('ttt');

  // Tic-Tac-Toe local fallback if offline
  const [localBoard, setLocalBoard] = useState<('' | 'X' | 'O')[]>(EMPTY_BOARD);
  const [localTurn, setLocalTurn] = useState<'X' | 'O'>('X');
  const [localWinner, setLocalWinner] = useState<'' | 'X' | 'O' | 'draw'>('');

  const board = isRoomOnline && arcadeState ? arcadeState.board : localBoard;
  const turn = isRoomOnline && arcadeState ? arcadeState.turn : localTurn;
  const winner = isRoomOnline && arcadeState ? arcadeState.winner : localWinner;

  const handleTTTClick = (idx: number) => {
    if (board[idx] || winner) return;
    const next = [...board];
    next[idx] = turn;
    const win = checkWinner(next);
    const nextTurn: 'X' | 'O' = turn === 'X' ? 'O' : 'X';
    if (isRoomOnline) {
      onArcadeMove(next, nextTurn, win);
    } else {
      setLocalBoard(next);
      setLocalTurn(nextTurn);
      setLocalWinner(win);
    }
  };

  const handleTTTReset = () => {
    if (isRoomOnline) onArcadeReset();
    setLocalBoard(EMPTY_BOARD);
    setLocalTurn('X');
    setLocalWinner('');
  };

  // Memory match
  const [deck, setDeck] = useState(() => createDeck());
  const [flipped, setFlipped] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);

  const handleFlip = (idx: number) => {
    if (flipped.length === 2 || flipped.includes(idx) || matched.includes(idx)) return;
    const nextFlipped = [...flipped, idx];
    setFlipped(nextFlipped);
    if (nextFlipped.length === 2) {
      setMoves((m) => m + 1);
      const [a, b] = nextFlipped;
      if (deck[a].symbol === deck[b].symbol) {
        setMatched((m) => [...m, a, b]);
        setFlipped([]);
      } else {
        window.setTimeout(() => setFlipped([]), 650);
      }
    }
  };

  const resetMemory = () => {
    setDeck(createDeck());
    setFlipped([]);
    setMatched([]);
    setMoves(0);
  };

  // Reaction timer
  const [rxPhase, setRxPhase] = useState<'idle' | 'waiting' | 'go' | 'done' | 'early'>('idle');
  const [rxStart, setRxStart] = useState(0);
  const [rxMs, setRxMs] = useState<number | null>(null);
  const [rxBest, setRxBest] = useState<number | null>(null);
  const [rxTimerId, setRxTimerId] = useState<number | null>(null);

  const startReaction = () => {
    if (rxTimerId !== null) window.clearTimeout(rxTimerId);
    setRxPhase('waiting');
    setRxMs(null);
    const delay = 1200 + Math.random() * 2400;
    const id = window.setTimeout(() => {
      setRxPhase('go');
      setRxStart(performance.now());
    }, delay);
    setRxTimerId(id);
  };

  const tapReaction = () => {
    if (rxPhase === 'waiting') {
      if (rxTimerId !== null) window.clearTimeout(rxTimerId);
      setRxPhase('early');
      return;
    }
    if (rxPhase === 'go') {
      const elapsed = Math.round(performance.now() - rxStart);
      setRxMs(elapsed);
      setRxBest((prev) => (prev === null || elapsed < prev ? elapsed : prev));
      setRxPhase('done');
    }
  };

  // 4x4 Sudoku
  const [grid, setGrid] = useState<number[][]>(() => SUDOKU_PUZZLE.map((r) => [...r]));
  const sudokuSolved = useMemo(
    () =>
      grid.every((row, r) => row.every((val, c) => val === SUDOKU_SOLUTION[r][c])),
    [grid],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            NetBank Arcade
          </h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            Room-synced multiplayer Tic-Tac-Toe plus offline mini-games built for zero-internet breaks.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('party')}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-700 hover:bg-cyan-500/20 dark:text-[#FF174F]"
        >
          <Trophy className="h-3.5 w-3.5" />
          Open Quiz & Word Party
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            {id: 'ttt', label: 'Tic-Tac-Toe (Live)', icon: Gamepad2},
            {id: 'memory', label: 'Memory Match', icon: Sparkles},
            {id: 'reaction', label: 'Reaction Time', icon: Timer},
            {id: 'sudoku', label: 'Mini Sudoku', icon: Grid3x3},
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'border-cyan-500 bg-cyan-500 text-slate-950 shadow-sm shadow-cyan-500/30'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TIC-TAC-TOE */}
      {tab === 'ttt' && (
        <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-white/10 dark:bg-white/[0.03]">
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-600 dark:text-[#32D9FF]">
            {isRoomOnline ? 'Synced across room' : 'Offline pass-and-play mode'}
          </p>
          <p className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-white">
            {winner
              ? winner === 'draw'
                ? 'Draw!'
                : `Winner: ${winner}`
              : `Turn: ${turn}`}
          </p>
          <div className="mx-auto mt-5 grid w-64 grid-cols-3 gap-2.5">
            {board.map((cell, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleTTTClick(idx)}
                className="flex h-20 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 font-display text-3xl font-bold text-slate-900 transition hover:bg-cyan-500/10 dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
              >
                <span className={cell === 'X' ? 'text-cyan-500' : 'text-amber-400'}>{cell}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleTTTReset}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Board
          </button>
        </div>
      )}

      {/* MEMORY MATCH */}
      {tab === 'memory' && (
        <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Moves: {moves}</span>
            <span>
              Matched: {matched.length / 2} / {SYMBOLS.length}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-4 gap-2.5">
            {deck.map((card, idx) => {
              const show = flipped.includes(idx) || matched.includes(idx);
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => handleFlip(idx)}
                  className={`flex h-16 items-center justify-center rounded-xl border text-2xl transition ${
                    show
                      ? 'border-cyan-500/50 bg-cyan-500/15'
                      : 'border-slate-200 bg-slate-100 hover:bg-slate-200 dark:border-white/10 dark:bg-white/[0.06] dark:hover:bg-white/[0.1]'
                  }`}
                >
                  {show ? card.symbol : '?'}
                </button>
              );
            })}
          </div>
          {matched.length === deck.length && (
            <p className="mt-4 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
              All pairs matched in {moves} moves!
            </p>
          )}
          <button
            type="button"
            onClick={resetMemory}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-white/10 dark:text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Shuffle Deck
          </button>
        </div>
      )}

      {/* REACTION TIMER */}
      {tab === 'reaction' && (
        <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-white/10 dark:bg-white/[0.03]">
          <button
            type="button"
            onClick={rxPhase === 'waiting' || rxPhase === 'go' ? tapReaction : startReaction}
            className={`flex h-44 w-full flex-col items-center justify-center rounded-2xl border-2 text-white transition ${
              rxPhase === 'waiting'
                ? 'border-amber-400 bg-amber-500'
                : rxPhase === 'go'
                  ? 'border-emerald-400 bg-emerald-500'
                  : rxPhase === 'early'
                    ? 'border-red-400 bg-red-500'
                    : 'border-cyan-400 bg-cyan-600 hover:bg-cyan-500'
            }`}
          >
            <span className="font-display text-2xl font-bold">
              {rxPhase === 'idle' && 'Tap to Start'}
              {rxPhase === 'waiting' && 'Wait for Green...'}
              {rxPhase === 'go' && 'TAP NOW!'}
              {rxPhase === 'early' && 'Too Early! Tap to Retry'}
              {rxPhase === 'done' && `${rxMs} ms — Tap Again`}
            </span>
          </button>
          {rxBest !== null && (
            <p className="mt-4 text-xs font-semibold text-slate-600 dark:text-slate-300">
              Best reaction this session: <span className="font-mono text-cyan-500">{rxBest} ms</span>
            </p>
          )}
        </div>
      )}

      {/* MINI 4x4 SUDOKU */}
      {tab === 'sudoku' && (
        <div className="mx-auto max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-white/10 dark:bg-white/[0.03]">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Fill rows, columns, and 2×2 boxes with digits 1–4.
          </p>
          <div className="mx-auto mt-4 grid w-56 grid-cols-4 gap-2">
            {grid.map((row, r) =>
              row.map((val, c) => {
                const locked = SUDOKU_PUZZLE[r][c] !== 0;
                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      const next = grid.map((rw) => [...rw]);
                      next[r][c] = (next[r][c] % 4) + 1;
                      setGrid(next);
                    }}
                    className={`flex h-12 items-center justify-center rounded-xl border font-mono text-lg font-bold ${
                      locked
                        ? 'border-slate-300 bg-slate-200 text-slate-700 dark:border-white/15 dark:bg-white/10 dark:text-slate-200'
                        : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-700 hover:bg-cyan-500/20 dark:text-[#FF174F]'
                    }`}
                  >
                    {val || ''}
                  </button>
                );
              }),
            )}
          </div>
          {sudokuSolved && (
            <p className="mt-4 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
              Solved! Great work.
            </p>
          )}
          <button
            type="button"
            onClick={() => setGrid(SUDOKU_PUZZLE.map((r) => [...r]))}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-white/10 dark:text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Puzzle
          </button>
        </div>
      )}
    </div>
  );
};
