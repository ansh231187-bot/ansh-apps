import React, {useRef, useState} from 'react';
import {
  CheckCircle2,
  DoorOpen,
  Footprints,
  MapPin,
  Pentagon,
  Plus,
  Radio,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  Trees,
  Upload,
  X,
} from 'lucide-react';
import {VIRTUAL_FOOTPRINT_BUILDINGS} from '../../campus/campusData';
import type {
  CampusBuilding,
  CampusLandscapeFeature,
  CampusRestrictedZone,
  GpsTrackPoint,
  GpsTrackSubmission,
  LandscapeFeatureKind,
  NetworkValidationReport,
  PathVerificationStatus,
  WalkingPathSegment,
  WalkingPathType,
} from '../../campus/campusTypes';
import type {EditorToolMode} from './SatellitePathMap';
import {computeGpsTrackDistance, computePolylineLengthMeters} from '../../campus/walkingNetwork';

interface PathEditorPanelProps {
  buildings: CampusBuilding[];
  paths: WalkingPathSegment[];
  landscapeFeatures?: CampusLandscapeFeature[];
  restrictedZones: CampusRestrictedZone[];
  gpsTracks: GpsTrackSubmission[];
  validationReport?: NetworkValidationReport | null;
  editorTool: EditorToolMode;
  draftPoints: [number, number][];
  isRecordingGps: boolean;
  gpsTrackDraft: GpsTrackPoint[];
  onSetEditorTool: (tool: EditorToolMode) => void;
  onUndoDraftPoint: () => void;
  onClearDraft: () => void;
  onSaveDraftPath: (input: {
    label: string;
    pathType: WalkingPathType;
    accessible: boolean;
    verificationStatus: PathVerificationStatus;
  }) => void;
  onSaveDraftRestrictedZone: (label: string, reason: string) => void;
  onSaveDraftLandscape?: (label: string, kind: LandscapeFeatureKind) => void;
  onDeleteLandscapeFeature?: (id: string) => void;
  onImportLandscapeGeoJson?: (text: string) => void;
  onValidateNetwork?: () => void;
  onDeletePath: (pathId: string) => void;
  onTogglePathVerified: (pathId: string) => void;
  onDeleteRestrictedZone: (zoneId: string) => void;
  onImportPathsGeoJson: (text: string) => void;
  onAssignBuildingToFootprint: (buildingId: string, footprintOsmId: number) => void;
  onSelectTargetBuildingForPlacement: (buildingId: string) => void;
  targetBuildingId: string;
  onStartGpsRecording: (startLabel: string, destLabel: string) => void;
  onStopGpsRecording: () => void;
  onApproveGpsTrack: (trackId: string) => void;
  onRejectGpsTrack: (trackId: string) => void;
  onResetPathsBaseline: () => void;
  onClose: () => void;
}

type EditorTab = 'paths' | 'buildings' | 'landscape' | 'gps';

export const PathEditorPanel: React.FC<PathEditorPanelProps> = ({
  buildings,
  paths,
  landscapeFeatures = [],
  restrictedZones,
  gpsTracks,
  validationReport = null,
  editorTool,
  draftPoints,
  isRecordingGps,
  gpsTrackDraft,
  onSetEditorTool,
  onUndoDraftPoint,
  onClearDraft,
  onSaveDraftPath,
  onSaveDraftRestrictedZone,
  onSaveDraftLandscape,
  onDeleteLandscapeFeature,
  onImportLandscapeGeoJson,
  onValidateNetwork,
  onDeletePath,
  onTogglePathVerified,
  onDeleteRestrictedZone,
  onImportPathsGeoJson,
  onAssignBuildingToFootprint,
  onSelectTargetBuildingForPlacement,
  targetBuildingId,
  onStartGpsRecording,
  onStopGpsRecording,
  onApproveGpsTrack,
  onRejectGpsTrack,
  onResetPathsBaseline,
  onClose,
}) => {
  const [tab, setTab] = useState<EditorTab>('paths');
  const [pathLabel, setPathLabel] = useState('');
  const [pathType, setPathType] = useState<WalkingPathType>('footpath');
  const [accessible, setAccessible] = useState(true);
  const [verified, setVerified] = useState(true);
  const [zoneLabel, setZoneLabel] = useState('Restricted Area');
  const [zoneReason, setZoneReason] = useState('Closed / non-walkable zone');
  const [landLabel, setLandLabel] = useState('');
  const [landKind, setLandKind] = useState<LandscapeFeatureKind>('garden');
  const [gpsStart, setGpsStart] = useState('Gate No. 1');
  const [gpsDest, setGpsDest] = useState('Newton Block');
  const fileRef = useRef<HTMLInputElement | null>(null);
  const landFileRef = useRef<HTMLInputElement | null>(null);

  const customPaths = paths.filter((p) => p.source !== 'osm');

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onImportPathsGeoJson(String(reader.result || ''));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="flex max-h-[70dvh] w-full flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#090b10]/96 text-slate-100 shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Footprints className="h-4 w-4 text-[#32D9FF]" />
          <h3 className="font-display text-sm font-semibold text-white">Campus Path Editor</h3>
        </div>
        <button
          type="button"
          onClick={() => {
            onSetEditorTool('none');
            onClose();
          }}
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-white/10 px-3 py-2">
        {([
          ['paths', 'Paths'],
          ['buildings', 'Blocks'],
          ['landscape', 'Landscape & GIS'],
          ['gps', 'GPS Track'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium cursor-pointer ${
              tab === id ? 'bg-[#FF174F] text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 scrollbar-thin">
        {/* TAB 1: DRAW PATHS ON REAL SATELLITE IMAGERY */}
        {tab === 'paths' && (
          <>
            <p className="text-[11px] text-slate-400">
              Switch to <strong>Satellite</strong> or <strong>2D</strong> mode and click directly along real walkways, gates, or restricted areas.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => onSetEditorTool(editorTool === 'draw_path' ? 'none' : 'draw_path')}
                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-medium cursor-pointer ${
                  editorTool === 'draw_path'
                    ? 'border-[#32D9FF] bg-[#32D9FF]/20 text-white'
                    : 'border-white/12 bg-white/5 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Footprints className="h-3.5 w-3.5" />
                Draw Path
              </button>
              <button
                type="button"
                onClick={() => onSetEditorTool(editorTool === 'place_gate' ? 'none' : 'place_gate')}
                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-medium cursor-pointer ${
                  editorTool === 'place_gate'
                    ? 'border-emerald-400 bg-emerald-500/20 text-white'
                    : 'border-white/12 bg-white/5 text-slate-200 hover:bg-white/10'
                }`}
              >
                <MapPin className="h-3.5 w-3.5" />
                Add Gate
              </button>
              <button
                type="button"
                onClick={() =>
                  onSetEditorTool(editorTool === 'draw_restricted' ? 'none' : 'draw_restricted')
                }
                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-medium cursor-pointer ${
                  editorTool === 'draw_restricted'
                    ? 'border-[#FF174F] bg-[#FF174F]/20 text-white'
                    : 'border-white/12 bg-white/5 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Pentagon className="h-3.5 w-3.5" />
                Restricted Zone
              </button>
            </div>

            {editorTool === 'draw_path' && (
              <div className="rounded-xl border border-cyan-400/35 bg-cyan-500/10 p-3 space-y-2">
                <p className="text-[11px] font-medium text-cyan-200">
                  Drawing walking path · {draftPoints.length} point(s)
                  {draftPoints.length >= 2 ? ` · ${computePolylineLengthMeters(draftPoints)} m` : ''}
                </p>
                <input
                  type="text"
                  value={pathLabel}
                  onChange={(e) => setPathLabel(e.target.value)}
                  placeholder="Path label (e.g. Newton Block Walkway)"
                  className="w-full rounded-lg border border-white/15 bg-[#090b10] px-2.5 py-1.5 text-xs text-white focus:outline-none"
                />
                <div className="flex flex-wrap gap-2 text-xs">
                  <select
                    value={pathType}
                    onChange={(e) => {
                      const v = e.target.value as WalkingPathType;
                      setPathType(v);
                      if (v === 'stair') setAccessible(false);
                    }}
                    className="rounded-lg border border-white/15 bg-[#090b10] px-2 py-1 text-[11px] text-white"
                  >
                    <option value="footpath">Footpath</option>
                    <option value="service_road">Service Road</option>
                    <option value="garden_path">Garden Path</option>
                    <option value="crossing">Pedestrian Crossing</option>
                    <option value="ramp">Ramp (Accessible)</option>
                    <option value="stair">Staircase</option>
                    <option value="restricted">Restricted / Closed</option>
                  </select>
                  <label className="inline-flex items-center gap-1 text-[11px] text-slate-200">
                    <input
                      type="checkbox"
                      checked={accessible}
                      onChange={(e) => setAccessible(e.target.checked)}
                    />
                    Accessible
                  </label>
                  <label className="inline-flex items-center gap-1 text-[11px] text-slate-200">
                    <input
                      type="checkbox"
                      checked={verified}
                      onChange={(e) => setVerified(e.target.checked)}
                    />
                    Verified
                  </label>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={draftPoints.length < 2}
                    onClick={() => {
                      onSaveDraftPath({
                        label: pathLabel.trim() || `Campus Path ${customPaths.length + 1}`,
                        pathType,
                        accessible,
                        verificationStatus: verified ? 'verified_path' : 'unverified_suggested',
                      });
                      setPathLabel('');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#32D9FF] px-3 py-1.5 text-[11px] font-semibold text-[#050609] disabled:opacity-40 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Path
                  </button>
                  <button
                    type="button"
                    onClick={onUndoDraftPoint}
                    className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] text-white cursor-pointer"
                  >
                    Undo
                  </button>
                  <button
                    type="button"
                    onClick={onClearDraft}
                    className="rounded-lg bg-white/5 px-2.5 py-1.5 text-[11px] text-slate-300 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            {editorTool === 'draw_restricted' && (
              <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-3 space-y-2">
                <p className="text-[11px] font-medium text-rose-200">
                  Restricted zone polygon · {draftPoints.length} point(s) (min 3)
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    value={zoneLabel}
                    onChange={(e) => setZoneLabel(e.target.value)}
                    placeholder="Zone label"
                    className="rounded-lg border border-white/15 bg-[#090b10] px-2 py-1 text-xs text-white"
                  />
                  <input
                    value={zoneReason}
                    onChange={(e) => setZoneReason(e.target.value)}
                    placeholder="Reason"
                    className="rounded-lg border border-white/15 bg-[#090b10] px-2 py-1 text-xs text-white"
                  />
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={draftPoints.length < 3}
                    onClick={() => onSaveDraftRestrictedZone(zoneLabel, zoneReason)}
                    className="rounded-lg bg-[#FF174F] px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-40 cursor-pointer"
                  >
                    Save Zone
                  </button>
                  <button
                    type="button"
                    onClick={onClearDraft}
                    className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] text-white cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                ref={fileRef}
                type="file"
                accept=".geojson,.json"
                onChange={handleFileImport}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Import GeoJSON Paths
              </button>
              <button
                type="button"
                onClick={onResetPathsBaseline}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-400 hover:text-white cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Paths
              </button>
            </div>

            {/* Custom & Restricted list */}
            {customPaths.length > 0 && (
              <div className="divide-y divide-white/8 pt-1">
                <p className="pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Admin / GPS Added Paths ({customPaths.length})
                </p>
                {customPaths.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate text-white font-medium">{p.label}</p>
                      <p className="text-[10px] text-slate-400">
                        {p.pathType} · {computePolylineLengthMeters(p.coords)} m · {p.source}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onTogglePathVerified(p.id)}
                        className={`rounded px-1.5 py-0.5 text-[10px] cursor-pointer ${
                          p.verificationStatus === 'verified_path'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-200'
                        }`}
                      >
                        {p.verificationStatus === 'verified_path' ? 'Verified' : 'Verify'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePath(p.id)}
                        aria-label="Delete path"
                        className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {restrictedZones.length > 0 && (
              <div className="divide-y divide-white/8">
                <p className="pb-1 text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                  Restricted Zones ({restrictedZones.length})
                </p>
                {restrictedZones.map((z) => (
                  <div key={z.id} className="flex items-center justify-between py-1.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-rose-200">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {z.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteRestrictedZone(z.id)}
                      className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* TAB 2: ASSIGN BUILDINGS & ENTRANCES */}
        {tab === 'buildings' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Select Target Block
              </label>
              <select
                value={targetBuildingId}
                onChange={(e) => onSelectTargetBuildingForPlacement(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-[#121622] px-3 py-2 text-xs text-white"
              >
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.officialName} {b.isPlacedOnMap ? '(Pinned)' : '(Unpinned)'}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onSetEditorTool(editorTool === 'place_building' ? 'none' : 'place_building')
                }
                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-medium cursor-pointer ${
                  editorTool === 'place_building'
                    ? 'border-[#32D9FF] bg-[#32D9FF]/20 text-white'
                    : 'border-white/12 bg-white/5 text-slate-200'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                Click Map to Pin Block
              </button>
              <button
                type="button"
                onClick={() =>
                  onSetEditorTool(editorTool === 'place_entrance' ? 'none' : 'place_entrance')
                }
                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-medium cursor-pointer ${
                  editorTool === 'place_entrance'
                    ? 'border-emerald-400 bg-emerald-500/20 text-white'
                    : 'border-white/12 bg-white/5 text-slate-200'
                }`}
              >
                <DoorOpen className="h-3.5 w-3.5" />
                Click Map for Entrance
              </button>
            </div>

            <div className="space-y-1.5 pt-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Or Assign to a Real Surveyed Campus Footprint
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {VIRTUAL_FOOTPRINT_BUILDINGS.map((fp, i) => (
                  <button
                    key={fp.id}
                    type="button"
                    onClick={() => {
                      if (fp.osmId) onAssignBuildingToFootprint(targetBuildingId, fp.osmId);
                    }}
                    className="rounded-lg border border-white/12 bg-white/5 px-2.5 py-1.5 text-left text-[11px] text-slate-200 hover:border-[#32D9FF]/60 cursor-pointer"
                  >
                    <p className="font-medium text-white">Footprint {i + 1}</p>
                    <p className="text-[10px] text-slate-400">
                      {fp.footprintAreaM2?.toLocaleString()} m²
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: GPS WALKING TRACK VERIFICATION */}
        {tab === 'gps' && (
          <div className="space-y-3">
            <p className="text-[11px] text-slate-400">
              Walk along an actual campus pathway to record a GPS trace. Tracks stay <strong>Pending</strong> until an administrator approves them into the verified walking network.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={gpsStart}
                onChange={(e) => setGpsStart(e.target.value)}
                placeholder="Start (e.g. Gate No. 1)"
                className="rounded-lg border border-white/15 bg-[#121622] px-2.5 py-1.5 text-xs text-white"
              />
              <input
                value={gpsDest}
                onChange={(e) => setGpsDest(e.target.value)}
                placeholder="Destination"
                className="rounded-lg border border-white/15 bg-[#121622] px-2.5 py-1.5 text-xs text-white"
              />
            </div>

            {isRecordingGps ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-3 py-2">
                <span className="inline-flex items-center gap-2 text-xs text-emerald-200">
                  <Radio className="h-4 w-4 animate-pulse text-emerald-400" />
                  Recording · {gpsTrackDraft.length} pts · {computeGpsTrackDistance(gpsTrackDraft)} m
                </span>
                <button
                  type="button"
                  onClick={onStopGpsRecording}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#FF174F] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <Square className="h-3 w-3 fill-current" />
                  Stop &amp; Submit
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onStartGpsRecording(gpsStart, gpsDest)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
              >
                <Radio className="h-4 w-4" />
                Start Recording Walking Track
              </button>
            )}

            {/* Submitted tracks */}
            <div className="divide-y divide-white/8 pt-1">
              {gpsTracks.length === 0 ? (
                <p className="py-3 text-center text-[11px] text-slate-500">
                  No submitted GPS tracks yet.
                </p>
              ) : (
                gpsTracks.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-white">
                        {t.startLabel} → {t.destLabel}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {t.points.length} pts · {t.distanceMeters} m · {t.status}
                      </p>
                    </div>
                    {t.status === 'pending' && (
                      <div className="flex gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onApproveGpsTrack(t.id)}
                          className="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 px-2 py-1 text-[10px] font-medium text-emerald-300 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => onRejectGpsTrack(t.id)}
                          className="rounded bg-rose-500/20 px-2 py-1 text-[10px] text-rose-300 cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 4: LANDSCAPE, GIS IMPORT & ROUTE-NETWORK VALIDATION */}
        {tab === 'landscape' && (
          <div className="space-y-3">
            <p className="text-[11px] text-slate-400">
              Trace verified gardens, lawns, parking spaces, sports courts, or place trees directly
              on real Satellite/2D imagery, or import GeoJSON datasets.
            </p>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onSetEditorTool(editorTool === 'draw_landscape' ? 'none' : 'draw_landscape')
                }
                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-medium cursor-pointer ${
                  editorTool === 'draw_landscape'
                    ? 'border-emerald-400 bg-emerald-500/20 text-white'
                    : 'border-white/12 bg-white/5 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Pentagon className="h-3.5 w-3.5" />
                Draw Area
              </button>
              <button
                type="button"
                onClick={() =>
                  onSetEditorTool(editorTool === 'place_tree' ? 'none' : 'place_tree')
                }
                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-medium cursor-pointer ${
                  editorTool === 'place_tree'
                    ? 'border-lime-400 bg-lime-500/20 text-white'
                    : 'border-white/12 bg-white/5 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Trees className="h-3.5 w-3.5" />
                Place Tree
              </button>
            </div>

            {editorTool === 'draw_landscape' && (
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3 space-y-2">
                <p className="text-[11px] font-medium text-emerald-200">
                  Drawing area · {draftPoints.length} vertex(es)
                </p>
                <input
                  value={landLabel}
                  onChange={(e) => setLandLabel(e.target.value)}
                  placeholder="Label (e.g. Central Lawn, Visitor Parking)"
                  className="w-full rounded-lg border border-white/15 bg-[#121622] px-2.5 py-1.5 text-xs text-white"
                />
                <select
                  value={landKind}
                  onChange={(e) => setLandKind(e.target.value as LandscapeFeatureKind)}
                  className="w-full rounded-lg border border-white/15 bg-[#121622] px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="garden">Garden</option>
                  <option value="lawn">Lawn</option>
                  <option value="green_space">Green Space</option>
                  <option value="sports_area">Sports Area</option>
                  <option value="parking">Parking Space</option>
                  <option value="water">Water Feature</option>
                  <option value="courtyard">Courtyard</option>
                  <option value="open_ground">Open Ground</option>
                </select>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={draftPoints.length < 3}
                    onClick={() => onSaveDraftLandscape?.(landLabel.trim() || `${landKind}`, landKind)}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Area
                  </button>
                  <button
                    type="button"
                    onClick={onUndoDraftPoint}
                    className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs text-slate-200 cursor-pointer"
                  >
                    Undo
                  </button>
                  <button
                    type="button"
                    onClick={onClearDraft}
                    className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs text-slate-200 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            {/* Import GeoJSON Polygons/Points */}
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => landFileRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5 text-[#32D9FF]" />
                Import Landscape GeoJSON
              </button>
              <input
                ref={landFileRef}
                type="file"
                accept=".geojson,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => onImportLandscapeGeoJson?.(String(reader.result || ''));
                  reader.readAsText(file);
                  e.target.value = '';
                }}
              />
            </div>

            {/* Route-network validation check */}
            <button
              type="button"
              onClick={() => onValidateNetwork?.()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#32D9FF]/40 bg-[#32D9FF]/12 py-2 text-xs font-semibold text-[#32D9FF] hover:bg-[#32D9FF]/20 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Validate Campus Route Network
            </button>

            {validationReport && (
              <div className="rounded-xl border border-white/12 bg-white/[0.03] p-2.5 text-[11px] space-y-1.5">
                <p className={validationReport.isValid ? 'font-semibold text-emerald-300' : 'font-semibold text-amber-300'}>
                  {validationReport.isValid
                    ? 'Connected network ready to publish'
                    : 'Network warnings found'}
                </p>
                <p className="text-slate-300">
                  {validationReport.totalSegments} paths ({validationReport.verifiedSegments} verified) ·{' '}
                  {validationReport.junctionCount} junctions · {validationReport.connectedComponents} component(s)
                </p>
                <p className="text-slate-300">
                  Gates connected: {validationReport.gatesConnectedToMain}/{validationReport.gatesTotal} ·
                  Placed blocks: {validationReport.buildingsPlaced}/{validationReport.buildingsTotal}
                </p>
                {validationReport.warnings.length > 0 && (
                  <ul className="list-disc pl-4 text-[10px] text-amber-200 space-y-0.5">
                    {validationReport.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Saved landscape features list */}
            <div className="divide-y divide-white/8">
              {landscapeFeatures.map((f) => (
                <div key={f.id} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-white">{f.label}</p>
                    <p className="text-[10px] text-slate-400">
                      {f.kind.replace(/_/g, ' ')} · {f.source} · {f.lastUpdated}
                    </p>
                  </div>
                  {f.source !== 'osm' && onDeleteLandscapeFeature && (
                    <button
                      type="button"
                      onClick={() => onDeleteLandscapeFeature(f.id)}
                      className="rounded p-1 text-slate-400 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
