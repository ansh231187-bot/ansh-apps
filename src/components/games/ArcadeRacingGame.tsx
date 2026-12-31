import {useEffect, useRef, useState} from 'react';
import {ArrowLeft, ArrowRight, Flag, Gauge, Play, RotateCcw, Trophy} from 'lucide-react';
import type {GameRoomSession} from '../../types';

interface TrackDef {
  id: 'obsidian' | 'crimson';
  name: string;
  road: string;
  shoulder: string;
  stripe: string;
  length: number;
}

interface VehicleDef {
  id: 'viper' | 'phantom' | 'pulse';
  name: string;
  color: string;
  topSpeed: number;
  accel: number;
  handling: number;
}

const TRACKS: TrackDef[] = [
  {id: 'obsidian', name: 'Obsidian Circuit', road: '#151923', shoulder: '#FF174F', stripe: '#32D9FF', length: 3000},
  {id: 'crimson', name: 'Crimson Drift', road: '#190E14', shoulder: '#D3D8E1', stripe: '#FF174F', length: 3400},
];

const VEHICLES: VehicleDef[] = [
  {id: 'viper', name: 'Viper X', color: '#FF174F', topSpeed: 10.6, accel: 0.24, handling: 5.4},
  {id: 'phantom', name: 'Phantom GT', color: '#32D9FF', topSpeed: 10.2, accel: 0.28, handling: 6.1},
  {id: 'pulse', name: 'Silver Pulse', color: '#D3D8E1', topSpeed: 11.0, accel: 0.21, handling: 5.0},
];

const TOTAL_LAPS = 3;

interface ArcadeRacingGameProps {
  myPeerId?: string;
  roomSession?: GameRoomSession | null;
  onSyncState?: (state: Record<string, unknown>) => void;
  onMatchEnd: (outcome: 'win' | 'loss' | 'draw', score: number) => void;
}

interface RoadItem {
  y: number;
  x: number; // -0.75..0.75 normalized lane pos
  kind: 'boost' | 'hazard';
}

export function ArcadeRacingGame({
  myPeerId,
  roomSession,
  onSyncState,
  onMatchEnd,
}: ArcadeRacingGameProps) {
  const [trackId, setTrackId] = useState<'obsidian' | 'crimson'>('obsidian');
  const [vehicleId, setVehicleId] = useState<'viper' | 'phantom' | 'pulse'>('viper');
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [hud, setHud] = useState({speed: 0, lap: 1, pos: 1, elapsed: 0, bestLap: 0, winner: ''});

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inputRef = useRef({left: false, right: false, gas: false, brake: false});
  const remoteRivalRef = useRef<{x: number; dist: number} | null>(null);
  const lastRemoteTsRef = useRef(0);

  const track = TRACKS.find((t) => t.id === trackId) || TRACKS[0];
  const vehicle = VEHICLES.find((v) => v.id === vehicleId) || VEHICLES[0];
  const isMulti = Boolean(roomSession && roomSession.gameId === 'taprace' && roomSession.players.length >= 2);

  useEffect(() => {
    if (!roomSession || roomSession.gameId !== 'taprace') return;
    if (roomSession.updatedAt <= lastRemoteTsRef.current || roomSession.updatedBy === myPeerId) return;
    lastRemoteTsRef.current = roomSession.updatedAt;
    const st = roomSession.state;
    if (typeof st?.dist === 'number' && typeof st?.x === 'number') {
      remoteRivalRef.current = {dist: st.dist, x: st.x};
    }
  }, [roomSession, myPeerId]);

  useEffect(() => {
    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      if (['ArrowLeft', 'a', 'A'].includes(e.key)) inputRef.current.left = down;
      if (['ArrowRight', 'd', 'D'].includes(e.key)) inputRef.current.right = down;
      if (['ArrowUp', 'w', 'W'].includes(e.key)) inputRef.current.gas = down;
      if (['ArrowDown', 's', 'S'].includes(e.key)) inputRef.current.brake = down;
    };
    const kd = onKey(true);
    const ku = onKey(false);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const roadW = W * 0.68;
    const roadL = (W - roadW) / 2;

    // Seed track boosts & hazards deterministically per track length
    const items: RoadItem[] = [];
    for (let d = 380; d < track.length * TOTAL_LAPS; d += 340) {
      items.push({
        y: d,
        x: ((Math.sin(d * 0.013) * 0.72)),
        kind: (d / 340) % 3 === 0 ? 'boost' : 'hazard',
      });
    }

    let playerX = -0.25;
    let playerDist = 0;
    let playerSpeed = 0;
    let boostTimer = 0;
    let rivalX = 0.25;
    let rivalDist = 0;
    let rivalSpeed = 6.2;
    let startTime = performance.now();
    let lapStart = startTime;
    let lastLap = 1;
    let bestLapMs = Number(localStorage.getItem(`ox_bestlap_${track.id}`) || 0);
    let lastSync = 0;
    let raf = 0;

    const drawCar = (cx: number, cy: number, color: string, label: string) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(-15, -22, 32, 48);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(-16, -24, 32, 48, 8);
      ctx.fill();
      ctx.fillStyle = '#050609';
      ctx.fillRect(-11, -12, 22, 16);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, 0, 18);
      ctx.restore();
    };

    const tick = (now: number) => {
      const inp = inputRef.current;
      // Acceleration / braking / friction
      if (inp.gas) playerSpeed += vehicle.accel;
      else if (inp.brake) playerSpeed -= 0.34;
      else playerSpeed -= 0.08;

      const cap = boostTimer > 0 ? vehicle.topSpeed * 1.38 : vehicle.topSpeed;
      if (boostTimer > 0) boostTimer -= 1;
      playerSpeed = Math.max(0, Math.min(cap, playerSpeed));

      // Real steering
      if (playerSpeed > 0.3) {
        const steer = (vehicle.handling / 220) * (0.65 + playerSpeed / 18);
        if (inp.left) playerX -= steer;
        if (inp.right) playerX += steer;
      }
      playerX = Math.max(-0.88, Math.min(0.88, playerX));
      playerDist += playerSpeed;

      // Collisions with boost strips / hazards
      for (const item of items) {
        if (Math.abs(item.y - playerDist) < 28 && Math.abs(item.x - playerX) < 0.24) {
          if (item.kind === 'boost') {
            boostTimer = 36;
          } else {
            playerSpeed = Math.max(2.2, playerSpeed * 0.65);
          }
        }
      }

      // Rival AI or synced multiplayer rival
      if (isMulti && remoteRivalRef.current) {
        rivalDist = remoteRivalRef.current.dist;
        rivalX = remoteRivalRef.current.x;
      } else {
        const targetRival = 6.9 + Math.sin(now * 0.0008) * 1.3;
        rivalSpeed += (targetRival - rivalSpeed) * 0.05;
        rivalDist += rivalSpeed;
        rivalX = Math.sin(rivalDist * 0.0042) * 0.52;
      }

      // Periodically broadcast position in multiplayer room
      if (isMulti && onSyncState && now - lastSync > 120) {
        lastSync = now;
        onSyncState({dist: Math.round(playerDist), x: Number(playerX.toFixed(2))});
      }

      const curLap = Math.min(TOTAL_LAPS, Math.floor(playerDist / track.length) + 1);
      if (curLap > lastLap) {
        const lapMs = Math.round(now - lapStart);
        lapStart = now;
        lastLap = curLap;
        if (bestLapMs === 0 || lapMs < bestLapMs) {
          bestLapMs = lapMs;
          localStorage.setItem(`ox_bestlap_${track.id}`, String(bestLapMs));
        }
      }

      const totalRaceDist = track.length * TOTAL_LAPS;
      const elapsedSec = (now - startTime) / 1000;
      const pos = playerDist >= rivalDist ? 1 : 2;
      setHud({
        speed: Math.round(playerSpeed * 22),
        lap: curLap,
        pos,
        elapsed: elapsedSec,
        bestLap: bestLapMs,
        winner: '',
      });

      // Render Track
      ctx.fillStyle = '#050609';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = track.road;
      ctx.fillRect(roadL, 0, roadW, H);

      // Shoulders
      ctx.fillStyle = track.shoulder;
      ctx.fillRect(roadL - 8, 0, 8, H);
      ctx.fillRect(roadL + roadW, 0, 8, H);

      // Scrolling dashed center lane lines
      const offset = playerDist % 64;
      ctx.fillStyle = track.stripe;
      for (let y = -64; y < H + 64; y += 64) {
        ctx.fillRect(W / 2 - 3, y + offset, 6, 32);
      }

      // Checkered start/finish lines
      for (let lap = 1; lap <= TOTAL_LAPS; lap++) {
        const finY = H * 0.72 - (lap * track.length - playerDist);
        if (finY > -30 && finY < H + 30) {
          for (let c = 0; c < 12; c++) {
            ctx.fillStyle = c % 2 === 0 ? '#FFFFFF' : '#050609';
            ctx.fillRect(roadL + (c * roadW) / 12, finY, roadW / 12, 12);
          }
        }
      }

      // Draw boosts & hazards
      for (const item of items) {
        const sy = H * 0.72 - (item.y - playerDist);
        if (sy < -40 || sy > H + 40) continue;
        const sx = W / 2 + item.x * (roadW / 2);
        if (item.kind === 'boost') {
          ctx.fillStyle = '#32D9FF';
          ctx.fillRect(sx - 18, sy - 10, 36, 18);
          ctx.fillStyle = '#050609';
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('>>', sx, sy + 3);
        } else {
          ctx.fillStyle = '#F59E0B';
          ctx.beginPath();
          ctx.moveTo(sx, sy - 14);
          ctx.lineTo(sx + 14, sy + 12);
          ctx.lineTo(sx - 14, sy + 12);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Draw Rival Car relative to camera
      const rivalScreenY = H * 0.72 - (rivalDist - playerDist);
      if (rivalScreenY > -50 && rivalScreenY < H + 50) {
        drawCar(W / 2 + rivalX * (roadW / 2), rivalScreenY, '#32D9FF', isMulti ? 'P2' : 'AI');
      }

      // Draw Player Car
      drawCar(W / 2 + playerX * (roadW / 2), H * 0.72, vehicle.color, 'YOU');

      // Finish detection
      if (playerDist >= totalRaceDist || rivalDist >= totalRaceDist) {
        const won = playerDist >= rivalDist;
        setRunning(false);
        setFinished(true);
        setHud({
          speed: Math.round(playerSpeed * 22),
          lap: TOTAL_LAPS,
          pos: won ? 1 : 2,
          elapsed: elapsedSec,
          bestLap: bestLapMs,
          winner: won ? 'You finished 1st!' : `${isMulti ? 'Opponent' : 'Rival AI'} finished 1st!`,
        });
        onMatchEnd(won ? 'win' : 'loss', Math.max(10, Math.round(500 - elapsedSec * 4)));
        return;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, track, vehicle, isMulti, onSyncState, onMatchEnd]);

  const setKey = (k: keyof typeof inputRef.current, val: boolean) => {
    inputRef.current[k] = val;
  };

  return (
    <div className="space-y-4">
      {/* Track & Vehicle Selectors */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#1D2330] p-3 text-xs">
        <div className="flex items-center gap-1.5">
          {TRACKS.map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={running}
              onClick={() => setTrackId(t.id)}
              className={`rounded-lg px-2.5 py-1.5 font-medium transition ${
                trackId === t.id ? 'bg-[#FF174F] text-white' : 'bg-[#151923] text-[#969EAF]'
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          {VEHICLES.map((v) => (
            <button
              key={v.id}
              type="button"
              disabled={running}
              onClick={() => setVehicleId(v.id)}
              className={`rounded-lg border px-2.5 py-1.5 font-medium transition ${
                vehicleId === v.id
                  ? 'border-[#32D9FF] bg-[#32D9FF]/20 text-white'
                  : 'border-white/10 bg-[#151923] text-[#969EAF]'
              }`}
            >
              {v.name}
            </button>
          ))}
        </div>
      </div>

      {/* Live Telemetry Bar */}
      <div className="grid grid-cols-4 gap-2 text-center text-xs tabular-nums">
        <div className="rounded-xl border border-white/10 bg-[#151923] py-2">
          <p className="text-[#969EAF]">Pos</p>
          <p className="font-mono text-sm font-bold text-[#FF174F]">{hud.pos === 1 ? '1st' : '2nd'}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#151923] py-2">
          <p className="text-[#969EAF]">Lap</p>
          <p className="font-mono text-sm font-bold text-white">{hud.lap}/{TOTAL_LAPS}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#151923] py-2">
          <p className="text-[#969EAF]">Speed</p>
          <p className="font-mono text-sm font-bold text-[#32D9FF]">{hud.speed} km/h</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#151923] py-2">
          <p className="text-[#969EAF]">Time</p>
          <p className="font-mono text-sm font-bold text-white">{hud.elapsed.toFixed(1)}s</p>
        </div>
      </div>

      {/* Racing Canvas */}
      <div className="relative flex justify-center overflow-hidden rounded-2xl border border-[#FF174F]/35 bg-[#050609]">
        <canvas ref={canvasRef} width={520} height={360} className="w-full max-w-[520px] h-auto" />
        {!running && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#050609]/78 backdrop-blur-sm text-center p-4">
            {finished ? (
              <>
                <Trophy className="h-9 w-9 text-amber-400" />
                <p className="text-lg font-bold text-white">{hud.winner}</p>
                <p className="text-xs text-[#969EAF] tabular-nums">
                  Finish: {hud.elapsed.toFixed(2)}s
                  {hud.bestLap > 0 ? ` · Best Lap: ${(hud.bestLap / 1000).toFixed(2)}s` : ''}
                </p>
              </>
            ) : (
              <>
                <Flag className="h-8 w-8 text-[#FF174F]" />
                <p className="text-sm text-[#D3D8E1]">
                  Steer with <span className="font-mono text-white">A / D</span> or arrow keys (or touch buttons below).
                  Hit cyan strips for boost; dodge amber cones!
                </p>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setFinished(false);
                setRunning(true);
              }}
              className="flex items-center gap-2 rounded-xl bg-[#FF174F] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#C60035]"
            >
              {finished ? <RotateCcw className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {finished ? 'Race Again' : 'Start 3-Lap Race'}
            </button>
          </div>
        )}
      </div>

      {/* Touch / Mouse Driving Controls */}
      <div className="grid grid-cols-4 gap-2">
        <button
          type="button"
          onPointerDown={() => setKey('left', true)}
          onPointerUp={() => setKey('left', false)}
          onPointerLeave={() => setKey('left', false)}
          className="flex h-14 items-center justify-center rounded-xl border border-white/15 bg-[#1D2330] text-white active:bg-[#32D9FF]/25"
          aria-label="Steer Left"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          onPointerDown={() => setKey('right', true)}
          onPointerUp={() => setKey('right', false)}
          onPointerLeave={() => setKey('right', false)}
          className="flex h-14 items-center justify-center rounded-xl border border-white/15 bg-[#1D2330] text-white active:bg-[#32D9FF]/25"
          aria-label="Steer Right"
        >
          <ArrowRight className="h-5 w-5" />
        </button>
        <button
          type="button"
          onPointerDown={() => setKey('brake', true)}
          onPointerUp={() => setKey('brake', false)}
          onPointerLeave={() => setKey('brake', false)}
          className="flex h-14 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-xs font-bold text-amber-200 active:scale-95"
        >
          BRAKE
        </button>
        <button
          type="button"
          onPointerDown={() => setKey('gas', true)}
          onPointerUp={() => setKey('gas', false)}
          onPointerLeave={() => setKey('gas', false)}
          className="flex h-14 items-center justify-center gap-1 rounded-xl bg-[#FF174F] text-xs font-bold text-white active:scale-95"
        >
          <Gauge className="h-4 w-4" />
          GAS
        </button>
      </div>
    </div>
  );
}
