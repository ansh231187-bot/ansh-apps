import React from 'react';
import {Box, Building2, CheckCircle2, Info, MapPin, Navigation, Upload, X} from 'lucide-react';
import {
  VERIFICATION_LABELS,
  type CampusBuilding,
} from '../../campus/campusTypes';

interface BuildingDetailCardProps {
  building: CampusBuilding;
  onRouteHere: (buildingId: string) => void;
  onFocusHere: (building: CampusBuilding) => void;
  onExplore3D?: (buildingId: string) => void;
  onUploadGlb?: (buildingId: string, file: File) => void;
  onOpenEditor: () => void;
  onClose: () => void;
}

export const BuildingDetailCard: React.FC<BuildingDetailCardProps> = ({
  building,
  onRouteHere,
  onFocusHere,
  onExplore3D,
  onUploadGlb,
  onOpenEditor,
  onClose,
}) => {
  const badge = VERIFICATION_LABELS[building.verificationStatus];
  const hasEnt = building.entrances.some((e) => e.verified);
  const estHeight =
    building.heightMeters ??
    (building.footprintAreaM2 ? Math.round(Math.min(25, Math.max(13, Math.sqrt(building.footprintAreaM2) * 0.27))) : null);

  return (
    <div className="rounded-2xl border border-white/15 bg-[#090b10]/96 p-3.5 shadow-2xl">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#32D9FF]/15 text-[#32D9FF]">
            <Building2 className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-white truncate">{building.officialName}</h3>
            <p className="text-[11px] text-slate-400 truncate">{building.subtitle}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close building details"
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${badge.badgeBg} ${badge.colorClass}`}>
          <CheckCircle2 className="h-3 w-3" />
          {badge.label}
        </span>
        {building.verifiedFootprint && (
          <span className="rounded-md border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
            Verified footprint
          </span>
        )}
        {building.isVirtualModel && (
          <span className="rounded-md border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-300">
            Virtual 3D model
          </span>
        )}
      </div>

      <p className="mt-2 text-[11px] leading-relaxed text-slate-300">{building.description}</p>

      {building.aliasNote && (
        <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-amber-400/30 bg-amber-500/10 p-2 text-[10px] text-amber-200">
          <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{building.aliasNote}</span>
        </div>
      )}

      <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[11px]">
        <div className="rounded-lg bg-white/[0.04] px-2.5 py-1.5">
          <p className="text-[10px] text-slate-400">Coordinates</p>
          <p className="font-mono text-slate-200">
            {building.latitude !== null && building.longitude !== null
              ? `${building.latitude.toFixed(5)}, ${building.longitude.toFixed(5)}`
              : 'Unpinned'}
          </p>
        </div>
        <div className="rounded-lg bg-white/[0.04] px-2.5 py-1.5">
          <p className="text-[10px] text-slate-400">Height / Footprint</p>
          <p className="font-mono text-slate-200">
            {estHeight ? `~${estHeight}m (est.)` : 'Pending'}
            {building.footprintAreaM2 ? ` · ${building.footprintAreaM2.toLocaleString()} m²` : ''}
          </p>
        </div>
        <div className="rounded-lg bg-white/[0.04] px-2.5 py-1.5">
          <p className="text-[10px] text-slate-400">Entrance Status</p>
          <p className={hasEnt ? 'text-emerald-300 font-medium' : 'text-amber-300 font-medium'}>
            {hasEnt ? `${building.entrances.length} verified entrance(s)` : 'Awaiting verification'}
          </p>
        </div>
        <div className="rounded-lg bg-white/[0.04] px-2.5 py-1.5">
          <p className="text-[10px] text-slate-400">Floors</p>
          <p className="text-slate-200">
            {building.floors.length > 0 ? `${building.floors.length} mapped` : 'Exterior twin only'}
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onRouteHere(building.id)}
          className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-[#FF174F] px-3 py-2 text-xs font-semibold text-white hover:bg-[#e01545] cursor-pointer"
        >
          <Navigation className="h-3.5 w-3.5" />
          Route Here
        </button>
        {onExplore3D && !building.id.startsWith('vfp-') && (
          <button
            type="button"
            onClick={() => onExplore3D(building.id)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#32D9FF]/45 bg-[#32D9FF]/15 px-3 py-2 text-xs font-semibold text-[#32D9FF] hover:bg-[#32D9FF]/25 cursor-pointer"
          >
            <Box className="h-3.5 w-3.5" />
            3D Model
          </button>
        )}
        {building.isPlacedOnMap && (
          <button
            type="button"
            onClick={() => onFocusHere(building)}
            className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            <MapPin className="h-3.5 w-3.5" />
            Focus
          </button>
        )}
        {!building.isPlacedOnMap && (
          <button
            type="button"
            onClick={onOpenEditor}
            className="inline-flex items-center gap-1 rounded-xl border border-amber-400/40 bg-amber-500/12 px-3 py-2 text-xs font-medium text-amber-200 hover:bg-amber-500/20 cursor-pointer"
          >
            Pin Position
          </button>
        )}
        {onUploadGlb && building.isPlacedOnMap && (
          <label className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer">
            <Upload className="h-3.5 w-3.5" />
            GLB
            <input
              type="file"
              accept=".glb,.gltf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadGlb(building.id, file);
                e.target.value = '';
              }}
            />
          </label>
        )}
      </div>
    </div>
  );
};
