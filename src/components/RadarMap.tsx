import React, {useState} from 'react';
import {Crosshair, Laptop, MapPin, RefreshCw, Smartphone, Tablet} from 'lucide-react';
import type {ConnectedPeerMeta} from '../types';
import {peerRadarPosition} from '../utils/format';

interface RadarMapProps {
  peers: ConnectedPeerMeta[];
  selfName: string;
  signalingState: 'connecting' | 'online' | 'offline';
  onSelectPeer: (peer: ConnectedPeerMeta) => void;
  onRefresh: () => void;
  compact?: boolean;
}

interface GeoCoords {
  lat: number;
  lon: number;
  accuracy: number;
}

function PeerIcon({type, className}: {type: ConnectedPeerMeta['peer']['deviceType']; className?: string}) {
  if (type === 'android' || type === 'ios') return <Smartphone className={className} />;
  if (type === 'tablet') return <Tablet className={className} />;
  return <Laptop className={className} />;
}

function formatBearing(angleRad: number): number {
  // Convert math radians (0 = +X East, clockwise positive in screen coords) to compass bearing (0 = N)
  const raw = Math.round(((angleRad * 180) / Math.PI + 90 + 360) % 360);
  return raw === 360 ? 0 : raw;
}

function formatLatLon(lat: number, lon: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lon).toFixed(4)}° ${lonDir}`;
}

export const RadarMap: React.FC<RadarMapProps> = ({
  peers,
  selfName,
  signalingState,
  onSelectPeer,
  onRefresh,
  compact = false,
}) => {
  const activeCount = peers.filter((p) => p.channelOpen).length;
  const [geoCoords, setGeoCoords] = useState<GeoCoords | null>(null);
  const [geoState, setGeoState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [geoError, setGeoError] = useState<string | null>(null);
  const [cursorCoords, setCursorCoords] = useState<{x: number; y: number; deg: number} | null>(null);

  const handleRequestLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoState('error');
      setGeoError('Geolocation is not supported by this browser.');
      return;
    }
    setGeoState('loading');
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoCoords({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        });
        setGeoState('idle');
      },
      (err) => {
        setGeoState('error');
        setGeoError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied.'
            : 'Unable to read GPS location.',
        );
      },
      {enableHighAccuracy: true, timeout: 10000, maximumAge: 30000},
    );
  };

  const handlePointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    const rad = Math.atan2(-ny, nx);
    const deg = formatBearing(rad);
    setCursorCoords({x: Number(nx.toFixed(2)), y: Number(ny.toFixed(2)), deg});
  };

  const peerMarkers = peers.map((item) => {
    const {angleRad, radiusPct} = peerRadarPosition(item.peer.id, item.channelOpen);
    const normRadius = radiusPct / 100;
    const xPct = 50 + Math.cos(angleRad) * (radiusPct * 0.44);
    const yPct = 50 + Math.sin(angleRad) * (radiusPct * 0.44);
    const gridX = Number((Math.cos(angleRad) * normRadius).toFixed(2));
    const gridY = Number((-Math.sin(angleRad) * normRadius).toFixed(2));
    const bearingDeg = formatBearing(angleRad);
    return {item, xPct, yPct, gridX, gridY, bearingDeg};
  });

  return (
    <div className="flex flex-col h-full rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">Radar map</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {peers.length} nearby · {activeCount} connected
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleRequestLocation}
            disabled={geoState === 'loading'}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-400 hover:text-slate-900 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-[#2B3345]/60 dark:bg-[#151923] dark:text-slate-200 dark:hover:border-blue-500/50 dark:hover:text-white whitespace-nowrap"
          >
            <MapPin className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
            {geoState === 'loading' ? 'Locating...' : geoCoords ? 'Update GPS' : 'GPS'}
          </button>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-400 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-[#2B3345]/60 dark:bg-[#151923] dark:text-slate-200 dark:hover:border-blue-500/50 dark:hover:text-white whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Scan
          </button>
        </div>
      </div>

      {/* Device GPS coordinate readout bar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-mono tabular-nums dark:border-white/10 dark:bg-[#050609]">
        <div className="flex min-w-0 items-center gap-1.5 text-slate-700 dark:text-sky-300">
          <Crosshair className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-sky-400" />
          {geoCoords ? (
            <span className="truncate">
              {formatLatLon(geoCoords.lat, geoCoords.lon)} · ±{geoCoords.accuracy}m
            </span>
          ) : geoError ? (
            <span className="truncate text-amber-700 dark:text-amber-300">{geoError}</span>
          ) : (
            <span className="truncate text-slate-500 dark:text-slate-400">
              GPS off · Tap GPS for live Lat/Lon
            </span>
          )}
        </div>
        <span className="shrink-0 text-slate-500 dark:text-slate-400">
          {cursorCoords
            ? `${String(cursorCoords.deg).padStart(3, '0')}° (${cursorCoords.x >= 0 ? '+' : ''}${cursorCoords.x.toFixed(2)}, ${cursorCoords.y >= 0 ? '+' : ''}${cursorCoords.y.toFixed(2)})`
            : 'Origin (0.00, 0.00)'}
        </span>
      </div>

      <div
        onMouseMove={handlePointerMove}
        onMouseLeave={() => setCursorCoords(null)}
        className={`relative mx-auto flex w-full items-center justify-center overflow-hidden rounded-xl border border-slate-800/80 bg-[#050609] ${
          compact ? 'aspect-square max-w-[300px]' : 'aspect-square max-w-[380px]'
        }`}
      >
        {/* Concentric range rings & coordinate grid */}
        <svg viewBox="0 0 320 320" className="h-full w-full" aria-hidden="true">
          <defs>
            <radialGradient id="nbRadarGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#2563EB" stopOpacity="0.18" />
              <stop offset="65%" stopColor="#0F172A" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#050609" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="nbSweepGrad" x1="50%" y1="50%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.28" />
            </linearGradient>
          </defs>
          <circle cx="160" cy="160" r="150" fill="url(#nbRadarGlow)" />
          <circle cx="160" cy="160" r="46" fill="none" stroke="#1E3A8A" strokeOpacity="0.45" strokeDasharray="3 4" />
          <circle cx="160" cy="160" r="92" fill="none" stroke="#1E3A8A" strokeOpacity="0.4" />
          <circle cx="160" cy="160" r="138" fill="none" stroke="#1E3A8A" strokeOpacity="0.32" />
          {/* Crosshair axes */}
          <line x1="160" y1="18" x2="160" y2="302" stroke="#1E293B" strokeOpacity="0.7" />
          <line x1="18" y1="160" x2="302" y2="160" stroke="#1E293B" strokeOpacity="0.7" />
          {/* Diagonal 45-degree bearing lines */}
          <line x1="62" y1="62" x2="258" y2="258" stroke="#1E293B" strokeOpacity="0.35" strokeDasharray="2 5" />
          <line x1="258" y1="62" x2="62" y2="258" stroke="#1E293B" strokeOpacity="0.35" strokeDasharray="2 5" />

          {/* Range scale labels along east axis */}
          <text x="206" y="154" fill="#64748B" fontSize="9" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
            0.3
          </text>
          <text x="252" y="154" fill="#64748B" fontSize="9" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
            0.6
          </text>
          <text x="290" y="154" fill="#64748B" fontSize="9" fontFamily="JetBrains Mono, monospace" textAnchor="end">
            1.0
          </text>

          {/* Cardinal compass bearings */}
          <text x="160" y="13" fill="#38BDF8" fontSize="10" fontWeight="600" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
            N 000°
          </text>
          <text x="160" y="315" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
            S 180°
          </text>
          <text x="313" y="164" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace" textAnchor="end">
            E 090°
          </text>
          <text x="7" y="164" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace" textAnchor="start">
            W 270°
          </text>
        </svg>

        {/* Rotating sweep wedge when signaling is active */}
        {signalingState === 'online' && (
          <div
            aria-hidden="true"
            className="nb-radar-sweep pointer-events-none absolute inset-0"
            style={{
              background:
                'conic-gradient(from 0deg at 50% 50%, rgba(56, 189, 248, 0.22) 0deg, rgba(56, 189, 248, 0.04) 48deg, transparent 62deg, transparent 360deg)',
            }}
          />
        )}

        {/* Center node: this device */}
        <div
          className="absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border border-sky-400/70 bg-blue-600/25 shadow-[0_0_24px_rgba(37,99,235,0.45)]"
          title={`This device: ${selfName} (0.00, 0.00)`}
        >
          <span className="h-3 w-3 rounded-full bg-sky-300" />
          <span className="pointer-events-none absolute top-full mt-1 rounded bg-[#050609]/85 px-1.5 py-0.5 font-mono text-[9px] text-sky-300 whitespace-nowrap tabular-nums">
            (0, 0)
          </span>
        </div>

        {/* Discovered peer markers */}
        {peerMarkers.map(({item, xPct, yPct, gridX, gridY, bearingDeg}) => (
          <button
            key={item.peer.id}
            type="button"
            onClick={() => onSelectPeer(item)}
            style={{left: `${xPct}%`, top: `${yPct}%`}}
            className={`group absolute flex min-h-[44px] min-w-[44px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
              item.channelOpen
                ? 'border-sky-300 bg-blue-600/40 text-sky-100 shadow-[0_0_20px_rgba(56,189,248,0.45)]'
                : 'border-slate-500/70 bg-slate-900/90 text-slate-200 hover:border-blue-400'
            }`}
            title={`${item.peer.name} — ${bearingDeg}° (${gridX}, ${gridY})`}
          >
            <PeerIcon type={item.peer.deviceType} className="h-4 w-4" />
            <span className="pointer-events-none absolute top-full mt-1 max-w-[116px] truncate rounded bg-[#050609]/90 px-1.5 py-0.5 text-[10px] font-medium text-slate-100 text-center leading-tight">
              <span className="block truncate">{item.peer.name}</span>
              <span className="block font-mono text-[9px] text-sky-300 tabular-nums">
                {String(bearingDeg).padStart(3, '0')}° ({gridX >= 0 ? '+' : ''}{gridX.toFixed(1)}, {gridY >= 0 ? '+' : ''}{gridY.toFixed(1)})
              </span>
            </span>
          </button>
        ))}

        {/* Quiet caption inside bottom of radar */}
        {peers.length === 0 && (
          <div className="pointer-events-none absolute inset-x-4 bottom-6 text-center">
            <p className="text-[11px] text-slate-400">
              {signalingState === 'online'
                ? 'Online & ready in room. Open the invite link on another device or tab to pair.'
                : 'Offline mode. DataBank files remain available locally.'}
            </p>
          </div>
        )}
      </div>

      {/* Peer coordinate readout list */}
      {peerMarkers.length > 0 && (
        <div className="mt-3 space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-white/10 dark:bg-[#050609]">
          {peerMarkers.map(({item, gridX, gridY, bearingDeg}) => (
            <button
              key={item.peer.id}
              type="button"
              onClick={() => onSelectPeer(item)}
              className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-[11px] transition-colors hover:bg-slate-200/70 dark:hover:bg-slate-800/70"
            >
              <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                {item.peer.name}
              </span>
              <span className="shrink-0 font-mono text-slate-600 dark:text-sky-300 tabular-nums">
                {String(bearingDeg).padStart(3, '0')}° · ({gridX >= 0 ? '+' : ''}{gridX.toFixed(2)}, {gridY >= 0 ? '+' : ''}{gridY.toFixed(2)})
              </span>
            </button>
          ))}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span className="truncate">You: {selfName}</span>
        <span className="shrink-0">
          {signalingState === 'online'
            ? 'Discovery active'
            : signalingState === 'connecting'
              ? 'Connecting'
              : 'Offline'}
        </span>
      </div>
    </div>
  );
};
