import React, {useMemo, useState} from 'react';
import {
  Accessibility,
  AlertCircle,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Clock,
  CornerUpLeft,
  CornerUpRight,
  Heart,
  LocateFixed,
  MapPin,
  Navigation,
  Play,
  Route as RouteIcon,
  Search,
  Undo2,
  X,
} from 'lucide-react';
import {
  type CampusBuilding,
  type CampusExperienceMode,
  type CampusRoute,
  type RouteOption,
  type RouteStep,
} from '../../campus/campusTypes';
import type {CampusRecentEntry} from '../../campus/campusStorage';

export interface StartOption {
  nodeId: string;
  label: string;
  kind: 'gps' | 'gate' | 'qr' | 'building';
}

interface FindDestinationPanelProps {
  experienceMode: CampusExperienceMode;
  buildings: CampusBuilding[];
  startOptions: StartOption[];
  selectedStartNodeId: string;
  selectedDestId: string | null;
  routeOptions: RouteOption[];
  selectedRouteOptionId: string;
  activeRoute: CampusRoute | null;
  accessibleOnly: boolean;
  favorites: string[];
  recents: CampusRecentEntry[];
  gpsStatus: string | null;
  onSelectStartNode: (nodeId: string) => void;
  onUseGpsStart: () => void;
  onSelectDestBuilding: (buildingId: string) => void;
  onSelectRouteOption: (optionId: string) => void;
  onToggleAccessibleOnly: () => void;
  onToggleFavorite: (buildingId: string) => void;
  onStart3DPreview: () => void;
  onStartNavigation: () => void;
  onClose: () => void;
}

const POPULAR_IDS = [
  'landmark-admin-block',
  'landmark-niims-hospital',
  'landmark-newton-block',
  'landmark-niims-academic',
  'landmark-charles-darwin-library',
  'landmark-sohs-block',
];

function TurnIcon({turn}: {turn?: RouteStep['turn']}) {
  if (turn === 'left' || turn === 'slight_left') return <CornerUpLeft className="h-3.5 w-3.5 text-[#32D9FF]" />;
  if (turn === 'right' || turn === 'slight_right') return <CornerUpRight className="h-3.5 w-3.5 text-[#32D9FF]" />;
  if (turn === 'uturn') return <Undo2 className="h-3.5 w-3.5 text-amber-300" />;
  if (turn === 'arrive') return <MapPin className="h-3.5 w-3.5 text-[#FF174F]" />;
  return <ArrowUp className="h-3.5 w-3.5 text-[#32D9FF]" />;
}

export const FindDestinationPanel: React.FC<FindDestinationPanelProps> = ({
  experienceMode,
  buildings,
  startOptions,
  selectedStartNodeId,
  selectedDestId,
  routeOptions,
  selectedRouteOptionId,
  activeRoute,
  accessibleOnly,
  favorites,
  recents,
  gpsStatus,
  onSelectStartNode,
  onUseGpsStart,
  onSelectDestBuilding,
  onSelectRouteOption,
  onToggleAccessibleOnly,
  onToggleFavorite,
  onStart3DPreview,
  onStartNavigation,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const isPreviewMode = experienceMode === 'preview';
  const isLiveMode = experienceMode === 'live';

  const destBuilding = useMemo(
    () => buildings.find((b) => b.id === selectedDestId) || null,
    [buildings, selectedDestId],
  );

  const filteredBuildings = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return buildings;
    return buildings.filter(
      (b) =>
        b.officialName.toLowerCase().includes(q) ||
        b.shortName.toLowerCase().includes(q) ||
        b.subtitle.toLowerCase().includes(q) ||
        b.departments.some((d) => d.toLowerCase().includes(q)) ||
        b.categories.some((c) => c.includes(q)),
    );
  }, [buildings, query]);

  const popularBuildings = useMemo(
    () => POPULAR_IDS.map((id) => buildings.find((b) => b.id === id)).filter(Boolean) as CampusBuilding[],
    [buildings],
  );

  const favoriteBuildings = useMemo(
    () => buildings.filter((b) => favorites.includes(b.id)),
    [buildings, favorites],
  );

  return (
    <div className="flex max-h-[68dvh] w-full flex-col overflow-hidden rounded-2xl border border-white/15 bg-[rgba(9,11,16,0.96)] text-slate-100 shadow-2xl">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
        <div className="flex items-center gap-2">
          {isLiveMode ? (
            <Navigation className="h-4 w-4 text-[#FF174F]" />
          ) : (
            <RouteIcon className="h-4 w-4 text-[#FF174F]" />
          )}
          <h3 className="font-display text-sm font-semibold tracking-wide text-white">
            {isLiveMode
              ? 'Live Walking Navigation'
              : isPreviewMode
                ? 'Preview Route (No GPS Required)'
                : 'Search Campus & Routes'}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close panel"
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 scrollbar-thin">
        {/* Starting Point Selector */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-medium text-slate-300">
              Starting Point
            </label>
            {isLiveMode && (
              <button
                type="button"
                onClick={onUseGpsStart}
                className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-2 py-0.5 text-[11px] font-medium text-sky-300 hover:bg-sky-500/25 cursor-pointer"
              >
                <LocateFixed className="h-3 w-3" />
                Use My GPS
              </button>
            )}
          </div>
          <select
            aria-label="Select starting location"
            value={selectedStartNodeId}
            onChange={(e) => onSelectStartNode(e.target.value)}
            className="w-full rounded-xl border border-white/12 bg-[#121622] px-3 py-2 text-xs text-white focus:border-[#32D9FF] focus:outline-none cursor-pointer"
          >
            {startOptions.map((opt) => (
              <option key={opt.nodeId} value={opt.nodeId}>
                {opt.label}
              </option>
            ))}
          </select>
          {isLiveMode && gpsStatus && <p className="text-[11px] text-sky-300">{gpsStatus}</p>}
          {!isLiveMode && (
            <p className="text-[11px] text-slate-400">
              Pick any gate, building, or entrance manually — works from home without GPS tracking.
            </p>
          )}
        </div>

        {/* Search Destination */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-medium text-slate-300">Destination</label>
          <div className="flex items-center gap-2 rounded-xl border border-white/12 bg-[#121622] px-3 py-2 focus-within:border-[#FF174F]">
            <Search className="h-3.5 w-3.5 shrink-0 text-[#FF174F]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Newton, SOAHS, NIIMS, Library..."
              className="w-full bg-transparent text-xs text-white placeholder-slate-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Accessibility filter */}
        <button
          type="button"
          onClick={onToggleAccessibleOnly}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
            accessibleOnly
              ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
              : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
          }`}
        >
          <Accessibility className="h-3.5 w-3.5" />
          Accessible walking paths only (avoid stairs)
        </button>

        {/* Active Route Result + Multi-Route Options */}
        {destBuilding && (
          <div className="rounded-xl border border-white/12 bg-[#101420] p-3 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-white truncate">
                    {destBuilding.officialName}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(destBuilding.id)}
                    aria-label="Favorite destination"
                    className={favorites.includes(destBuilding.id) ? 'text-[#FF174F]' : 'text-slate-400'}
                  >
                    <Heart
                      className={`h-3.5 w-3.5 cursor-pointer ${
                        favorites.includes(destBuilding.id) ? 'fill-current' : ''
                      }`}
                    />
                  </button>
                </div>
                {destBuilding.aliasNote && (
                  <p className="mt-0.5 text-[10px] text-amber-200/90">
                    Note: {destBuilding.aliasNote}
                  </p>
                )}
              </div>
              <span className={`shrink-0 text-[10px] font-medium ${activeRoute ? 'text-emerald-300' : 'text-rose-300'}`}>
                {activeRoute
                  ? activeRoute.containsUnverifiedConnector
                    ? 'Approx. entrance'
                    : 'Verified path'
                  : 'Route unavailable'}
              </span>
            </div>

            {activeRoute ? (
              <>
                {/* Route options selector (Shortest / Alternative / Accessible) */}
                {routeOptions.length > 0 && (
                  <div className="space-y-1.5">
                    {routeOptions.map((opt) => {
                      const active = opt.id === selectedRouteOptionId;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onSelectRouteOption(opt.id)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition cursor-pointer ${
                            active
                              ? 'border-[#FF174F] bg-[#FF174F]/14 text-white'
                              : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-[#32D9FF]/50'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold flex items-center gap-1.5">
                              <span
                                className="inline-block h-2 w-2 rounded-full shrink-0"
                                style={{
                                  backgroundColor:
                                    active
                                      ? '#FF174F'
                                      : opt.kind === 'accessible'
                                        ? '#10B981'
                                        : '#32D9FF',
                                }}
                              />
                              <span className="truncate">{opt.label}</span>
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {opt.routeTypeLabel} · {opt.turnCount} turn(s) ·{' '}
                              {opt.accessible ? 'Accessible' : 'Has stairs'}
                            </p>
                          </div>
                          <div className="shrink-0 text-right tabular-nums">
                            <p className={`text-xs font-mono font-semibold ${active ? 'text-[#FF174F]' : 'text-[#32D9FF]'}`}>
                              {opt.route.totalDistanceMeters} m
                            </p>
                            <p className="text-[10px] text-slate-400">
                              ~{opt.route.estimatedMinutes} min
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Action buttons strictly separated between Route Preview and Live Navigation */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onStart3DPreview}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold cursor-pointer ${
                      !isLiveMode
                        ? 'bg-[#FF174F] text-white hover:brightness-110'
                        : 'border border-[#32D9FF]/45 bg-[#32D9FF]/12 text-[#32D9FF] hover:bg-[#32D9FF]/20'
                    }`}
                  >
                    <Play className="h-3.5 w-3.5" />
                    3D Route Preview
                  </button>
                  {isLiveMode && (
                    <button
                      type="button"
                      onClick={onStartNavigation}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF174F] to-[#C60035] py-2.5 text-xs font-semibold text-white hover:brightness-110 cursor-pointer"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      Start Live Navigation
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Turn-by-turn steps along real geometry */}
                <div className="max-h-36 overflow-y-auto divide-y divide-white/8 pt-1 scrollbar-thin">
                  {activeRoute.steps.map((s, idx) => (
                    <div key={idx} className="flex items-start gap-2 py-1.5 text-[11px]">
                      <span className="mt-0.5 shrink-0">
                        <TurnIcon turn={s.turn} />
                      </span>
                      <span className="flex-1 text-slate-200">{s.instruction}</span>
                      {s.distanceMeters > 0 && (
                        <span className="shrink-0 font-mono text-[10px] text-slate-400 tabular-nums">
                          {s.distanceMeters} m
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="flex items-start gap-2 rounded-lg border border-amber-400/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <div>
                  <p className="font-semibold text-amber-100">
                    Accurate pedestrian route not yet available.
                  </p>
                  <p className="mt-0.5 text-amber-200/85">
                    This destination does not yet have a verified entrance connected to the real campus walking network. Pin its verified entrance in the <strong>Editor</strong> tab.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Quick Select University Blocks */}
        {!query && (
          <div>
            <p className="mb-1.5 text-[11px] font-medium text-slate-400">University Blocks</p>
            <div className="flex flex-wrap gap-1.5">
              {popularBuildings.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelectDestBuilding(b.id)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                    b.id === selectedDestId
                      ? 'border-[#FF174F] bg-[#FF174F]/20 text-white'
                      : 'border-white/10 bg-white/5 text-slate-200 hover:border-[#32D9FF]/50'
                  }`}
                >
                  {b.isPlacedOnMap ? (
                    <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <MapPin className="h-3 w-3 text-slate-400" />
                  )}
                  {b.shortName}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Favorites & Recents */}
        {!query && (favoriteBuildings.length > 0 || recents.length > 0) && (
          <div className="flex flex-wrap gap-1.5">
            {favoriteBuildings.slice(0, 4).map((b) => (
              <button
                key={`fav-${b.id}`}
                type="button"
                onClick={() => onSelectDestBuilding(b.id)}
                className="inline-flex items-center gap-1 rounded-md bg-[#FF174F]/12 px-2 py-0.5 text-[10px] text-rose-200 cursor-pointer"
              >
                <Heart className="h-2.5 w-2.5 fill-current" />
                {b.shortName}
              </button>
            ))}
            {recents.slice(0, 3).map((r) => (
              <button
                key={`rec-${r.id}`}
                type="button"
                onClick={() => onSelectDestBuilding(r.buildingId)}
                className="inline-flex items-center gap-1 rounded-md bg-white/5 px-2 py-0.5 text-[10px] text-slate-300 cursor-pointer"
              >
                <Clock className="h-2.5 w-2.5" />
                {r.label}
              </button>
            ))}
          </div>
        )}

        {/* Filtered Directory */}
        <div className="divide-y divide-white/8">
          {filteredBuildings.map((b) => {
            const hasEntrance = b.entrances.some((e) => e.verified);
            const selected = b.id === selectedDestId;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => onSelectDestBuilding(b.id)}
                className={`flex w-full items-center justify-between gap-2 px-2 py-2 text-left rounded-lg transition-colors cursor-pointer ${
                  selected ? 'bg-[#FF174F]/15' : 'hover:bg-white/5'
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-white">{b.officialName}</p>
                  <p className="truncate text-[10px] text-slate-400">{b.subtitle}</p>
                </div>
                <span
                  className={`shrink-0 text-[10px] font-medium ${
                    hasEntrance
                      ? 'text-emerald-300'
                      : b.isPlacedOnMap
                        ? 'text-cyan-300'
                        : 'text-slate-400'
                  }`}
                >
                  {hasEntrance ? 'Entrance Ready' : b.isPlacedOnMap ? 'Pinned' : 'Needs Pin'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
