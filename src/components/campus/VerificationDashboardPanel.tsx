import React, {useMemo, useState} from 'react';
import {CheckCircle2, Crosshair, MapPin, PenSquare, Search, ShieldCheck, X} from 'lucide-react';
import {
  CAMPUS_SURROUNDING_ROADS,
  VIRTUAL_FOOTPRINT_BUILDINGS,
} from '../../campus/campusData';
import type {
  CampusBuilding,
  CampusGateNode,
  CampusLandscapeFeature,
  WalkingPathSegment,
} from '../../campus/campusTypes';

export type VerificationBucketId =
  | 'verified_building'
  | 'verified_road'
  | 'verified_walking_path'
  | 'verified_entrance'
  | 'approximate_3d_building'
  | 'approximate_landscape'
  | 'unverified_location'
  | 'missing_geo_data';

interface BucketMeta {
  id: VerificationBucketId;
  label: string;
  badgeClass: string;
  dotColor: string;
}

const BUCKET_LIST: BucketMeta[] = [
  {
    id: 'verified_building',
    label: 'Verified building location',
    badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
    dotColor: 'bg-emerald-400',
  },
  {
    id: 'verified_road',
    label: 'Verified road',
    badgeClass: 'border-slate-300/40 bg-slate-500/15 text-slate-200',
    dotColor: 'bg-slate-300',
  },
  {
    id: 'verified_walking_path',
    label: 'Verified walking path',
    badgeClass: 'border-[#32D9FF]/45 bg-[#32D9FF]/12 text-[#32D9FF]',
    dotColor: 'bg-[#32D9FF]',
  },
  {
    id: 'verified_entrance',
    label: 'Verified entrance',
    badgeClass: 'border-teal-400/40 bg-teal-500/15 text-teal-300',
    dotColor: 'bg-teal-400',
  },
  {
    id: 'approximate_3d_building',
    label: 'Approximate 3D building',
    badgeClass: 'border-sky-400/40 bg-sky-500/15 text-sky-300',
    dotColor: 'bg-sky-400',
  },
  {
    id: 'approximate_landscape',
    label: 'Approximate landscape',
    badgeClass: 'border-lime-400/40 bg-lime-500/15 text-lime-300',
    dotColor: 'bg-lime-400',
  },
  {
    id: 'unverified_location',
    label: 'Unverified location',
    badgeClass: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
    dotColor: 'bg-amber-400',
  },
  {
    id: 'missing_geo_data',
    label: 'Missing geographical data',
    badgeClass: 'border-[#FF174F]/45 bg-[#FF174F]/15 text-rose-300',
    dotColor: 'bg-[#FF174F]',
  },
];

interface VerificationRecord {
  id: string;
  name: string;
  bucket: VerificationBucketId;
  source: string;
  detail: string;
  lat?: number | null;
  lng?: number | null;
  buildingId?: string;
}

interface VerificationDashboardPanelProps {
  buildings: CampusBuilding[];
  paths: WalkingPathSegment[];
  gates: CampusGateNode[];
  landscapeFeatures: CampusLandscapeFeature[];
  onFocusLatLng: (lat: number, lng: number) => void;
  onAssignInEditor: (buildingId?: string) => void;
  onClose: () => void;
}

export const VerificationDashboardPanel: React.FC<VerificationDashboardPanelProps> = ({
  buildings,
  paths,
  gates,
  landscapeFeatures,
  onFocusLatLng,
  onAssignInEditor,
  onClose,
}) => {
  const [selectedBucket, setSelectedBucket] = useState<VerificationBucketId | 'all'>('all');
  const [query, setQuery] = useState('');

  const records = useMemo<VerificationRecord[]>(() => {
    const out: VerificationRecord[] = [];
    const assignedOsmIds = new Set<number>();

    // 1. Official directory buildings
    for (const b of buildings) {
      if (b.isPlacedOnMap && b.latitude !== null && b.longitude !== null) {
        if (b.osmId) assignedOsmIds.add(b.osmId);
        out.push({
          id: `b-${b.id}`,
          name: b.officialName,
          bucket: 'verified_building',
          source: b.googlePlaceId ? 'Google Places' : b.osmId ? 'OpenStreetMap' : 'Admin Pin',
          detail:
            b.entrances.length > 0
              ? `${b.entrances.length} verified entrance(s)`
              : 'Pinned building location · Entrance pin recommended',
          lat: b.latitude,
          lng: b.longitude,
          buildingId: b.id,
        });
        for (const ent of b.entrances) {
          out.push({
            id: `ent-${ent.id}`,
            name: `${b.shortName} · ${ent.label}`,
            bucket: ent.verified ? 'verified_entrance' : 'unverified_location',
            source: ent.verified ? 'Admin Pin' : 'Pending Check',
            detail: ent.verified ? 'Connected pedestrian entrance' : 'Needs verification',
            lat: ent.lat,
            lng: ent.lon,
            buildingId: b.id,
          });
        }
      } else {
        out.push({
          id: `missing-${b.id}`,
          name: b.officialName,
          bucket: 'missing_geo_data',
          source: 'Awaiting Source',
          detail: b.aliasNote || 'Coordinates not yet verified — click Assign to pin on Satellite',
          buildingId: b.id,
        });
      }
    }

    // 2. Unassigned real surveyed building footprints rendered as virtual 3D models
    for (const fp of VIRTUAL_FOOTPRINT_BUILDINGS) {
      if (fp.osmId && assignedOsmIds.has(fp.osmId)) continue;
      out.push({
        id: `fp-${fp.id}`,
        name: fp.officialName,
        bucket: 'approximate_3d_building',
        source: 'OpenStreetMap Footprint',
        detail: `${Math.round(fp.footprintAreaM2 || 0)} m² real footprint · Height & block name pending`,
        lat: fp.latitude,
        lng: fp.longitude,
        buildingId: fp.id,
      });
    }

    // 3. Verified campus gates / entrances
    gates.forEach((g, idx) => {
      out.push({
        id: `gate-${g.osmId}-${idx}`,
        name: g.label || `Campus Gate ${idx + 1}`,
        bucket: g.verified === false ? 'unverified_location' : 'verified_entrance',
        source: g.isCustom ? 'Admin Pin' : 'OpenStreetMap',
        detail: 'Campus perimeter entry/exit gate',
        lat: g.lat,
        lng: g.lon,
      });
    });

    // 4. Real internal roads & walking pathways
    for (const p of paths) {
      const isRoad = p.pathType === 'service_road';
      const isUnverified = p.verificationStatus === 'unverified_suggested';
      const mid = p.coords[Math.floor(p.coords.length / 2)];
      out.push({
        id: `path-${p.id}`,
        name: p.label,
        bucket: isUnverified
          ? 'unverified_location'
          : isRoad
            ? 'verified_road'
            : 'verified_walking_path',
        source:
          p.source === 'osm'
            ? 'OpenStreetMap'
            : p.source === 'gps_track'
              ? 'GPS Track'
              : p.source === 'geojson'
                ? 'GeoJSON'
                : 'Admin Trace',
        detail: `${p.pathType.replace(/_/g, ' ')} · ${p.coords.length} real vertices`,
        lat: mid?.[0],
        lng: mid?.[1],
      });
    }

    // 5. Real surrounding arterial/perimeter roads
    for (const r of CAMPUS_SURROUNDING_ROADS) {
      const mid = r.coords[Math.floor(r.coords.length / 2)];
      out.push({
        id: `sroad-${r.osmId}`,
        name: r.name || `Perimeter ${r.highway} road`,
        bucket: 'verified_road',
        source: 'OpenStreetMap',
        detail: `Surrounding road (${r.highway})`,
        lat: mid?.[0],
        lng: mid?.[1],
      });
    }

    // 6. Landscape features (sports court, gardens, trees)
    for (const lf of landscapeFeatures) {
      const pt = lf.point || lf.polygon?.[0];
      const isVerifiedGeo =
        lf.verificationStatus === 'verified_geo_feature' ||
        lf.verificationStatus === 'verified_vegetation';
      out.push({
        id: `lf-${lf.id}`,
        name: lf.label,
        bucket: isVerifiedGeo ? 'approximate_landscape' : 'unverified_location',
        source:
          lf.source === 'osm'
            ? 'OpenStreetMap'
            : lf.source === 'geojson'
              ? 'GeoJSON'
              : lf.source === 'admin_trace'
                ? 'Admin Trace'
                : 'Estimated',
        detail: `${lf.kind.replace(/_/g, ' ')}${lf.areaM2 ? ` · ${Math.round(lf.areaM2)} m²` : ''}`,
        lat: pt?.[0],
        lng: pt?.[1],
      });
    }

    return out;
  }, [buildings, paths, gates, landscapeFeatures]);

  const counts = useMemo(() => {
    const map: Record<VerificationBucketId, number> = {
      verified_building: 0,
      verified_road: 0,
      verified_walking_path: 0,
      verified_entrance: 0,
      approximate_3d_building: 0,
      approximate_landscape: 0,
      unverified_location: 0,
      missing_geo_data: 0,
    };
    for (const r of records) map[r.bucket] += 1;
    return map;
  }, [records]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((r) => {
      if (selectedBucket !== 'all' && r.bucket !== selectedBucket) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.source.toLowerCase().includes(q) ||
        r.detail.toLowerCase().includes(q)
      );
    });
  }, [records, selectedBucket, query]);

  const metaById = useMemo(() => {
    const m = {} as Record<VerificationBucketId, BucketMeta>;
    for (const b of BUCKET_LIST) m[b.id] = b;
    return m;
  }, []);

  return (
    <div className="w-full max-h-[66dvh] overflow-y-auto rounded-2xl border border-white/15 bg-[rgba(9,11,16,0.96)] p-4 text-slate-100 shadow-2xl">
      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-white/10">
        <div>
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#32D9FF]" />
            <h3 className="font-display text-sm font-semibold text-white">
              Map Data Verification
            </h3>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Live accuracy status for {records.length} campus map objects. No random fake geometry.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close verification dashboard"
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 8 Exact Status Classification Filter Chips */}
      <div className="mt-3 grid grid-cols-2 gap-1.5">
        {BUCKET_LIST.map((b) => {
          const active = selectedBucket === b.id;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => setSelectedBucket(active ? 'all' : b.id)}
              className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-left text-[10px] transition cursor-pointer ${
                active
                  ? b.badgeClass
                  : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <span className={`h-2 w-2 shrink-0 rounded-full ${b.dotColor}`} />
                <span className="truncate">{b.label}</span>
              </span>
              <span className="font-mono font-semibold text-white tabular-nums">
                {counts[b.id]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search */}
      <div className="relative mt-3">
        <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by block, road, path, or source…"
          className="w-full rounded-xl border border-white/12 bg-[#050609] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-[#32D9FF] focus:outline-none"
        />
      </div>

      <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
        <span>
          Showing {filtered.length} of {records.length} entries
        </span>
        {selectedBucket !== 'all' && (
          <button
            type="button"
            onClick={() => setSelectedBucket('all')}
            className="text-[#32D9FF] hover:underline cursor-pointer"
          >
            Show all
          </button>
        )}
      </div>

      {/* Itemized List */}
      <div className="mt-2 max-h-[260px] divide-y divide-white/8 overflow-y-auto rounded-xl border border-white/10 bg-[#050609]/60">
        {filtered.length === 0 ? (
          <div className="p-4 text-center text-xs text-slate-400">
            No map records match this filter.
          </div>
        ) : (
          filtered.map((item) => {
            const meta = metaById[item.bucket];
            const hasCoords = typeof item.lat === 'number' && typeof item.lng === 'number';
            return (
              <div
                key={item.id}
                className="flex items-start justify-between gap-2 px-3 py-2 text-[11px]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {item.bucket === 'verified_building' || item.bucket === 'verified_entrance' ? (
                      <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
                    ) : (
                      <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                    )}
                    <span className="truncate font-medium text-white">{item.name}</span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-slate-400 truncate">{item.detail}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[9px] font-medium ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    <span className="text-[9px] text-slate-500">Source: {item.source}</span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {hasCoords ? (
                    <button
                      type="button"
                      onClick={() => onFocusLatLng(item.lat as number, item.lng as number)}
                      title="Focus on map"
                      className="rounded-lg bg-white/10 p-1.5 text-slate-200 hover:bg-[#32D9FF] hover:text-[#050609] cursor-pointer"
                    >
                      <Crosshair className="h-3 w-3" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAssignInEditor(item.buildingId)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#FF174F]/25 px-2 py-1 text-[10px] font-medium text-rose-200 hover:bg-[#FF174F] hover:text-white cursor-pointer"
                    >
                      <PenSquare className="h-3 w-3" />
                      Pin
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
