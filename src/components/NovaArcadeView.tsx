import {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Gamepad2,
  Play,
  QrCode,
  Send,
  Trophy,
  Users,
} from 'lucide-react';
import QRCode from 'qrcode';
import type {ConnectedPeerMeta, GameInvitePacket, GameRoomSession} from '../types';
import type {GameStat, NovaGameId} from '../services/authService';
import {ChessGame} from './games/ChessGame';
import {ArmWrestlingArena} from './games/ArmWrestlingArena';
import {ArcadeRacingGame} from './games/ArcadeRacingGame';
import {ShootingDuelArena} from './games/ShootingDuelArena';
import {TicTacToeGame, WhackAMoleGame} from './games/MiniGames';
import chessBanner from '../assets/images/arcade_chess_banner_1798437039791.jpg';
import armBanner from '../assets/images/arcade_arm_banner_1798439001170.jpg';
import racingBanner from '../assets/images/arcade_racing_banner_1798438999544.jpg';
import duelBanner from '../assets/images/arcade_duel_banner_1798437040385.jpg';
import moleBanner from '../assets/images/arcade_mole_banner_1798438999938.jpg';

type GameCategory = 'All' | 'Strategy' | 'Racing' | 'Reaction' | 'Arcade';

interface GameCardMeta {
  id: NovaGameId;
  title: string;
  tagline: string;
  category: Exclude<GameCategory, 'All'>;
  players: string;
  multiplayer: boolean;
  banner?: string;
}

const SIX_GAMES: GameCardMeta[] = [
  {
    id: 'chess',
    title: 'Chess',
    tagline: 'Official rules with castling, en passant, promotion, timers & live room sync.',
    category: 'Strategy',
    players: '2 Players / Room',
    multiplayer: true,
    banner: chessBanner,
  },
  {
    id: 'tictactoe',
    title: 'Tic-Tac-Toe',
    tagline: 'Fast best-of-3 strategy grid with winning highlight & room sync.',
    category: 'Strategy',
    players: '2 Players / Room',
    multiplayer: true,
  },
  {
    id: 'armwrestling',
    title: 'Arm Wrestling: Strength Arena',
    tagline: 'Timing sweet-spot strikes, stamina management & guard strategy across 3 rounds.',
    category: 'Arcade',
    players: '1–2 Players / Room',
    multiplayer: true,
    banner: armBanner,
  },
  {
    id: 'taprace',
    title: 'Arcade Racing',
    tagline: 'Steer, accelerate & brake across 2 tracks, dodge hazards & chase 3-lap records.',
    category: 'Racing',
    players: '1–2 Players / Room',
    multiplayer: true,
    banner: racingBanner,
  },
  {
    id: 'shootingduel',
    title: 'Shooting Duel: Target Arena',
    tagline: 'Aim at moving geometric energy orbs, avoid shields & build x5 precision streaks.',
    category: 'Reaction',
    players: '1–2 Players',
    multiplayer: false,
    banner: duelBanner,
  },
  {
    id: 'whackamole',
    title: 'Whack-a-Mole',
    tagline: 'Reaction challenge with cartoon moles, golden bonuses, decoys & x2 streaks.',
    category: 'Reaction',
    players: '1–2 Players',
    multiplayer: false,
    banner: moleBanner,
  },
];

const CATEGORIES: GameCategory[] = ['All', 'Strategy', 'Racing', 'Reaction', 'Arcade'];

interface NovaArcadeViewProps {
  myPeerId: string;
  myName: string;
  peers: ConnectedPeerMeta[];
  gameStats: Record<NovaGameId, GameStat>;
  activeGameId: NovaGameId | null;
  roomSession: GameRoomSession | null;
  incomingInvite: GameInvitePacket | null;
  onSelectGame: (id: NovaGameId | null) => void;
  onRecordMatch: (gameId: NovaGameId, outcome: 'win' | 'loss' | 'draw', score: number) => void;
  onCreateOrJoinRoom: (gameRoomId: string, gameId: NovaGameId, ready: boolean) => void;
  onSendGameState: (gameRoomId: string, gameId: NovaGameId, state: Record<string, unknown>) => void;
  onSendInvite: (gameId: NovaGameId, toPeerId: string, gameRoomId: string) => void;
  onAcceptInvite: (invite: GameInvitePacket) => void;
  onDismissInvite: () => void;
}

export function NovaArcadeView({
  myPeerId,
  myName,
  peers,
  gameStats,
  activeGameId,
  roomSession,
  incomingInvite,
  onSelectGame,
  onRecordMatch,
  onCreateOrJoinRoom,
  onSendGameState,
  onSendInvite,
  onAcceptInvite,
  onDismissInvite,
}: NovaArcadeViewProps) {
  const [filter, setFilter] = useState<GameCategory>('All');
  const [joinCode, setJoinCode] = useState('');
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [showRoomQr, setShowRoomQr] = useState(false);

  const selectedMeta = SIX_GAMES.find((g) => g.id === activeGameId) || null;
  const connectedPeers = peers.filter((p) => p.state === 'connected' || p.channelOpen);
  const visibleGames = useMemo(
    () => (filter === 'All' ? SIX_GAMES : SIX_GAMES.filter((g) => g.category === filter)),
    [filter],
  );

  useEffect(() => {
    if (!roomSession?.gameRoomId || !showRoomQr) return;
    QRCode.toDataURL(
      JSON.stringify({type: 'obsidianx_game_room', gameRoomId: roomSession.gameRoomId, gameId: roomSession.gameId}),
      {width: 180, margin: 1},
    )
      .then(setQrUrl)
      .catch(() => setQrUrl(null));
  }, [roomSession, showRoomQr]);

  const handleHostRoom = (gameId: NovaGameId) => {
    const code = `OXG-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    onCreateOrJoinRoom(code, gameId, true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#FF174F]/30 bg-[#151923] p-5">
        <div className="flex items-center gap-3">
          {selectedMeta && (
            <button
              type="button"
              onClick={() => onSelectGame(null)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#1D2330] text-[#D3D8E1] hover:border-[#FF174F]/60 hover:text-white"
              aria-label="Back to NOVA Arcade"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <Gamepad2 className="h-5 w-5 text-[#FF174F]" />
              <h1 className="text-xl font-semibold text-white">
                {selectedMeta ? selectedMeta.title : 'NOVA Arcade'}
              </h1>
            </div>
            <p className="mt-0.5 text-sm text-[#969EAF]">
              {selectedMeta
                ? selectedMeta.tagline
                : 'Six distinct games in one unified OBSIDIAN X arena — strategy, racing, timing & precision.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#D3D8E1] tabular-nums">
          <Trophy className="h-4 w-4 text-amber-400" />
          <span>
            Matches:{' '}
            {(Object.keys(gameStats) as NovaGameId[]).reduce((s, k) => s + gameStats[k].matchesPlayed, 0)}
          </span>
        </div>
      </div>

      {/* Incoming Invite Banner */}
      {incomingInvite && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#32D9FF]/50 bg-[#32D9FF]/10 p-4">
          <div className="text-sm text-white">
            <span className="font-semibold text-[#32D9FF]">{incomingInvite.fromPeerName}</span> invited you to play{' '}
            <span className="font-semibold capitalize">{incomingInvite.gameId}</span> (Room {incomingInvite.gameRoomId}).
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onAcceptInvite(incomingInvite)}
              className="rounded-xl bg-[#32D9FF] px-3 py-1.5 text-xs font-bold text-[#050609]"
            >
              Accept &amp; Join
            </button>
            <button
              type="button"
              onClick={onDismissInvite}
              className="rounded-xl border border-white/10 bg-[#1D2330] px-3 py-1.5 text-xs text-[#D3D8E1]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {!activeGameId ? (
        <>
          {/* Category Filters */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#090A0E] p-1 border border-white/10 w-fit">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap ${
                  filter === cat
                    ? 'bg-[#FF174F] text-white'
                    : 'text-[#969EAF] hover:text-white'
                }`}
              >
                {cat === 'All' ? 'All Games' : cat}
              </button>
            ))}
          </div>

          {/* 6 Game Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visibleGames.map((game) => {
              const stat = gameStats[game.id];
              return (
                <div
                  key={game.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#151923] transition hover:border-[#FF174F]/60"
                >
                  <div className="relative h-40 w-full overflow-hidden bg-[#090A0E]">
                    {game.banner ? (
                      <img
                        src={game.banner}
                        alt={game.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover opacity-85 transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center bg-gradient-to-br from-[#1D2330] via-[#151923] to-[#050609]">
                        <svg viewBox="0 0 120 120" className="h-24 w-24 opacity-80" aria-hidden="true">
                          <line x1="40" y1="15" x2="40" y2="105" stroke="#2B3345" strokeWidth="4" />
                          <line x1="80" y1="15" x2="80" y2="105" stroke="#2B3345" strokeWidth="4" />
                          <line x1="15" y1="40" x2="105" y2="40" stroke="#2B3345" strokeWidth="4" />
                          <line x1="15" y1="80" x2="105" y2="80" stroke="#2B3345" strokeWidth="4" />
                          <path d="M22 22 L34 34 M34 22 L22 34" stroke="#FF174F" strokeWidth="5" strokeLinecap="round" />
                          <circle cx="60" cy="60" r="9" stroke="#32D9FF" strokeWidth="4.5" fill="none" />
                          <path d="M86 86 L98 98 M98 86 L86 98" stroke="#FF174F" strokeWidth="5" strokeLinecap="round" />
                        </svg>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#151923] via-transparent to-transparent" />
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <p className="text-[11px] text-[#969EAF]">
                      {game.category} · {game.players}{game.multiplayer ? ' · Room Sync' : ''}
                    </p>
                    <h3 className="mt-1 text-base font-semibold text-white">{game.title}</h3>
                    <p className="mt-1 flex-1 text-xs leading-relaxed text-[#969EAF]">{game.tagline}</p>
                    <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3">
                      <span className="text-[11px] text-[#969EAF] tabular-nums">
                        {stat.wins}W / {stat.losses}L · Best {stat.bestScore}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectGame(game.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF174F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C60035] whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Play Now
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Multiplayer Room Lobby */}
          <div className="rounded-2xl border border-white/10 bg-[#151923] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Users className="h-4 w-4 text-[#32D9FF]" />
                  Multiplayer Room Lobby (Real Peers Only)
                </h2>
                <p className="mt-0.5 text-xs text-[#969EAF]">
                  {connectedPeers.length} connected peer(s) in your room. Enter a room code to join a friend.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Room code (e.g. OXG-4X2A)"
                  className="h-9 rounded-xl border border-white/10 bg-[#090A0E] px-3 text-xs text-white placeholder-[#667085] focus:border-[#32D9FF] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!joinCode.trim()) return;
                    onCreateOrJoinRoom(joinCode.trim(), 'chess', true);
                    onSelectGame('chess');
                  }}
                  className="h-9 rounded-xl bg-[#32D9FF] px-3.5 text-xs font-bold text-[#050609]"
                >
                  Join Room
                </button>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="space-y-5">
          {/* Active Game Multiplayer Toolbar */}
          {selectedMeta?.multiplayer && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#151923] p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#D3D8E1]">
                <Users className="h-4 w-4 text-[#32D9FF]" />
                {roomSession && roomSession.gameId === activeGameId ? (
                  <>
                    <span className="font-mono font-semibold text-white">Room {roomSession.gameRoomId}</span>
                    <span>·</span>
                    <span>{roomSession.players.map((p) => `${p.name}${p.ready ? ' (Ready)' : ''}`).join(', ')}</span>
                  </>
                ) : (
                  <span>Playing locally — create a room to invite a connected OBSIDIAN X peer.</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!roomSession || roomSession.gameId !== activeGameId ? (
                  <button
                    type="button"
                    onClick={() => handleHostRoom(activeGameId)}
                    className="flex items-center gap-1.5 rounded-xl bg-[#32D9FF] px-3 py-1.5 text-xs font-bold text-[#050609]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Create Room
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowRoomQr((v) => !v)}
                      className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#1D2330] px-3 py-1.5 text-xs text-[#D3D8E1]"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      QR
                    </button>
                    {connectedPeers.slice(0, 2).map((p) => (
                      <button
                        key={p.peer.id}
                        type="button"
                        onClick={() => onSendInvite(activeGameId, p.peer.id, roomSession.gameRoomId)}
                        className="flex items-center gap-1.5 rounded-xl bg-[#FF174F] px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Invite {p.peer.name}
                      </button>
                    ))}
                  </>
                )}
              </div>
              {showRoomQr && qrUrl && (
                <div className="w-full pt-2 flex justify-center">
                  <img src={qrUrl} alt="Game Room QR Code" className="rounded-xl border border-white/15 bg-white p-2" />
                </div>
              )}
            </div>
          )}

          {/* Game Arena */}
          <div className="rounded-2xl border border-white/10 bg-[#151923] p-5">
            {activeGameId === 'chess' && (
              <ChessGame
                myPeerId={myPeerId}
                myName={myName}
                roomSession={roomSession}
                onSyncState={
                  roomSession
                    ? (state) => onSendGameState(roomSession.gameRoomId, 'chess', state)
                    : undefined
                }
                onMatchEnd={(outcome, score) => onRecordMatch('chess', outcome, score)}
              />
            )}
            {activeGameId === 'tictactoe' && (
              <TicTacToeGame
                myPeerId={myPeerId}
                roomSession={roomSession}
                onSyncState={
                  roomSession
                    ? (state) => onSendGameState(roomSession.gameRoomId, 'tictactoe', state)
                    : undefined
                }
                onMatchEnd={(outcome, score) => onRecordMatch('tictactoe', outcome, score)}
              />
            )}
            {activeGameId === 'armwrestling' && (
              <ArmWrestlingArena
                myPeerId={myPeerId}
                roomSession={roomSession}
                onSyncState={
                  roomSession
                    ? (state) => onSendGameState(roomSession.gameRoomId, 'armwrestling', state)
                    : undefined
                }
                onMatchEnd={(outcome, score) => onRecordMatch('armwrestling', outcome, score)}
              />
            )}
            {activeGameId === 'taprace' && (
              <ArcadeRacingGame
                myPeerId={myPeerId}
                roomSession={roomSession}
                onSyncState={
                  roomSession
                    ? (state) => onSendGameState(roomSession.gameRoomId, 'taprace', state)
                    : undefined
                }
                onMatchEnd={(outcome, score) => onRecordMatch('taprace', outcome, score)}
              />
            )}
            {activeGameId === 'shootingduel' && (
              <ShootingDuelArena onMatchEnd={(outcome, score) => onRecordMatch('shootingduel', outcome, score)} />
            )}
            {activeGameId === 'whackamole' && (
              <WhackAMoleGame onMatchEnd={(outcome, score) => onRecordMatch('whackamole', outcome, score)} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
