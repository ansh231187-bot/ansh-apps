import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {APIProvider, useMapsLibrary} from '@vis.gl/react-google-maps';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Box,
  Building2,
  ChevronDown,
  ChevronUp,
  Compass,
  CornerUpLeft,
  CornerUpRight,
  Eye,
  Footprints,
  Globe,
  HardDrive,
  Layers,
  LocateFixed,
  Lock,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  Navigation,
  Pause,
  Play,
  Plus,
  QrCode,
  RotateCcw,
  RotateCw,
  Satellite,
  ShieldCheck,
  Trees,
  Volume2,
  X,
} from 'lucide-react';
import {
  CAMPUS_BOUNDARY_RING,
  CAMPUS_GATES,
  CAMPUS_ORIGIN,
  CAMPUS_TARGET,
  INITIAL_BUILDINGS,
  INITIAL_LANDSCAPE_FEATURES,
  INITIAL_QR_MARKERS,
  VIRTUAL_FOOTPRINT_BUILDINGS,
  haversineMeters,
} from '../../campus/campusData';
import {latLonToLocal} from '../../campus/geoProjection';
import {
  buildInitialOsmWalkingPaths,
  buildRealWalkingGraph,
  computeGpsTrackDistance,
  computePolylineLengthMeters,
  distanceFromRouteMeters,
  exportCampusGeoJson,
  parseLandscapeFeaturesGeoJson,
  parseWalkingPathsGeoJson,
  snapGpsToWalkingNetwork,
  solveRealWalkingRoute,
  solveRouteOptions,
  validateWalkingNetwork,
} from '../../campus/walkingNetwork';
import {
  VirtualCampusEngine,
  type ProjectedBuildingLabel,
} from '../../campus/virtualCampusEngine';
import {CesiumCampusEngine, type Tiles3DStatus} from '../../campus/cesiumCampusEngine';
import {
  SatellitePathMap,
  type EditorToolMode,
  type SatelliteMapCommand,
} from './SatellitePathMap';
import {FindDestinationPanel, type StartOption} from './FindDestinationPanel';
import {PathEditorPanel} from './PathEditorPanel';
import {CampusLayersPanel} from './CampusLayersPanel';
import {BuildingDetailCard} from './BuildingDetailCard';
import {CampusQRPanel} from './CampusQRPanel';
import {CampusOfflinePanel} from './CampusOfflinePanel';
import {VerificationDashboardPanel} from './VerificationDashboardPanel';
import {BuildingShowcaseModal} from './BuildingShowcaseModal';
import {BuildingNameModal} from './BuildingNameModal';
import {NiuReferencesPanel} from './NiuReferencesPanel';
import {
  createEmptyManifest,
  downloadBuildingOffline,
  getStorageQuotaInfo,
  loadCampusFavorites,
  loadCampusRecents,
  loadCurrentQrMarkerId,
  loadCustomBuildings,
  loadCustomGates,
  loadFootprintNames,
  loadFootprintNamesLocked,
  loadGpsTracks,
  loadLandscapeFeatures,
  loadOfflineManifest,
  loadQrMarkers,
  loadRestrictedZones,
  loadWalkingPaths,
  removeBuildingOffline,
  saveCampusFavorites,
  saveCampusRecents,
  saveCurrentQrMarkerId,
  saveCustomBuildings,
  saveCustomGates,
  saveCustomGlbModel,
  saveFootprintNames,
  saveFootprintNamesLocked,
  saveGpsTracks,
  saveLandscapeFeatures,
  saveOfflineWalkingNetwork,
  saveQrMarkers,
  saveRestrictedZones,
  saveWalkingPaths,
  type CampusRecentEntry,
  type SavedFootprintMeta,
} from '../../campus/campusStorage';
import {
  deleteCloudBuildingName,
  fetchCloudCampusNames,
  isCampusAdminUser,
  publishAllAndLockCloudNames,
  saveCloudBuildingName,
  setCloudNamesLock,
} from '../../campus/campusCloudSync';
import {subscribeAuth} from '../../services/authService';
import {
  DEFAULT_CAMPUS_LAYERS,
  type CampusActionCommand,
  type CampusBuilding,
  type CampusExperienceMode,
  type CampusExplorationMode,
  type CampusGateNode,
  type CampusLandscapeFeature,
  type CampusLayerState,
  type CampusQRMarker,
  type CampusRestrictedZone,
  type CampusRoute,
  type CampusViewMode,
  type GpsTrackPoint,
  type GpsTrackSubmission,
  type GraphicsQuality,
  type LandscapeFeatureKind,
  type NetworkValidationReport,
  type OfflineCampusManifest,
  type PathVerificationStatus,
  type PlaceVerificationMatch,
  type PreviewCameraHeight,
  type RouteOption,
  type RoutePreviewState,
  type RouteStep,
  type VerificationStatus,
  type WalkingPathSegment,
  type WalkingPathType,
} from '../../campus/campusTypes';
import {verifyCampusBuildingViaPlaces} from '../../campus/placesVerifier';

type ActivePanel = null | 'find' | 'layers' | 'building' | 'editor' | 'verify' | 'refs' | 'qr' | 'offline';

interface Campus3DViewProps {
  userId: string;
  userName: string;
  pendingCommand?: CampusActionCommand | null;
  onConsumeCommand?: () => void;
  onSpeak?: (text: string) => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}

const MAPS_API_KEY = String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const DEFAULT_PATHS = buildInitialOsmWalkingPaths();

function StepTurnGlyph({turn}: {turn?: RouteStep['turn']}) {
  if (turn === 'left' || turn === 'slight_left') return <CornerUpLeft className="h-5 w-5 text-[#32D9FF]" />;
  if (turn === 'right' || turn === 'slight_right') return <CornerUpRight className="h-5 w-5 text-[#32D9FF]" />;
  if (turn === 'arrive') return <MapPin className="h-5 w-5 text-[#FF174F]" />;
  return <ArrowUp className="h-5 w-5 text-[#32D9FF]" />;
}

const CampusInner: React.FC<Campus3DViewProps> = ({
  userName,
  pendingCommand,
  onConsumeCommand,
  onSpeak,
  onBack,
  onToast,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const threeHostRef = useRef<HTMLDivElement | null>(null);
  const cesiumHostRef = useRef<HTMLDivElement | null>(null);
  const threeEngineRef = useRef<VirtualCampusEngine | null>(null);
  const cesiumEngineRef = useRef<CesiumCampusEngine | null>(null);
  const satCmdSeqRef = useRef(0);
  const gpsWatchRef = useRef<number | null>(null);
  const recordWatchRef = useRef<number | null>(null);
  const verifiedAttemptRef = useRef<Set<string>>(new Set());

  const placesLib = useMapsLibrary('places');

  // Core campus geographical state
  const [buildings, setBuildings] = useState<CampusBuilding[]>(INITIAL_BUILDINGS);
  const [paths, setPaths] = useState<WalkingPathSegment[]>(DEFAULT_PATHS);
  const [gates, setGates] = useState<CampusGateNode[]>(CAMPUS_GATES);
  const [landscapeFeatures, setLandscapeFeatures] = useState<CampusLandscapeFeature[]>(
    INITIAL_LANDSCAPE_FEATURES,
  );
  const [restrictedZones, setRestrictedZones] = useState<CampusRestrictedZone[]>([]);
  const [gpsTracks, setGpsTracks] = useState<GpsTrackSubmission[]>([]);
  const [qrMarkers, setQrMarkers] = useState<CampusQRMarker[]>(INITIAL_QR_MARKERS);
  const [currentQrId, setCurrentQrId] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [recents, setRecents] = useState<CampusRecentEntry[]>([]);
  const [manifest, setManifest] = useState<OfflineCampusManifest>(createEmptyManifest);
  const [storageQuota, setStorageQuota] = useState({usageBytes: 0, quotaBytes: 0, availableBytes: 0});

  // UI, Experience Mode (Explore / Preview / Live), Layers, Graphics & Exploration Mode state
  const [experienceMode, setExperienceMode] = useState<CampusExperienceMode>('explore');
  const [viewMode, setViewMode] = useState<CampusViewMode>('3d');
  const [explorationMode, setExplorationMode] = useState<CampusExplorationMode>('free');
  const [layers, setLayers] = useState<CampusLayerState>({
    ...DEFAULT_CAMPUS_LAYERS,
    satellite: false,
  });
  const [quality, setQuality] = useState<GraphicsQuality>('medium');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [projectedLabels, setProjectedLabels] = useState<ProjectedBuildingLabel[]>([]);
  const [flyoverState, setFlyoverState] = useState({active: false, paused: false, label: ''});
  const [streetStep, setStreetStep] = useState({idx: 0, total: 0});
  const [selectedPathId, setSelectedPathId] = useState<string | null>(null);
  const [routePreviewState, setRoutePreviewState] = useState<RoutePreviewState>({
    active: false,
    playing: false,
    progress: 0,
    speed: 1,
    cameraHeight: 'chase',
    stepIndex: 0,
    distanceTraveledMeters: 0,
  });
  const [tiles3dStatus, setTiles3dStatus] = useState<Tiles3DStatus | null>(null);
  const [validationReport, setValidationReport] = useState<NetworkValidationReport | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [satCameraCommand, setSatCameraCommand] = useState<SatelliteMapCommand | null>(null);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [showcaseBuildingId, setShowcaseBuildingId] = useState<string | null>(null);
  const [footprintNames, setFootprintNames] = useState<Record<number, SavedFootprintMeta>>({});
  const [namesLocked, setNamesLocked] = useState(false);
  const [isCampusAdmin, setIsCampusAdmin] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [hasUnpublishedLocal, setHasUnpublishedLocal] = useState(false);
  const [namingFootprintOsmId, setNamingFootprintOsmId] = useState<number | null>(null);
  const effectiveNamesLocked = namesLocked || !isCampusAdmin;

  // Live Google Places session-only verification matches (never persisted!)
  const [placeMatches, setPlaceMatches] = useState<Record<string, PlaceVerificationMatch | null>>({});

  // Walking Navigation & Route Preview state
  const [selectedStartNodeId, setSelectedStartNodeId] = useState<string>('');
  const [selectedDestId, setSelectedDestId] = useState<string | null>('landmark-newton-block');
  const [selectedRouteOptionId, setSelectedRouteOptionId] = useState<string>('opt-shortest');
  const [accessibleOnly, setAccessibleOnly] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [gpsUser, setGpsUser] = useState<{lat: number; lng: number; accuracy: number} | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  // Admin Path Editor state
  const [editorTool, setEditorTool] = useState<EditorToolMode>('none');
  const [draftPoints, setDraftPoints] = useState<[number, number][]>([]);
  const [targetBuildingId, setTargetBuildingId] = useState<string>('landmark-newton-block');
  const [isRecordingGps, setIsRecordingGps] = useState(false);
  const [gpsTrackDraft, setGpsTrackDraft] = useState<GpsTrackPoint[]>([]);
  const recordingMetaRef = useRef({startLabel: '', destLabel: ''});

  // Offline download state
  const [downloading, setDownloading] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');

  // Merge user-saved permanent footprint names + session-only Google Places coords onto buildings
  const effectiveBuildings = useMemo(() => {
    const usedOsmIds = new Set<number>();
    const makeShort = (full: string) => {
      if (/SOAHS/i.test(full)) return 'SOAHS';
      if (/Charles Darwin/i.test(full)) return 'CD Library';
      if (/Administration/i.test(full)) return 'Admin Block';
      if (full.length <= 20) return full;
      return full.slice(0, 18).trim() + '…';
    };

    // First match any saved footprint name against the 6 official NIU directory entries
    const mapped = buildings.map((b) => {
      const matchedFp = VIRTUAL_FOOTPRINT_BUILDINGS.find((fp) => {
        if (!fp.osmId) return false;
        const saved = footprintNames[fp.osmId]?.name?.trim();
        return saved && saved.toLowerCase() === b.officialName.toLowerCase();
      });
      if (matchedFp && matchedFp.osmId && matchedFp.latitude !== null && matchedFp.longitude !== null) {
        usedOsmIds.add(matchedFp.osmId);
        const meta = footprintNames[matchedFp.osmId];
        const floorH = meta?.floorCount ? Math.min(34, Math.max(9, meta.floorCount * 4.2)) : matchedFp.heightMeters;
        return {
          ...b,
          osmId: matchedFp.osmId,
          latitude: matchedFp.latitude,
          longitude: matchedFp.longitude,
          x: matchedFp.x,
          z: matchedFp.z,
          width: matchedFp.width,
          depth: matchedFp.depth,
          heightMeters: floorH,
          floorCount: meta?.floorCount ?? b.floorCount,
          footprintPolygon: matchedFp.footprintPolygon,
          footprintAreaM2: matchedFp.footprintAreaM2,
          verifiedFootprint: true,
          isPlacedOnMap: true,
          verificationStatus: 'verified_geo' as VerificationStatus,
          entrances:
            b.entrances.length > 0
              ? b.entrances
              : [
                  {
                    id: `ent-fp-${matchedFp.osmId}`,
                    label: 'Main Entrance',
                    lat: matchedFp.latitude,
                    lon: matchedFp.longitude,
                    accessible: true,
                    verified: true,
                  },
                ],
        };
      }
      if (b.isPlacedOnMap && b.latitude !== null && b.longitude !== null) {
        if (b.osmId) usedOsmIds.add(b.osmId);
        return b;
      }
      const live = placeMatches[b.id];
      if (!live) return b;
      const local = latLonToLocal(live.lat, live.lng, CAMPUS_ORIGIN);
      return {
        ...b,
        latitude: live.lat,
        longitude: live.lng,
        x: local.x,
        z: local.z,
        isPlacedOnMap: true,
        googlePlaceId: live.placeId || b.googlePlaceId,
        verificationStatus: 'verified_geo' as VerificationStatus,
      };
    });

    // Next expose any custom-named footprints (names outside the 6 quick-picks) as permanent placed buildings!
    const extras: CampusBuilding[] = [];
    for (const fp of VIRTUAL_FOOTPRINT_BUILDINGS) {
      if (!fp.osmId || usedOsmIds.has(fp.osmId)) continue;
      const meta = footprintNames[fp.osmId];
      const cleaned = meta?.name?.trim();
      if (!cleaned || fp.latitude === null || fp.longitude === null) continue;
      const floorH = meta?.floorCount ? Math.min(34, Math.max(9, meta.floorCount * 4.2)) : fp.heightMeters;
      extras.push({
        ...fp,
        officialName: cleaned,
        shortName: makeShort(cleaned),
        heightMeters: floorH,
        floorCount: meta?.floorCount ?? fp.floorCount,
        isPlacedOnMap: true,
        isVirtualModel: false,
        verificationStatus: 'verified_geo',
        entrances: [
          {
            id: `ent-fp-${fp.osmId}`,
            label: 'Main Entrance',
            lat: fp.latitude,
            lon: fp.longitude,
            accessible: true,
            verified: true,
          },
        ],
      });
    }

    return [...mapped, ...extras];
  }, [buildings, placeMatches, footprintNames]);

  // Compile REAL walking path network graph
  const walkingGraph = useMemo(
    () =>
      buildRealWalkingGraph({
        paths,
        gates,
        buildings: effectiveBuildings,
        restrictedZones,
        includeUnverifiedPaths: true,
      }),
    [paths, gates, effectiveBuildings, restrictedZones],
  );

  // Default start node to Gate No. 1 once graph builds
  useEffect(() => {
    if (!selectedStartNodeId && walkingGraph.gateNodeIds.length > 0) {
      setSelectedStartNodeId(walkingGraph.gateNodeIds[0]);
    }
  }, [walkingGraph.gateNodeIds, selectedStartNodeId]);

  const startOptions = useMemo<StartOption[]>(() => {
    const opts: StartOption[] = [];
    for (const gid of walkingGraph.gateNodeIds) {
      const gn = walkingGraph.nodes[gid];
      if (gn) opts.push({nodeId: gid, label: `${gn.label} (Campus Gate)`, kind: 'gate'});
    }
    if (gpsUser) {
      const snap = snapGpsToWalkingNetwork(gpsUser.lat, gpsUser.lng, gpsUser.accuracy, walkingGraph);
      if (snap) {
        opts.unshift({
          nodeId: snap.nodeId,
          label: `My GPS Location (~${Math.round(gpsUser.accuracy)}m acc.)`,
          kind: 'gps',
        });
      }
    }
    const activeQr = qrMarkers.find((m) => m.id === currentQrId);
    if (activeQr && walkingGraph.nodes[activeQr.nodeId]) {
      opts.unshift({
        nodeId: activeQr.nodeId,
        label: `QR Location: ${activeQr.label}`,
        kind: 'qr',
      });
    }
    for (const b of effectiveBuildings) {
      if (b.isPlacedOnMap && walkingGraph.nodes[b.entranceNodeId]) {
        opts.push({nodeId: b.entranceNodeId, label: `${b.shortName} Entrance`, kind: 'building'});
      }
    }
    return opts;
  }, [walkingGraph, gpsUser, qrMarkers, currentQrId, effectiveBuildings]);

  const destBuilding = useMemo(
    () => effectiveBuildings.find((b) => b.id === selectedDestId) || null,
    [effectiveBuildings, selectedDestId],
  );

  // Solve multi-route options (shortest + genuine alternative + accessible) strictly over real graph
  const routeOptions = useMemo<RouteOption[]>(() => {
    if (!selectedStartNodeId || !destBuilding || !destBuilding.isPlacedOnMap) return [];
    const toNodeId = destBuilding.entranceNodeId;
    if (!walkingGraph.nodes[toNodeId]) return [];
    if (accessibleOnly) {
      const r = solveRealWalkingRoute({
        fromNodeId: selectedStartNodeId,
        toNodeId,
        graph: walkingGraph,
        accessibleOnly: true,
      });
      if (!r) return [];
      return [
        {
          id: 'opt-accessible',
          label: 'Accessible Route (No Stairs)',
          kind: 'accessible',
          turnCount: Math.max(0, r.steps.length - 2),
          routeTypeLabel: 'Accessible pathway',
          accessible: true,
          route: r,
        },
      ];
    }
    return solveRouteOptions({
      fromNodeId: selectedStartNodeId,
      toNodeId,
      graph: walkingGraph,
    });
  }, [selectedStartNodeId, destBuilding, walkingGraph, accessibleOnly]);

  const activeRouteOption = useMemo(
    () => routeOptions.find((o) => o.id === selectedRouteOptionId) || routeOptions[0] || null,
    [routeOptions, selectedRouteOptionId],
  );
  const activeRoute = activeRouteOption?.route || null;
  const alternativeRoutes = useMemo(
    () =>
      routeOptions
        .filter((o) => activeRouteOption && o.id !== activeRouteOption.id)
        .map((o) => o.route),
    [routeOptions, activeRouteOption],
  );

  // Camera helper across 3D, Isometric, Satellite, 2D
  const sendSatCommand = useCallback((cmd: Omit<SatelliteMapCommand, 'id'>) => {
    satCmdSeqRef.current += 1;
    setSatCameraCommand({...cmd, id: satCmdSeqRef.current});
  }, []);

  const isThreeView = viewMode === '3d' || viewMode === 'isometric' || viewMode === 'aerial';

  const focusLatLng = useCallback(
    (lat: number, lng: number) => {
      if (isThreeView && threeEngineRef.current) {
        threeEngineRef.current.focusLatLng(lat, lng, 195);
      } else if (viewMode === '3d-tiles' && cesiumEngineRef.current) {
        cesiumEngineRef.current.flyToBuilding(lat, lng, 220);
      } else {
        sendSatCommand({kind: 'focus', lat, lng, zoom: 18});
      }
    },
    [isThreeView, viewMode, sendSatCommand],
  );

  const overviewCamera = useCallback(() => {
    if (isThreeView && threeEngineRef.current) {
      threeEngineRef.current.setExplorationMode(
        viewMode === 'isometric' ? 'isometric' : viewMode === 'aerial' ? 'aerial' : 'free',
        true,
      );
      setExplorationMode(viewMode === 'isometric' ? 'isometric' : viewMode === 'aerial' ? 'aerial' : 'free');
    } else if (viewMode === '3d-tiles' && cesiumEngineRef.current) {
      cesiumEngineRef.current.flyToCampusOverview(true);
    } else {
      sendSatCommand({kind: 'overview'});
    }
  }, [isThreeView, viewMode, sendSatCommand]);

  // Load persisted IndexedDB campus walking network & landscape features
  useEffect(() => {
    let alive = true;
    (async () => {
      const [
        savedB,
        savedP,
        savedG,
        savedL,
        savedZ,
        savedT,
        savedQr,
        savedQrId,
        savedFav,
        savedRec,
        savedMan,
        savedFpNames,
        savedLocked,
        quota,
      ] = await Promise.all([
        loadCustomBuildings(),
        loadWalkingPaths(),
        loadCustomGates(),
        loadLandscapeFeatures(),
        loadRestrictedZones(),
        loadGpsTracks(),
        loadQrMarkers(),
        loadCurrentQrMarkerId(),
        loadCampusFavorites(),
        loadCampusRecents(),
        loadOfflineManifest(),
        loadFootprintNames(),
        loadFootprintNamesLocked(),
        getStorageQuotaInfo(),
      ]);
      if (!alive) return;
      if (savedB && savedB.length > 0) {
        const allowedIds = new Set(INITIAL_BUILDINGS.map((x) => x.id));
        const cleaned = savedB
          .filter((b) => allowedIds.has(b.id))
          .map((b) =>
            b.id === 'landmark-sohs-block'
              ? {
                  ...b,
                  officialName: 'SOAHS (School of Allied Health Sciences)',
                  shortName: 'SOAHS',
                }
              : b,
          );
        if (cleaned.length > 0) {
          const merged = INITIAL_BUILDINGS.map(
            (def) => cleaned.find((c) => c.id === def.id) || def,
          );
          setBuildings(merged);
        }
      }
      if (savedP && savedP.length > 0) setPaths(savedP);
      if (savedG && savedG.length > 0) setGates(savedG);
      if (savedL && savedL.length > 0) setLandscapeFeatures(savedL);
      if (savedZ) setRestrictedZones(savedZ);
      if (savedT) setGpsTracks(savedT);
      if (savedQr) setQrMarkers(savedQr);
      if (savedQrId) setCurrentQrId(savedQrId);
      if (savedFpNames && Object.keys(savedFpNames).length > 0) setFootprintNames(savedFpNames);
      if (savedLocked) setNamesLocked(true);
      setFavorites(savedFav);
      setRecents(savedRec);
      setManifest(savedMan);
      setStorageQuota(quota);

      // Sync shared global campus names & lock flag from Firestore (caches back to IndexedDB for offline use)
      try {
        const cloud = await fetchCloudCampusNames();
        if (!alive || !cloud) return;
        const cloudHasNames = Object.keys(cloud.names).length > 0;
        const localHasNames = Boolean(savedFpNames && Object.keys(savedFpNames).length > 0);
        if (cloudHasNames) {
          setFootprintNames(cloud.names);
          void saveFootprintNames(cloud.names);
          setHasUnpublishedLocal(false);
        } else if (localHasNames) {
          setHasUnpublishedLocal(true);
        }
        if (cloud.hasCloudData) {
          setNamesLocked(cloud.locked);
          void saveFootprintNamesLocked(cloud.locked);
        }
        setCloudSynced(true);
      } catch {
        // Offline or network error — continue smoothly with IndexedDB cache
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Track verified campus owner session (only verified admin email can edit or publish building names)
  useEffect(() => {
    const unsub = subscribeAuth((u) => {
      setIsCampusAdmin(isCampusAdminUser(u));
    });
    return () => unsub();
  }, []);

  // Keep latest effectiveBuildings in a ref for the Three.js click callback
  const effectiveBuildingsRef = useRef(effectiveBuildings);
  effectiveBuildingsRef.current = effectiveBuildings;

  const namesLockedRef = useRef(effectiveNamesLocked);
  namesLockedRef.current = effectiveNamesLocked;
  const footprintNamesRef = useRef(footprintNames);
  footprintNamesRef.current = footprintNames;

  // Initialize Three.js Virtual 3D Campus Twin when in 3d / isometric / aerial mode
  useEffect(() => {
    if (!isThreeView) {
      threeEngineRef.current?.dispose();
      threeEngineRef.current = null;
      setProjectedLabels([]);
      return;
    }
    const host = threeHostRef.current;
    if (!host) return;

    if (!threeEngineRef.current) {
      try {
        const engine = new VirtualCampusEngine(
          host,
          {
            onSelectBuilding: (bId) => {
              setSelectedBuildingId(bId);
              setSelectedPathId(null);
              const match = effectiveBuildingsRef.current.find((b) => b.id === bId);
              const fp = VIRTUAL_FOOTPRINT_BUILDINGS.find(
                (v) => v.id === bId || (match?.osmId && v.osmId === match.osmId),
              );
              if (fp?.osmId && !namesLockedRef.current) {
                setNamingFootprintOsmId(fp.osmId);
                return;
              }
              if (match) setSelectedDestId(match.id);
              if (!namesLockedRef.current || (fp?.osmId && footprintNamesRef.current[fp.osmId]?.name?.trim())) {
                setActivePanel('building');
              }
            },
            onSelectPath: (pathId) => {
              setSelectedPathId(pathId);
              setActivePanel(null);
            },
            onProjectedLabels: (labels) => setProjectedLabels(labels),
            onFlyoverStateChange: (st) => setFlyoverState(st),
            onStreetStepChange: (idx, total) => setStreetStep({idx, total}),
            onRoutePreviewStateChange: (st) => setRoutePreviewState(st),
          },
          viewMode === 'isometric' ? 'isometric' : viewMode === 'aerial' ? 'aerial' : '3d',
        );
        threeEngineRef.current = engine;
        engine.setQuality(quality);
        engine.applyLayers(layers);
      } catch {
        onToast('WebGL 3D unavailable — switched to Satellite map.');
        setViewMode(MAPS_API_KEY ? 'satellite' : '2d');
        return;
      }
    } else {
      threeEngineRef.current.setExplorationMode(
        viewMode === 'isometric' ? 'isometric' : viewMode === 'aerial' ? 'aerial' : 'free',
        true,
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, isThreeView]);

  // Initialize CesiumJS Photorealistic 3D Tiles when in 3d-tiles mode (with exact HTTP error reporting)
  useEffect(() => {
    if (viewMode !== '3d-tiles') {
      cesiumEngineRef.current?.dispose();
      cesiumEngineRef.current = null;
      setTiles3dStatus(null);
      return;
    }
    const host = cesiumHostRef.current;
    if (!host) return;
    const engine = new CesiumCampusEngine(host, MAPS_API_KEY, {
      onStatus: (st) => {
        setTiles3dStatus(st);
        if (st.state === 'unavailable' || st.state === 'quota_exceeded' || st.state === 'no_webgl') {
          onToast(st.reason);
        }
      },
      onSelectBuilding: (bId) => {
        setSelectedBuildingId(bId);
        setActivePanel('building');
      },
    });
    cesiumEngineRef.current = engine;
    void engine.init();
    return () => {
      engine.dispose();
      cesiumEngineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode]);

  useEffect(() => {
    if (cesiumEngineRef.current) {
      cesiumEngineRef.current.syncVerifiedMarkers(effectiveBuildings, selectedBuildingId);
    }
  }, [effectiveBuildings, selectedBuildingId, viewMode]);

  useEffect(() => {
    return () => {
      threeEngineRef.current?.dispose();
      threeEngineRef.current = null;
      cesiumEngineRef.current?.dispose();
      cesiumEngineRef.current = null;
      if (gpsWatchRef.current !== null) navigator.geolocation?.clearWatch(gpsWatchRef.current);
      if (recordWatchRef.current !== null) navigator.geolocation?.clearWatch(recordWatchRef.current);
    };
  }, []);

  // Sync live data into Three.js virtual campus twin
  useEffect(() => {
    const e = threeEngineRef.current;
    if (!e) return;
    e.syncPaths(paths, selectedPathId);
    e.syncLandscape(landscapeFeatures);
    e.syncGates(gates);
    e.syncRestrictedZones(restrictedZones);
    e.syncBuildings(effectiveBuildings, selectedBuildingId, selectedDestId);
    e.syncRoute(activeRoute, alternativeRoutes);
    e.syncGpsUser(experienceMode === 'live' ? gpsUser : null);
    e.applyLayers(layers);
  }, [
    viewMode,
    paths,
    selectedPathId,
    landscapeFeatures,
    gates,
    restrictedZones,
    effectiveBuildings,
    selectedBuildingId,
    selectedDestId,
    activeRoute,
    alternativeRoutes,
    experienceMode,
    gpsUser,
    layers,
  ]);

  useEffect(() => {
    threeEngineRef.current?.setQuality(quality);
  }, [quality]);

  // Only reveal unidentified footprint labels when Admin Editor or Verify Dashboard is open
  useEffect(() => {
    threeEngineRef.current?.setShowUnidentifiedLabels(
      !effectiveNamesLocked && (activePanel === 'editor' || activePanel === 'verify'),
    );
    threeEngineRef.current?.setNamesLocked(effectiveNamesLocked);
  }, [activePanel, viewMode, effectiveNamesLocked]);

  // Verify unpinned selected destination via Google Places API (New) once per session
  const placesReady = Boolean(placesLib);
  useEffect(() => {
    if (!selectedDestId || !placesReady) return;
    const target = buildings.find((b) => b.id === selectedDestId);
    if (!target || target.isPlacedOnMap) return;
    if (verifiedAttemptRef.current.has(selectedDestId)) return;

    verifiedAttemptRef.current.add(selectedDestId);
    let cancelled = false;
    void verifyCampusBuildingViaPlaces(placesLib, target).then((res) => {
      if (cancelled || res.error) return;
      setPlaceMatches((prev) => ({...prev, [selectedDestId]: res.match}));
      if (res.match) focusLatLng(res.match.lat, res.match.lng);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDestId, placesReady]);

  // Handle Live GPS "Use My GPS" start button
  const handleUseGpsStart = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsStatus('GPS is unavailable on this browser. Please select a campus gate manually.');
      return;
    }
    setGpsStatus('Requesting GPS fix…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const {latitude, longitude, accuracy} = pos.coords;
        setGpsUser({lat: latitude, lng: longitude, accuracy});
        if (accuracy > 35) {
          setGpsStatus(
            `GPS accuracy is weak (±${Math.round(accuracy)} m — likely indoors). Please choose a Gate or QR location manually.`,
          );
          return;
        }
        const snap = snapGpsToWalkingNetwork(latitude, longitude, accuracy, walkingGraph);
        if (snap) {
          setSelectedStartNodeId(snap.nodeId);
          setGpsStatus(`GPS locked (±${Math.round(accuracy)} m) · Nearest path: ${snap.nodeLabel}`);
          focusLatLng(latitude, longitude);
        } else {
          setGpsStatus(
            `GPS fix (±${Math.round(accuracy)} m) is outside the NIU walking network. Select a campus gate below.`,
          );
        }
      },
      () => {
        setGpsStatus('Location permission denied or unavailable. Select a campus gate manually.');
      },
      {enableHighAccuracy: true, timeout: 9000, maximumAge: 5000},
    );
  }, [walkingGraph, focusLatLng]);

  // Active live walking navigation watch (deviation auto-recalc + arrival alert)
  useEffect(() => {
    if (!isNavigating || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const {latitude, longitude, accuracy} = pos.coords;
        setGpsUser({lat: latitude, lng: longitude, accuracy});
        if (accuracy > 35 || !activeRoute?.geoPath || activeRoute.geoPath.length === 0) return;

        // Arrival check (<= 18 m from destination entrance)
        const endPt = activeRoute.geoPath[activeRoute.geoPath.length - 1];
        const distToGoal = haversineMeters(latitude, longitude, endPt[0], endPt[1]);
        if (distToGoal <= 18) {
          setIsNavigating(false);
          onToast(`You have arrived at ${destBuilding?.officialName || 'your destination'}!`);
          onSpeak?.(`You have arrived at ${destBuilding?.officialName || 'your destination'}.`);
          return;
        }

        // Deviation recalculation (> 20 m off real route polyline)
        const offMeters = distanceFromRouteMeters(latitude, longitude, activeRoute.geoPath);
        if (offMeters > 20) {
          const snap = snapGpsToWalkingNetwork(latitude, longitude, accuracy, walkingGraph);
          if (snap && snap.nodeId !== selectedStartNodeId) {
            setSelectedStartNodeId(snap.nodeId);
            onToast('Off route — recalculated along nearest real campus pathway.');
            onSpeak?.('Recalculating your route along the nearest campus pathway.');
          }
        }
      },
      () => undefined,
      {enableHighAccuracy: true, maximumAge: 3000, timeout: 10000},
    );
    gpsWatchRef.current = watchId;
    return () => {
      navigator.geolocation.clearWatch(watchId);
      gpsWatchRef.current = null;
    };
  }, [isNavigating, activeRoute, destBuilding, walkingGraph, selectedStartNodeId, onToast, onSpeak]);

  // Record recent destination
  const recordRecent = useCallback((b: CampusBuilding) => {
    setRecents((prev) => {
      const next: CampusRecentEntry[] = [
        {id: `${b.id}-${Date.now()}`, label: b.shortName, buildingId: b.id, visitedAt: Date.now()},
        ...prev.filter((r) => r.buildingId !== b.id),
      ].slice(0, 10);
      void saveCampusRecents(next);
      return next;
    });
  }, []);

  const handleSelectDestBuilding = useCallback(
    (bId: string) => {
      setSelectedDestId(bId);
      setSelectedBuildingId(bId);
      setActiveStepIdx(0);
      const b = effectiveBuildings.find((x) => x.id === bId);
      if (b) {
        recordRecent(b);
        if (b.isPlacedOnMap && b.latitude !== null && b.longitude !== null) {
          focusLatLng(b.latitude, b.longitude);
        }
      }
    },
    [effectiveBuildings, focusLatLng, recordRecent],
  );

  const handleStartNavigation = useCallback(() => {
    if (!activeRoute || !destBuilding) {
      onToast('Accurate pedestrian route not yet available.');
      return;
    }
    setExperienceMode('live');
    threeEngineRef.current?.stopRoutePreview();
    setActiveStepIdx(activeRoute.steps.length > 1 ? 1 : 0);
    setIsNavigating(true);
    setActivePanel(null);
    const firstTurn = activeRoute.steps[1]?.instruction || activeRoute.steps[0]?.instruction;
    onSpeak?.(
      `Starting live walking navigation to ${destBuilding.officialName}. Total distance ${activeRoute.totalDistanceMeters} meters, about ${activeRoute.estimatedMinutes} minutes. ${firstTurn}`,
    );
  }, [activeRoute, destBuilding, onToast, onSpeak]);

  const handleStart3DRoutePreview = useCallback(() => {
    if (!activeRoute) {
      onToast('Select a start and verified destination first.');
      return;
    }
    setExperienceMode('preview');
    setIsNavigating(false);
    setActivePanel(null);
    if (!isThreeView) setViewMode('3d');
    window.setTimeout(() => {
      threeEngineRef.current?.startRoutePreview('chase');
    }, 50);
  }, [activeRoute, isThreeView, onToast]);

  const handleSwitchExperienceMode = useCallback(
    (nextMode: CampusExperienceMode) => {
      setExperienceMode(nextMode);
      if (nextMode === 'explore') {
        setIsNavigating(false);
        threeEngineRef.current?.stopRoutePreview();
        setActivePanel(null);
      } else if (nextMode === 'preview') {
        setIsNavigating(false);
        setActivePanel('find');
        if (activeRoute && isThreeView) threeEngineRef.current?.fitRouteOverview(activeRoute);
      } else {
        setActivePanel('find');
        threeEngineRef.current?.stopRoutePreview();
      }
    },
    [activeRoute, isThreeView],
  );

  const handleExportGeoJson = useCallback(() => {
    try {
      const json = exportCampusGeoJson({
        boundary: CAMPUS_BOUNDARY_RING,
        buildings: effectiveBuildings,
        footprints: VIRTUAL_FOOTPRINT_BUILDINGS,
        paths,
        gates,
        landscapeFeatures,
      });
      const blob = new Blob([json], {type: 'application/geo+json'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'niu-campus-geodata.geojson';
      a.click();
      URL.revokeObjectURL(url);
      onToast('Exported complete NIU campus GeoJSON database.');
    } catch {
      onToast('Could not export GeoJSON file.');
    }
  }, [effectiveBuildings, paths, gates, landscapeFeatures, onToast]);

  // Exploration Mode switcher
  const handleSetExplorationMode = useCallback(
    (mode: CampusExplorationMode) => {
      setExplorationMode(mode);
      if (!isThreeView) setViewMode(mode === 'isometric' ? 'isometric' : mode === 'aerial' ? 'aerial' : '3d');
      window.setTimeout(() => {
        threeEngineRef.current?.setExplorationMode(mode, true);
      }, 40);
      if (mode === 'landscape') {
        setLayers((prev) => ({...prev, trees: true, gardens: true, greenSpaces: true, sportsAreas: true}));
      }
      if (mode === 'building') {
        setActivePanel('building');
      }
    },
    [isThreeView],
  );

  // Consume NOVA voice commands
  useEffect(() => {
    if (!pendingCommand) return;
    if (pendingCommand.kind === 'overview') {
      handleSetExplorationMode('free');
      overviewCamera();
    } else if (pendingCommand.kind === 'start_flyover') {
      handleSetExplorationMode('flyover');
    } else if (pendingCommand.kind === 'show_roads') {
      setLayers((prev) => ({...prev, allRoutes: true, internalRoads: true, pedestrianRoutes: false}));
      onToast('Highlighting all campus internal & perimeter roads.');
    } else if (pendingCommand.kind === 'show_all_routes') {
      setLayers((prev) => ({...prev, allRoutes: true, internalRoads: true, pedestrianRoutes: true}));
      onToast('Showing full campus route network.');
    } else if (pendingCommand.kind === 'hide_all_routes') {
      setLayers((prev) => ({...prev, allRoutes: false}));
      onToast('Route overlay hidden.');
    } else if (pendingCommand.kind === 'landscape_mode') {
      handleSetExplorationMode('landscape');
    } else if (pendingCommand.kind === 'building_mode') {
      handleSetExplorationMode('building');
    } else if (pendingCommand.kind === 'nearest_entrance') {
      if (gates.length > 0) {
        const refLat = gpsUser?.lat ?? CAMPUS_TARGET.lat;
        const refLng = gpsUser?.lng ?? CAMPUS_TARGET.lng;
        let best = gates[0];
        let bestD = Infinity;
        for (const g of gates) {
          const d = haversineMeters(refLat, refLng, g.lat, g.lon);
          if (d < bestD) {
            bestD = d;
            best = g;
          }
        }
        focusLatLng(best.lat, best.lon);
        onToast(`Nearest entrance: ${best.label || 'Campus Gate'} (${Math.round(bestD)} m).`);
      }
    } else if (pendingCommand.kind === 'where_am_i') {
      handleUseGpsStart();
      setActivePanel('find');
    } else if (pendingCommand.kind === 'show_qr_location') {
      setActivePanel('qr');
    } else if (pendingCommand.buildingId) {
      handleSelectDestBuilding(pendingCommand.buildingId);
      setActivePanel('find');
      if (pendingCommand.spokenSummary) onSpeak?.(pendingCommand.spokenSummary);
    }
    onConsumeCommand?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingCommand]);

  // Admin Map Click Handler (directly on real satellite / 2D imagery!)
  const handleMapClickLatLng = useCallback(
    (lat: number, lng: number) => {
      if (
        editorTool === 'draw_path' ||
        editorTool === 'draw_restricted' ||
        editorTool === 'draw_landscape'
      ) {
        setDraftPoints((prev) => [...prev, [+lat.toFixed(7), +lng.toFixed(7)]]);
        return;
      }
      if (editorTool === 'place_tree') {
        const tree: CampusLandscapeFeature = {
          id: `tree-${Date.now().toString(36)}`,
          label: `Registered Tree ${landscapeFeatures.filter((f) => f.kind === 'tree').length + 1}`,
          kind: 'tree',
          point: [+lat.toFixed(7), +lng.toFixed(7)],
          source: 'admin_trace',
          verificationStatus: 'verified_vegetation',
          lastUpdated: new Date().toISOString().slice(0, 10),
        };
        setLandscapeFeatures((prev) => {
          const next = [...prev, tree];
          void saveLandscapeFeatures(next);
          return next;
        });
        onToast('Registered tree placed at exact satellite coordinate.');
        return;
      }
      if (editorTool === 'place_gate') {
        const nextGate: CampusGateNode = {
          osmId: Date.now(),
          lat: +lat.toFixed(7),
          lon: +lng.toFixed(7),
          insideCampus: true,
          access: 'public',
          label: `Gate No. ${gates.length + 1}`,
          isCustom: true,
          verified: true,
        };
        setGates((prev) => {
          const next = [...prev, nextGate];
          void saveCustomGates(next);
          return next;
        });
        setEditorTool('none');
        onToast(`Added ${nextGate.label} at verified coordinates.`);
        return;
      }
      if (editorTool === 'place_building') {
        setBuildings((prev) => {
          const local = latLonToLocal(lat, lng, CAMPUS_ORIGIN);
          const next = prev.map((b) =>
            b.id === targetBuildingId
              ? {
                  ...b,
                  latitude: +lat.toFixed(7),
                  longitude: +lng.toFixed(7),
                  x: local.x,
                  z: local.z,
                  isPlacedOnMap: true,
                  verificationStatus: 'verified_geo' as VerificationStatus,
                }
              : b,
          );
          void saveCustomBuildings(next);
          return next;
        });
        setSelectedDestId(targetBuildingId);
        setEditorTool('none');
        onToast('Building position saved. Now place its pedestrian entrance if needed.');
        return;
      }
      if (editorTool === 'place_entrance') {
        setBuildings((prev) => {
          const local = latLonToLocal(lat, lng, CAMPUS_ORIGIN);
          const next = prev.map((b) => {
            if (b.id !== targetBuildingId) return b;
            const entId = `ent-${Date.now().toString(36)}`;
            return {
              ...b,
              latitude: b.latitude ?? +lat.toFixed(7),
              longitude: b.longitude ?? +lng.toFixed(7),
              x: b.isPlacedOnMap ? b.x : local.x,
              z: b.isPlacedOnMap ? b.z : local.z,
              isPlacedOnMap: true,
              verificationStatus: 'verified_geo' as VerificationStatus,
              entrances: [
                ...b.entrances,
                {
                  id: entId,
                  label: b.entrances.length === 0 ? 'Main Entrance' : `Entrance ${b.entrances.length + 1}`,
                  lat: +lat.toFixed(7),
                  lon: +lng.toFixed(7),
                  accessible: true,
                  verified: true,
                },
              ],
            };
          });
          void saveCustomBuildings(next);
          return next;
        });
        setSelectedDestId(targetBuildingId);
        setEditorTool('none');
        onToast('Verified building entrance saved and connected to walking network!');
      }
    },
    [editorTool, gates.length, targetBuildingId, onToast],
  );

  // Switch automatically to Satellite when an editor draw tool is enabled
  const handleSetEditorTool = (tool: EditorToolMode) => {
    setEditorTool(tool);
    setDraftPoints([]);
    if (tool !== 'none' && (viewMode === '3d' || viewMode === 'isometric')) {
      setViewMode(MAPS_API_KEY ? 'satellite' : '2d');
      onToast('Switched to Satellite view so you can click directly on real campus pathways.');
    }
  };

  const handleSaveDraftPath = (input: {
    label: string;
    pathType: WalkingPathType;
    accessible: boolean;
    verificationStatus: PathVerificationStatus;
  }) => {
    if (draftPoints.length < 2) return;
    const seg: WalkingPathSegment = {
      id: `admin-path-${Date.now().toString(36)}`,
      label: input.label,
      coords: draftPoints,
      pathType: input.pathType,
      accessible: input.accessible,
      verificationStatus: input.verificationStatus,
      source: 'admin_trace',
      lastUpdated: new Date().toISOString().slice(0, 10),
    };
    setPaths((prev) => {
      const next = [...prev, seg];
      void saveWalkingPaths(next);
      return next;
    });
    setDraftPoints([]);
    setEditorTool('none');
    onToast(`Saved "${seg.label}" to campus walking network.`);
  };

  const handleSaveDraftRestrictedZone = (label: string, reason: string) => {
    if (draftPoints.length < 3) return;
    const zone: CampusRestrictedZone = {
      id: `zone-${Date.now().toString(36)}`,
      label: label || 'Restricted Area',
      polygon: draftPoints,
      reason,
      createdAt: Date.now(),
    };
    setRestrictedZones((prev) => {
      const next = [...prev, zone];
      void saveRestrictedZones(next);
      return next;
    });
    setDraftPoints([]);
    setEditorTool('none');
    onToast('Restricted zone saved. Routes will now avoid this area.');
  };

  const handleAssignBuildingToFootprint = (buildingId: string, footprintOsmId: number) => {
    const fp = VIRTUAL_FOOTPRINT_BUILDINGS.find((f) => f.osmId === footprintOsmId);
    if (!fp) return;
    setBuildings((prev) => {
      const next = prev.map((b) =>
        b.id === buildingId
          ? {
              ...b,
              osmId: fp.osmId,
              latitude: fp.latitude,
              longitude: fp.longitude,
              x: fp.x,
              z: fp.z,
              width: fp.width,
              depth: fp.depth,
              footprintPolygon: fp.footprintPolygon,
              footprintAreaM2: fp.footprintAreaM2,
              verifiedFootprint: true,
              isPlacedOnMap: true,
              verificationStatus: 'verified_geo' as VerificationStatus,
            }
          : b,
      );
      void saveCustomBuildings(next);
      return next;
    });
    setSelectedDestId(buildingId);
    if (fp.latitude !== null && fp.longitude !== null) focusLatLng(fp.latitude, fp.longitude);
    onToast('Assigned building to real surveyed campus footprint!');
  };

  // GPS Walking Track Recording
  const handleStartGpsRecording = (startLabel: string, destLabel: string) => {
    if (!navigator.geolocation) {
      onToast('GPS recording is not supported on this device.');
      return;
    }
    recordingMetaRef.current = {startLabel, destLabel};
    setGpsTrackDraft([]);
    setIsRecordingGps(true);
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const {latitude, longitude, accuracy} = pos.coords;
        setGpsUser({lat: latitude, lng: longitude, accuracy});
        if (accuracy <= 25) {
          setGpsTrackDraft((prev) => {
            const last = prev[prev.length - 1];
            if (last && haversineMeters(last.lat, last.lng, latitude, longitude) < 3) return prev;
            return [...prev, {lat: +latitude.toFixed(7), lng: +longitude.toFixed(7), accuracy, timestamp: Date.now()}];
          });
        }
      },
      () => onToast('GPS signal unavailable while recording.'),
      {enableHighAccuracy: true, maximumAge: 1000, timeout: 10000},
    );
    recordWatchRef.current = id;
    onToast('Recording GPS walking track — walk along the real campus path.');
  };

  const handleStopGpsRecording = () => {
    if (recordWatchRef.current !== null) {
      navigator.geolocation?.clearWatch(recordWatchRef.current);
      recordWatchRef.current = null;
    }
    setIsRecordingGps(false);
    if (gpsTrackDraft.length < 2) {
      onToast('Not enough accurate GPS points recorded (need at least 2 points ≤25m accuracy).');
      return;
    }
    const submission: GpsTrackSubmission = {
      id: `gps-${Date.now().toString(36)}`,
      startLabel: recordingMetaRef.current.startLabel || 'Start',
      destLabel: recordingMetaRef.current.destLabel || 'Destination',
      points: gpsTrackDraft,
      distanceMeters: computeGpsTrackDistance(gpsTrackDraft),
      status: 'pending',
      submittedBy: userName || 'Contributor',
      submittedAt: Date.now(),
    };
    setGpsTracks((prev) => {
      const next = [submission, ...prev];
      void saveGpsTracks(next);
      return next;
    });
    setGpsTrackDraft([]);
    onToast('GPS track saved as Pending. Admin can approve it into the real walking network.');
  };

  const handleApproveGpsTrack = (trackId: string) => {
    const track = gpsTracks.find((t) => t.id === trackId);
    if (!track || track.points.length < 2) return;
    const newPath: WalkingPathSegment = {
      id: `gps-path-${track.id}`,
      label: `${track.startLabel} → ${track.destLabel}`,
      coords: track.points.map((p) => [p.lat, p.lng]),
      pathType: 'footpath',
      accessible: true,
      verificationStatus: 'verified_path',
      source: 'gps_track',
      lastUpdated: new Date().toISOString().slice(0, 10),
    };
    setPaths((prev) => {
      const next = [...prev, newPath];
      void saveWalkingPaths(next);
      return next;
    });
    setGpsTracks((prev) => {
      const next = prev.map((t) => (t.id === trackId ? {...t, status: 'approved' as const} : t));
      void saveGpsTracks(next);
      return next;
    });
    onToast('Approved GPS track added to verified campus walking network!');
  };

  const handleDownloadOfflineNetwork = async () => {
    setDownloading(true);
    setProgressPct(45);
    setProgressLabel('Walking paths & entrances');
    const updated = await saveOfflineWalkingNetwork(paths, gates, effectiveBuildings);
    setManifest(updated);
    setProgressPct(100);
    setStorageQuota(await getStorageQuotaInfo());
    setDownloading(false);
    onToast(`Downloaded ${paths.length} walking paths & ${gates.length} gates for offline navigation.`);
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && rootRef.current?.requestFullscreen) {
        await rootRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      } else {
        setIsFullscreen((v) => !v);
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  const handleSaveDraftLandscape = (label: string, kind: LandscapeFeatureKind) => {
    if (draftPoints.length < 3) return;
    const isVeg = kind === 'garden' || kind === 'lawn' || kind === 'green_space' || kind === 'tree_cluster';
    const feature: CampusLandscapeFeature = {
      id: `land-${Date.now().toString(36)}`,
      label,
      kind,
      polygon: draftPoints,
      source: 'admin_trace',
      verificationStatus: isVeg ? 'verified_vegetation' : 'verified_geo_feature',
      lastUpdated: new Date().toISOString().slice(0, 10),
    };
    setLandscapeFeatures((prev) => {
      const next = [...prev, feature];
      void saveLandscapeFeatures(next);
      return next;
    });
    setDraftPoints([]);
    setEditorTool('none');
    onToast(`Saved ${label} to digital twin.`);
  };

  const handleUploadGlb = async (buildingId: string, file: File) => {
    const b = effectiveBuildings.find((x) => x.id === buildingId) || VIRTUAL_FOOTPRINT_BUILDINGS.find((x) => x.id === buildingId);
    if (!b) return;
    try {
      const buf = await file.arrayBuffer();
      await saveCustomGlbModel({
        buildingId: b.id,
        fileName: file.name,
        mimeType: file.type || 'model/gltf-binary',
        sizeBytes: buf.byteLength,
        data: buf,
        uploadedBy: userName || 'Admin',
        uploadedAt: Date.now(),
      });
      await threeEngineRef.current?.attachCustomGlb(b, buf);
      onToast(`Loaded custom 3D model (${file.name}) on ${b.shortName}.`);
    } catch {
      onToast('Could not parse GLB/glTF model file.');
    }
  };

  const currentStep = activeRoute?.steps[activeStepIdx] || activeRoute?.steps[0] || null;
  const activeQrMarker = qrMarkers.find((m) => m.id === currentQrId) || null;
  const placedBuildings = effectiveBuildings.filter((b) => b.isPlacedOnMap);
  const inspectedBuilding =
    effectiveBuildings.find((b) => b.id === selectedBuildingId) ||
    VIRTUAL_FOOTPRINT_BUILDINGS.find((b) => b.id === selectedBuildingId) ||
    effectiveBuildings[0];

  const handleToggleLayer = (key: keyof CampusLayerState) => {
    if (key === 'satellite') {
      const nextSat = !layers.satellite;
      setLayers((prev) => ({...prev, satellite: nextSat}));
      setViewMode(nextSat ? 'satellite' : '3d');
      return;
    }
    setLayers((prev) => ({...prev, [key]: !prev[key]}));
  };

  return (
    <div
      ref={rootRef}
      className={`relative w-full overflow-hidden rounded-2xl border border-white/10 bg-[#050609] ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none border-0 h-[100dvh]' : 'h-[82dvh] min-h-[600px]'
      }`}
    >
      {/* Map / Virtual 3D Twin Canvas */}
      <div className="absolute inset-0 h-full w-full">
        {isThreeView ? (
          <div ref={threeHostRef} className="h-full w-full touch-none" />
        ) : viewMode === '3d-tiles' ? (
          <div className="relative h-full w-full">
            <div ref={cesiumHostRef} className="h-full w-full" />
            {tiles3dStatus && tiles3dStatus.state !== 'ready' && (
              <div className="pointer-events-auto absolute top-16 left-1/2 z-30 w-[min(540px,92vw)] -translate-x-1/2 rounded-xl border border-amber-400/45 bg-[#090b10]/95 p-3 text-xs text-amber-100 shadow-2xl">
                <p className="font-semibold text-amber-300">
                  {tiles3dStatus.state === 'loading' ? 'Checking Photorealistic 3D Tiles…' : '3D Tiles Notice'}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-200">
                  {'reason' in tiles3dStatus ? tiles3dStatus.reason : tiles3dStatus.message}
                </p>
                {tiles3dStatus.state !== 'loading' && (
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setViewMode('3d')}
                      className="rounded-lg bg-[#32D9FF] px-2.5 py-1 text-[11px] font-semibold text-[#050609] cursor-pointer"
                    >
                      Open 3D Twin
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('satellite')}
                      className="rounded-lg border border-white/20 px-2.5 py-1 text-[11px] text-white cursor-pointer"
                    >
                      Open Satellite
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : MAPS_API_KEY ? (
          <SatellitePathMap
            mapType={viewMode === 'satellite' ? 'satellite' : '2d'}
            paths={paths}
            gates={gates}
            buildings={effectiveBuildings}
            landscapeFeatures={landscapeFeatures}
            layers={layers}
            restrictedZones={restrictedZones}
            activeRoute={activeRoute}
            alternativeRoutes={alternativeRoutes}
            selectedBuildingId={selectedBuildingId}
            destinationBuildingId={selectedDestId}
            gpsUser={experienceMode === 'live' ? gpsUser : null}
            gpsTrackDraft={gpsTrackDraft}
            editorTool={editorTool}
            draftPoints={draftPoints}
            cameraCommand={satCameraCommand}
            footprintNames={footprintNames}
            namesLocked={effectiveNamesLocked}
            onSelectBuilding={(bId) => {
              setSelectedBuildingId(bId);
              handleSelectDestBuilding(bId);
              setActivePanel('building');
            }}
            onSelectFootprint={(osmId) => {
              if (effectiveNamesLocked) {
                const match = effectiveBuildings.find((b) => b.osmId === osmId);
                if (match) {
                  setSelectedBuildingId(match.id);
                  handleSelectDestBuilding(match.id);
                  setActivePanel('building');
                }
                return;
              }
              setNamingFootprintOsmId(osmId);
            }}
            onSelectGate={(idx) => {
              const gid = walkingGraph.gateNodeIds[idx];
              if (gid) {
                setSelectedStartNodeId(gid);
                onToast(`Start set to ${gates[idx]?.label || `Gate No. ${idx + 1}`}.`);
              }
            }}
            onMapClickLatLng={handleMapClickLatLng}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-[#050609] p-6 text-center">
            <MapIcon className="h-10 w-10 text-[#32D9FF]" />
            <p className="mt-2 text-sm font-semibold text-white">Satellite map requires API key</p>
            <p className="mt-1 text-xs text-slate-400">
              Switch back to 3D Twin, Isometric, or Aerial mode to explore the full campus offline.
            </p>
          </div>
        )}

        {/* Projected crisp 3D labels: all 5 real NIU gates + saved building names (or + Name when unlocked) */}
        {isThreeView && projectedLabels.length > 0 && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
            {projectedLabels.map((lbl) => {
              if (lbl.isGate && typeof lbl.gateIndex === 'number') {
                const gateIdx = lbl.gateIndex;
                return (
                  <button
                    key={lbl.id}
                    type="button"
                    onClick={() => {
                      const gate = gates[gateIdx];
                      const gid = walkingGraph.gateNodeIds[gateIdx];
                      if (gid) setSelectedStartNodeId(gid);
                      if (gate) focusLatLng(gate.lat, gate.lon);
                      onToast(
                        `${gate?.label || `Gate No. ${gateIdx + 1}`} selected as Route Start.`,
                      );
                    }}
                    style={{transform: `translate(-50%, -50%) translate(${lbl.x}px, ${lbl.y}px)`}}
                    className="pointer-events-auto absolute top-0 left-0 inline-flex items-center gap-1 rounded-md border border-emerald-400/90 bg-[#050609]/92 px-2 py-0.5 text-[10px] font-bold text-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.4)] whitespace-nowrap hover:bg-emerald-500/20 cursor-pointer"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    {lbl.text}
                  </button>
                );
              }
              if (!layers.buildingLabels || !layers.buildings) return null;
              return (
                <button
                  key={lbl.id}
                  type="button"
                  onClick={() => {
                    if (lbl.osmId && !effectiveNamesLocked) {
                      setNamingFootprintOsmId(lbl.osmId);
                      return;
                    }
                    setSelectedBuildingId(lbl.id);
                    setActivePanel('building');
                  }}
                  style={{transform: `translate(-50%, -50%) translate(${lbl.x}px, ${lbl.y}px)`}}
                  className={`pointer-events-auto absolute top-0 left-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap shadow-[0_4px_14px_rgba(0,0,0,0.65)] transition cursor-pointer ${
                    lbl.isDest || lbl.isSelected
                      ? 'border-[#FF174F] bg-[#FF174F]/95 text-white'
                      : lbl.isUnnamed
                        ? 'border-white/30 bg-[#050609]/85 text-slate-300 hover:border-[#32D9FF] hover:text-[#32D9FF]'
                        : 'border-[#32D9FF]/75 bg-[#050609]/92 text-[#32D9FF] hover:bg-[#32D9FF]/15'
                  }`}
                >
                  {lbl.text}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Top HUD Bar: Title + 3-Experience Switcher (Explore / Preview / Live) + Camera View */}
      <div className="pointer-events-none absolute top-0 left-0 right-0 z-20 flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="pointer-events-auto ox-glass-panel flex items-center gap-2 rounded-xl px-3 py-1.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Dashboard"
            className="p-1 text-slate-300 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h2 className="font-display text-xs sm:text-sm font-semibold text-white leading-tight whitespace-nowrap">
              OBSIDIAN CAMPUS 3D
            </h2>
            <p className="text-[10px] text-[#32D9FF] leading-tight whitespace-nowrap">
              NIU · 75.4 acres · {paths.length} paths · {gates.length} gates
            </p>
          </div>
        </div>

        {/* All 5 Real NIU Gates Quick-Jump Strip */}
        {!selectedPathId && !isNavigating && !flyoverState.active && !routePreviewState.active && (
          <div className="pointer-events-auto ox-glass-panel hidden md:flex items-center gap-1 rounded-xl px-2 py-1">
            <span className="text-[9px] font-semibold uppercase tracking-wider text-emerald-300 mr-0.5">
              Gates
            </span>
            {gates.map((g, idx) => {
              const gid = walkingGraph.gateNodeIds[idx];
              const isStart = gid && gid === selectedStartNodeId;
              return (
                <button
                  key={`qg-${g.osmId}-${idx}`}
                  type="button"
                  onClick={() => {
                    if (gid) setSelectedStartNodeId(gid);
                    focusLatLng(g.lat, g.lon);
                    onToast(`${g.label || `Gate No. ${idx + 1}`} — set as Route Start.`);
                  }}
                  title={`${g.label || `Gate No. ${idx + 1}`} (${g.lat.toFixed(5)}, ${g.lon.toFixed(5)})`}
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap cursor-pointer transition ${
                    isStart
                      ? 'bg-emerald-400 text-[#050609]'
                      : 'border border-emerald-400/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/25'
                  }`}
                >
                  G{idx + 1}
                </button>
              );
            })}
          </div>
        )}

        {/* Dedicated 3-Experience Mode Switcher */}
        <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-white/15 bg-[rgba(9,11,16,0.94)] p-1 shadow-xl">
          {([
            ['explore', 'Campus Explore'],
            ['preview', 'Route Preview'],
            ['live', 'Live Nav'],
          ] as const).map(([mId, mLabel]) => (
            <button
              key={mId}
              type="button"
              onClick={() => handleSwitchExperienceMode(mId)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition cursor-pointer ${
                experienceMode === mId
                  ? mId === 'live'
                    ? 'bg-[#FF174F] text-white'
                    : 'bg-[#32D9FF] text-[#050609]'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              {mLabel}
            </button>
          ))}
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-xl border border-white/12 bg-[rgba(9,11,16,0.92)] p-1">
          {([
            ['3d', '3D Twin', Box],
            ['isometric', 'Iso', Layers],
            ['aerial', 'Aerial', Compass],
            ['satellite', 'Satellite', Satellite],
            ['2d', '2D', MapIcon],
            ['3d-tiles', '3D Tiles', Globe],
          ] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setViewMode(id);
                setLayers((prev) => ({...prev, satellite: id === 'satellite'}));
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                viewMode === id ? 'bg-[#32D9FF] text-[#050609]' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{label}</span>
              <span className="sm:hidden">{label.split(' ')[0]}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            aria-label="Toggle fullscreen"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Cinematic Flyover / Street Walkthrough Bar */}
      {flyoverState.active && (
        <div className="pointer-events-auto absolute top-[66px] left-1/2 z-25 flex items-center gap-2 -translate-x-1/2 rounded-xl border border-[#32D9FF]/50 bg-[rgba(5,6,9,0.94)] px-3 py-1.5 text-xs text-white shadow-xl">
          <span className="text-[11px] font-medium text-[#32D9FF] whitespace-nowrap">
            Flyover: {flyoverState.label}
          </span>
          <button
            type="button"
            onClick={() => threeEngineRef.current?.toggleFlyoverPause()}
            className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20 cursor-pointer"
            aria-label={flyoverState.paused ? 'Resume flyover' : 'Pause flyover'}
          >
            {flyoverState.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              threeEngineRef.current?.stopFlyover();
              setExplorationMode('free');
            }}
            className="rounded-lg bg-[#FF174F]/30 p-1.5 text-rose-200 hover:bg-[#FF174F]/50 cursor-pointer"
            aria-label="Stop flyover"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 3D Route Preview Playback Controller Bar (follows exact real polyline!) */}
      {routePreviewState.active && activeRoute && isThreeView && (
        <div className="pointer-events-auto absolute top-[66px] left-1/2 z-30 w-[min(560px,94vw)] -translate-x-1/2 rounded-2xl border border-[#FF174F]/50 bg-[rgba(9,11,16,0.96)] p-2.5 text-white shadow-2xl space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="truncate font-semibold text-white">
              3D Route Preview · {activeRoute.steps[routePreviewState.stepIndex]?.instruction || activeRoute.toLabel}
            </span>
            <span className="shrink-0 font-mono text-[#32D9FF] tabular-nums">
              {routePreviewState.distanceTraveledMeters}/{activeRoute.totalDistanceMeters} m
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1000}
            aria-label="Route preview progress"
            value={Math.round(routePreviewState.progress * 1000)}
            onChange={(e) => threeEngineRef.current?.seekRoutePreview(Number(e.target.value) / 1000)}
            className="h-1.5 w-full accent-[#FF174F] cursor-pointer"
          />
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => threeEngineRef.current?.jumpRoutePreviewSection(-1)}
                className="rounded-lg bg-white/10 px-2 py-1 text-[10px] hover:bg-white/20 cursor-pointer"
              >
                Prev Turn
              </button>
              <button
                type="button"
                onClick={() =>
                  routePreviewState.playing
                    ? threeEngineRef.current?.pauseRoutePreview()
                    : threeEngineRef.current?.resumeRoutePreview()
                }
                className="inline-flex items-center gap-1 rounded-lg bg-[#FF174F] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
              >
                {routePreviewState.playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                {routePreviewState.playing ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                onClick={() => threeEngineRef.current?.jumpRoutePreviewSection(1)}
                className="rounded-lg bg-white/10 px-2 py-1 text-[10px] hover:bg-white/20 cursor-pointer"
              >
                Next Turn
              </button>
              <button
                type="button"
                onClick={() => threeEngineRef.current?.restartRoutePreview()}
                className="rounded-lg bg-white/10 p-1 hover:bg-white/20 cursor-pointer"
                aria-label="Restart route preview"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            </div>
            <div className="flex items-center gap-1">
              {([0.5, 1, 2, 4] as const).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => threeEngineRef.current?.setRoutePreviewSpeed(sp)}
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono cursor-pointer ${
                    routePreviewState.speed === sp ? 'bg-[#32D9FF] text-[#050609] font-semibold' : 'bg-white/5 text-slate-300'
                  }`}
                >
                  {sp}x
                </button>
              ))}
              {(['street', 'chase', 'overview'] as const).map((h: PreviewCameraHeight) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => threeEngineRef.current?.setRoutePreviewCameraHeight(h)}
                  className={`rounded-md px-1.5 py-0.5 text-[10px] capitalize cursor-pointer ${
                    routePreviewState.cameraHeight === h ? 'bg-white text-[#050609] font-semibold' : 'bg-white/5 text-slate-300'
                  }`}
                >
                  {h}
                </button>
              ))}
              <button
                type="button"
                onClick={() => threeEngineRef.current?.stopRoutePreview()}
                className="rounded-lg bg-white/10 p-1 text-slate-300 hover:bg-white/20 cursor-pointer"
                aria-label="Close route preview"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Selected Road / Pathway Quick Action Card (Virtual Street View launcher) */}
      {selectedPathId && !routePreviewState.active && !isNavigating && (() => {
        const seg = paths.find((p) => p.id === selectedPathId);
        if (!seg) return null;
        return (
          <div className="pointer-events-auto absolute top-[66px] left-3 z-25 flex items-center gap-3 rounded-xl border border-[#32D9FF]/45 bg-[rgba(9,11,16,0.95)] px-3 py-2 text-xs text-white shadow-xl">
            <div className="min-w-0">
              <p className="font-semibold text-white truncate max-w-[200px]">{seg.label}</p>
              <p className="text-[10px] text-slate-400">
                {seg.pathType.replace(/_/g, ' ')} · {computePolylineLengthMeters(seg.coords)} m · Virtual 3D
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setExplorationMode('street');
                if (!isThreeView) setViewMode('3d');
                window.setTimeout(() => threeEngineRef.current?.enterStreetViewForPath(seg.id), 40);
              }}
              className="rounded-lg bg-[#32D9FF] px-2.5 py-1 text-[11px] font-semibold text-[#050609] whitespace-nowrap cursor-pointer"
            >
              Street View
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedPathId(null);
                threeEngineRef.current?.syncPaths(paths, null);
              }}
              className="p-1 text-slate-400 hover:text-white cursor-pointer"
              aria-label="Clear selected road"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })()}

      {explorationMode === 'street' && isThreeView && !flyoverState.active && !routePreviewState.active && (
        <div className="pointer-events-auto absolute top-[66px] left-1/2 z-25 flex items-center gap-2 -translate-x-1/2 rounded-xl border border-emerald-400/45 bg-[rgba(9,11,16,0.95)] px-3 py-1.5 text-xs text-white shadow-xl">
          <span className="text-[11px] text-emerald-300">
            Virtual Street View ({streetStep.idx}/{Math.max(1, streetStep.total)}) · Drag to look around
          </span>
          <button
            type="button"
            onClick={() => threeEngineRef.current?.stepStreet(-1)}
            className="rounded-lg bg-white/10 px-2 py-1 text-[11px] hover:bg-white/20 cursor-pointer"
          >
            Back
          </button>
          <button
            type="button"
            onClick={() => threeEngineRef.current?.stepStreet(1)}
            className="rounded-lg bg-[#32D9FF] px-2 py-1 text-[11px] font-semibold text-[#050609] cursor-pointer"
          >
            Step
          </button>
          <button
            type="button"
            onClick={() => handleSetExplorationMode('free')}
            className="rounded-lg bg-white/10 p-1 hover:bg-white/20 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Live Turn-by-Turn Walking Navigation Banner */}
      {isNavigating && activeRoute && currentStep && (
        <div className="pointer-events-auto absolute top-[68px] left-1/2 z-30 w-[min(560px,94vw)] -translate-x-1/2 rounded-2xl border border-[#32D9FF]/50 bg-[rgba(5,6,9,0.96)] p-3 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#32D9FF]/15">
              <StepTurnGlyph turn={currentStep.turn} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white truncate">{currentStep.instruction}</p>
              <p className="text-[11px] text-slate-400">
                To {destBuilding?.shortName} ·{' '}
                <span className="font-mono text-[#32D9FF]">{activeRoute.totalDistanceMeters} m</span> · ~
                {activeRoute.estimatedMinutes} min
                {gpsUser ? ` · GPS ±${Math.round(gpsUser.accuracy)}m` : ' · Manual mode'}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onSpeak?.(currentStep.instruction)}
                aria-label="Repeat instruction"
                className="rounded-lg bg-white/10 p-2 text-white hover:bg-white/20 cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={activeStepIdx >= activeRoute.steps.length - 1}
                onClick={() => {
                  const next = Math.min(activeRoute.steps.length - 1, activeStepIdx + 1);
                  setActiveStepIdx(next);
                  const step = activeRoute.steps[next];
                  if (step?.lat && step?.lng) focusLatLng(step.lat, step.lng);
                  onSpeak?.(step.instruction);
                }}
                className="inline-flex items-center gap-0.5 rounded-lg bg-[#32D9FF] px-2 py-1.5 text-[11px] font-semibold text-[#050609] disabled:opacity-40 cursor-pointer"
              >
                Next
                <ArrowRight className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setIsNavigating(false)}
                aria-label="End navigation"
                className="rounded-lg bg-[#FF174F]/25 p-2 text-rose-200 hover:bg-[#FF174F]/40 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Right-Edge Compact Camera Controls */}
      <div className="pointer-events-auto absolute right-3 top-1/2 z-20 -translate-y-1/2 flex flex-col gap-1 rounded-xl border border-white/12 bg-[rgba(9,11,16,0.92)] p-1">
        <button
          type="button"
          onClick={overviewCamera}
          title="Reset View"
          className="rounded-lg p-2 text-slate-200 hover:bg-white/10 hover:text-[#32D9FF] cursor-pointer"
        >
          <Compass className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleUseGpsStart}
          title="Locate Me (GPS)"
          className="rounded-lg p-2 text-slate-200 hover:bg-white/10 hover:text-sky-300 cursor-pointer"
        >
          <LocateFixed className="h-4 w-4" />
        </button>
        <div className="my-0.5 h-px bg-white/10" />
        <button
          type="button"
          onClick={() => {
            if (threeEngineRef.current) threeEngineRef.current.rotateBy(-25);
            else if (cesiumEngineRef.current) cesiumEngineRef.current.rotateBy(-25);
            else sendSatCommand({kind: 'rotate_left'});
          }}
          title="Rotate Left"
          className="rounded-lg p-2 text-slate-200 hover:bg-white/10 cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            if (threeEngineRef.current) threeEngineRef.current.rotateBy(25);
            else if (cesiumEngineRef.current) cesiumEngineRef.current.rotateBy(25);
            else sendSatCommand({kind: 'rotate_right'});
          }}
          title="Rotate Right"
          className="rounded-lg p-2 text-slate-200 hover:bg-white/10 cursor-pointer"
        >
          <RotateCw className="h-4 w-4" />
        </button>
        <div className="my-0.5 h-px bg-white/10" />
        <button
          type="button"
          onClick={() => {
            if (threeEngineRef.current) threeEngineRef.current.zoomFactor('in');
            else if (cesiumEngineRef.current) cesiumEngineRef.current.zoomFactor('in');
            else sendSatCommand({kind: 'zoom_in'});
          }}
          title="Zoom In"
          className="rounded-lg p-2 text-slate-200 hover:bg-white/10 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            if (threeEngineRef.current) threeEngineRef.current.zoomFactor('out');
            else if (cesiumEngineRef.current) cesiumEngineRef.current.zoomFactor('out');
            else sendSatCommand({kind: 'zoom_out'});
          }}
          title="Zoom Out"
          className="rounded-lg p-2 text-slate-200 hover:bg-white/10 cursor-pointer"
        >
          <Minus className="h-4 w-4" />
        </button>
      </div>

      {/* Bottom-Centered Slide-Up Drawer (Zero Mid-Screen Occlusion) */}
      {activePanel && (
        <div className="pointer-events-auto absolute left-1/2 bottom-[92px] z-30 w-[min(460px,calc(100vw-24px))] -translate-x-1/2">
          {activePanel === 'find' && (
            <FindDestinationPanel
              experienceMode={experienceMode}
              buildings={effectiveBuildings}
              startOptions={startOptions}
              selectedStartNodeId={selectedStartNodeId}
              selectedDestId={selectedDestId}
              routeOptions={routeOptions}
              selectedRouteOptionId={activeRouteOption?.id || 'opt-shortest'}
              activeRoute={activeRoute}
              accessibleOnly={accessibleOnly}
              favorites={favorites}
              recents={recents}
              gpsStatus={gpsStatus}
              onSelectStartNode={setSelectedStartNodeId}
              onUseGpsStart={handleUseGpsStart}
              onSelectDestBuilding={(bId) => {
                setSelectedRouteOptionId('opt-shortest');
                handleSelectDestBuilding(bId);
              }}
              onSelectRouteOption={setSelectedRouteOptionId}
              onToggleAccessibleOnly={() => setAccessibleOnly((v) => !v)}
              onToggleFavorite={(bId) => {
                setFavorites((prev) => {
                  const next = prev.includes(bId) ? prev.filter((x) => x !== bId) : [...prev, bId];
                  void saveCampusFavorites(next);
                  return next;
                });
              }}
              onStart3DPreview={handleStart3DRoutePreview}
              onStartNavigation={handleStartNavigation}
              onClose={() => setActivePanel(null)}
            />
          )}
          {activePanel === 'layers' && (
            <CampusLayersPanel
              layers={layers}
              quality={quality}
              onToggleLayer={handleToggleLayer}
              onShowAllRoutes={() =>
                setLayers((prev) => ({...prev, allRoutes: true, pedestrianRoutes: true, internalRoads: true}))
              }
              onHideAllRoutes={() => setLayers((prev) => ({...prev, allRoutes: false}))}
              onSetQuality={setQuality}
              onResetView={overviewCamera}
              onExportGeoJson={handleExportGeoJson}
              onClose={() => setActivePanel(null)}
            />
          )}
          {activePanel === 'building' && inspectedBuilding && (
            <BuildingDetailCard
              building={inspectedBuilding}
              onRouteHere={(id) => {
                handleSelectDestBuilding(id);
                setActivePanel('find');
              }}
              onFocusHere={(b) => {
                if (b.latitude !== null && b.longitude !== null) focusLatLng(b.latitude, b.longitude);
              }}
              onExplore3D={(id) => setShowcaseBuildingId(id)}
              onUploadGlb={(id, file) => void handleUploadGlb(id, file)}
              onOpenEditor={() => setActivePanel('editor')}
              onClose={() => setActivePanel(null)}
            />
          )}
          {activePanel === 'editor' && (
            <PathEditorPanel
              buildings={effectiveBuildings}
              paths={paths}
              landscapeFeatures={landscapeFeatures}
              restrictedZones={restrictedZones}
              gpsTracks={gpsTracks}
              validationReport={validationReport}
              editorTool={editorTool}
              draftPoints={draftPoints}
              isRecordingGps={isRecordingGps}
              gpsTrackDraft={gpsTrackDraft}
              onSetEditorTool={handleSetEditorTool}
              onUndoDraftPoint={() => setDraftPoints((p) => p.slice(0, -1))}
              onClearDraft={() => setDraftPoints([])}
              onSaveDraftPath={handleSaveDraftPath}
              onSaveDraftRestrictedZone={handleSaveDraftRestrictedZone}
              onSaveDraftLandscape={handleSaveDraftLandscape}
              onDeleteLandscapeFeature={(id) => {
                setLandscapeFeatures((prev) => {
                  const next = prev.filter((f) => f.id !== id);
                  void saveLandscapeFeatures(next);
                  return next;
                });
              }}
              onImportLandscapeGeoJson={(raw) => {
                try {
                  const imported = parseLandscapeFeaturesGeoJson(raw);
                  if (imported.length === 0) {
                    onToast('No Polygon/Point landscape features found in GeoJSON.');
                    return;
                  }
                  setLandscapeFeatures((prev) => {
                    const next = [...prev, ...imported];
                    void saveLandscapeFeatures(next);
                    return next;
                  });
                  onToast(`Imported ${imported.length} landscape/GIS feature(s).`);
                } catch {
                  onToast('Invalid GeoJSON format.');
                }
              }}
              onValidateNetwork={() => {
                const rep = validateWalkingNetwork({
                  paths,
                  graph: walkingGraph,
                  buildings: effectiveBuildings,
                });
                setValidationReport(rep);
                onToast(
                  rep.isValid
                    ? 'Route network connected & valid!'
                    : `${rep.warnings.length} warning(s) found.`,
                );
              }}
              onDeletePath={(id) => {
                setPaths((prev) => {
                  const next = prev.filter((p) => p.id !== id);
                  void saveWalkingPaths(next);
                  return next;
                });
              }}
              onTogglePathVerified={(id) => {
                setPaths((prev) => {
                  const next = prev.map((p) =>
                    p.id === id
                      ? {
                          ...p,
                          verificationStatus:
                            p.verificationStatus === 'verified_path'
                              ? ('unverified_suggested' as const)
                              : ('verified_path' as const),
                        }
                      : p,
                  );
                  void saveWalkingPaths(next);
                  return next;
                });
              }}
              onDeleteRestrictedZone={(id) => {
                setRestrictedZones((prev) => {
                  const next = prev.filter((z) => z.id !== id);
                  void saveRestrictedZones(next);
                  return next;
                });
              }}
              onImportPathsGeoJson={(raw) => {
                try {
                  const imported = parseWalkingPathsGeoJson(raw);
                  if (imported.length === 0) {
                    onToast('No LineString paths found in GeoJSON.');
                    return;
                  }
                  setPaths((prev) => {
                    const next = [...prev, ...imported];
                    void saveWalkingPaths(next);
                    return next;
                  });
                  onToast(`Imported ${imported.length} real walking path(s).`);
                } catch {
                  onToast('Invalid GeoJSON format.');
                }
              }}
              onAssignBuildingToFootprint={handleAssignBuildingToFootprint}
              onSelectTargetBuildingForPlacement={setTargetBuildingId}
              targetBuildingId={targetBuildingId}
              onStartGpsRecording={handleStartGpsRecording}
              onStopGpsRecording={handleStopGpsRecording}
              onApproveGpsTrack={handleApproveGpsTrack}
              onRejectGpsTrack={(id) => {
                setGpsTracks((prev) => {
                  const next = prev.map((t) => (t.id === id ? {...t, status: 'rejected' as const} : t));
                  void saveGpsTracks(next);
                  return next;
                });
              }}
              onResetPathsBaseline={() => {
                setPaths(DEFAULT_PATHS);
                void saveWalkingPaths(DEFAULT_PATHS);
                onToast('Reset walking paths to verified campus baseline.');
              }}
              onClose={() => setActivePanel(null)}
            />
          )}
          {activePanel === 'verify' && (
            <VerificationDashboardPanel
              buildings={effectiveBuildings}
              paths={paths}
              gates={gates}
              landscapeFeatures={landscapeFeatures}
              onFocusLatLng={(lat, lng) => {
                focusLatLng(lat, lng);
                setActivePanel(null);
              }}
              onAssignInEditor={(buildingId) => {
                if (buildingId && !buildingId.startsWith('vfp-')) {
                  setTargetBuildingId(buildingId);
                }
                setActivePanel('editor');
              }}
              onClose={() => setActivePanel(null)}
            />
          )}
          {activePanel === 'refs' && (
            <NiuReferencesPanel onClose={() => setActivePanel(null)} />
          )}
          {activePanel === 'qr' && (
            <CampusQRPanel
              buildings={placedBuildings}
              markers={qrMarkers}
              activeMarker={activeQrMarker}
              isAdmin={true}
              onSetActiveMarker={(m) => {
                setCurrentQrId(m.id);
                void saveCurrentQrMarkerId(m.id);
                if (walkingGraph.nodes[m.nodeId]) setSelectedStartNodeId(m.nodeId);
                onToast(`QR start set: ${m.label}`);
              }}
              onRegisterMarker={(m) => {
                setQrMarkers((prev) => {
                  const next = [...prev, m];
                  void saveQrMarkers(next);
                  return next;
                });
              }}
              onNavigateFromHere={() => setActivePanel('find')}
              onToast={onToast}
              onClose={() => setActivePanel(null)}
            />
          )}
          {activePanel === 'offline' && (
            <CampusOfflinePanel
              buildings={effectiveBuildings}
              manifest={manifest}
              storageQuota={storageQuota}
              downloading={downloading}
              progressPct={progressPct}
              progressLabel={progressLabel}
              onDownloadAll={() => void handleDownloadOfflineNetwork()}
              onDownloadBuilding={(b) => {
                void downloadBuildingOffline(b).then((m) => {
                  setManifest(m);
                  onToast(`${b.shortName} saved offline.`);
                });
              }}
              onRemoveBuilding={(id) => {
                void removeBuildingOffline(id).then((m) => setManifest(m));
              }}
              onClose={() => setActivePanel(null)}
            />
          )}
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 flex w-[min(860px,96vw)] -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="pointer-events-auto mb-1 inline-flex items-center gap-1 rounded-t-lg border border-b-0 border-white/15 bg-[rgba(9,11,16,0.92)] px-3 py-0.5 text-[10px] font-medium text-slate-300 hover:text-white cursor-pointer"
        >
          {dockCollapsed ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          {dockCollapsed ? 'Show Controls' : 'Hide Controls'}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto ox-glass-panel flex flex-wrap items-center justify-center gap-1 rounded-2xl p-1.5">
            <button
              type="button"
              onClick={() => {
                setExperienceMode('preview');
                setActivePanel(activePanel === 'find' ? null : 'find');
              }}
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                activePanel === 'find' ? 'bg-[#FF174F] text-white' : 'bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              <Navigation className="h-3.5 w-3.5" />
              Preview Route
            </button>
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'layers' ? null : 'layers')}
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                activePanel === 'layers' ? 'bg-[#32D9FF] text-[#050609]' : 'bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Layers
            </button>
            <button
              type="button"
              onClick={() =>
                setLayers((prev) => ({
                  ...prev,
                  allRoutes: !prev.allRoutes,
                  pedestrianRoutes: true,
                  internalRoads: true,
                }))
              }
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                layers.allRoutes ? 'bg-cyan-500/20 text-[#32D9FF] border border-[#32D9FF]/35' : 'bg-white/5 text-slate-400'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              {layers.allRoutes ? 'All Routes On' : 'Show All Routes'}
            </button>
            <button
              type="button"
              onClick={() => {
                handleSetExplorationMode('flyover');
                onToast('Touring verified campus boundary, gates & walking network.');
              }}
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                flyoverState.active ? 'bg-[#32D9FF] text-[#050609]' : 'bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              <Play className="h-3.5 w-3.5" />
              Flyover
            </button>
            <button
              type="button"
              onClick={() => handleSetExplorationMode('street')}
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                explorationMode === 'street' ? 'bg-emerald-500 text-[#050609]' : 'bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              <Footprints className="h-3.5 w-3.5" />
              Street
            </button>
            <button
              type="button"
              onClick={() => handleSetExplorationMode('landscape')}
              className={`inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                explorationMode === 'landscape' ? 'bg-lime-500 text-[#050609]' : 'bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              <Trees className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Landscape</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const firstNamed = VIRTUAL_FOOTPRINT_BUILDINGS.find(
                  (fp) => fp.osmId && footprintNames[fp.osmId]?.name?.trim(),
                );
                const nextUnnamed = VIRTUAL_FOOTPRINT_BUILDINGS.find(
                  (fp) => fp.osmId && !footprintNames[fp.osmId]?.name?.trim(),
                );
                const targetFp = effectiveNamesLocked
                  ? firstNamed || VIRTUAL_FOOTPRINT_BUILDINGS[0]
                  : nextUnnamed || VIRTUAL_FOOTPRINT_BUILDINGS[0];
                if (targetFp?.osmId) setNamingFootprintOsmId(targetFp.osmId);
              }}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                isCampusAdmin && hasUnpublishedLocal
                  ? 'border-amber-400/55 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                  : effectiveNamesLocked
                    ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                    : 'border-[#32D9FF]/40 bg-[#32D9FF]/12 text-[#32D9FF] hover:bg-[#32D9FF]/22'
              }`}
            >
              {effectiveNamesLocked && !(isCampusAdmin && hasUnpublishedLocal) ? (
                <Lock className="h-3.5 w-3.5" />
              ) : (
                <MapPin className="h-3.5 w-3.5" />
              )}
              <span>
                {isCampusAdmin && hasUnpublishedLocal
                  ? `Publish Names (${Object.values(footprintNames).filter((v) => v?.name?.trim()).length})`
                  : effectiveNamesLocked
                    ? 'Names Locked'
                    : `Name Blocks (${Object.values(footprintNames).filter((v) => v?.name?.trim()).length}/${VIRTUAL_FOOTPRINT_BUILDINGS.length})`}
              </span>
            </button>
            <button
              type="button"
              onClick={() =>
                setShowcaseBuildingId(
                  (selectedBuildingId && !selectedBuildingId.startsWith('vfp-')
                    ? selectedBuildingId
                    : 'landmark-newton-block'),
                )
              }
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                showcaseBuildingId ? 'bg-[#32D9FF] text-[#050609]' : 'bg-white/8 text-[#32D9FF] border border-[#32D9FF]/30 hover:bg-[#32D9FF]/18'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>3D Blocks</span>
            </button>
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'refs' ? null : 'refs')}
              className={`inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                activePanel === 'refs' ? 'bg-[#32D9FF] text-[#050609]' : 'bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Refs</span>
            </button>
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'editor' ? null : 'editor')}
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                activePanel === 'editor' ? 'bg-[#32D9FF] text-[#050609]' : 'bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              <Footprints className="h-3.5 w-3.5" />
              Editor
            </button>
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'verify' ? null : 'verify')}
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                activePanel === 'verify' ? 'bg-[#32D9FF] text-[#050609]' : 'bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Verify
            </button>
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'qr' ? null : 'qr')}
              className={`inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium cursor-pointer ${
                activePanel === 'qr' ? 'bg-[#32D9FF] text-[#050609]' : 'bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              <QrCode className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'offline' ? null : 'offline')}
              className={`inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium cursor-pointer ${
                activePanel === 'offline' ? 'bg-[#32D9FF] text-[#050609]' : 'bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              <HardDrive className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Level 2: Dedicated Individual 3D Building Exploration Modal */}
      {showcaseBuildingId && (
        <BuildingShowcaseModal
          buildings={effectiveBuildings}
          activeBuildingId={showcaseBuildingId}
          onSelectBuilding={(id) => setShowcaseBuildingId(id)}
          onRouteHere={(id) => {
            handleSelectDestBuilding(id);
            setActivePanel('find');
          }}
          onPinOnSatellite={(id) => {
            setTargetBuildingId(id);
            setViewMode(MAPS_API_KEY ? 'satellite' : '2d');
            setActivePanel('editor');
          }}
          onClose={() => setShowcaseBuildingId(null)}
        />
      )}

      {/* Permanent Building Footprint Naming Modal (3D Twin & Satellite) */}
      {namingFootprintOsmId !== null && (() => {
        const fp = VIRTUAL_FOOTPRINT_BUILDINGS.find((v) => v.osmId === namingFootprintOsmId);
        if (!fp) return null;
        const namedCount = Object.values(footprintNames).filter((v) => v?.name?.trim()).length;
        return (
          <BuildingNameModal
            footprint={fp}
            savedMeta={footprintNames[namingFootprintOsmId]}
            allSavedNames={footprintNames}
            namedCount={namedCount}
            totalFootprints={VIRTUAL_FOOTPRINT_BUILDINGS.length}
            isLocked={namesLocked}
            isAdmin={isCampusAdmin}
            cloudSynced={cloudSynced}
            cloudBusy={cloudBusy}
            hasUnpublishedLocal={hasUnpublishedLocal}
            onSave={async (osmId, meta) => {
              if (!isCampusAdmin || namesLocked) return;
              setCloudBusy(true);
              try {
                await saveCloudBuildingName(osmId, meta);
                setFootprintNames((prev) => {
                  const next = {...prev, [osmId]: meta};
                  void saveFootprintNames(next);
                  return next;
                });
                setHasUnpublishedLocal(false);
                onToast(`Saved "${meta.name}" globally for all devices!`);
                setNamingFootprintOsmId(null);
              } catch (err) {
                onToast(
                  err instanceof Error
                    ? 'Could not sync to cloud right now. Check connection and try again.'
                    : 'Failed to save building name globally.',
                );
              } finally {
                setCloudBusy(false);
              }
            }}
            onClear={async (osmId) => {
              if (!isCampusAdmin || namesLocked) return;
              setCloudBusy(true);
              try {
                await deleteCloudBuildingName(osmId);
                setFootprintNames((prev) => {
                  const next = {...prev};
                  delete next[osmId];
                  void saveFootprintNames(next);
                  return next;
                });
                onToast('Cleared building name globally.');
                setNamingFootprintOsmId(null);
              } catch {
                onToast('Could not clear building name in cloud right now.');
              } finally {
                setCloudBusy(false);
              }
            }}
            onPublishAll={async () => {
              if (!isCampusAdmin) return;
              setCloudBusy(true);
              try {
                const count = await publishAllAndLockCloudNames(footprintNames, true);
                setNamesLocked(true);
                void saveFootprintNamesLocked(true);
                setHasUnpublishedLocal(false);
                setCloudSynced(true);
                onToast(
                  `Published & locked ${count} building names globally for every downloaded app!`,
                );
                setNamingFootprintOsmId(null);
              } catch {
                onToast('Could not publish to cloud. Check internet connection and try again.');
              } finally {
                setCloudBusy(false);
              }
            }}
            onLockAll={async () => {
              if (!isCampusAdmin) return;
              setCloudBusy(true);
              try {
                const count = await publishAllAndLockCloudNames(footprintNames, true);
                setNamesLocked(true);
                void saveFootprintNamesLocked(true);
                setHasUnpublishedLocal(false);
                setCloudSynced(true);
                onToast(
                  `Finalized & locked ${count} building names globally — read-only for everyone!`,
                );
                setNamingFootprintOsmId(null);
              } catch {
                onToast('Could not lock building names in cloud right now.');
              } finally {
                setCloudBusy(false);
              }
            }}
            onUnlockAll={async () => {
              if (!isCampusAdmin) return;
              setCloudBusy(true);
              try {
                await setCloudNamesLock(false);
                setNamesLocked(false);
                void saveFootprintNamesLocked(false);
                onToast('Unlocked for owner editing.');
              } catch {
                onToast('Could not unlock in cloud right now.');
              } finally {
                setCloudBusy(false);
              }
            }}
            onCopyAllJson={() => {
              const payload: Record<string, {name: string; floorCount?: number | null}> = {};
              for (const [k, v] of Object.entries(footprintNames)) {
                if (v?.name?.trim()) {
                  payload[k] = {name: v.name.trim(), floorCount: v.floorCount ?? null};
                }
              }
              const json = JSON.stringify(payload, null, 2);
              navigator.clipboard?.writeText(json).catch(() => undefined);
              onToast('Copied building names JSON — paste it back to hardcode for everyone!');
            }}
            onRouteHere={(osmId) => {
              const target = effectiveBuildings.find((b) => b.osmId === osmId);
              if (target) {
                handleSelectDestBuilding(target.id);
                setActivePanel('find');
              }
              setNamingFootprintOsmId(null);
            }}
            onClose={() => setNamingFootprintOsmId(null)}
          />
        );
      })()}
    </div>
  );
};

export const Campus3DView: React.FC<Campus3DViewProps> = (props) => {
  if (!MAPS_API_KEY) {
    return <CampusInner {...props} />;
  }
  return (
    <APIProvider apiKey={MAPS_API_KEY} libraries={['places', 'marker']} language="en" region="IN">
      <CampusInner {...props} />
    </APIProvider>
  );
};
