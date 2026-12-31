import React from 'react';
import {Eye, EyeOff, Layers, RotateCcw, SlidersHorizontal, X} from 'lucide-react';
import type {CampusLayerState, GraphicsQuality} from '../../campus/campusTypes';

interface CampusLayersPanelProps {
  layers: CampusLayerState;
  quality: GraphicsQuality;
  onToggleLayer: (key: keyof CampusLayerState) => void;
  onShowAllRoutes: () => void;
  onHideAllRoutes: () => void;
  onSetQuality: (q: GraphicsQuality) => void;
  onResetView: () => void;
  onExportGeoJson?: () => void;
  onClose: () => void;
}

const LAYER_GROUPS: Array<{
  title: string;
  items: Array<{key: keyof CampusLayerState; label: string; color: string}>;
}> = [
  {
    title: 'Base & Structures',
    items: [
      {key: 'satellite', label: 'Satellite Imagery', color: '#38bdf8'},
      {key: 'terrain3d', label: '3D Terrain & Boundary', color: '#32D9FF'},
      {key: 'buildings', label: 'Virtual 3D Buildings', color: '#cbd5e1'},
      {key: 'buildingLabels', label: 'Building Labels', color: '#f8fafc'},
    ],
  },
  {
    title: 'Campus Route Network',
    items: [
      {key: 'allRoutes', label: 'Show All Routes Overlay', color: '#32D9FF'},
      {key: 'pedestrianRoutes', label: 'Pedestrian Pathways', color: '#22d3ee'},
      {key: 'internalRoads', label: 'Internal & Perimeter Roads', color: '#94a3b8'},
    ],
  },
  {
    title: 'Landscape & Facilities',
    items: [
      {key: 'trees', label: 'Trees & Vegetation', color: '#34d399'},
      {key: 'gardens', label: 'Gardens', color: '#4ade80'},
      {key: 'greenSpaces', label: 'Lawns & Green Spaces', color: '#22c55e'},
      {key: 'sportsAreas', label: 'Sports Areas', color: '#38bdf8'},
      {key: 'parking', label: 'Parking Spaces', color: '#94a3b8'},
      {key: 'facilities', label: 'Campus Facilities', color: '#f472b6'},
    ],
  },
];

export const CampusLayersPanel: React.FC<CampusLayersPanelProps> = ({
  layers,
  quality,
  onToggleLayer,
  onShowAllRoutes,
  onHideAllRoutes,
  onSetQuality,
  onResetView,
  onExportGeoJson,
  onClose,
}) => {
  return (
    <div className="max-h-[62dvh] overflow-y-auto rounded-2xl border border-white/15 bg-[rgba(9,11,16,0.96)] p-3 shadow-2xl">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#32D9FF]" />
          <h3 className="text-xs font-semibold tracking-wide text-white">
            Map Layers & Geo Data
          </h3>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onResetView}
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10px] font-medium text-slate-200 hover:bg-white/20 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Reset View
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close layers"
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Quick route overlay actions */}
      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={onShowAllRoutes}
          className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#32D9FF]/45 bg-[#32D9FF]/15 px-2 py-1.5 text-[11px] font-semibold text-[#32D9FF] hover:bg-[#32D9FF]/25 cursor-pointer"
        >
          <Eye className="h-3.5 w-3.5" />
          Show All Campus Routes
        </button>
        <button
          type="button"
          onClick={onHideAllRoutes}
          className="inline-flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2 py-1.5 text-[11px] font-medium text-slate-300 hover:bg-white/10 cursor-pointer"
        >
          <EyeOff className="h-3.5 w-3.5" />
          Hide All Routes
        </button>
      </div>

      {/* Layer toggle groups */}
      <div className="mt-3 space-y-3">
        {LAYER_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-slate-400">
              {group.title}
            </p>
            <div className="grid grid-cols-2 gap-1">
              {group.items.map((item) => {
                const active = layers[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onToggleLayer(item.key)}
                    className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-[11px] transition cursor-pointer ${
                      active
                        ? 'border-[#32D9FF]/45 bg-[#32D9FF]/12 text-white'
                        : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{backgroundColor: active ? item.color : '#475569'}}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Graphics quality selector */}
      <div className="mt-3 pt-2.5 border-t border-white/10">
        <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-slate-400">
          <SlidersHorizontal className="h-3 w-3" />
          Graphics Quality
        </div>
        <div className="grid grid-cols-3 gap-1">
          {(['low', 'medium', 'high'] as const).map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onSetQuality(q)}
              className={`rounded-lg py-1.5 text-[11px] font-semibold capitalize cursor-pointer ${
                quality === q
                  ? 'bg-[#FF174F] text-white'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {onExportGeoJson && (
        <button
          type="button"
          onClick={onExportGeoJson}
          className="mt-2.5 w-full rounded-xl border border-white/15 bg-white/5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
        >
          Export Campus Database (GeoJSON)
        </button>
      )}

      <p className="mt-2.5 text-[10px] leading-relaxed text-slate-400">
        Boundary, roads, footpaths, gates, sports court, and 7 building footprints use real surveyed
        geographical data. Virtual 3D buildings & background tree clusters are illustrative.
      </p>
    </div>
  );
};
