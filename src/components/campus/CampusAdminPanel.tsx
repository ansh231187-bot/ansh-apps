import React, {useMemo, useState} from 'react';
import {
  CheckCircle2,
  Compass,
  DoorOpen,
  Layers,
  Map as MapIcon,
  RotateCcw,
  Shield,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  type CampusBuilding,
  type CampusEntrance,
  type CampusMapOverlayConfig,
  type CampusRoom,
  type CampusSuggestion,
  type RoomKind,
  type VerificationStatus,
  VERIFICATION_LABELS,
} from '../../campus/campusTypes';
import {CAMPUS_BOUNDS} from '../../campus/campusData';

interface CampusAdminPanelProps {
  buildings: CampusBuilding[];
  suggestions: CampusSuggestion[];
  mapOverlay: CampusMapOverlayConfig | null;
  isAdmin: boolean;
  userName: string;
  onToggleAdmin: () => void;
  onAssignLandmarkToFootprint: (landmarkId: string, footprintId: string) => void;
  onUpdateBuildingMeta: (
    buildingId: string,
    patch: {
      officialName?: string;
      shortName?: string;
      latitude?: number | null;
      longitude?: number | null;
      floorCount?: number | null;
      heightMeters?: number | null;
      architecturalReference?: string;
      verificationStatus?: VerificationStatus;
      isPlacedOnMap?: boolean;
    },
  ) => void;
  onAddEntrance: (buildingId: string, entrance: Omit<CampusEntrance, 'id'>) => void;
  onImportGeoJson: (text: string) => void;
  onSaveMapOverlay: (overlay: CampusMapOverlayConfig | null) => void;
  onRegisterFloor: (buildingId: string, levelIndex: number, label: string) => void;
  onUploadGlb: (buildingId: string, file: File) => void;
  onUploadFloorPlan: (buildingId: string, floorId: string, file: File) => void;
  onAddRoom: (buildingId: string, floorId: string, room: Omit<CampusRoom, 'id' | 'nodeId'>) => void;
  onSubmitSuggestion: (title: string, details: string, buildingId: string) => void;
  onReviewSuggestion: (id: string, status: 'approved' | 'rejected') => void;
  onResetToVerifiedOsm: () => void;
  onPublishVersion: () => void;
  onToast: (msg: string) => void;
  onClose: () => void;
}

type AdminTab = 'verify' | 'map' | 'floors' | 'models' | 'suggestions';

export const CampusAdminPanel: React.FC<CampusAdminPanelProps> = ({
  buildings,
  suggestions,
  mapOverlay,
  isAdmin,
  userName,
  onToggleAdmin,
  onAssignLandmarkToFootprint,
  onUpdateBuildingMeta,
  onAddEntrance,
  onImportGeoJson,
  onSaveMapOverlay,
  onRegisterFloor,
  onUploadGlb,
  onUploadFloorPlan,
  onAddRoom,
  onSubmitSuggestion,
  onReviewSuggestion,
  onResetToVerifiedOsm,
  onPublishVersion,
  onToast,
  onClose,
}) => {
  const [tab, setTab] = useState<AdminTab>('verify');
  const placedBuildings = useMemo(() => buildings.filter((b) => b.isPlacedOnMap), [buildings]);
  const unplacedLandmarks = useMemo(() => buildings.filter((b) => !b.isPlacedOnMap), [buildings]);

  const [targetBuildingId, setTargetBuildingId] = useState(
    placedBuildings[0]?.id || buildings[0]?.id || '',
  );
  const selectedB = buildings.find((b) => b.id === targetBuildingId) || buildings[0];
  const [targetFloorId, setTargetFloorId] = useState(selectedB?.floors[0]?.id || '');

  // Landmark assignment state
  const [assignLandmarkId, setAssignLandmarkId] = useState(unplacedLandmarks[0]?.id || '');
  const [assignFootprintId, setAssignFootprintId] = useState(placedBuildings[0]?.id || '');

  // Coordinate & verification edit state
  const [editName, setEditName] = useState(selectedB?.officialName || '');
  const [editLat, setEditLat] = useState(selectedB?.latitude?.toString() || '');
  const [editLon, setEditLon] = useState(selectedB?.longitude?.toString() || '');
  const [editFloors, setEditFloors] = useState(selectedB?.floorCount?.toString() || '');
  const [editRef, setEditRef] = useState(selectedB?.architecturalReference || '');
  const [editStatus, setEditStatus] = useState<VerificationStatus>(
    selectedB?.verificationStatus || 'awaiting_official',
  );

  // Entrance creation state
  const [entLabel, setEntLabel] = useState('Main Entrance');
  const [entLat, setEntLat] = useState('');
  const [entLon, setEntLon] = useState('');
  const [entVerified, setEntVerified] = useState(true);

  // Official Campus Map Upload & 2-Point Calibration state
  const [pendingMapUrl, setPendingMapUrl] = useState(mapOverlay?.imageDataUrl || '');
  const [pendingMapAspect, setPendingMapAspect] = useState(mapOverlay?.imageAspect || 1.4);
  const [mapOpacity, setMapOpacity] = useState(mapOverlay?.opacity ?? 0.65);
  const [a1Lat, setA1Lat] = useState(
    String(mapOverlay?.anchor1.lat ?? CAMPUS_BOUNDS.maxLat.toFixed(6)),
  );
  const [a1Lon, setA1Lon] = useState(
    String(mapOverlay?.anchor1.lon ?? CAMPUS_BOUNDS.minLon.toFixed(6)),
  );
  const [a2Lat, setA2Lat] = useState(
    String(mapOverlay?.anchor2.lat ?? CAMPUS_BOUNDS.minLat.toFixed(6)),
  );
  const [a2Lon, setA2Lon] = useState(
    String(mapOverlay?.anchor2.lon ?? CAMPUS_BOUNDS.maxLon.toFixed(6)),
  );

  // Floor registration + Room creation
  const [newFloorIdx, setNewFloorIdx] = useState('0');
  const [newFloorLabel, setNewFloorLabel] = useState('Ground Floor');
  const [roomName, setRoomName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [roomKind, setRoomKind] = useState<RoomKind>('classroom');
  const [dept, setDept] = useState('');

  // Suggestions
  const [sugTitle, setSugTitle] = useState('');
  const [sugDetails, setSugDetails] = useState('');

  const selectBuildingForEdit = (id: string) => {
    setTargetBuildingId(id);
    const b = buildings.find((item) => item.id === id);
    if (!b) return;
    setEditName(b.officialName);
    setEditLat(b.latitude !== null ? String(b.latitude) : '');
    setEditLon(b.longitude !== null ? String(b.longitude) : '');
    setEditFloors(b.floorCount !== null ? String(b.floorCount) : '');
    setEditRef(b.architecturalReference || '');
    setEditStatus(b.verificationStatus);
    setEntLat(b.latitude !== null ? String(b.latitude) : '');
    setEntLon(b.longitude !== null ? String(b.longitude) : '');
    setTargetFloorId(b.floors[0]?.id || '');
  };

  const handleSaveMeta = () => {
    if (!isAdmin || !selectedB) return;
    const latNum = editLat.trim() ? Number(editLat) : null;
    const lonNum = editLon.trim() ? Number(editLon) : null;
    const hasCoords =
      latNum !== null &&
      lonNum !== null &&
      Number.isFinite(latNum) &&
      Number.isFinite(lonNum) &&
      Math.abs(latNum) <= 90 &&
      Math.abs(lonNum) <= 180;
    const fcNum = editFloors.trim() ? Number(editFloors) : null;
    const floorCount = fcNum !== null && Number.isFinite(fcNum) && fcNum >= 0 ? Math.round(fcNum) : null;

    onUpdateBuildingMeta(selectedB.id, {
      officialName: editName.trim() || selectedB.officialName,
      shortName: (editName.trim() || selectedB.shortName).slice(0, 22),
      latitude: hasCoords ? latNum : null,
      longitude: hasCoords ? lonNum : null,
      isPlacedOnMap: hasCoords || Boolean(selectedB.footprintPolygon?.length),
      floorCount,
      heightMeters: floorCount && floorCount > 0 ? floorCount * 4.2 : null,
      architecturalReference: editRef.trim() || undefined,
      verificationStatus: editStatus,
    });
    onToast(`Updated verification data for ${editName.trim() || selectedB.shortName}.`);
  };

  const handleAddEntranceClick = () => {
    if (!isAdmin || !selectedB) return;
    const lat = Number(entLat);
    const lon = Number(entLon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      onToast('Enter valid WGS84 latitude and longitude for the entrance.');
      return;
    }
    onAddEntrance(selectedB.id, {
      label: entLabel.trim() || 'Entrance',
      lat: +lat.toFixed(7),
      lon: +lon.toFixed(7),
      verified: entVerified,
    });
    onToast(`Entrance added to ${selectedB.shortName}.`);
  };

  const handleMapImageUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      const img = new Image();
      img.onload = () => {
        const aspect = img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1.4;
        setPendingMapUrl(dataUrl);
        setPendingMapAspect(aspect);
        onToast('Map image loaded. Confirm two corner GPS anchors below and click Apply Overlay.');
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleApplyOverlay = () => {
    if (!pendingMapUrl) {
      onToast('Upload an official campus map image first.');
      return;
    }
    const lat1 = Number(a1Lat);
    const lon1 = Number(a1Lon);
    const lat2 = Number(a2Lat);
    const lon2 = Number(a2Lon);
    if (![lat1, lon1, lat2, lon2].every((v) => Number.isFinite(v))) {
      onToast('Enter valid numeric lat/lon coordinates for both reference anchors.');
      return;
    }
    onSaveMapOverlay({
      id: `overlay-${Date.now()}`,
      label: 'Official NIU Map Overlay',
      imageDataUrl: pendingMapUrl,
      imageAspect: pendingMapAspect,
      opacity: mapOpacity,
      visible: true,
      anchor1: {u: 0, v: 0, lat: lat1, lon: lon1},
      anchor2: {u: 1, v: 1, lat: lat2, lon: lon2},
      uploadedBy: userName || 'Admin',
      uploadedAt: Date.now(),
    });
    onToast('Official campus map calibrated and mounted onto the 3D ground plane.');
  };

  const handleGeoJsonUpload = async (file: File) => {
    try {
      const text = await file.text();
      onImportGeoJson(text);
    } catch {
      onToast('Failed to read GeoJSON file.');
    }
  };

  const handleAddRoomSubmit = () => {
    if (!isAdmin || !selectedB || !targetFloorId || !roomName.trim()) {
      onToast('Select a verified floor and enter a real room name.');
      return;
    }
    onAddRoom(selectedB.id, targetFloorId, {
      buildingId: selectedB.id,
      floorId: targetFloorId,
      name: roomName.trim(),
      code: roomCode.trim() || undefined,
      kind: roomKind,
      categories:
        roomKind === 'computer_lab' || roomKind === 'science_lab'
          ? ['laboratories', 'academic']
          : roomKind === 'classroom'
            ? ['classrooms', 'academic']
            : ['services'],
      department: dept.trim() || undefined,
      localX: 0,
      localZ: 0,
      width: 6,
      depth: 5,
      doorSide: 's',
      description: `Verified room registered by ${userName || 'Authorized Admin'}.`,
      verificationStatus: 'verified_model',
      verifiedBy: userName || 'Admin',
    });
    setRoomName('');
    setRoomCode('');
    onToast('Verified room registered on floor graph.');
  };

  const pendingCount = suggestions.filter((s) => s.status === 'pending').length;

  return (
    <div className="rounded-2xl border border-white/15 bg-[#090b10]/96 p-4 text-slate-100 shadow-2xl max-h-[72vh] overflow-y-auto scrollbar-thin">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-[#FF174F]" />
          <h3 className="font-display text-sm font-semibold text-white">
            Campus GIS Calibration &amp; Verification Editor
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-white/15 px-2.5 py-1 text-xs text-slate-300 hover:bg-white/10 cursor-pointer"
        >
          Close
        </button>
      </div>

      {/* Role gate banner */}
      <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-2.5 text-xs">
        <div>
          <p className="font-semibold text-white">
            {isAdmin ? 'Administrator Calibration Mode Unlocked' : 'Read-Only Verified Mode'}
          </p>
          <p className="text-[11px] text-slate-400">
            Assign confirmed NIU names, verify GPS coordinates, calibrate official maps, and upload floor plans.
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleAdmin}
          className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
            isAdmin ? 'bg-white/10 text-slate-200' : 'bg-[#FF174F] text-white'
          }`}
        >
          {isAdmin ? 'Lock' : 'Admin Mode'}
        </button>
      </div>

      {/* Tabs */}
      <div className="mt-3 flex items-center gap-1 overflow-x-auto rounded-lg bg-white/5 p-1 scrollbar-thin">
        {([
          ['verify', 'Verify & Coords'],
          ['map', 'Map & GeoJSON'],
          ['floors', 'Floor Plans'],
          ['models', '3D GLB'],
          ['suggestions', `Suggestions (${pendingCount})`],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`shrink-0 rounded-md px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
              tab === id ? 'bg-[#1d2330] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* VERIFY & COORDINATES TAB */}
      {tab === 'verify' && (
        <div className="mt-3 space-y-3 text-xs">
          {!isAdmin ? (
            <p className="text-amber-300">
              Enable Admin Mode to assign landmark names, verify WGS84 coordinates, or register building entrances.
            </p>
          ) : (
            <>
              {/* Quick Landmark -> Real OSM Footprint Mapping */}
              {unplacedLandmarks.length > 0 && placedBuildings.length > 0 && (
                <div className="rounded-xl border border-[#32D9FF]/30 bg-[#32D9FF]/8 p-3 space-y-2">
                  <p className="font-semibold text-[#32D9FF] flex items-center gap-1.5">
                    <Compass className="h-3.5 w-3.5" />
                    Map Confirmed NIU Landmark to Real OSM Footprint
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={assignLandmarkId}
                      onChange={(e) => setAssignLandmarkId(e.target.value)}
                      className="rounded-lg border border-white/15 bg-[#050609] px-2 py-1.5 text-xs text-white"
                    >
                      {unplacedLandmarks.map((l) => (
                        <option key={l.id} value={l.id}>{l.officialName}</option>
                      ))}
                    </select>
                    <select
                      value={assignFootprintId}
                      onChange={(e) => setAssignFootprintId(e.target.value)}
                      className="rounded-lg border border-white/15 bg-[#050609] px-2 py-1.5 text-xs text-white"
                    >
                      {placedBuildings.map((p) => (
                        <option key={p.id} value={p.id}>{p.shortName} ({p.footprintAreaM2 ?? '?'} m²)</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        if (assignLandmarkId && assignFootprintId) {
                          onAssignLandmarkToFootprint(assignLandmarkId, assignFootprintId);
                        }
                      }}
                      className="rounded-lg bg-[#32D9FF] px-3 py-1.5 font-semibold text-[#050609] cursor-pointer"
                    >
                      Assign Name
                    </button>
                  </div>
                </div>
              )}

              {/* Building metadata & coordinates editor */}
              <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
                <p className="font-semibold text-white">Edit Building Metadata &amp; Verification Status</p>
                <select
                  value={targetBuildingId}
                  onChange={(e) => selectBuildingForEdit(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#050609] px-2.5 py-2 text-xs text-white"
                >
                  {buildings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.officialName} [{VERIFICATION_LABELS[b.verificationStatus].short}]
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Official building name"
                  className="w-full rounded-lg border border-white/15 bg-[#050609] px-2.5 py-1.5 text-xs text-white"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={editLat}
                    onChange={(e) => setEditLat(e.target.value)}
                    placeholder="Latitude (28.37...)"
                    className="rounded-lg border border-white/15 bg-[#050609] px-2 py-1.5 text-xs text-white font-mono"
                  />
                  <input
                    type="text"
                    value={editLon}
                    onChange={(e) => setEditLon(e.target.value)}
                    placeholder="Longitude (77.54...)"
                    className="rounded-lg border border-white/15 bg-[#050609] px-2 py-1.5 text-xs text-white font-mono"
                  />
                  <input
                    type="number"
                    min={0}
                    max={25}
                    value={editFloors}
                    onChange={(e) => setEditFloors(e.target.value)}
                    placeholder="Floors"
                    className="rounded-lg border border-white/15 bg-[#050609] px-2 py-1.5 text-xs text-white"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as VerificationStatus)}
                    className="rounded-lg border border-white/15 bg-[#050609] px-2 py-1.5 text-xs text-white"
                  >
                    <option value="verified_geo">Verified geographical location</option>
                    <option value="verified_model">Verified architectural model</option>
                    <option value="approximate_model">Approximate 3D model</option>
                    <option value="awaiting_official">Awaiting official information</option>
                  </select>
                  <input
                    type="text"
                    value={editRef}
                    onChange={(e) => setEditRef(e.target.value)}
                    placeholder="Reference source (URL / photo / drawing)"
                    className="rounded-lg border border-white/15 bg-[#050609] px-2 py-1.5 text-xs text-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSaveMeta}
                  className="w-full rounded-lg bg-[#FF174F] py-2 font-semibold text-white cursor-pointer"
                >
                  Save Verified Building Record
                </button>
              </div>

              {/* Add Verified Entrance */}
              {selectedB?.isPlacedOnMap && (
                <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
                  <p className="font-semibold text-white flex items-center gap-1.5">
                    <DoorOpen className="h-3.5 w-3.5 text-[#32D9FF]" />
                    Register Entrance for {selectedB.shortName}
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={entLabel}
                      onChange={(e) => setEntLabel(e.target.value)}
                      placeholder="Entrance label"
                      className="rounded-lg border border-white/15 bg-[#050609] px-2 py-1.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={entLat}
                      onChange={(e) => setEntLat(e.target.value)}
                      placeholder="Lat"
                      className="rounded-lg border border-white/15 bg-[#050609] px-2 py-1.5 text-xs text-white font-mono"
                    />
                    <input
                      type="text"
                      value={entLon}
                      onChange={(e) => setEntLon(e.target.value)}
                      placeholder="Lon"
                      className="rounded-lg border border-white/15 bg-[#050609] px-2 py-1.5 text-xs text-white font-mono"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={entVerified}
                        onChange={(e) => setEntVerified(e.target.checked)}
                        className="accent-[#32D9FF]"
                      />
                      Field-verified entrance
                    </label>
                    <button
                      type="button"
                      onClick={handleAddEntranceClick}
                      className="rounded-lg bg-[#32D9FF] px-3 py-1.5 font-semibold text-[#050609] cursor-pointer"
                    >
                      Add Entrance
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onPublishVersion}
                  className="flex-1 rounded-xl bg-gradient-to-r from-[#FF174F] to-[#C60035] py-2 font-semibold text-white cursor-pointer"
                >
                  Publish Verified Map Snapshot
                </button>
                <button
                  type="button"
                  onClick={onResetToVerifiedOsm}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/15 px-3 py-2 text-slate-300 hover:bg-white/10 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset OSM
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* OFFICIAL MAP & GEOJSON CALIBRATION TAB */}
      {tab === 'map' && (
        <div className="mt-3 space-y-3 text-xs">
          {!isAdmin ? (
            <p className="text-amber-300">
              Enable Admin Mode to upload an official NIU campus map image, calibrate anchor coordinates, or import GeoJSON building footprints.
            </p>
          ) : (
            <>
              <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2.5">
                <p className="font-semibold text-white flex items-center gap-1.5">
                  <MapIcon className="h-3.5 w-3.5 text-[#32D9FF]" />
                  Calibrate Official NIU Campus Map Image
                </p>
                <label className="flex items-center justify-center gap-2 rounded-xl border border-[#32D9FF]/40 bg-[#32D9FF]/10 px-3 py-2.5 font-medium text-[#32D9FF] hover:bg-[#32D9FF]/20 cursor-pointer">
                  <Upload className="h-4 w-4" />
                  Upload Official Campus Map (PNG / JPG / WebP)
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleMapImageUpload(f);
                    }}
                    className="hidden"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <p className="text-[10px] text-slate-400">Top-Left Corner Anchor (NW)</p>
                    <input
                      type="text"
                      value={a1Lat}
                      onChange={(e) => setA1Lat(e.target.value)}
                      placeholder="NW Lat"
                      className="w-full rounded-lg border border-white/15 bg-[#050609] px-2 py-1 text-xs text-white font-mono"
                    />
                    <input
                      type="text"
                      value={a1Lon}
                      onChange={(e) => setA1Lon(e.target.value)}
                      placeholder="NW Lon"
                      className="w-full rounded-lg border border-white/15 bg-[#050609] px-2 py-1 text-xs text-white font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] text-slate-400">Bottom-Right Corner Anchor (SE)</p>
                    <input
                      type="text"
                      value={a2Lat}
                      onChange={(e) => setA2Lat(e.target.value)}
                      placeholder="SE Lat"
                      className="w-full rounded-lg border border-white/15 bg-[#050609] px-2 py-1 text-xs text-white font-mono"
                    />
                    <input
                      type="text"
                      value={a2Lon}
                      onChange={(e) => setA2Lon(e.target.value)}
                      placeholder="SE Lon"
                      className="w-full rounded-lg border border-white/15 bg-[#050609] px-2 py-1 text-xs text-white font-mono"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-slate-400 whitespace-nowrap">Opacity</span>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={Math.round(mapOpacity * 100)}
                    onChange={(e) => setMapOpacity(Number(e.target.value) / 100)}
                    className="flex-1 accent-[#32D9FF]"
                  />
                  <span className="w-9 text-right font-mono">{Math.round(mapOpacity * 100)}%</span>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleApplyOverlay}
                    className="flex-1 rounded-lg bg-[#32D9FF] py-2 font-semibold text-[#050609] cursor-pointer"
                  >
                    Apply Calibrated Overlay
                  </button>
                  {mapOverlay && (
                    <button
                      type="button"
                      onClick={() => {
                        onSaveMapOverlay(null);
                        setPendingMapUrl('');
                      }}
                      className="rounded-lg border border-white/15 px-3 py-2 text-slate-300 hover:bg-white/10 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
                <p className="font-semibold text-white">Import Building Footprints (.GeoJSON)</p>
                <p className="text-[11px] text-slate-400">
                  Import a verified Polygon or FeatureCollection exported from GIS / QGIS / OpenStreetMap. Coordinates must be WGS84 [lon, lat].
                </p>
                <label className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 font-medium text-white hover:bg-white/10 cursor-pointer">
                  <Upload className="h-4 w-4 text-[#FF174F]" />
                  Upload GeoJSON Footprints
                  <input
                    type="file"
                    accept=".geojson,.json,application/geo+json,application/json"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleGeoJsonUpload(f);
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            </>
          )}
        </div>
      )}

      {/* VERIFIED FLOOR PLANS & ROOMS TAB */}
      {tab === 'floors' && (
        <div className="mt-3 space-y-3 text-xs">
          {!isAdmin ? (
            <p className="text-amber-300">
              Enable Admin Mode to register verified floors, upload official architectural floor plans, and add real classrooms/labs.
            </p>
          ) : (
            <>
              <select
                value={targetBuildingId}
                onChange={(e) => selectBuildingForEdit(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#050609] px-2.5 py-2 text-xs text-white"
              >
                {placedBuildings.map((b) => (
                  <option key={b.id} value={b.id}>{b.officialName}</option>
                ))}
              </select>

              <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
                <p className="font-semibold text-white">1. Register Official Floor Level</p>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    value={newFloorIdx}
                    onChange={(e) => setNewFloorIdx(e.target.value)}
                    placeholder="Level (0=G)"
                    className="rounded-lg border border-white/15 bg-[#050609] px-2 py-1.5 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={newFloorLabel}
                    onChange={(e) => setNewFloorLabel(e.target.value)}
                    placeholder="e.g. Ground Floor"
                    className="rounded-lg border border-white/15 bg-[#050609] px-2 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const idx = Number(newFloorIdx);
                      if (selectedB && Number.isFinite(idx)) {
                        onRegisterFloor(selectedB.id, Math.round(idx), newFloorLabel.trim() || `Level ${idx}`);
                        onToast(`Registered ${newFloorLabel} on ${selectedB.shortName}.`);
                      }
                    }}
                    className="rounded-lg bg-[#32D9FF] font-semibold text-[#050609] cursor-pointer"
                  >
                    Add Floor
                  </button>
                </div>
              </div>

              {selectedB && selectedB.floors.length > 0 && (
                <>
                  <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
                    <p className="font-semibold text-white">2. Upload Official Floor Plan (unlocks Indoor View)</p>
                    <select
                      value={targetFloorId}
                      onChange={(e) => setTargetFloorId(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#050609] px-2.5 py-1.5 text-xs text-white"
                    >
                      {selectedB.floors.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label} {f.planVerified ? '(Verified)' : '(No plan)'}
                        </option>
                      ))}
                    </select>
                    <label className="flex items-center justify-center gap-2 rounded-xl border border-[#32D9FF]/40 bg-[#32D9FF]/10 px-3 py-2 font-medium text-[#32D9FF] cursor-pointer">
                      <Layers className="h-4 w-4" />
                      Upload Floor Plan Image (PNG/JPG/WebP)
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file && targetFloorId) onUploadFloorPlan(selectedB.id, targetFloorId, file);
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
                    <p className="font-semibold text-white">3. Register Verified Room</p>
                    <input
                      type="text"
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      placeholder="Official room name"
                      className="w-full rounded-lg border border-white/15 bg-[#050609] px-2.5 py-1.5 text-xs text-white"
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={roomCode}
                        onChange={(e) => setRoomCode(e.target.value)}
                        placeholder="Room #"
                        className="rounded-lg border border-white/15 bg-[#050609] px-2 py-1.5 text-xs text-white"
                      />
                      <select
                        value={roomKind}
                        onChange={(e) => setRoomKind(e.target.value as RoomKind)}
                        className="rounded-lg border border-white/15 bg-[#050609] px-2 py-1.5 text-xs text-white"
                      >
                        <option value="classroom">Classroom</option>
                        <option value="computer_lab">Computer Lab</option>
                        <option value="science_lab">Science Lab</option>
                        <option value="faculty_office">Faculty Office</option>
                        <option value="admin_office">Admin Office</option>
                        <option value="washroom">Washroom</option>
                      </select>
                      <input
                        type="text"
                        value={dept}
                        onChange={(e) => setDept(e.target.value)}
                        placeholder="Dept"
                        className="rounded-lg border border-white/15 bg-[#050609] px-2 py-1.5 text-xs text-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleAddRoomSubmit}
                      className="w-full rounded-lg bg-[#FF174F] py-2 font-semibold text-white cursor-pointer"
                    >
                      Add Verified Room
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* 3D GLB UPLOAD TAB */}
      {tab === 'models' && (
        <div className="mt-3 space-y-3 text-xs">
          {!isAdmin ? (
            <p className="text-amber-300">
              Enable Admin Mode to attach verified architectural .GLB / .GLTF models to real footprints.
            </p>
          ) : (
            <>
              <select
                value={targetBuildingId}
                onChange={(e) => selectBuildingForEdit(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#050609] px-2.5 py-2 text-xs text-white"
              >
                {placedBuildings.map((b) => (
                  <option key={b.id} value={b.id}>{b.officialName}</option>
                ))}
              </select>
              <label className="flex items-center justify-center gap-2 rounded-xl border border-[#32D9FF]/40 bg-[#32D9FF]/10 px-3 py-3 font-medium text-[#32D9FF] hover:bg-[#32D9FF]/20 cursor-pointer">
                <Upload className="h-4 w-4" />
                Upload Authorized .GLB / .GLTF Building Model
                <input
                  type="file"
                  accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file && selectedB) onUploadGlb(selectedB.id, file);
                  }}
                  className="hidden"
                />
              </label>
            </>
          )}
        </div>
      )}

      {/* SUGGESTIONS TAB */}
      {tab === 'suggestions' && (
        <div className="mt-3 space-y-3 text-xs">
          <div className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-3">
            <p className="font-semibold text-white">Submit Official Building Name / Correction</p>
            <input
              type="text"
              value={sugTitle}
              onChange={(e) => setSugTitle(e.target.value)}
              placeholder="e.g. Assign the south-west footprint to Newton Block"
              className="w-full rounded-lg border border-white/15 bg-[#050609] px-3 py-1.5 text-xs text-white"
            />
            <textarea
              value={sugDetails}
              onChange={(e) => setSugDetails(e.target.value)}
              placeholder="Include GPS coordinates, photo reference, or official signage note"
              rows={2}
              className="w-full rounded-lg border border-white/15 bg-[#050609] px-3 py-1.5 text-xs text-white"
            />
            <button
              type="button"
              onClick={() => {
                if (!sugTitle.trim()) return;
                onSubmitSuggestion(sugTitle.trim(), sugDetails.trim(), targetBuildingId);
                setSugTitle('');
                setSugDetails('');
              }}
              className="rounded-lg bg-[#FF174F] px-3 py-1.5 font-semibold text-white cursor-pointer"
            >
              Submit (Pending Admin Review)
            </button>
          </div>
          <div className="divide-y divide-white/8">
            {suggestions.length === 0 ? (
              <p className="py-4 text-center text-slate-400">No map correction submissions yet.</p>
            ) : (
              suggestions.map((s) => (
                <div key={s.id} className="flex items-start justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <p className="font-semibold text-white">{s.title}</p>
                    <p className="text-[11px] text-slate-400">{s.details}</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      {s.authorName} · {s.status}
                    </p>
                  </div>
                  {isAdmin && s.status === 'pending' && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onReviewSuggestion(s.id, 'approved')}
                        aria-label="Approve"
                        className="p-1.5 rounded-lg text-emerald-400 hover:bg-emerald-500/15 cursor-pointer"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onReviewSuggestion(s.id, 'rejected')}
                        aria-label="Reject"
                        className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                      >
                        <XCircle className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
