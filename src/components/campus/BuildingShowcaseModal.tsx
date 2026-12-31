import React, {useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ExternalLink,
  Navigation,
  PenSquare,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  BuildingShowcaseEngine,
  type ShowcaseAngle,
} from '../../campus/buildingShowcaseEngine';
import {
  getBuildingArchitecturalProfile,
  OFFICIAL_NIU_REFERENCES,
} from '../../campus/niuReferences';
import type {CampusBuilding} from '../../campus/campusTypes';

interface BuildingShowcaseModalProps {
  buildings: CampusBuilding[];
  activeBuildingId: string;
  onSelectBuilding: (buildingId: string) => void;
  onRouteHere: (buildingId: string) => void;
  onPinOnSatellite: (buildingId: string) => void;
  onClose: () => void;
}

export const BuildingShowcaseModal: React.FC<BuildingShowcaseModalProps> = ({
  buildings,
  activeBuildingId,
  onSelectBuilding,
  onRouteHere,
  onPinOnSatellite,
  onClose,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BuildingShowcaseEngine | null>(null);
  const [angle, setAngle] = useState<ShowcaseAngle>('front');
  const [autoOrbit, setAutoOrbit] = useState(true);

  // Only show the official named campus blocks inside the student 3D Building Explorer
  const showcaseList = buildings.filter((b) => !b.id.startsWith('vfp-'));
  const activeBuilding =
    showcaseList.find((b) => b.id === activeBuildingId) || showcaseList[0] || buildings[0];
  const profile = getBuildingArchitecturalProfile(activeBuilding?.id || '');
  const linkedRefs = OFFICIAL_NIU_REFERENCES.filter((r) => profile.referenceIds.includes(r.id));

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const engine = new BuildingShowcaseEngine(host, profile.archetype);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setArchetype(profile.archetype);
    setAngle('front');
  }, [profile.archetype]);

  const handleAngle = (next: ShowcaseAngle) => {
    setAngle(next);
    engineRef.current?.setAngle(next);
  };

  const handleToggleOrbit = () => {
    const next = !autoOrbit;
    setAutoOrbit(next);
    engineRef.current?.setAutoRotate(next);
  };

  if (!activeBuilding) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050609]/88 p-3 sm:p-5">
      <div className="relative flex h-[min(760px,92dvh)] w-[min(1100px,96vw)] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#090b10] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#32D9FF]/15 text-[#32D9FF]">
              <Building2 className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-sm sm:text-base font-semibold text-white truncate">
                Level 2 · {profile.displayName}
              </h3>
              <p className="text-[11px] text-slate-400 truncate">{profile.tagline}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close building explorer"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Building Selector Strip */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-white/10 bg-[#050609] px-4 py-2">
          {showcaseList.map((b) => {
            const selected = b.id === activeBuilding.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => onSelectBuilding(b.id)}
                className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition cursor-pointer ${
                  selected
                    ? 'border-[#FF174F] bg-[#FF174F] text-white'
                    : b.isPlacedOnMap
                      ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
                      : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {b.shortName}
              </button>
            );
          })}
        </div>

        {/* Main Split: Interactive 3D Viewport + Verified Architectural Info */}
        <div className="grid flex-1 min-h-0 grid-cols-1 lg:grid-cols-[1.45fr_1fr]">
          {/* 3D Architectural Preview Canvas */}
          <div className="relative min-h-[260px] bg-[#0f1726]">
            <div ref={hostRef} className="h-full w-full touch-none" />

            {/* Honest Model Classification Banner */}
            <div className="pointer-events-none absolute top-3 left-3 max-w-[85%] rounded-lg border border-amber-400/40 bg-[#090b10]/92 px-2.5 py-1.5 text-[10px] text-amber-200">
              <p className="font-semibold">
                {activeBuilding.isPlacedOnMap
                  ? 'Architectural 3D Model · Pinned Location'
                  : 'Conceptual Architectural Preview · Exact Map Pin Pending'}
              </p>
              <p className="text-slate-300">
                Drag to orbit · Scroll to zoom · Not a substitute for verified GPS coordinates
              </p>
            </div>

            {/* Camera Angle Controls */}
            <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-1 rounded-xl border border-white/12 bg-[#090b10]/92 p-1">
              {([
                ['front', 'Entrance'],
                ['courtyard', 'Courtyard'],
                ['aerial', 'Aerial'],
              ] as const).map(([aId, aLabel]) => (
                <button
                  key={aId}
                  type="button"
                  onClick={() => handleAngle(aId)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    angle === aId
                      ? 'bg-[#32D9FF] text-[#050609]'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {aLabel}
                </button>
              ))}
              <button
                type="button"
                onClick={handleToggleOrbit}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] cursor-pointer ${
                  autoOrbit ? 'bg-white/15 text-white' : 'text-slate-400 hover:bg-white/10'
                }`}
              >
                <RotateCcw className="h-3 w-3" />
                {autoOrbit ? 'Orbit On' : 'Orbit Off'}
              </button>
            </div>
          </div>

          {/* Right Panel: Verified Facts, Architectural Cues, Official Sources & Actions */}
          <div className="flex flex-col overflow-y-auto border-t lg:border-t-0 lg:border-l border-white/10 bg-[#090b10] p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {activeBuilding.isPlacedOnMap ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Verified position on map
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                  <AlertTriangle className="h-3 w-3" />
                  Missing verified coordinates
                </span>
              )}
              <span className="rounded-md border border-sky-400/35 bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-300">
                {profile.approximateProportions}
              </span>
            </div>

            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#32D9FF]">
                Verified University Facts
              </h4>
              <ul className="mt-1 space-y-1 text-[11px] text-slate-300 list-disc pl-4">
                {profile.verifiedFacts.map((fact, i) => (
                  <li key={i}>{fact}</li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-300">
                Distinct Architectural Design Cues
              </h4>
              <ul className="mt-1 space-y-1 text-[11px] text-slate-400 list-disc pl-4">
                {profile.architecturalCues.map((cue, i) => (
                  <li key={i}>{cue}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-amber-400/25 bg-amber-500/8 p-2.5 text-[11px] text-amber-100">
              <p className="font-semibold text-amber-300">Campus Structure Note</p>
              <p className="mt-0.5 text-slate-200">{profile.wingRelationshipNote}</p>
            </div>

            {linkedRefs.length > 0 && (
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-300">
                  Official NIU References
                </h4>
                <div className="mt-1.5 space-y-1">
                  {linkedRefs.map((ref) => (
                    <a
                      key={ref.id}
                      href={ref.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-slate-200 hover:border-[#32D9FF]/50 hover:bg-[#32D9FF]/10"
                    >
                      <span className="truncate">{ref.title}</span>
                      <ExternalLink className="h-3 w-3 shrink-0 text-[#32D9FF]" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-auto pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRouteHere(activeBuilding.id);
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FF174F] px-3 py-2 text-xs font-semibold text-white hover:bg-[#e01545] cursor-pointer"
              >
                <Navigation className="h-3.5 w-3.5" />
                {activeBuilding.isPlacedOnMap ? 'Preview Route Here' : 'Check Route Status'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPinOnSatellite(activeBuilding.id);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#32D9FF]/45 bg-[#32D9FF]/12 px-3 py-2 text-xs font-medium text-[#32D9FF] hover:bg-[#32D9FF]/20 cursor-pointer"
              >
                <PenSquare className="h-3.5 w-3.5" />
                Pin on Satellite
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
