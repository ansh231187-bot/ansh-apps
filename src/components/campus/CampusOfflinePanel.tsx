import React, {useState} from 'react';
import {Check, Download, HardDrive, Trash2} from 'lucide-react';
import type {CampusBuilding, OfflineCampusManifest} from '../../campus/campusTypes';
import {formatBytes} from '../../utils/format';

interface CampusOfflinePanelProps {
  buildings: CampusBuilding[];
  manifest: OfflineCampusManifest;
  storageQuota: {usageBytes: number; quotaBytes: number; availableBytes: number};
  downloading: boolean;
  progressPct: number;
  progressLabel: string;
  onDownloadAll: () => void;
  onDownloadBuilding: (b: CampusBuilding) => void;
  onRemoveBuilding: (buildingId: string) => void;
  onClose: () => void;
}

export const CampusOfflinePanel: React.FC<CampusOfflinePanelProps> = ({
  buildings,
  manifest,
  storageQuota,
  downloading,
  progressPct,
  progressLabel,
  onDownloadAll,
  onDownloadBuilding,
  onRemoveBuilding,
  onClose,
}) => {
  const [filter, setFilter] = useState<'all' | 'downloaded' | 'pending'>('all');

  const downloadedCount = Object.keys(manifest.buildings).length;
  const totalDownloadedBytes =
    manifest.coreSizeBytes +
    Object.values(manifest.buildings).reduce((sum, r) => sum + r.sizeBytes, 0);

  const visible = buildings.filter((b) => {
    const isDl = Boolean(manifest.buildings[b.id]);
    if (filter === 'downloaded') return isDl;
    if (filter === 'pending') return !isDl;
    return true;
  });

  return (
    <div className="rounded-2xl border border-white/15 bg-[#090b10]/96 p-4 text-slate-100 shadow-2xl max-h-[70vh] overflow-y-auto scrollbar-thin">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <HardDrive className="h-4 w-4 text-[#32D9FF]" />
          <h3 className="font-display text-sm font-semibold text-white">Offline 3D Campus Storage</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-white/15 px-2.5 py-1 text-xs text-slate-300 hover:bg-white/10 cursor-pointer"
        >
          Close
        </button>
      </div>

      {/* Summary metrics */}
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-white/5 p-2.5">
          <p className="font-mono text-sm font-semibold text-white tabular-nums">
            {downloadedCount}/{buildings.length}
          </p>
          <p className="text-[11px] text-slate-400">Buildings saved</p>
        </div>
        <div className="rounded-xl bg-white/5 p-2.5">
          <p className="font-mono text-sm font-semibold text-[#32D9FF] tabular-nums">
            {formatBytes(totalDownloadedBytes)}
          </p>
          <p className="text-[11px] text-slate-400">Campus cache</p>
        </div>
        <div className="rounded-xl bg-white/5 p-2.5">
          <p className="font-mono text-sm font-semibold text-white tabular-nums">
            {storageQuota.quotaBytes > 0 ? formatBytes(storageQuota.availableBytes) : 'Unknown'}
          </p>
          <p className="text-[11px] text-slate-400">Available</p>
        </div>
      </div>

      <button
        type="button"
        disabled={downloading}
        onClick={onDownloadAll}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF174F] to-[#C60035] py-2.5 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
      >
        <Download className="h-4 w-4" />
        {downloading ? `Downloading ${progressLabel}... ${progressPct}%` : 'DOWNLOAD CAMPUS'}
      </button>

      {downloading && (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full bg-gradient-to-r from-[#FF174F] to-[#32D9FF] transition-all"
            style={{width: `${progressPct}%`}}
          />
        </div>
      )}

      <p className="mt-2 text-[11px] text-slate-400">
        Last updated:{' '}
        {manifest.lastUpdatedAt > 0
          ? new Date(manifest.lastUpdatedAt).toLocaleString()
          : 'Not downloaded yet'}
        . Only buildings marked Saved are cached in local IndexedDB for offline directory &amp; navigation.
      </p>

      <div className="mt-3 flex items-center gap-1 rounded-lg bg-white/5 p-1">
        {([
          ['all', `All (${buildings.length})`],
          ['downloaded', `Saved (${downloadedCount})`],
          ['pending', `Not saved (${buildings.length - downloadedCount})`],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={`flex-1 rounded-md py-1 text-xs font-medium cursor-pointer ${
              filter === id ? 'bg-[#1d2330] text-white' : 'text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-2 divide-y divide-white/8">
        {visible.map((b) => {
          const rec = manifest.buildings[b.id];
          return (
            <div key={b.id} className="flex items-center justify-between gap-2 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-white">{b.shortName}</p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  {rec
                    ? `Saved · ${formatBytes(rec.sizeBytes)}`
                    : `Not downloaded · ~${b.approximateSizeKb} KB`}
                </p>
              </div>
              {rec ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                    <Check className="h-3.5 w-3.5" />
                    Offline
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveBuilding(b.id)}
                    aria-label={`Remove ${b.shortName}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:bg-white/10 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={downloading}
                  onClick={() => onDownloadBuilding(b)}
                  className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-[#32D9FF]/60 hover:text-[#32D9FF] cursor-pointer"
                >
                  Save
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
