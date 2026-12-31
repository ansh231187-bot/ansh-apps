import {useEffect, useRef, useState} from 'react';
import {Crosshair, Play, RotateCcw, Trophy} from 'lucide-react';

interface TargetEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  kind: 'core' | 'shield' | 'gold';
}

interface PulseBeam {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  ttl: number;
  hit: boolean;
}

interface ShootingDuelArenaProps {
  onMatchEnd: (outcome: 'win' | 'loss' | 'draw', score: number) => void;
}

export function ShootingDuelArena({onMatchEnd}: ShootingDuelArenaProps) {
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [mode2P, setMode2P] = useState(false);
  const [turn, setTurn] = useState<'p1' | 'p2'>('p1');
  const [scores, setScores] = useState({p1: 0, p2: 0});
  const [hud, setHud] = useState({timeLeft: 25, shots: 0, hits: 0, streak: 1});

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const aimRef = useRef({x: 260, y: 150});
  const targetsRef = useRef<TargetEntity[]>([]);
  const beamsRef = useRef<PulseBeam[]>([]);
  const stateRef = useRef({shots: 0, hits: 0, streak: 1, score: 0});

  const startRound = (nextTurn: 'p1' | 'p2') => {
    if (nextTurn === 'p1') setScores({p1: 0, p2: 0});
    setTurn(nextTurn);
    targetsRef.current = [
      {id: 1, x: 120, y: 100, vx: 2.2, vy: 1.4, r: 22, kind: 'core'},
      {id: 2, x: 380, y: 140, vx: -2.6, vy: 1.9, r: 19, kind: 'core'},
      {id: 3, x: 250, y: 80, vx: 3.1, vy: -1.6, r: 16, kind: 'gold'},
      {id: 4, x: 260, y: 195, vx: 1.9, vy: 0, r: 24, kind: 'shield'},
    ];
    beamsRef.current = [];
    stateRef.current = {shots: 0, hits: 0, streak: 1, score: 0};
    setHud({timeLeft: 25, shots: 0, hits: 0, streak: 1});
    setFinished(false);
    setRunning(true);
  };

  useEffect(() => {
    if (!running) return;
    const endAt = performance.now() + 25000;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = canvas.width;
    const H = canvas.height;
    let raf = 0;

    const tick = (now: number) => {
      const rem = Math.max(0, (endAt - now) / 1000);
      if (rem <= 0) {
        const roundScore = stateRef.current.score;
        setScores((prev) => {
          const next = {...prev, [turn]: roundScore};
          if (mode2P && turn === 'p1') {
            setRunning(false);
            setTurn('p2');
          } else {
            setRunning(false);
            setFinished(true);
            onMatchEnd(!mode2P || next.p1 >= next.p2 ? 'win' : 'loss', Math.max(next.p1, next.p2));
          }
          return next;
        });
        return;
      }

      // Move targets & bounce off arena edges
      for (const t of targetsRef.current) {
        t.x += t.vx;
        t.y += t.vy;
        if (t.x < t.r + 12 || t.x > W - t.r - 12) t.vx *= -1;
        if (t.y < t.r + 12 || t.y > H - 70) t.vy *= -1;
      }

      // Draw futuristic obsidian target arena
      ctx.fillStyle = '#090A0E';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(255,23,79,0.12)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < W; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (let gy = 0; gy < H; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      // Draw abstract moving geometric targets
      for (const t of targetsRef.current) {
        ctx.save();
        ctx.translate(t.x, t.y);
        if (t.kind === 'shield') {
          ctx.fillStyle = 'rgba(150,158,175,0.22)';
          ctx.strokeStyle = '#969EAF';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.rect(-t.r, -10, t.r * 2, 20);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = t.kind === 'gold' ? 'rgba(251,191,36,0.25)' : 'rgba(50,217,255,0.22)';
          ctx.strokeStyle = t.kind === 'gold' ? '#FBBF24' : '#32D9FF';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, t.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, t.r * 0.42, 0, Math.PI * 2);
          ctx.fillStyle = t.kind === 'gold' ? '#FBBF24' : '#FF174F';
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw abstract energy projectiles
      beamsRef.current = beamsRef.current.filter((b) => b.ttl > 0);
      for (const b of beamsRef.current) {
        ctx.strokeStyle = b.hit ? '#32D9FF' : 'rgba(255,23,79,0.55)';
        ctx.lineWidth = b.hit ? 4 : 2;
        ctx.beginPath();
        ctx.moveTo(b.fromX, b.fromY);
        ctx.lineTo(b.toX, b.toY);
        ctx.stroke();
        b.ttl -= 1;
      }

      // Draw emitter base & live crosshair
      ctx.fillStyle = '#1D2330';
      ctx.strokeStyle = '#FF174F';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(W / 2, H - 14, 22, Math.PI, 0);
      ctx.fill();
      ctx.stroke();

      const {x: ax, y: ay} = aimRef.current;
      ctx.strokeStyle = '#FF174F';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ax, ay, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ax - 20, ay);
      ctx.lineTo(ax - 8, ay);
      ctx.moveTo(ax + 8, ay);
      ctx.lineTo(ax + 20, ay);
      ctx.moveTo(ax, ay - 20);
      ctx.lineTo(ax, ay - 8);
      ctx.moveTo(ax, ay + 8);
      ctx.lineTo(ax, ay + 20);
      ctx.stroke();

      setHud({
        timeLeft: Math.ceil(rem),
        shots: stateRef.current.shots,
        hits: stateRef.current.hits,
        streak: stateRef.current.streak,
      });

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, turn, mode2P, onMatchEnd]);

  const mapCoords = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = ev.currentTarget.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / rect.width) * ev.currentTarget.width,
      y: ((ev.clientY - rect.top) / rect.height) * ev.currentTarget.height,
    };
  };

  const fireAt = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    if (!running) return;
    const {x, y} = mapCoords(ev);
    aimRef.current = {x, y};
    stateRef.current.shots += 1;

    // Check shield blockers first
    const shieldHit = targetsRef.current.find(
      (t) => t.kind === 'shield' && Math.abs(x - t.x) < t.r && Math.abs(y - t.y) < 12,
    );
    let hit = false;
    if (!shieldHit) {
      for (const t of targetsRef.current) {
        if (t.kind === 'shield') continue;
        if (Math.hypot(x - t.x, y - t.y) <= t.r + 6) {
          hit = true;
          stateRef.current.hits += 1;
          const pts = (t.kind === 'gold' ? 35 : 15) * stateRef.current.streak;
          stateRef.current.score += pts;
          stateRef.current.streak = Math.min(5, stateRef.current.streak + 1);
          setScores((s) => ({...s, [turn]: stateRef.current.score}));
          // Relocate target immediately with fresh velocity
          t.x = 50 + Math.random() * 420;
          t.y = 40 + Math.random() * 170;
          t.vx = (Math.random() > 0.5 ? 1 : -1) * (2.2 + Math.random() * 1.8);
          t.vy = (Math.random() > 0.5 ? 1 : -1) * (1.2 + Math.random() * 1.6);
          break;
        }
      }
    }
    if (!hit) {
      stateRef.current.streak = 1;
    }
    beamsRef.current.push({fromX: 260, fromY: 320, toX: x, toY: y, ttl: 8, hit});
  };

  const accuracy = hud.shots > 0 ? Math.round((hud.hits / hud.shots) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#1D2330] px-4 py-2.5 text-xs tabular-nums">
        <span className="font-semibold text-[#FF174F]">P1: {scores.p1}</span>
        {mode2P && <span className="font-semibold text-[#32D9FF]">P2: {scores.p2}</span>}
        <span className="text-[#D3D8E1]">Accuracy: {accuracy}% · x{hud.streak}</span>
        <span className="font-mono text-sm font-bold text-white">{hud.timeLeft}s</span>
        <label className="flex items-center gap-1.5 text-[#969EAF]">
          <input
            type="checkbox"
            disabled={running}
            checked={mode2P}
            onChange={(e) => setMode2P(e.target.checked)}
            className="accent-[#FF174F]"
          />
          2P Duel
        </label>
      </div>

      <div className="relative flex justify-center overflow-hidden rounded-2xl border border-[#32D9FF]/35 bg-[#090A0E]">
        <canvas
          ref={canvasRef}
          width={520}
          height={330}
          onPointerMove={(e) => {
            aimRef.current = mapCoords(e);
          }}
          onPointerDown={fireAt}
          className="w-full max-w-[520px] h-auto cursor-crosshair touch-none"
        />
        {!running && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#050609]/80 backdrop-blur-sm text-center p-4">
            {finished ? (
              <>
                <Trophy className="h-9 w-9 text-amber-400" />
                <p className="text-lg font-bold text-white">
                  {mode2P
                    ? scores.p1 === scores.p2
                      ? 'Precision Draw!'
                      : scores.p1 > scores.p2
                        ? `Player 1 Wins (${scores.p1} vs ${scores.p2})`
                        : `Player 2 Wins (${scores.p2} vs ${scores.p1})`
                    : `Final Score: ${scores.p1} (${accuracy}% accuracy)`}
                </p>
              </>
            ) : mode2P && turn === 'p2' ? (
              <p className="text-base font-semibold text-[#32D9FF]">Player 1 done ({scores.p1}) — Ready Player 2?</p>
            ) : (
              <>
                <Crosshair className="h-8 w-8 text-[#32D9FF]" />
                <p className="text-sm text-[#D3D8E1]">
                  Aim at moving geometric energy orbs. Avoid metallic shields! Streak hits build up to x5 multiplier.
                </p>
              </>
            )}
            <button
              type="button"
              onClick={() => startRound(mode2P && turn === 'p2' && !finished ? 'p2' : 'p1')}
              className="flex items-center gap-2 rounded-xl bg-[#FF174F] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#C60035]"
            >
              {finished ? <RotateCcw className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {finished ? 'Rematch' : mode2P && turn === 'p2' ? 'Start Player 2' : 'Start Target Arena'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
