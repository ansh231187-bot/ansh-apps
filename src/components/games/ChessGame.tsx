import {useEffect, useMemo, useRef, useState} from 'react';
import {Chess, type Square} from 'chess.js';
import {RotateCcw, Undo2, Trophy, Clock} from 'lucide-react';
import type {GameRoomSession} from '../../types';

const UNICODE_PIECES: Record<string, string> = {
  wp: '♙',
  wn: '♘',
  wb: '♗',
  wr: '♖',
  wq: '♕',
  wk: '♔',
  bp: '♟',
  bn: '♞',
  bb: '♝',
  br: '♜',
  bq: '♛',
  bk: '♚',
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

interface ChessGameProps {
  myPeerId: string;
  myName: string;
  roomSession: GameRoomSession | null;
  onSyncState?: (state: Record<string, unknown>) => void;
  onMatchEnd: (outcome: 'win' | 'loss' | 'draw', score: number) => void;
}

export function ChessGame({
  myPeerId,
  myName,
  roomSession,
  onSyncState,
  onMatchEnd,
}: ChessGameProps) {
  const [fen, setFen] = useState<string>(() => new Chess().fen());
  const [selected, setSelected] = useState<Square | null>(null);
  const [promotionPending, setPromotionPending] = useState<{from: Square; to: Square} | null>(null);
  const [whiteTime, setWhiteTime] = useState(300);
  const [blackTime, setBlackTime] = useState(300);
  const [history, setHistory] = useState<string[]>([]);
  const [recordedOutcome, setRecordedOutcome] = useState(false);
  const lastRemoteUpdateRef = useRef<number>(0);

  const isMultiplayer = Boolean(roomSession && roomSession.gameId === 'chess' && roomSession.players.length >= 2);
  const myColor: 'w' | 'b' | 'both' = useMemo(() => {
    if (!isMultiplayer || !roomSession) return 'both';
    return roomSession.hostId === myPeerId ? 'w' : 'b';
  }, [isMultiplayer, roomSession, myPeerId]);

  const chess = useMemo(() => {
    const g = new Chess();
    try {
      g.load(fen);
    } catch {
      // fallback to starting position
    }
    return g;
  }, [fen]);

  // Apply remote room moves
  useEffect(() => {
    if (!roomSession || roomSession.gameId !== 'chess') return;
    if (roomSession.updatedAt <= lastRemoteUpdateRef.current) return;
    lastRemoteUpdateRef.current = roomSession.updatedAt;
    const remoteFen = roomSession.state?.fen;
    const remoteHist = roomSession.state?.history;
    if (typeof remoteFen === 'string' && remoteFen !== fen) {
      setFen(remoteFen);
      setSelected(null);
      setPromotionPending(null);
      if (Array.isArray(remoteHist)) {
        setHistory(remoteHist.filter((h): h is string => typeof h === 'string'));
      }
      if (roomSession.state?.reset === true) {
        setWhiteTime(300);
        setBlackTime(300);
        setRecordedOutcome(false);
      }
    }
  }, [roomSession, fen]);

  // Turn countdown timer
  useEffect(() => {
    if (chess.isGameOver() || history.length === 0) return;
    const timer = window.setInterval(() => {
      if (chess.turn() === 'w') {
        setWhiteTime((t) => Math.max(0, t - 1));
      } else {
        setBlackTime((t) => Math.max(0, t - 1));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [chess, history.length]);

  // Detect end of game and record stat once
  useEffect(() => {
    if (recordedOutcome) return;
    const timeOutWinner = whiteTime === 0 ? 'b' : blackTime === 0 ? 'w' : null;
    if (chess.isCheckmate()) {
      const winner = chess.turn() === 'w' ? 'b' : 'w';
      setRecordedOutcome(true);
      if (myColor === 'both' || winner === myColor) onMatchEnd('win', Math.max(10, 100 - history.length));
      else onMatchEnd('loss', 0);
    } else if (chess.isDraw() || chess.isStalemate()) {
      setRecordedOutcome(true);
      onMatchEnd('draw', 25);
    } else if (timeOutWinner) {
      setRecordedOutcome(true);
      if (myColor === 'both' || timeOutWinner === myColor) onMatchEnd('win', 50);
      else onMatchEnd('loss', 0);
    }
  }, [chess, whiteTime, blackTime, recordedOutcome, myColor, history.length, onMatchEnd]);

  const legalTargets = useMemo(() => {
    if (!selected) return new Set<string>();
    const moves = chess.moves({square: selected, verbose: true});
    return new Set(moves.map((m) => m.to));
  }, [chess, selected]);

  const executeMove = (from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') => {
    const next = new Chess(fen);
    try {
      const res = next.move({from, to, promotion});
      if (!res) return false;
      const newHist = [...history, res.san];
      setFen(next.fen());
      setHistory(newHist);
      setSelected(null);
      setPromotionPending(null);
      if (isMultiplayer && onSyncState) {
        onSyncState({fen: next.fen(), history: newHist, lastMove: res.san, reset: false});
      }
      return true;
    } catch {
      return false;
    }
  };

  const handleSquareClick = (sq: Square) => {
    if (chess.isGameOver() || whiteTime === 0 || blackTime === 0) return;
    if (myColor !== 'both' && chess.turn() !== myColor) return;

    const piece = chess.get(sq);
    if (selected) {
      if (selected === sq) {
        setSelected(null);
        return;
      }
      if (legalTargets.has(sq)) {
        const movingPiece = chess.get(selected);
        const isPromo =
          movingPiece?.type === 'p' &&
          ((movingPiece.color === 'w' && sq[1] === '8') || (movingPiece.color === 'b' && sq[1] === '1'));
        if (isPromo) {
          setPromotionPending({from: selected, to: sq});
          return;
        }
        executeMove(selected, sq);
        return;
      }
    }
    if (piece && piece.color === chess.turn()) {
      setSelected(sq);
    }
  };

  const handleUndo = () => {
    if (isMultiplayer || history.length === 0) return;
    const g = new Chess();
    const keep = history.slice(0, -1);
    for (const san of keep) {
      g.move(san);
    }
    setFen(g.fen());
    setHistory(keep);
    setSelected(null);
    setRecordedOutcome(false);
  };

  const handleRematch = () => {
    const startFen = new Chess().fen();
    setFen(startFen);
    setHistory([]);
    setSelected(null);
    setPromotionPending(null);
    setWhiteTime(300);
    setBlackTime(300);
    setRecordedOutcome(false);
    if (isMultiplayer && onSyncState) {
      onSyncState({fen: startFen, history: [], reset: true});
    }
  };

  const fmtClock = (sec: number) =>
    `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  const statusText = useMemo(() => {
    if (whiteTime === 0) return 'Black wins on time!';
    if (blackTime === 0) return 'White wins on time!';
    if (chess.isCheckmate()) return `Checkmate! ${chess.turn() === 'w' ? 'Black' : 'White'} wins.`;
    if (chess.isStalemate()) return 'Draw by stalemate.';
    if (chess.isDraw()) return 'Draw (insufficient material / repetition / 50-move).';
    if (chess.inCheck()) return `${chess.turn() === 'w' ? 'White' : 'Black'} is in CHECK!`;
    return `${chess.turn() === 'w' ? 'White' : 'Black'} to move`;
  }, [chess, whiteTime, blackTime]);

  const ranksToRender = myColor === 'b' ? [...RANKS].reverse() : RANKS;
  const filesToRender = myColor === 'b' ? [...FILES].reverse() : FILES;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="flex flex-col items-center lg:col-span-7">
        {/* Top player bar */}
        <div className="mb-3 flex w-full max-w-[448px] items-center justify-between rounded-xl border border-[#2A3142] bg-[#1D2330] px-4 py-2">
          <div className="text-xs font-medium text-[#D3D8E1]">
            {myColor === 'b' ? `White (${roomSession?.players.find((p) => p.id !== myPeerId)?.name || 'Opponent'})` : `Black ${isMultiplayer ? `(${roomSession?.players.find((p) => p.id !== myPeerId)?.name || 'Opponent'})` : '(Local)'}`}
          </div>
          <div className="flex items-center gap-1.5 font-mono text-sm font-semibold text-white">
            <Clock className="h-3.5 w-3.5 text-[#32D9FF]" />
            {fmtClock(myColor === 'b' ? whiteTime : blackTime)}
          </div>
        </div>

        {/* 8x8 Chessboard */}
        <div className="relative grid w-full max-w-[448px] aspect-square grid-cols-8 overflow-hidden rounded-xl border-2 border-[#FF174F]/40 shadow-2xl">
          {ranksToRender.map((rank, rIdx) =>
            filesToRender.map((file, fIdx) => {
              const sq = `${file}${rank}` as Square;
              const isDark = (rIdx + fIdx) % 2 === 1;
              const piece = chess.get(sq);
              const isSelected = selected === sq;
              const isTarget = legalTargets.has(sq);
              const isKingInCheck =
                chess.inCheck() && piece?.type === 'k' && piece.color === chess.turn();

              return (
                <button
                  key={sq}
                  type="button"
                  onClick={() => handleSquareClick(sq)}
                  className={`relative flex items-center justify-center text-3xl sm:text-4xl select-none transition-colors ${
                    isKingInCheck
                      ? 'bg-red-600/80'
                      : isSelected
                        ? 'bg-[#FF174F]/55'
                        : isDark
                          ? 'bg-[#1D2332]'
                          : 'bg-[#364056]'
                  }`}
                  aria-label={`Square ${sq}`}
                >
                  {piece && (
                    <span
                      className={
                        piece.color === 'w'
                          ? 'drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] text-white'
                          : 'text-[#050609] drop-shadow-[0_0_2px_rgba(255,255,255,0.45)]'
                      }
                    >
                      {UNICODE_PIECES[`${piece.color}${piece.type}`]}
                    </span>
                  )}
                  {isTarget && !piece && (
                    <span className="h-3 w-3 rounded-full bg-[#32D9FF]/70" />
                  )}
                  {isTarget && piece && (
                    <span className="absolute inset-0.5 rounded-full border-2 border-[#FF174F]/85" />
                  )}
                </button>
              );
            }),
          )}

          {promotionPending && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#050609]/80 backdrop-blur-sm">
              <div className="rounded-2xl border border-[#FF174F]/50 bg-[#151923] p-4 text-center">
                <p className="mb-3 text-xs font-semibold text-white uppercase">Promote pawn to</p>
                <div className="flex gap-2">
                  {(['q', 'r', 'b', 'n'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => executeMove(promotionPending.from, promotionPending.to, p)}
                      className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#2A3142] bg-[#1D2330] text-3xl text-white hover:border-[#FF174F]"
                    >
                      {UNICODE_PIECES[`${chess.turn()}${p}`]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom player bar */}
        <div className="mt-3 flex w-full max-w-[448px] items-center justify-between rounded-xl border border-[#2A3142] bg-[#1D2330] px-4 py-2">
          <div className="text-xs font-medium text-[#D3D8E1]">
            {myColor === 'b' ? `Black (${myName})` : `White (${isMultiplayer ? myName : 'Local'})`}
          </div>
          <div className="flex items-center gap-1.5 font-mono text-sm font-semibold text-white">
            <Clock className="h-3.5 w-3.5 text-[#FF174F]" />
            {fmtClock(myColor === 'b' ? blackTime : whiteTime)}
          </div>
        </div>
      </div>

      {/* Controls & History */}
      <div className="flex flex-col gap-4 lg:col-span-5">
        <div className="rounded-2xl border border-[#2A3142] bg-[#1D2330] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#969EAF] uppercase">
            <Trophy className="h-4 w-4 text-[#FF174F]" />
            Match Status
          </div>
          <p className="mt-2 text-sm font-medium text-white">{statusText}</p>
          <p className="mt-1 text-xs text-[#969EAF]">
            {isMultiplayer
              ? `Live room sync active — you play as ${myColor === 'w' ? 'White' : 'Black'}.`
              : 'Pass-and-play local chess with full official rules.'}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {!isMultiplayer && (
              <button
                type="button"
                onClick={handleUndo}
                disabled={history.length === 0}
                className="flex items-center gap-1.5 rounded-xl border border-[#2A3142] bg-[#151923] px-3 py-2 text-xs font-medium text-[#D3D8E1] hover:border-[#32D9FF]/50 disabled:opacity-40"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Undo
              </button>
            )}
            <button
              type="button"
              onClick={handleRematch}
              className="flex items-center gap-1.5 rounded-xl bg-[#FF174F] px-3 py-2 text-xs font-semibold text-white hover:bg-[#C60035]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Rematch
            </button>
          </div>
        </div>

        <div className="flex-1 rounded-2xl border border-[#2A3142] bg-[#1D2330] p-4">
          <h4 className="text-xs font-semibold tracking-wider text-[#969EAF] uppercase">
            Move History ({history.length})
          </h4>
          <div className="mt-3 max-h-60 overflow-y-auto grid grid-cols-2 gap-1.5 text-xs font-mono text-[#D3D8E1]">
            {history.length === 0 ? (
              <p className="col-span-2 text-[#667085] font-sans">No moves yet.</p>
            ) : (
              history.map((san, idx) => (
                <div
                  key={`${idx}-${san}`}
                  className="rounded-lg bg-[#151923] px-2.5 py-1 flex items-center justify-between"
                >
                  <span className="text-[#667085]">{Math.floor(idx / 2) + 1}{idx % 2 === 0 ? '.' : '...'}</span>
                  <span>{san}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
