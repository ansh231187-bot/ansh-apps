import React, {useState} from 'react';
import {Download, MapPin, Navigation, Square, Star, Trash2, Upload} from 'lucide-react';
import type {SavedLocationPin} from '../types';
import {formatRelativeTime} from '../utils/format';

interface ExplorerViewProps {
  pins: SavedLocationPin[];
  isOnline: boolean;
  onAddPin: (pin: Omit<SavedLocationPin, 'id' | 'createdAt'>) => void;
  onDeletePin: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onImportPins: (pins: SavedLocationPin[]) => void;
  onToast: (msg: string) => void;
}

export const ExplorerView: React.FC<ExplorerViewProps> = ({
  pins,
  isOnline,
  onAddPin,
  onDeletePin,
  onToggleFavorite,
  onImportPins,
  onToast,
}) => {
  const [label, setLabel] = useState('');
  const [note, setNote] = useState('');
  const [durationMin, setDurationMin] = useState(30);
  const [sharingActive, setSharingActive] = useState(false);
  const [locating, setLocating] = useState(false);
  const [lastFix, setLastFix] = useState<{lat: number; lon: number; accuracy: number; ts: number} | null>(null);

  const captureCurrentLocation = () => {
    if (!navigator.geolocation) {
      onToast('Geolocation API is not available in this browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const fix = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lon: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy),
          ts: Date.now(),
        };
        setLastFix(fix);
        setSharingActive(true);
        onAddPin({
          label: label.trim() || 'Shared Checkpoint',
          lat: fix.lat,
          lon: fix.lon,
          accuracy: fix.accuracy,
          note: note.trim() || undefined,
          sharedBy: 'You (voluntary share)',
          expiresAt: Date.now() + durationMin * 60_000,
        });
        setLabel('');
        setNote('');
        setLocating(false);
        onToast(`Saved voluntary coordinates (±${fix.accuracy} m).`);
      },
      () => {
        setLocating(false);
        onToast('Location permission denied or unavailable.');
      },
      {enableHighAccuracy: true, timeout: 10_000},
    );
  };

  const handleExportPack = () => {
    const blob = new Blob([JSON.stringify({format: 'netbank-x-offline-pins-v1', pins}, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `netbank-explorer-pack-${Date.now()}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast('Exported offline location pack.');
  };

  const handleImportPack = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {pins?: SavedLocationPin[]};
      if (!Array.isArray(parsed.pins)) {
        onToast('Invalid offline location pack JSON.');
        return;
      }
      onImportPins(parsed.pins);
      onToast(`Imported ${parsed.pins.length} offline location pin(s).`);
    } catch {
      onToast('Could not read location pack file.');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          OBSIDIAN X Explorer (Offline Locations)
        </h2>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
          Save favourite coordinates, export offline location packs, and share GPS voluntarily—never tracks devices secretly.
        </p>
      </div>

      <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-4 text-xs text-cyan-900 dark:text-cyan-200">
        <strong>Map Region Status:</strong> Saved coordinate pins &amp; notes work <strong>100% offline</strong>. Raster street-map tiles require internet access (OpenStreetMap © OpenStreetMap contributors — offline vector tile caching requires the native Android MapLibre package).
        <span className="ml-2 font-semibold">
          Current network: {isOnline ? 'Online' : 'Offline (Saved Pins Only)'}
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#151923] lg:col-span-5">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Capture &amp; Share Location Voluntarily
          </h3>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Location label (e.g. Base Camp, College Gate)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
          />
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Personal note (optional)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
          />
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Share Duration: {durationMin} minutes
            </label>
            <input
              type="range"
              min={5}
              max={240}
              step={5}
              value={durationMin}
              onChange={(e) => setDurationMin(Number(e.target.value))}
              className="w-full accent-cyan-500"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={locating}
              onClick={captureCurrentLocation}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              <Navigation className="h-3.5 w-3.5" />
              {locating ? 'Reading GPS...' : 'Save Current GPS'}
            </button>
            {sharingActive && (
              <button
                type="button"
                onClick={() => {
                  setSharingActive(false);
                  onToast('Stopped active location sharing immediately.');
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-semibold text-white"
              >
                <Square className="h-3 w-3" />
                Stop Sharing
              </button>
            )}
          </div>
          {lastFix && (
            <p className="rounded-lg bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-700 dark:bg-white/[0.03] dark:text-slate-300">
              Last fix: {lastFix.lat}, {lastFix.lon} (±{lastFix.accuracy} m) ·{' '}
              {sharingActive ? 'Active' : 'Stopped'}
            </p>
          )}
        </div>

        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#151923] lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Offline Saved Locations ({pins.length})
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportPack}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:border-white/10 dark:text-slate-200"
              >
                <Download className="h-3 w-3" />
                Export Pack
              </button>
              <label className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer dark:border-white/10 dark:text-slate-200">
                <Upload className="h-3 w-3" />
                Import Pack
                <input type="file" accept=".json" onChange={(e) => void handleImportPack(e)} className="hidden" />
              </label>
            </div>
          </div>
          {pins.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No saved offline locations yet. Press &ldquo;Save Current GPS&rdquo; to bookmark your real coordinates.
            </p>
          ) : (
            <div className="space-y-2.5">
              {pins.map((p) => (
                <div
                  key={p.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-white/10 dark:bg-white/[0.03]"
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                      <MapPin className="h-3.5 w-3.5 text-cyan-500" />
                      {p.label}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-cyan-600 dark:text-[#32D9FF]">
                      {p.lat.toFixed(6)}, {p.lon.toFixed(6)}
                      {p.accuracy !== undefined ? ` (±${p.accuracy} m)` : ''}
                    </p>
                    {p.note && <p className="mt-1 text-slate-600 dark:text-slate-300">{p.note}</p>}
                    <p className="mt-1 text-[10px] text-slate-500">
                      Saved {formatRelativeTime(p.createdAt)} · Offline ready
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(p.id)}
                      aria-label="Toggle favorite"
                      className={`rounded p-1.5 ${p.favorite ? 'text-amber-400' : 'text-slate-400'}`}
                    >
                      <Star className="h-3.5 w-3.5" fill={p.favorite ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePin(p.id)}
                      aria-label="Delete location"
                      className="rounded p-1.5 text-slate-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
