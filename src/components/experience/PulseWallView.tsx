import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  Check,
  Maximize2,
  Minimize2,
  Palette,
  Power,
  Radio,
  Send,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  ConnectedPeerMeta,
  ExpInvitePacket,
  ExpRoomActionPacket,
  ExpRoomSession,
  PulseWallMode,
  PulseWallPreset,
} from '../../types';

interface PulseWallViewProps {
  myPeerId: string;
  myName: string;
  peers: ConnectedPeerMeta[];
  session: ExpRoomSession | null;
  clockOffsetMs: number;
  lastAction: ExpRoomActionPacket | null;
  incomingInvite: ExpInvitePacket | null;
  onJoinRoom: (roomCode: string, state?: Record<string, unknown>) => boolean;
  onLeaveRoom: (roomCode: string) => void;
  onUpdateState: (roomCode: string, state: Record<string, unknown>) => void;
  onSendAction: (roomCode: string, actionType: string, payload: Record<string, unknown>) => void;
  onSendInvite: (toPeerId: string, roomCode: string) => void;
  onRequestTimeSync: () => void;
  onAcceptInvite: (invite: ExpInvitePacket) => void;
  onDismissInvite: () => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}

const PRESETS: {id: PulseWallPreset; label: string; colors: [string, string, string]}[] = [
  {id: 'crimson_helix', label: 'Crimson Helix', colors: ['#FF174F', '#C60035', '#32D9FF']},
  {id: 'obsidian_prism', label: 'Obsidian Prism', colors: ['#32D9FF', '#D3D8E1', '#FF174F']},
  {id: 'cyber_horizon', label: 'Cyber Horizon', colors: ['#32D9FF', '#0077FF', '#FF174F']},
  {id: 'nova_pulse', label: 'Nova Pulse', colors: ['#FF3B6B', '#FF9F43', '#32D9FF']},
];

interface SyncStroke {
  id: string;
  nx: number;
  ny: number;
  color: string;
  ts: number;
}

export const PulseWallView: React.FC<PulseWallViewProps> = ({
  myPeerId,
  myName,
  peers,
  session,
  clockOffsetMs,
  lastAction,
  incomingInvite,
  onJoinRoom,
  onLeaveRoom,
  onUpdateState,
  onSendAction,
  onSendInvite,
  onRequestTimeSync,
  onAcceptInvite,
  onDismissInvite,
  onBack,
  onToast,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<SyncStroke[]>([]);
  const [joinCode, setJoinCode] = useState('PULSE-01');
  const [localMode, setLocalMode] = useState<PulseWallMode>('wave');
  const [localPreset, setLocalPreset] = useState<PulseWallPreset>('crimson_helix');
  const [intensity, setIntensity] = useState(80);
  const [brightness, setBrightness] = useState(90);
  const [eventBanner, setEventBanner] = useState('OBSIDIAN X LIVE');
  const [fullscreen, setFullscreen] = useState(false);

  const isJoined = Boolean(session && session.module === 'pulse');
  const activeMode = (isJoined ? (session?.state?.mode as PulseWallMode) : localMode) || localMode;
  const activePresetId =
    (isJoined ? (session?.state?.preset as PulseWallPreset) : localPreset) || localPreset;
  const activeIntensity = Number(isJoined ? session?.state?.intensity ?? intensity : intensity);
  const activeBrightness = Number(isJoined ? session?.state?.brightness ?? brightness : brightness);
  const activeBanner = String(isJoined ? session?.state?.banner ?? eventBanner : eventBanner);
  const isHost = !isJoined || session?.hostId === myPeerId;

  const connectedParticipants = useMemo(() => {
    if (!isJoined || !session) {
      return [{id: myPeerId || 'local', name: myName || 'This Device', role: 'screen', connected: true, joinedAt: 0, lastSeenAt: 0}];
    }
    // Strictly show ONLY currently connected participants — never disconnected phones
    return session.participants.filter((p) => p.connected);
  }, [isJoined, session, myPeerId, myName]);

  const myIndex = Math.max(0, connectedParticipants.findIndex((p) => p.id === (myPeerId || 'local')));
  const totalScreens = Math.max(1, connectedParticipants.length);
  const preset = PRESETS.find((p) => p.id === activePresetId) || PRESETS[0];

  useEffect(() => {
    if (isJoined) {
      onRequestTimeSync();
      const iv = window.setInterval(() => onRequestTimeSync(), 12000);
      return () => window.clearInterval(iv);
    }
    return undefined;
  }, [isJoined, onRequestTimeSync]);

  useEffect(() => {
    if (!lastAction || lastAction.module !== 'pulse') return;
    if (lastAction.actionType === 'pulse:stroke') {
      const p = lastAction.payload;
      strokesRef.current.push({
        id: String(p.id || Date.now()),
        nx: Number(p.nx) || 0.5,
        ny: Number(p.ny) || 0.5,
        color: String(p.color || preset.colors[0]),
        ts: Date.now(),
      });
      if (strokesRef.current.length > 60) {
        strokesRef.current.splice(0, strokesRef.current.length - 60);
      }
    } else if (lastAction.actionType === 'pulse:clear') {
      strokesRef.current = [];
    }
  }, [lastAction, preset.colors]);

  // Synchronized real-time animation loop using server clock offset
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(300, Math.floor(rect.width * dpr));
      const h = Math.max(200, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      const syncedTimeSec = (Date.now() + clockOffsetMs) / 1000;
      const energy = Math.max(0.2, activeIntensity / 100);
      const alpha = Math.max(0.2, activeBrightness / 100);

      ctx.fillStyle = '#050609';
      ctx.fillRect(0, 0, w, h);

      const [c1, c2, c3] = preset.colors;

      if (activeMode === 'wave') {
        // Traveling wave position strictly ordered by participant screen index
        const cycle = (syncedTimeSec * (0.45 + energy * 0.55)) % (totalScreens + 0.6);
        const distFromMyScreen = Math.abs(cycle - myIndex);
        const localGlow = Math.max(0, 1 - distFromMyScreen * 1.15);

        const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.05, w * 0.5, h * 0.5, w * 0.7);
        bgGrad.addColorStop(0, `${c1}${Math.round((0.18 + localGlow * 0.55) * alpha * 255).toString(16).padStart(2, '0')}`);
        bgGrad.addColorStop(1, '#050609');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        for (let line = 0; line < 7; line++) {
          ctx.beginPath();
          ctx.strokeStyle = line % 2 === 0 ? c1 : c3;
          ctx.globalAlpha = (0.28 + localGlow * 0.5) * alpha;
          ctx.lineWidth = (2 + line * 0.45) * dpr;
          for (let x = 0; x <= w; x += 18 * dpr) {
            const globalX = (x / w + myIndex) / totalScreens;
            const y =
              h * 0.5 +
              Math.sin(globalX * Math.PI * 4 - syncedTimeSec * (2.6 + energy * 2) + line * 0.45) *
                h *
                (0.14 + localGlow * 0.16) *
                energy;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (activeMode === 'unified') {
        // Unified Wall: slice ONE shared geometric mural across all connected screens
        ctx.save();
        const globalW = w * totalScreens;
        const offsetX = -myIndex * w;
        ctx.translate(offsetX, 0);

        const cx = globalW * 0.5;
        const cy = h * 0.5;
        const maxR = Math.hypot(globalW * 0.36, h * 0.42);

        const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, maxR);
        g.addColorStop(0, c1);
        g.addColorStop(0.55, c2);
        g.addColorStop(1, '#050609');
        ctx.globalAlpha = 0.65 * alpha;
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, globalW, h);

        // Rotating synchronized prism rings spanning across phones
        ctx.globalAlpha = 0.85 * alpha;
        for (let r = 1; r <= 6; r++) {
          const radius = (r / 6) * maxR * (0.85 + 0.1 * Math.sin(syncedTimeSec * 1.4 + r));
          ctx.beginPath();
          const sides = 6;
          for (let s = 0; s <= sides; s++) {
            const a = (s / sides) * Math.PI * 2 + syncedTimeSec * (0.25 + r * 0.04) * (r % 2 === 0 ? 1 : -1);
            const px = cx + Math.cos(a) * radius;
            const py = cy + Math.sin(a) * radius * 0.65;
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.strokeStyle = r % 2 === 0 ? c3 : c1;
          ctx.lineWidth = (2.2 + energy * 1.6) * dpr;
          ctx.stroke();
        }
        ctx.restore();
      } else if (activeMode === 'sync_art') {
        // Subtle ambient grid + live shared strokes from all connected participants
        ctx.strokeStyle = '#1D2330';
        ctx.lineWidth = 1 * dpr;
        const step = 42 * dpr;
        for (let x = 0; x < w; x += step) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }
        for (let y = 0; y < h; y += step) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }

        const now = Date.now();
        strokesRef.current = strokesRef.current.filter((s) => now - s.ts < 8000);
        for (const s of strokesRef.current) {
          const age = (now - s.ts) / 8000;
          const r = (18 + age * 95 * energy) * dpr;
          ctx.beginPath();
          ctx.arc(s.nx * w, s.ny * h, r, 0, Math.PI * 2);
          ctx.strokeStyle = s.color;
          ctx.globalAlpha = Math.max(0, (1 - age) * alpha);
          ctx.lineWidth = 3 * dpr;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else {
        // Event Mode: rhythmic equalizer bars + bold banner text
        const bars = 24;
        const bw = w / bars;
        for (let i = 0; i < bars; i++) {
          const phase = syncedTimeSec * (3.2 + energy * 2.5) + i * 0.42 + myIndex * 1.3;
          const amp = (0.18 + Math.abs(Math.sin(phase)) * 0.65 * energy) * h;
          const grad = ctx.createLinearGradient(0, h, 0, h - amp);
          grad.addColorStop(0, c2);
          grad.addColorStop(0.6, c1);
          grad.addColorStop(1, c3);
          ctx.globalAlpha = 0.72 * alpha;
          ctx.fillStyle = grad;
          ctx.fillRect(i * bw + 3 * dpr, h - amp, Math.max(2, bw - 6 * dpr), amp);
        }
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${Math.round(Math.min(w * 0.11, h * 0.24))}px Outfit, sans-serif`;
        ctx.fillText(activeBanner || 'OBSIDIAN X', w / 2, h / 2);
        ctx.globalAlpha = 1;
      }

      // Subtle screen index watermark
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.font = `600 ${11 * dpr}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`SCREEN ${myIndex + 1} / ${totalScreens}  •  ${activeMode.toUpperCase()}`, 16 * dpr, 14 * dpr);

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeBanner, activeBrightness, activeIntensity, activeMode, clockOffsetMs, myIndex, preset.colors, totalScreens]);

  const handleCanvasInteract = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeMode !== 'sync_art') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const color = preset.colors[myIndex % preset.colors.length];
    const stroke: SyncStroke = {id: `s-${Date.now()}-${Math.random()}`, nx, ny, color, ts: Date.now()};
    strokesRef.current.push(stroke);
    if (isJoined && session) {
      onSendAction(session.roomCode, 'pulse:stroke', {id: stroke.id, nx, ny, color});
    }
  };

  const applySetting = (patch: Record<string, unknown>) => {
    if (patch.mode) setLocalMode(patch.mode as PulseWallMode);
    if (patch.preset) setLocalPreset(patch.preset as PulseWallPreset);
    if (patch.intensity !== undefined) setIntensity(Number(patch.intensity));
    if (patch.brightness !== undefined) setBrightness(Number(patch.brightness));
    if (patch.banner !== undefined) setEventBanner(String(patch.banner));
    if (isJoined && session && isHost) {
      onUpdateState(session.roomCode, patch);
    }
  };

  const handleCreateOrJoin = () => {
    const code = joinCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '') || 'PULSE-01';
    setJoinCode(code);
    const ok = onJoinRoom(code, {
      mode: localMode,
      preset: localPreset,
      intensity,
      brightness,
      banner: eventBanner,
    });
    if (ok) {
      onToast(`Joined Pulse Wall session ${code}.`);
    } else {
      onToast('Signaling server offline — running local preview until reconnected.');
    }
  };

  return (
    <div className={fullscreen ? 'fixed inset-0 z-[90] flex flex-col bg-[#050609] p-3 pt-safe pb-safe' : 'space-y-5'}>
      {!fullscreen && (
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
                <Radio className="h-5 w-5 text-[#FF174F]" />
                PULSE WALL
              </h1>
              <p className="text-xs text-[#969EAF]">
                Clock-synchronized multi-device visual canvas across connected phones.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#32D9FF]/30 bg-[#32D9FF]/10 px-3 py-1 text-[11px] font-semibold text-[#7CE6FF]">
              <Users className="h-3.5 w-3.5" />
              {connectedParticipants.length} Active Screen{connectedParticipants.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>
      )}

      {incomingInvite && incomingInvite.module === 'pulse' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FF174F]/40 bg-[#FF174F]/10 p-3.5">
          <p className="text-xs text-white">
            <strong>{incomingInvite.fromPeerName}</strong> invited you to Pulse Wall{' '}
            <span className="font-['JetBrains_Mono'] text-[#FF6B8E]">{incomingInvite.roomCode}</span>.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onAcceptInvite(incomingInvite)}
              className="inline-flex items-center gap-1 rounded-xl bg-[#FF174F] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Check className="h-3.5 w-3.5" /> Accept
            </button>
            <button
              type="button"
              onClick={onDismissInvite}
              className="inline-flex items-center gap-1 rounded-xl border border-[#1D2330] bg-[#0B0E15] px-3 py-1.5 text-xs text-[#969EAF]"
            >
              <X className="h-3.5 w-3.5" /> Decline
            </button>
          </div>
        </div>
      )}

      {/* Live Canvas */}
      <div className={`relative overflow-hidden rounded-3xl border border-[#1D2330] bg-[#050609] ${fullscreen ? 'flex-1' : 'aspect-[16/9] max-h-[420px] w-full'}`}>
        <canvas
          ref={canvasRef}
          onPointerDown={handleCanvasInteract}
          onPointerMove={(e) => {
            if (e.buttons === 1) handleCanvasInteract(e);
          }}
          className="h-full w-full touch-none cursor-crosshair"
        />
        <button
          type="button"
          onClick={() => setFullscreen((f) => !f)}
          className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/60 text-white backdrop-blur hover:border-[#FF174F]"
          title={fullscreen ? 'Exit fullscreen' : 'Fullscreen wall'}
        >
          {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
        {activeMode === 'sync_art' && (
          <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-black/65 px-3 py-1 text-[11px] font-medium text-[#7CE6FF] border border-[#32D9FF]/30">
            Tap or drag on the canvas to ripple across connected screens
          </span>
        )}
      </div>

      {!fullscreen && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Controls */}
          <div className="lg:col-span-8 rounded-3xl border border-[#1D2330] bg-[#0B0E15] p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold tracking-[0.16em] text-[#D3D8E1] uppercase flex items-center gap-2">
                <Palette className="h-4 w-4 text-[#FF174F]" />
                Visual Mode & Presets
              </span>
              {!isHost && (
                <span className="text-[11px] text-amber-300">Controlled by session host</span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {([
                {id: 'unified', label: 'Unified Wall', desc: '1 artwork across phones'},
                {id: 'wave', label: 'Pulse Wave', desc: 'Energy travels across screens'},
                {id: 'sync_art', label: 'Sync Art', desc: 'Tap shared canvas ripples'},
                {id: 'event', label: 'Event Mode', desc: 'Stage banner & equalizer'},
              ] as const).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={!isHost}
                  onClick={() => applySetting({mode: m.id})}
                  className={`rounded-2xl border p-3 text-left transition disabled:opacity-60 ${
                    activeMode === m.id
                      ? 'border-[#FF174F] bg-[#FF174F]/15 text-white'
                      : 'border-[#1D2330] bg-[#0E121B] text-[#969EAF] hover:border-[#32D9FF]/40'
                  }`}
                >
                  <p className="text-xs font-bold">{m.label}</p>
                  <p className="mt-0.5 text-[10px] opacity-80">{m.desc}</p>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={!isHost}
                  onClick={() => applySetting({preset: p.id})}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:opacity-60 ${
                    activePresetId === p.id
                      ? 'border-[#32D9FF] bg-[#32D9FF]/15 text-white'
                      : 'border-[#1D2330] bg-[#0E121B] text-[#C5CCD9]'
                  }`}
                >
                  <span className="flex -space-x-1">
                    {p.colors.map((c) => (
                      <span key={c} className="h-3 w-3 rounded-full border border-black" style={{backgroundColor: c}} />
                    ))}
                  </span>
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-xs text-[#969EAF]">
                <span className="flex justify-between">
                  <span>Visual Intensity</span>
                  <strong className="text-white">{activeIntensity}%</strong>
                </span>
                <input
                  type="range"
                  min={20}
                  max={100}
                  disabled={!isHost}
                  value={activeIntensity}
                  onChange={(e) => applySetting({intensity: Number(e.target.value)})}
                  className="w-full accent-[#FF174F]"
                />
              </label>

              <label className="space-y-1.5 text-xs text-[#969EAF]">
                <span className="flex justify-between">
                  <span>Brightness</span>
                  <strong className="text-white">{activeBrightness}%</strong>
                </span>
                <input
                  type="range"
                  min={25}
                  max={100}
                  disabled={!isHost}
                  value={activeBrightness}
                  onChange={(e) => applySetting({brightness: Number(e.target.value)})}
                  className="w-full accent-[#32D9FF]"
                />
              </label>
            </div>

            {activeMode === 'event' && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={28}
                  disabled={!isHost}
                  value={activeBanner}
                  onChange={(e) => applySetting({banner: e.target.value})}
                  placeholder="Event banner text"
                  className="flex-1 rounded-xl border border-[#1D2330] bg-[#06080D] px-3 py-2 text-xs text-white focus:border-[#FF174F]/60 focus:outline-none"
                />
              </div>
            )}

            {activeMode === 'sync_art' && (
              <button
                type="button"
                onClick={() => {
                  strokesRef.current = [];
                  if (isJoined && session) onSendAction(session.roomCode, 'pulse:clear', {});
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#1D2330] bg-[#151923] px-3 py-1.5 text-xs text-[#D3D8E1] hover:border-[#FF174F]/50"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#32D9FF]" />
                Clear Shared Canvas
              </button>
            )}
          </div>

          {/* Session & Nearby Screens */}
          <div className="lg:col-span-4 rounded-3xl border border-[#1D2330] bg-[#0B0E15] p-5 space-y-4">
            <h2 className="font-['Outfit'] text-sm font-bold text-white">Session Controller</h2>

            {!isJoined ? (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="PULSE-01"
                  className="flex-1 rounded-xl border border-[#1D2330] bg-[#06080D] px-3 py-2 font-['JetBrains_Mono'] text-xs text-white"
                />
                <button
                  type="button"
                  onClick={handleCreateOrJoin}
                  className="rounded-xl bg-[#FF174F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#E01045]"
                >
                  Connect
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-2xl border border-[#32D9FF]/30 bg-[#32D9FF]/10 px-3 py-2.5">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-[#7CE6FF]">Active Session</p>
                  <p className="font-['JetBrains_Mono'] text-sm font-bold text-white">{session?.roomCode}</p>
                </div>
                <button
                  type="button"
                  onClick={() => session && onLeaveRoom(session.roomCode)}
                  className="inline-flex items-center gap-1 rounded-xl border border-red-500/30 bg-red-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-red-200"
                >
                  <Power className="h-3.5 w-3.5" /> Leave
                </button>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-[11px] font-semibold tracking-wider text-[#7D879A] uppercase">
                Connected Screens ({connectedParticipants.length})
              </p>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {connectedParticipants.map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-[#1D2330] bg-[#0E121B] px-3 py-2 text-xs"
                  >
                    <span className="flex items-center gap-2 text-white">
                      <span className="h-2 w-2 rounded-full bg-[#32D9FF]" />
                      {p.name}
                      {p.id === myPeerId && <span className="text-[10px] text-[#7D879A]">(You)</span>}
                    </span>
                    <span className="font-['JetBrains_Mono'] text-[10px] text-[#FF6B8E]">#{idx + 1}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-[#1D2330] pt-3">
              <p className="text-[11px] font-semibold tracking-wider text-[#7D879A] uppercase">
                Invite Nearby Devices
              </p>
              {peers.length === 0 ? (
                <p className="text-[11px] text-[#64748B]">
                  No other peers discovered in your LAN room right now. Open OBSIDIAN X on another
                  phone in the same room to invite it.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {peers.map((p) => (
                    <div
                      key={p.peer.id}
                      className="flex items-center justify-between rounded-xl border border-[#1D2330] bg-[#0E121B] px-3 py-2 text-xs"
                    >
                      <span className="truncate text-[#D3D8E1]">{p.peer.name}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const code = session?.roomCode || joinCode.trim().toUpperCase() || 'PULSE-01';
                          if (!isJoined) handleCreateOrJoin();
                          onSendInvite(p.peer.id, code);
                          onToast(`Sent Pulse Wall invite to ${p.peer.name}.`);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#FF174F]/20 px-2.5 py-1 text-[11px] font-semibold text-[#FF6B8E] hover:bg-[#FF174F] hover:text-white"
                      >
                        <Send className="h-3 w-3" /> Invite
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
