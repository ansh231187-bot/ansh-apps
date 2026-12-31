import React, {useEffect, useState} from 'react';
import {Building2, Check, CloudUpload, Copy, Lock, MapPin, ShieldCheck, Trash2, Unlock, X} from 'lucide-react';
import {CONFIRMED_NIU_LANDMARKS} from '../../campus/campusData';
import type {CampusBuilding} from '../../campus/campusTypes';
import type {SavedFootprintMeta} from '../../campus/campusStorage';

interface BuildingNameModalProps {
  footprint: CampusBuilding;
  savedMeta?: SavedFootprintMeta;
  allSavedNames: Record<number, SavedFootprintMeta>;
  namedCount: number;
  totalFootprints: number;
  isLocked?: boolean;
  isAdmin?: boolean;
  cloudSynced?: boolean;
  cloudBusy?: boolean;
  hasUnpublishedLocal?: boolean;
  onSave: (osmId: number, meta: SavedFootprintMeta) => void;
  onClear: (osmId: number) => void;
  onLockAll: () => void;
  onUnlockAll?: () => void;
  onPublishAll?: () => void;
  onCopyAllJson: () => void;
  onRouteHere?: (osmId: number) => void;
  onClose: () => void;
}

const OFFICIAL_QUICK_PICKS = CONFIRMED_NIU_LANDMARKS.map((b) => b.officialName);

export const BuildingNameModal: React.FC<BuildingNameModalProps> = ({
  footprint,
  savedMeta,
  allSavedNames,
  namedCount,
  totalFootprints,
  isLocked = false,
  isAdmin = false,
  cloudSynced = false,
  cloudBusy = false,
  hasUnpublishedLocal = false,
  onSave,
  onClear,
  onLockAll,
  onUnlockAll,
  onPublishAll,
  onCopyAllJson,
  onRouteHere,
  onClose,
}) => {
  const [name, setName] = useState(savedMeta?.name || '');
  const [floors, setFloors] = useState<number>(savedMeta?.floorCount || 4);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setName(savedMeta?.name || '');
    setFloors(savedMeta?.floorCount || 4);
  }, [footprint.osmId, savedMeta?.name, savedMeta?.floorCount]);

  const osmId = footprint.osmId;
  if (!osmId) return null;

  const canEdit = isAdmin && !isLocked;

  const usedByOther = new Map<string, number>();
  for (const [k, v] of Object.entries(allSavedNames)) {
    const idNum = Number(k);
    if (idNum !== osmId && v?.name?.trim()) {
      usedByOther.set(v.name.trim().toLowerCase(), idNum);
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || cloudBusy) return;
    const cleaned = name.trim();
    if (!cleaned) return;
    onSave(osmId, {
      name: cleaned,
      floorCount: floors,
      updatedAt: Date.now(),
    });
  };

  const handleCopy = () => {
    onCopyAllJson();
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm">
      <div className="ox-glass-panel w-full max-w-[440px] rounded-2xl border border-[#32D9FF]/35 p-4 text-white shadow-[0_20px_60px_rgba(0,0,0,0.85)]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                !canEdit
                  ? 'border-emerald-400/50 bg-emerald-500/15'
                  : 'border-[#32D9FF]/40 bg-[#32D9FF]/15'
              }`}
            >
              {!canEdit ? (
                <Lock className="h-4 w-4 text-emerald-400" />
              ) : (
                <Building2 className="h-4.5 w-4.5 text-[#32D9FF]" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-semibold tracking-wide text-white truncate">
                {savedMeta?.name
                  ? savedMeta.name
                  : !canEdit
                    ? 'Building Names Read-Only'
                    : 'Name This Building'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {!canEdit
                  ? `Read-only · ${namedCount}/${totalFootprints} named${cloudSynced ? ' · Synced' : ''}`
                  : `Admin editor · ${Math.round(footprint.footprintAreaM2 || 0)} m² · ${namedCount}/${totalFootprints} named`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close naming dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] text-slate-300 font-mono">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#32D9FF]" />
          <span>
            {footprint.latitude?.toFixed(6)}, {footprint.longitude?.toFixed(6)}
          </span>
        </div>

        {isAdmin && hasUnpublishedLocal && onPublishAll && (
          <div className="mt-3 rounded-xl border border-amber-400/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-100 space-y-2">
            <p className="leading-snug">
              You have local building names saved on this browser that aren&apos;t published to all
              devices yet. Publish them now so every downloaded app shows them!
            </p>
            <button
              type="button"
              disabled={cloudBusy}
              onClick={onPublishAll}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-400 px-2.5 py-1.5 text-[11px] font-bold text-[#050609] hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              {cloudBusy ? 'Publishing…' : `Publish & Lock All (${namedCount}) for Everyone`}
            </button>
          </div>
        )}

        {!canEdit ? (
          <div className="mt-3 space-y-3">
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs leading-relaxed text-emerald-100 flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
              <span>
                {isLocked
                  ? 'Building names are finalized and locked globally so nobody can edit or rename them.'
                  : 'Only the verified campus owner account can assign or change building names. Everyone else has read-only access.'}
              </span>
            </div>
            {savedMeta?.name && onRouteHere && (
              <button
                type="button"
                onClick={() => onRouteHere(osmId)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FF174F] px-3 py-2 text-xs font-semibold text-white hover:bg-[#ff3366] cursor-pointer"
              >
                Route Here
              </button>
            )}
            {isAdmin && isLocked && onUnlockAll && (
              <button
                type="button"
                disabled={cloudBusy}
                onClick={onUnlockAll}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-slate-300 hover:border-[#32D9FF]/45 hover:text-white disabled:opacity-50 cursor-pointer"
              >
                <Unlock className="h-3.5 w-3.5" />
                {cloudBusy ? 'Updating…' : 'Unlock to Edit (Owner Only)'}
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-3 space-y-3">
            <div>
              <label
                htmlFor="fp-name-input"
                className="block text-[11px] font-medium uppercase tracking-wider text-slate-400 mb-1"
              >
                Permanent Building Name (Saved to Cloud)
              </label>
              <input
                id="fp-name-input"
                type="text"
                autoFocus
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Type building name (e.g. Newton Block)"
                className="w-full rounded-xl border border-[#32D9FF]/35 bg-[#050609]/85 px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-[#32D9FF] focus:ring-1 focus:ring-[#32D9FF]/40"
              />
            </div>

            <div>
              <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400 mb-1.5">
                Quick-Pick Official NIU Names
              </p>
              <div className="flex flex-wrap gap-1.5">
                {OFFICIAL_QUICK_PICKS.map((pick) => {
                  const isCurrent = name.trim().toLowerCase() === pick.toLowerCase();
                  const assignedElsewhere = usedByOther.has(pick.toLowerCase());
                  return (
                    <button
                      key={pick}
                      type="button"
                      onClick={() => setName(pick)}
                      className={`rounded-lg border px-2 py-1 text-[11px] transition cursor-pointer ${
                        isCurrent
                          ? 'border-[#32D9FF] bg-[#32D9FF]/20 text-[#32D9FF] font-semibold'
                          : assignedElsewhere
                            ? 'border-white/10 bg-white/[0.03] text-slate-500 hover:border-white/25 hover:text-slate-300'
                            : 'border-white/15 bg-white/5 text-slate-200 hover:border-[#32D9FF]/50 hover:text-white'
                      }`}
                    >
                      {pick}
                      {assignedElsewhere ? ' (used)' : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[11px] text-slate-400">Approx. Floors (3D height)</span>
              <div className="flex items-center gap-1">
                {[2, 3, 4, 5, 6, 8].map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFloors(f)}
                    className={`h-7 w-7 rounded-lg text-[11px] font-mono cursor-pointer transition ${
                      floors === f
                        ? 'bg-[#32D9FF] text-[#050609] font-bold'
                        : 'border border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={!name.trim() || cloudBusy}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#32D9FF] px-3 py-2 text-xs font-bold text-[#050609] hover:bg-[#5ce2ff] disabled:opacity-40 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                {cloudBusy ? 'Saving…' : 'Save & Sync Globally'}
              </button>
              {savedMeta?.name && onRouteHere && (
                <button
                  type="button"
                  onClick={() => onRouteHere(osmId)}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#FF174F] px-3 py-2 text-xs font-semibold text-white hover:bg-[#ff3366] cursor-pointer"
                >
                  Route Here
                </button>
              )}
            </div>
          </form>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-[#32D9FF]/50 hover:text-white cursor-pointer"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[#32D9FF]" />
            )}
            {copied ? 'Copied JSON!' : `Copy Names JSON (${namedCount})`}
          </button>

          {canEdit && (
            <div className="flex items-center gap-1.5">
              {namedCount > 0 && (
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={onLockAll}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50 cursor-pointer"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {cloudBusy ? 'Locking…' : 'Finalize & Lock'}
                </button>
              )}
              {savedMeta?.name && (
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => onClear(osmId)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
