import React, {useEffect, useRef} from 'react';
import {AdvancedMarker, Map as GoogleMap, Pin, useMap} from '@vis.gl/react-google-maps';
import {
  CAMPUS_BOUNDARY_RING,
  CAMPUS_SURROUNDING_ROADS,
  CAMPUS_TARGET,
  VIRTUAL_FOOTPRINT_BUILDINGS,
} from '../../campus/campusData';
import type {
  CampusBuilding,
  CampusGateNode,
  CampusLandscapeFeature,
  CampusLayerState,
  CampusRestrictedZone,
  CampusRoute,
  GpsTrackPoint,
  WalkingPathSegment,
} from '../../campus/campusTypes';

export type EditorToolMode =
  | 'none'
  | 'draw_path'
  | 'place_entrance'
  | 'place_gate'
  | 'draw_restricted'
  | 'place_building'
  | 'draw_landscape'
  | 'place_tree';

export interface SatelliteMapCommand {
  id: number;
  kind: 'overview' | 'focus' | 'rotate_left' | 'rotate_right' | 'zoom_in' | 'zoom_out';
  lat?: number;
  lng?: number;
  zoom?: number;
}

interface SatellitePathMapProps {
  mapType: 'satellite' | '2d';
  paths: WalkingPathSegment[];
  gates: CampusGateNode[];
  buildings: CampusBuilding[];
  landscapeFeatures?: CampusLandscapeFeature[];
  layers?: CampusLayerState;
  restrictedZones: CampusRestrictedZone[];
  activeRoute: CampusRoute | null;
  alternativeRoutes?: CampusRoute[];
  selectedBuildingId: string | null;
  destinationBuildingId: string | null;
  gpsUser: {lat: number; lng: number; accuracy: number} | null;
  gpsTrackDraft: GpsTrackPoint[];
  editorTool: EditorToolMode;
  draftPoints: [number, number][];
  cameraCommand: SatelliteMapCommand | null;
  footprintNames?: Record<number, {name: string; floorCount?: number | null}>;
  namesLocked?: boolean;
  onSelectBuilding: (buildingId: string) => void;
  onSelectFootprint?: (osmId: number) => void;
  onSelectGate: (gateIndex: number) => void;
  onMapClickLatLng: (lat: number, lng: number) => void;
}

interface OverlayRefs {
  boundary: {setMap: (m: unknown) => void} | null;
  surroundingRoads: Array<{setMap: (m: unknown) => void}>;
  landscape: Array<{setMap: (m: unknown) => void}>;
  paths: Array<{setMap: (m: unknown) => void}>;
  zones: Array<{setMap: (m: unknown) => void}>;
  footprints: Array<{setMap: (m: unknown) => void}>;
  route: Array<{setMap: (m: unknown) => void}>;
  draft: {setMap: (m: unknown) => void} | null;
  gpsTrack: {setMap: (m: unknown) => void} | null;
  gpsCircle: {setMap: (m: unknown) => void} | null;
}

// Structural type for window.google.maps without requiring global @types/google.maps
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const getGMaps = (): any => (window as unknown as {google?: {maps?: any}}).google?.maps;

const MapOverlaysController: React.FC<{
  mapType: 'satellite' | '2d';
  paths: WalkingPathSegment[];
  landscapeFeatures: CampusLandscapeFeature[];
  layers?: CampusLayerState;
  restrictedZones: CampusRestrictedZone[];
  activeRoute: CampusRoute | null;
  alternativeRoutes?: CampusRoute[];
  gpsUser: {lat: number; lng: number; accuracy: number} | null;
  gpsTrackDraft: GpsTrackPoint[];
  editorTool: EditorToolMode;
  draftPoints: [number, number][];
  cameraCommand: SatelliteMapCommand | null;
  footprintNames?: Record<number, {name: string; floorCount?: number | null}>;
  onSelectFootprint?: (osmId: number) => void;
  onMapClickLatLng: (lat: number, lng: number) => void;
}> = ({
  mapType,
  paths,
  landscapeFeatures,
  layers,
  restrictedZones,
  activeRoute,
  alternativeRoutes = [],
  gpsUser,
  gpsTrackDraft,
  editorTool,
  draftPoints,
  cameraCommand,
  footprintNames,
  onSelectFootprint,
  onMapClickLatLng,
}) => {
  const map = useMap();
  const refs = useRef<OverlayRefs>({
    boundary: null,
    surroundingRoads: [],
    landscape: [],
    paths: [],
    zones: [],
    footprints: [],
    route: [],
    draft: null,
    gpsTrack: null,
    gpsCircle: null,
  });
  const clickCbRef = useRef(onMapClickLatLng);
  clickCbRef.current = onMapClickLatLng;
  const toolRef = useRef(editorTool);
  toolRef.current = editorTool;
  const lastCmdIdRef = useRef(0);

  // Switch between real Satellite and 2D Roadmap
  useEffect(() => {
    if (!map) return;
    map.setMapTypeId(mapType === 'satellite' ? 'satellite' : 'roadmap');
    map.setTilt(0);
  }, [map, mapType]);

  // Attach single click listener for Admin Path Editor
  useEffect(() => {
    if (!map) return;
    const listener = map.addListener(
      'click',
      (evt: {latLng?: {lat: () => number; lng: () => number}}) => {
        if (toolRef.current === 'none' || !evt.latLng) return;
        clickCbRef.current(evt.latLng.lat(), evt.latLng.lng());
      },
    );
    return () => listener.remove();
  }, [map]);

  // Keep latest footprint click callback in a ref
  const footprintClickRef = useRef(onSelectFootprint);
  footprintClickRef.current = onSelectFootprint;

  // Draw real campus boundary & clickable building footprints
  useEffect(() => {
    if (!map) return;
    const gMaps = getGMaps();
    if (!gMaps?.Polygon) return;

    refs.current.boundary?.setMap(null);
    const boundaryPoly = new gMaps.Polygon({
      paths: CAMPUS_BOUNDARY_RING.map(([lat, lng]) => ({lat, lng})),
      strokeColor: '#32D9FF',
      strokeOpacity: 0.65,
      strokeWeight: 1.8,
      fillColor: '#32D9FF',
      fillOpacity: 0.04,
      clickable: false,
    });
    boundaryPoly.setMap(map);
    refs.current.boundary = boundaryPoly;

    refs.current.footprints.forEach((p) => p.setMap(null));
    refs.current.footprints = VIRTUAL_FOOTPRINT_BUILDINGS.map((b) => {
      const hasName = Boolean(b.osmId && footprintNames?.[b.osmId]?.name?.trim());
      const poly = new gMaps.Polygon({
        paths: (b.footprintPolygon || []).map(([lat, lng]) => ({lat, lng})),
        strokeColor: hasName ? '#32D9FF' : '#E2E8F0',
        strokeOpacity: hasName ? 0.96 : 0.8,
        strokeWeight: hasName ? 2.4 : 1.6,
        fillColor: hasName ? '#32D9FF' : '#94A3B8',
        fillOpacity: hasName ? 0.2 : 0.1,
        clickable: true,
      });
      if (b.osmId) {
        const idNum = b.osmId;
        poly.addListener('click', () => {
          if (toolRef.current === 'none') {
            footprintClickRef.current?.(idNum);
          }
        });
      }
      poly.setMap(map);
      return poly;
    });

    return () => {
      refs.current.boundary?.setMap(null);
      refs.current.footprints.forEach((p) => p.setMap(null));
      refs.current.footprints = [];
    };
  }, [map, footprintNames]);

  // Draw surrounding real perimeter & arterial roads
  useEffect(() => {
    if (!map) return;
    const gMaps = getGMaps();
    if (!gMaps?.Polyline) return;

    refs.current.surroundingRoads.forEach((p) => p.setMap(null));
    refs.current.surroundingRoads = [];
    const showRoads = !layers || layers.allRoutes || layers.internalRoads;
    if (!showRoads) return;

    refs.current.surroundingRoads = CAMPUS_SURROUNDING_ROADS.map((road) => {
      const line = new gMaps.Polyline({
        path: road.coords.map(([lat, lng]) => ({lat, lng})),
        strokeColor: '#94A3B8',
        strokeOpacity: 0.42,
        strokeWeight: road.highway === 'secondary' || road.highway === 'tertiary' ? 4 : 2.5,
        clickable: false,
      });
      line.setMap(map);
      return line;
    });

    return () => {
      refs.current.surroundingRoads.forEach((p) => p.setMap(null));
      refs.current.surroundingRoads = [];
    };
  }, [map, layers]);

  // Draw landscape polygons (gardens, lawns, sports courts, parking, water, open grounds)
  useEffect(() => {
    if (!map) return;
    const gMaps = getGMaps();
    if (!gMaps?.Polygon) return;

    refs.current.landscape.forEach((p) => p.setMap(null));
    refs.current.landscape = [];

    const visibleKind = (kind: CampusLandscapeFeature['kind']) => {
      if (!layers) return true;
      if (kind === 'garden') return layers.gardens;
      if (kind === 'lawn' || kind === 'green_space' || kind === 'open_ground' || kind === 'courtyard')
        return layers.greenSpaces;
      if (kind === 'sports_area') return layers.sportsAreas;
      if (kind === 'parking') return layers.parking;
      if (kind === 'water') return layers.greenSpaces || layers.gardens;
      return layers.facilities;
    };

    const colorFor = (kind: CampusLandscapeFeature['kind']) => {
      if (kind === 'garden') return '#4ADE80';
      if (kind === 'lawn' || kind === 'green_space' || kind === 'open_ground') return '#22C55E';
      if (kind === 'sports_area') return '#32D9FF';
      if (kind === 'parking') return '#CBD5E1';
      if (kind === 'water') return '#38BDF8';
      return '#F472B6';
    };

    refs.current.landscape = landscapeFeatures
      .filter((f) => f.polygon && f.polygon.length >= 3 && visibleKind(f.kind))
      .map((f) => {
        const c = colorFor(f.kind);
        const poly = new gMaps.Polygon({
          paths: (f.polygon || []).map(([lat, lng]) => ({lat, lng})),
          strokeColor: c,
          strokeOpacity: 0.85,
          strokeWeight: 1.6,
          fillColor: c,
          fillOpacity: 0.24,
          clickable: false,
        });
        poly.setMap(map);
        return poly;
      });

    return () => {
      refs.current.landscape.forEach((p) => p.setMap(null));
      refs.current.landscape = [];
    };
  }, [map, landscapeFeatures, layers]);

  // Draw REAL walking path network polylines
  useEffect(() => {
    if (!map) return;
    const gMaps = getGMaps();
    if (!gMaps?.Polyline) return;

    refs.current.paths.forEach((p) => p.setMap(null));
    refs.current.paths = [];
    if (layers && !layers.allRoutes) return;

    const visiblePaths = paths.filter((seg) => {
      if (!layers) return true;
      const isRoad = seg.pathType === 'service_road';
      if (isRoad) return layers.internalRoads;
      return layers.pedestrianRoutes;
    });

    refs.current.paths = visiblePaths.map((seg) => {
      const isRoad = seg.pathType === 'service_road';
      const isUnverified = seg.verificationStatus === 'unverified_suggested';
      const isRestricted = seg.pathType === 'restricted';

      const color = isRestricted
        ? '#FF174F'
        : isUnverified
          ? '#F59E0B'
          : seg.pathType === 'ramp'
            ? '#10B981'
            : seg.pathType === 'stair'
              ? '#F97316'
              : seg.pathType === 'garden_path'
                ? '#4ADE80'
                : isRoad
                  ? '#CBD5E1'
                  : '#32D9FF';

      const line = new gMaps.Polyline({
        path: seg.coords.map(([lat, lng]) => ({lat, lng})),
        strokeColor: color,
        strokeOpacity: isUnverified ? 0 : isRoad ? 0.78 : 0.94,
        strokeWeight: isRoad ? 4.5 : 3.8,
        clickable: false,
        icons: isUnverified
          ? [
              {
                icon: {path: 'M 0,-1 0,1', strokeOpacity: 0.9, scale: 3, strokeColor: color},
                offset: '0',
                repeat: '12px',
              },
            ]
          : undefined,
      });
      line.setMap(map);
      return line;
    });

    return () => {
      refs.current.paths.forEach((p) => p.setMap(null));
      refs.current.paths = [];
    };
  }, [map, paths, layers]);

  // Draw restricted areas
  useEffect(() => {
    if (!map) return;
    const gMaps = getGMaps();
    if (!gMaps?.Polygon) return;

    refs.current.zones.forEach((z) => z.setMap(null));
    refs.current.zones = restrictedZones.map((zone) => {
      const poly = new gMaps.Polygon({
        paths: zone.polygon.map(([lat, lng]) => ({lat, lng})),
        strokeColor: '#FF174F',
        strokeOpacity: 0.85,
        strokeWeight: 2,
        fillColor: '#FF174F',
        fillOpacity: 0.24,
        clickable: false,
      });
      poly.setMap(map);
      return poly;
    });
    return () => {
      refs.current.zones.forEach((z) => z.setMap(null));
      refs.current.zones = [];
    };
  }, [map, restrictedZones]);

  // Draw ACTIVE WALKING ROUTE with directional arrows
  useEffect(() => {
    if (!map) return;
    const gMaps = getGMaps();
    if (!gMaps?.Polyline) return;

    refs.current.route.forEach((r) => r.setMap(null));
    refs.current.route = [];

    const overlays: Array<{setMap: (m: unknown) => void}> = [];

    // Alternative routes in subdued cyan beneath selected route
    for (const alt of alternativeRoutes) {
      if (!alt.geoPath || alt.geoPath.length < 2) continue;
      const altLine = new gMaps.Polyline({
        path: alt.geoPath.map(([lat, lng]) => ({lat, lng})),
        strokeColor: '#32D9FF',
        strokeOpacity: 0.62,
        strokeWeight: 5,
        zIndex: 35,
        clickable: false,
      });
      altLine.setMap(map);
      overlays.push(altLine);
    }

    if (activeRoute?.geoPath && activeRoute.geoPath.length >= 2) {
      const latLngPath = activeRoute.geoPath.map(([lat, lng]) => ({lat, lng}));
      const halo = new gMaps.Polyline({
        path: latLngPath,
        strokeColor: '#FF174F',
        strokeOpacity: 0.36,
        strokeWeight: 11,
        zIndex: 40,
        clickable: false,
      });
      halo.setMap(map);

      const core = new gMaps.Polyline({
        path: latLngPath,
        strokeColor: activeRoute.containsUnverifiedConnector ? '#F59E0B' : '#FF174F',
        strokeOpacity: 1,
        strokeWeight: 5,
        zIndex: 41,
        clickable: false,
        icons: gMaps.SymbolPath
          ? [
              {
                icon: {
                  path: gMaps.SymbolPath.FORWARD_CLOSED_ARROW,
                  scale: 3,
                  strokeColor: '#FFFFFF',
                  fillColor: '#FFFFFF',
                  fillOpacity: 1,
                },
                offset: '24px',
                repeat: '58px',
              },
            ]
          : undefined,
      });
      core.setMap(map);
      overlays.push(halo, core);
    }
    refs.current.route = overlays;

    return () => {
      refs.current.route.forEach((r) => r.setMap(null));
      refs.current.route = [];
    };
  }, [map, activeRoute, alternativeRoutes]);

  // Draw Admin Editor draft polyline/polygon
  useEffect(() => {
    if (!map) return;
    const gMaps = getGMaps();
    if (!gMaps?.Polyline) return;

    refs.current.draft?.setMap(null);
    refs.current.draft = null;

    if (draftPoints.length >= 2) {
      const path = draftPoints.map(([lat, lng]) => ({lat, lng}));
      if (editorTool === 'draw_restricted' && draftPoints.length >= 3 && gMaps.Polygon) {
        refs.current.draft = new gMaps.Polygon({
          paths: path,
          strokeColor: '#FF174F',
          strokeWeight: 2.5,
          fillColor: '#FF174F',
          fillOpacity: 0.28,
          zIndex: 55,
          clickable: false,
        });
      } else {
        refs.current.draft = new gMaps.Polyline({
          path,
          strokeColor: '#FDE047',
          strokeWeight: 4,
          strokeOpacity: 0.95,
          zIndex: 55,
          clickable: false,
        });
      }
      refs.current.draft?.setMap(map);
    }
  }, [map, draftPoints, editorTool]);

  // Draw recorded GPS walking track preview
  useEffect(() => {
    if (!map) return;
    const gMaps = getGMaps();
    if (!gMaps?.Polyline) return;
    refs.current.gpsTrack?.setMap(null);
    refs.current.gpsTrack = null;
    if (gpsTrackDraft.length >= 2) {
      refs.current.gpsTrack = new gMaps.Polyline({
        path: gpsTrackDraft.map((pt) => ({lat: pt.lat, lng: pt.lng})),
        strokeColor: '#22C55E',
        strokeWeight: 4,
        strokeOpacity: 0.95,
        zIndex: 50,
        clickable: false,
      });
      refs.current.gpsTrack?.setMap(map);
    }
  }, [map, gpsTrackDraft]);

  // Draw live GPS accuracy circle
  useEffect(() => {
    if (!map) return;
    const gMaps = getGMaps();
    if (!gMaps?.Circle) return;
    refs.current.gpsCircle?.setMap(null);
    refs.current.gpsCircle = null;
    if (gpsUser) {
      refs.current.gpsCircle = new gMaps.Circle({
        center: {lat: gpsUser.lat, lng: gpsUser.lng},
        radius: Math.min(Math.max(gpsUser.accuracy, 4), 60),
        strokeColor: '#38BDF8',
        strokeOpacity: 0.85,
        strokeWeight: 1.5,
        fillColor: '#38BDF8',
        fillOpacity: 0.2,
        clickable: false,
        zIndex: 45,
      });
      refs.current.gpsCircle?.setMap(map);
    }
  }, [map, gpsUser]);

  // Handle imperative camera commands
  useEffect(() => {
    if (!map || !cameraCommand || cameraCommand.id === lastCmdIdRef.current) return;
    lastCmdIdRef.current = cameraCommand.id;

    if (cameraCommand.kind === 'overview') {
      map.panTo({lat: CAMPUS_TARGET.lat, lng: CAMPUS_TARGET.lng});
      map.setZoom(16);
      map.setHeading(0);
    } else if (
      cameraCommand.kind === 'focus' &&
      typeof cameraCommand.lat === 'number' &&
      typeof cameraCommand.lng === 'number'
    ) {
      map.panTo({lat: cameraCommand.lat, lng: cameraCommand.lng});
      map.setZoom(cameraCommand.zoom ?? 18);
    } else if (cameraCommand.kind === 'rotate_left') {
      map.setHeading(((map.getHeading() || 0) - 30 + 360) % 360);
    } else if (cameraCommand.kind === 'rotate_right') {
      map.setHeading(((map.getHeading() || 0) + 30) % 360);
    } else if (cameraCommand.kind === 'zoom_in') {
      map.setZoom(Math.min(21, (map.getZoom() || 16) + 1));
    } else if (cameraCommand.kind === 'zoom_out') {
      map.setZoom(Math.max(14, (map.getZoom() || 16) - 1));
    }
  }, [map, cameraCommand]);

  return null;
};

export const SatellitePathMap: React.FC<SatellitePathMapProps> = ({
  mapType,
  paths,
  gates,
  buildings,
  landscapeFeatures = [],
  layers,
  restrictedZones,
  activeRoute,
  alternativeRoutes = [],
  selectedBuildingId,
  destinationBuildingId,
  gpsUser,
  gpsTrackDraft,
  editorTool,
  draftPoints,
  cameraCommand,
  footprintNames,
  namesLocked = false,
  onSelectBuilding,
  onSelectFootprint,
  onSelectGate,
  onMapClickLatLng,
}) => {
  const placedBuildings = buildings.filter(
    (b) => b.isPlacedOnMap && b.latitude !== null && b.longitude !== null,
  );
  const showBuildings = !layers || layers.buildings;

  return (
    <div className={`relative h-full w-full ${editorTool !== 'none' ? 'cursor-crosshair' : ''}`}>
      <GoogleMap
        mapId="DEMO_MAP_ID"
        mapTypeId={mapType === 'satellite' ? 'satellite' : 'roadmap'}
        defaultCenter={{lat: 28.3728, lng: 77.5414}}
        defaultZoom={16}
        gestureHandling="greedy"
        disableDefaultUI={true}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{width: '100%', height: '100%'}}
      >
        <MapOverlaysController
          mapType={mapType}
          paths={paths}
          landscapeFeatures={landscapeFeatures}
          layers={layers}
          restrictedZones={restrictedZones}
          activeRoute={activeRoute}
          alternativeRoutes={alternativeRoutes}
          gpsUser={gpsUser}
          gpsTrackDraft={gpsTrackDraft}
          editorTool={editorTool}
          draftPoints={draftPoints}
          cameraCommand={cameraCommand}
          footprintNames={footprintNames}
          onSelectFootprint={onSelectFootprint}
          onMapClickLatLng={onMapClickLatLng}
        />

        {/* All 5 real campus gates with luminous emerald beacon markers */}
        {gates.map((g, idx) => (
          <AdvancedMarker
            key={`gate-${g.osmId}-${idx}`}
            position={{lat: g.lat, lng: g.lon}}
            title={`${g.label || `Gate No. ${idx + 1}`} (${g.lat.toFixed(5)}, ${g.lon.toFixed(5)})`}
            onClick={() => onSelectGate(idx)}
            zIndex={26}
          >
            <div className="flex items-center gap-1 rounded-md border border-emerald-400 bg-[#050609]/95 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.45)] whitespace-nowrap cursor-pointer">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {g.label || `Gate No. ${idx + 1}`}
            </div>
          </AdvancedMarker>
        ))}

        {/* Clickable real building footprints (saved permanent name or + Name chip when unlocked) */}
        {showBuildings &&
          VIRTUAL_FOOTPRINT_BUILDINGS.map((fp) => {
            if (!fp.osmId || fp.latitude === null || fp.longitude === null) return null;
            const saved = footprintNames?.[fp.osmId]?.name?.trim();
            if (!saved && namesLocked) return null;
            const matched = placedBuildings.find((b) => b.osmId === fp.osmId);
            const isDest = matched?.id === destinationBuildingId;
            const isSelected = matched?.id === selectedBuildingId;
            return (
              <AdvancedMarker
                key={`fp-lbl-${fp.osmId}`}
                position={{lat: fp.latitude, lng: fp.longitude}}
                title={saved || 'Click to name this building'}
                onClick={() => onSelectFootprint?.(fp.osmId!)}
                zIndex={isDest ? 32 : saved ? 22 : 16}
              >
                <div
                  className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold shadow-lg whitespace-nowrap cursor-pointer transition ${
                    isDest || isSelected
                      ? 'border-[#FF174F] bg-[#FF174F] text-white'
                      : saved
                        ? 'border-[#32D9FF]/80 bg-[#050609]/92 text-[#32D9FF]'
                        : 'border-white/30 bg-[#050609]/82 text-slate-300 hover:border-[#32D9FF]/60 hover:text-white'
                  }`}
                >
                  {saved || '+ Name'}
                </div>
              </AdvancedMarker>
            );
          })}

        {/* Verified placed buildings without footprint osmId */}
        {showBuildings &&
          placedBuildings
            .filter((b) => !b.osmId || !VIRTUAL_FOOTPRINT_BUILDINGS.some((v) => v.osmId === b.osmId))
            .map((b) => {
              const isDest = b.id === destinationBuildingId;
              const isSelected = b.id === selectedBuildingId;
              const primaryEnt = b.entrances.find((e) => e.verified) || b.entrances[0];
              const pinLat = primaryEnt ? primaryEnt.lat : (b.latitude as number);
              const pinLng = primaryEnt ? primaryEnt.lon : (b.longitude as number);
              return (
                <AdvancedMarker
                  key={`b-${b.id}`}
                  position={{lat: pinLat, lng: pinLng}}
                  title={b.officialName}
                  onClick={() => onSelectBuilding(b.id)}
                  zIndex={isDest ? 30 : isSelected ? 25 : 18}
                >
                  <Pin
                    background={isDest ? '#FF174F' : isSelected ? '#FF174F' : '#32D9FF'}
                    borderColor="#FFFFFF"
                    glyphColor="#050609"
                    scale={isDest || isSelected ? 1.2 : 0.95}
                  />
                </AdvancedMarker>
              );
            })}

        {/* Registered real trees on satellite */}
        {(!layers || layers.trees) &&
          landscapeFeatures
            .filter((f) => f.kind === 'tree' && f.point)
            .map((f) => (
              <AdvancedMarker
                key={`tree-${f.id}`}
                position={{lat: f.point![0], lng: f.point![1]}}
                title={f.label}
                zIndex={12}
              >
                <div className="h-3 w-3 rounded-full border border-emerald-200 bg-emerald-500 shadow" />
              </AdvancedMarker>
            ))}

        {/* Live GPS dot */}
        {gpsUser && (
          <AdvancedMarker position={{lat: gpsUser.lat, lng: gpsUser.lng}} title="Your GPS Location" zIndex={50}>
            <div className="h-3.5 w-3.5 rounded-full border-2 border-white bg-sky-400 shadow-[0_0_10px_#38bdf8]" />
          </AdvancedMarker>
        )}

        {/* Editor draft vertex pins */}
        {draftPoints.map(([lat, lng], idx) => (
          <AdvancedMarker key={`draft-${idx}`} position={{lat, lng}} zIndex={60}>
            <div className="h-2.5 w-2.5 rounded-full border border-black bg-yellow-300" />
          </AdvancedMarker>
        ))}
      </GoogleMap>
    </div>
  );
};
