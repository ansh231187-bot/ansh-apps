import niuGeoRaw from './niuVerifiedGeo.json';
import {
  closestPointOnRingLocal,
  computeLocalBounds,
  computePolygonAreaM2,
  computePolygonCentroidLatLon,
  latLonToLocal,
  type GeoBounds,
  type GeoPoint,
} from './geoProjection';
import type {
  CampusBuilding,
  CampusDirectorySearchResult,
  CampusGateNode,
  CampusLandscapeFeature,
  CampusNavEdge,
  CampusNavNode,
  CampusQRMarker,
  CampusRoadVector,
} from './campusTypes';

interface NiuGeoSnapshot {
  source: string;
  attribution: string;
  retrievedAt: string;
  campusOsmWayId: number;
  wikidataId: string;
  address: string;
  origin: GeoPoint;
  bounds: GeoBounds;
  boundaryAreaM2: number;
  boundary: [number, number][];
  buildings: Array<{
    osmId: number;
    center: [number, number];
    areaM2: number;
    tags: Record<string, string>;
    polygon: [number, number][];
  }>;
  pitches: Array<{
    osmId: number;
    sport: string;
    center: [number, number];
    areaM2: number;
    polygon: [number, number][];
  }>;
  roads: CampusRoadVector[];
  gates: CampusGateNode[];
}

export const NIU_VERIFIED_GEO = niuGeoRaw as unknown as NiuGeoSnapshot;

/** Official geographical target for Noida International University, Greater Noida */
export const CAMPUS_TARGET = {
  lat: 28.37387,
  lng: 77.54132,
} as const;

/** Default verified floor-to-floor height used only once verified floors are registered */
export const FLOOR_HEIGHT = 4.2;

/** Neutral fallback massing height (meters) for legacy utilities */
export const UNVERIFIED_MASSING_HEIGHT = 11;

export const CAMPUS_ORIGIN: GeoPoint = NIU_VERIFIED_GEO.origin;
export const CAMPUS_BOUNDS: GeoBounds = NIU_VERIFIED_GEO.bounds;
export const CAMPUS_BOUNDARY_RING: [number, number][] = NIU_VERIFIED_GEO.boundary;
export const CAMPUS_ROADS: CampusRoadVector[] = NIU_VERIFIED_GEO.roads;
/** Real perimeter & arterial approach roads surrounding NIU (including Yamuna Expressway frontage) */
export const CAMPUS_SURROUNDING_ROADS: CampusRoadVector[] = NIU_VERIFIED_GEO.roads.filter(
  (r) => !r.insideCampus && r.coords.length >= 2,
);
export const CAMPUS_GATES: CampusGateNode[] = NIU_VERIFIED_GEO.gates.map((g, i) => ({
  ...g,
  label: `Gate No. ${i + 1}`,
  verified: true,
}));

/** Verified real landscape / sports features extracted directly from campus GIS data */
export const INITIAL_LANDSCAPE_FEATURES: CampusLandscapeFeature[] = NIU_VERIFIED_GEO.pitches.map(
  (p) => ({
    id: `osm-pitch-${p.osmId}`,
    label:
      p.sport === 'basketball'
        ? 'Basketball Court'
        : `${p.sport.charAt(0).toUpperCase()}${p.sport.slice(1)} Court`,
    kind: 'sports_area',
    polygon: p.polygon,
    point: p.center,
    areaM2: p.areaM2,
    source: 'osm',
    verificationStatus: 'verified_geo_feature',
    lastUpdated: NIU_VERIFIED_GEO.retrievedAt,
    notes: 'Surveyed sports court inside Noida International University.',
  }),
);

export const CAMPUS_META = {
  name: 'OBSIDIAN CAMPUS 3D',
  university: 'Noida International University',
  tagline: 'COMPLETE DIGITAL TWIN · REAL CAMPUS DATA.',
  address: NIU_VERIFIED_GEO.address,
  version: '4.0.0-digitaltwin',
  osmWayId: NIU_VERIFIED_GEO.campusOsmWayId,
  wikidataId: NIU_VERIFIED_GEO.wikidataId,
  areaAcres: +(NIU_VERIFIED_GEO.boundaryAreaM2 / 4046.86).toFixed(1),
  areaM2: NIU_VERIFIED_GEO.boundaryAreaM2,
  attribution: NIU_VERIFIED_GEO.attribution,
  satelliteAttribution: 'Map data © Google',
  disclaimer:
    'Campus boundary, internal roads, footpaths, perimeter roads, gates, sports court, and 7 building footprints use real surveyed geographical data. Unidentified footprints await official block assignment. No fake random trees or invented paths are generated; only verified vegetation features are displayed.',
};

/**
 * Real surveyed building footprints rendered as clean virtual architectural models.
 * Unidentified footprints stay honestly labeled until assigned an official block name.
 */
export const VIRTUAL_FOOTPRINT_BUILDINGS: CampusBuilding[] = NIU_VERIFIED_GEO.buildings.map(
  (b) => {
    const c = latLonToLocal(b.center[0], b.center[1], CAMPUS_ORIGIN);
    const bounds = computeLocalBounds(b.polygon, CAMPUS_ORIGIN);
    return {
      id: `vfp-${b.osmId}`,
      officialName: 'Unassigned Footprint',
      shortName: '',
      subtitle: 'Surveyed building footprint · No verified building name assigned',
      categories: [],
      departments: [],
      osmId: b.osmId,
      isVirtualModel: true,
      latitude: b.center[0],
      longitude: b.center[1],
      isPlacedOnMap: true,
      x: c.x,
      z: c.z,
      width: bounds.width,
      depth: bounds.depth,
      footprintPolygon: b.polygon,
      footprintAreaM2: b.areaM2,
      verifiedFootprint: true,
      heightMeters: null,
      floorCount: null,
      facadeColor: '#121826',
      accentColor: '#32D9FF',
      trimColor: '#94A3B8',
      floors: [],
      floorPlanAvailable: false,
      floorPlanVerified: false,
      entrances: [],
      entranceNodeId: `ent-vfp-${b.osmId}`,
      enterable: false,
      verificationStatus: 'approximate_model',
      sourceNote: 'Real building footprint on the NIU campus rendered as a stylized virtual 3D representation.',
      description: 'Real surveyed building footprint inside Noida International University. Assign its official block name and verified entrance in Path Editor.',
      approximateSizeKb: 4,
    };
  },
);

/**
 * Haversine distance in meters between two WGS84 points.
 */
export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Ray-casting point-in-polygon check against NIU's university boundary ring.
 * Prevents pinning nearby universities (e.g., Galgotias University ~730m south).
 */
export function isLatLngInsideCampusBoundary(
  lat: number,
  lng: number,
  marginMeters = 45,
): boolean {
  const ring = CAMPUS_BOUNDARY_RING;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const yi = ring[i][0];
    const xi = ring[i][1];
    const yj = ring[j][0];
    const xj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  if (inside) return true;
  if (marginMeters <= 0) return false;
  const pt = latLonToLocal(lat, lng, CAMPUS_ORIGIN);
  const closest = closestPointOnRingLocal(pt, ring, CAMPUS_ORIGIN);
  return Math.hypot(pt.x - closest.x, pt.z - closest.z) <= marginMeters;
}

/**
 * Complete Noida International University destination directory.
 *
 * Zero invented coordinates: every entry starts unpinned (`isPlacedOnMap: false`)
 * until matched against verified Google Places data strictly inside NIU bounds
 * or placed onto its actual building footprint & entrance by an administrator.
 */
export const CONFIRMED_NIU_LANDMARKS: CampusBuilding[] = [
  {
    id: 'landmark-admin-block',
    officialName: 'Administration Block',
    shortName: 'Admin Block',
    subtitle: 'Management, Registrar & Central Operations',
    categories: ['administration', 'admissions', 'assistance'],
    departments: ['Administration', 'Registrar Office', 'Admissions'],
    placeQuery: 'Administration Block Noida International University Greater Noida',
    sourceTier: 'official',
    isVirtualModel: true,
    latitude: null,
    longitude: null,
    isPlacedOnMap: false,
    x: 0,
    z: 0,
    width: 0,
    depth: 0,
    footprintAreaM2: null,
    verifiedFootprint: false,
    heightMeters: null,
    floorCount: null,
    architecturalReference: 'Confirmed via official NIU website',
    facadeColor: '#1e2636',
    accentColor: '#FF174F',
    trimColor: '#CBD5E1',
    floors: [],
    floorPlanAvailable: false,
    floorPlanVerified: false,
    entrances: [],
    entranceNodeId: 'ent-landmark-admin-block',
    enterable: false,
    verificationStatus: 'awaiting_official',
    sourceNote: 'Confirmed campus landmark. Assign verified position and entrance to activate turn-by-turn walking directions.',
    description: 'Central administrative hub overseeing university management, registrar services, and core campus operations.',
    approximateSizeKb: 1,
  },
  {
    id: 'landmark-newton-block',
    officialName: 'Newton Block',
    shortName: 'Newton Block',
    subtitle: 'Engineering & Academic Departments',
    categories: ['academic', 'classrooms', 'laboratories', 'departments'],
    departments: ['Academic Departments'],
    placeQuery: 'Newton Block Noida International University Greater Noida',
    sourceTier: 'official',
    isVirtualModel: true,
    latitude: null,
    longitude: null,
    isPlacedOnMap: false,
    x: 0,
    z: 0,
    width: 0,
    depth: 0,
    footprintAreaM2: null,
    verifiedFootprint: false,
    heightMeters: null,
    floorCount: null,
    architecturalReference: 'Confirmed via official NIU website',
    facadeColor: '#1e2636',
    accentColor: '#32D9FF',
    trimColor: '#CBD5E1',
    floors: [],
    floorPlanAvailable: false,
    floorPlanVerified: false,
    entrances: [],
    entranceNodeId: 'ent-landmark-newton-block',
    enterable: false,
    verificationStatus: 'awaiting_official',
    sourceNote: 'Confirmed campus landmark. Assign verified position and pedestrian entrance to enable accurate walking navigation.',
    description: 'Major academic block housing classrooms, lecture halls, laboratories, and faculty offices at Noida International University.',
    approximateSizeKb: 1,
  },
  {
    id: 'landmark-niims-academic',
    officialName: 'NIIMS Academic Block',
    shortName: 'NIIMS Academic',
    subtitle: 'Medical Sciences Academic Wing',
    categories: ['academic', 'medical', 'laboratories', 'classrooms'],
    departments: ['Noida International Institute of Medical Sciences'],
    placeQuery: 'NIIMS Academic Block Noida International University',
    sourceTier: 'official',
    isVirtualModel: true,
    latitude: null,
    longitude: null,
    isPlacedOnMap: false,
    x: 0,
    z: 0,
    width: 0,
    depth: 0,
    footprintAreaM2: null,
    verifiedFootprint: false,
    heightMeters: null,
    floorCount: null,
    architecturalReference: 'Confirmed via NIIMS / NIU official materials',
    facadeColor: '#1e2636',
    accentColor: '#FF174F',
    trimColor: '#CBD5E1',
    floors: [],
    floorPlanAvailable: false,
    floorPlanVerified: false,
    entrances: [],
    entranceNodeId: 'ent-landmark-niims-academic',
    enterable: false,
    verificationStatus: 'awaiting_official',
    sourceNote: 'Confirmed campus landmark. Assign verified position and entrance to enable walking navigation.',
    description: 'Academic teaching wing for medical programs under the Noida International Institute of Medical Sciences (NIIMS).',
    approximateSizeKb: 1,
  },
  {
    id: 'landmark-niims-hospital',
    officialName: 'NIIMS Hospital',
    shortName: 'NIIMS Hospital',
    subtitle: 'Multi-Specialty Teaching Hospital',
    categories: ['medical', 'services', 'assistance'],
    departments: ['Multi-Specialty Teaching Hospital'],
    placeQuery: 'NIIMS Hospital Noida International University Greater Noida',
    sourceTier: 'official',
    latitude: null,
    longitude: null,
    isPlacedOnMap: false,
    x: 0,
    z: 0,
    width: 0,
    depth: 0,
    footprintAreaM2: null,
    verifiedFootprint: false,
    heightMeters: null,
    floorCount: null,
    architecturalReference: 'Confirmed via NIIMS official materials',
    facadeColor: '#2a303e',
    accentColor: '#FF174F',
    trimColor: '#CBD5E1',
    floors: [],
    floorPlanAvailable: false,
    floorPlanVerified: false,
    entrances: [],
    entranceNodeId: 'ent-landmark-niims-hospital',
    enterable: false,
    verificationStatus: 'awaiting_official',
    sourceNote: 'Confirmed campus landmark. Location is verified dynamically via Google Places inside NIU bounds.',
    description: 'On-campus multi-specialty teaching hospital supporting clinical training and healthcare services.',
    approximateSizeKb: 1,
  },
  {
    id: 'landmark-charles-darwin-library',
    officialName: 'Charles Darwin Central Library',
    shortName: 'Central Library',
    subtitle: 'Central Library & Knowledge Resource Centre',
    categories: ['library', 'academic'],
    departments: ['Central Library & Knowledge Resource Centre'],
    placeQuery: 'Charles Darwin Central Library Noida International University',
    sourceTier: 'official',
    latitude: null,
    longitude: null,
    isPlacedOnMap: false,
    x: 0,
    z: 0,
    width: 0,
    depth: 0,
    footprintAreaM2: null,
    verifiedFootprint: false,
    heightMeters: null,
    floorCount: null,
    architecturalReference: 'Confirmed via official NIU website',
    facadeColor: '#2a303e',
    accentColor: '#32D9FF',
    trimColor: '#CBD5E1',
    floors: [],
    floorPlanAvailable: false,
    floorPlanVerified: false,
    entrances: [],
    entranceNodeId: 'ent-landmark-charles-darwin-library',
    enterable: false,
    verificationStatus: 'awaiting_official',
    sourceNote: 'Confirmed campus landmark. Location is verified dynamically via Google Places inside NIU bounds.',
    description: 'Central library and knowledge resource centre serving students, researchers, and faculty across NIU.',
    approximateSizeKb: 1,
  },
  {
    id: 'landmark-sohs-block',
    officialName: 'SOAHS (School of Allied Health Sciences)',
    shortName: 'SOAHS',
    subtitle: 'School of Allied Health Sciences',
    categories: ['academic', 'medical', 'departments'],
    departments: ['School of Allied Health Sciences'],
    placeQuery: 'School of Allied Health Sciences Noida International University',
    sourceTier: 'official',
    latitude: null,
    longitude: null,
    isPlacedOnMap: false,
    x: 0,
    z: 0,
    width: 0,
    depth: 0,
    footprintAreaM2: null,
    verifiedFootprint: false,
    heightMeters: null,
    floorCount: null,
    facadeColor: '#1e2636',
    accentColor: '#32D9FF',
    trimColor: '#CBD5E1',
    floors: [],
    floorPlanAvailable: false,
    floorPlanVerified: false,
    entrances: [],
    entranceNodeId: 'ent-landmark-sohs-block',
    enterable: false,
    verificationStatus: 'awaiting_official',
    sourceNote: 'Confirmed official NIU school name. Left unpinned until matched to verified coordinates inside NIU.',
    description: 'School of Allied Health Sciences (SOAHS) at Noida International University.',
    approximateSizeKb: 1,
  },
];

/**
 * Clean student-facing directory — ZERO unlabeled "Structure A–G" placeholders
 * and ZERO raw OpenStreetMap Way IDs.
 */
export const INITIAL_BUILDINGS: CampusBuilding[] = [...CONFIRMED_NIU_LANDMARKS];

/**
 * No pre-fabricated QR markers inside unverified buildings.
 */
export const INITIAL_QR_MARKERS: CampusQRMarker[] = [];

/**
 * Helper to create a CampusBuilding record from an uploaded GeoJSON polygon ring (Admin tool).
 */
export function createBuildingFromGeoJson(input: {
  name?: string;
  polygon: [number, number][];
  floorCount?: number | null;
  idx: number;
}): CampusBuilding {
  const centroid = computePolygonCentroidLatLon(input.polygon);
  const local = latLonToLocal(centroid.lat, centroid.lon, CAMPUS_ORIGIN);
  const bounds = computeLocalBounds(input.polygon, CAMPUS_ORIGIN);
  const area = computePolygonAreaM2(input.polygon, CAMPUS_ORIGIN);
  const id = `geojson-b-${Date.now().toString(36)}-${input.idx}`;
  const officialName = input.name || 'Unidentified Imported Footprint';
  return {
    id,
    officialName,
    shortName: officialName.slice(0, 22),
    subtitle: 'Imported building footprint',
    categories: [],
    departments: [],
    latitude: centroid.lat,
    longitude: centroid.lon,
    isPlacedOnMap: true,
    x: local.x,
    z: local.z,
    width: bounds.width,
    depth: bounds.depth,
    footprintPolygon: input.polygon,
    footprintAreaM2: area,
    verifiedFootprint: true,
    heightMeters: input.floorCount ? Math.max(4, input.floorCount * FLOOR_HEIGHT) : null,
    floorCount: input.floorCount ?? null,
    facadeColor: '#232936',
    accentColor: '#32D9FF',
    trimColor: '#CBD5E1',
    floors: [],
    floorPlanAvailable: false,
    floorPlanVerified: false,
    entrances: [],
    entranceNodeId: `ent-${id}`,
    enterable: false,
    verificationStatus: 'verified_geo',
    sourceNote: 'Imported from administrator-supplied GeoJSON footprint.',
    description: 'Georeferenced building footprint supplied by campus administrator.',
    approximateSizeKb: 4,
  };
}

/**
 * Builds the campus outdoor walkable/road routing graph from mapped NIU paths
 * and verified entrances. Indoor nodes appear ONLY when `floorPlanVerified === true`.
 */
export function buildCampusNavGraph(buildings: CampusBuilding[]): {
  nodes: Record<string, CampusNavNode>;
  edges: CampusNavEdge[];
} {
  const nodes: Record<string, CampusNavNode> = {};
  const edges: CampusNavEdge[] = [];

  const keyFor = (x: number, z: number) => `${Math.round(x * 1.25)}:${Math.round(z * 1.25)}`;
  const coordNodeMap = new Map<string, string>();
  let nodeCounter = 0;

  const ensureRoadNode = (lat: number, lon: number, labelPrefix: string, isGate = false): string => {
    const p = latLonToLocal(lat, lon, CAMPUS_ORIGIN);
    const k = keyFor(p.x, p.z);
    const existing = coordNodeMap.get(k);
    if (existing) {
      if (isGate) {
        nodes[existing].kind = 'gate';
        nodes[existing].label = labelPrefix;
      }
      return existing;
    }
    const id = `path-n-${++nodeCounter}`;
    coordNodeMap.set(k, id);
    nodes[id] = {
      id,
      label: labelPrefix,
      x: p.x,
      z: p.z,
      y: 0,
      kind: isGate ? 'gate' : 'outdoor_path',
      accessible: true,
      verified: true,
    };
    return id;
  };

  CAMPUS_GATES.forEach((g, idx) => {
    ensureRoadNode(g.lat, g.lon, g.label || `Campus Entrance ${idx + 1}`, true);
  });

  const seenEdges = new Set<string>();
  const addEdge = (
    from: string,
    to: string,
    kind: CampusNavEdge['kind'],
    accessible: boolean,
    verified: boolean,
  ) => {
    if (from === to) return;
    const edgeKey = from < to ? `${from}|${to}` : `${to}|${from}`;
    if (seenEdges.has(edgeKey)) return;
    seenEdges.add(edgeKey);
    edges.push({from, to, kind, accessible, verified});
  };

  const walkableRoads = CAMPUS_ROADS.filter(
    (r) => r.insideCampus && ['path', 'footway', 'service', 'pedestrian', 'unclassified'].includes(r.highway),
  );

  for (const road of walkableRoads) {
    const edgeKind: CampusNavEdge['kind'] =
      road.highway === 'service' || road.highway === 'unclassified' ? 'service_road' : 'walkway';
    let prevId: string | null = null;
    for (let i = 0; i < road.coords.length; i++) {
      const [lat, lon] = road.coords[i];
      const lbl =
        road.name ||
        (road.highway === 'service' ? 'Campus Service Road' : 'Campus Walkway');
      const nid = ensureRoadNode(lat, lon, lbl, false);
      if (prevId) {
        addEdge(prevId, nid, edgeKind, true, true);
      }
      prevId = nid;
    }
  }

  const allRoadIds = Object.keys(nodes);
  for (let i = 0; i < allRoadIds.length; i++) {
    const a = nodes[allRoadIds[i]];
    for (let j = i + 1; j < allRoadIds.length; j++) {
      const b = nodes[allRoadIds[j]];
      if (Math.hypot(a.x - b.x, a.z - b.z) <= 4.5) {
        addEdge(a.id, b.id, 'walkway', true, true);
      }
    }
  }

  const findNearestRoadNode = (x: number, z: number): {id: string; dist: number} | null => {
    let bestId: string | null = null;
    let bestDist = Infinity;
    for (const id of allRoadIds) {
      const n = nodes[id];
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bestDist) {
        bestDist = d;
        bestId = id;
      }
    }
    return bestId ? {id: bestId, dist: bestDist} : null;
  };

  for (const b of buildings) {
    if (!b.isPlacedOnMap || b.latitude === null || b.longitude === null) continue;
    const primaryEnt = b.entrances.find((e) => e.verified) || b.entrances[0];
    let entX = b.x;
    let entZ = b.z;
    let entVerified = false;
    let entLabel = `${b.shortName} (Entrance)`;

    if (primaryEnt) {
      const ep = latLonToLocal(primaryEnt.lat, primaryEnt.lon, CAMPUS_ORIGIN);
      entX = ep.x;
      entZ = ep.z;
      entVerified = primaryEnt.verified;
      entLabel = `${b.shortName} · ${primaryEnt.label}`;
    } else if (b.footprintPolygon && b.footprintPolygon.length >= 3) {
      const nearestFromCenter = findNearestRoadNode(b.x, b.z);
      if (nearestFromCenter) {
        const rn = nodes[nearestFromCenter.id];
        const edgePt = closestPointOnRingLocal({x: rn.x, z: rn.z}, b.footprintPolygon, CAMPUS_ORIGIN);
        entX = edgePt.x;
        entZ = edgePt.z;
      }
    }

    const entNodeId = b.entranceNodeId || `ent-${b.id}`;
    nodes[entNodeId] = {
      id: entNodeId,
      label: entLabel,
      x: entX,
      z: entZ,
      y: 0,
      kind: 'entrance',
      buildingId: b.id,
      accessible: true,
      verified: entVerified,
    };

    const nearest = findNearestRoadNode(entX, entZ);
    if (nearest) {
      addEdge(entNodeId, nearest.id, 'entrance', true, entVerified);
    }

    if (!b.floorPlanVerified || b.floors.length === 0) continue;

    const sortedFloors = [...b.floors].sort((a, z) => a.levelIndex - z.levelIndex);
    let prevStairId: string | null = null;
    let prevLiftId: string | null = null;

    for (const f of sortedFloors) {
      if (!f.planVerified) continue;
      const fy = f.levelIndex * FLOOR_HEIGHT;
      const corrId = `${f.id}-corridor`;
      nodes[corrId] = {
        id: corrId,
        label: `${b.shortName} · ${f.label} Corridor`,
        x: b.x,
        z: b.z,
        y: fy,
        kind: 'corridor',
        buildingId: b.id,
        floorId: f.id,
        floorIndex: f.levelIndex,
        accessible: true,
        verified: true,
      };
      if (f.levelIndex === 0) {
        addEdge(entNodeId, corrId, 'entrance', true, true);
      }

      if (f.hasStaircase) {
        const sId = `${f.id}-stair`;
        nodes[sId] = {
          id: sId,
          label: `${b.shortName} · ${f.label} Staircase`,
          x: b.x - Math.min(8, b.width * 0.2),
          z: b.z,
          y: fy,
          kind: 'stair',
          buildingId: b.id,
          floorId: f.id,
          floorIndex: f.levelIndex,
          accessible: false,
          verified: true,
        };
        addEdge(corrId, sId, 'corridor', false, true);
        if (prevStairId) addEdge(prevStairId, sId, 'stair', false, true);
        prevStairId = sId;
      }

      if (f.hasLift) {
        const lId = `${f.id}-lift`;
        nodes[lId] = {
          id: lId,
          label: `${b.shortName} · ${f.label} Lift`,
          x: b.x + Math.min(8, b.width * 0.2),
          z: b.z,
          y: fy,
          kind: 'lift',
          buildingId: b.id,
          floorId: f.id,
          floorIndex: f.levelIndex,
          accessible: true,
          verified: true,
        };
        addEdge(corrId, lId, 'corridor', true, true);
        if (prevLiftId) addEdge(prevLiftId, lId, 'lift', true, true);
        prevLiftId = lId;
      }

      for (const r of f.rooms) {
        nodes[r.nodeId] = {
          id: r.nodeId,
          label: `${r.name} (${b.shortName} · ${f.shortLabel})`,
          x: b.x + r.localX,
          z: b.z + r.localZ,
          y: fy,
          kind: 'room_door',
          buildingId: b.id,
          floorId: f.id,
          floorIndex: f.levelIndex,
          roomId: r.id,
          accessible: true,
          verified: r.verificationStatus === 'verified_geo' || r.verificationStatus === 'verified_model',
        };
        addEdge(corrId, r.nodeId, 'corridor', true, true);
      }
    }
  }

  return {nodes, edges};
}

export function buildDirectoryIndex(buildings: CampusBuilding[]): CampusDirectorySearchResult[] {
  const results: CampusDirectorySearchResult[] = [];
  for (const b of buildings) {
    results.push({
      id: `dir-b-${b.id}`,
      type: 'building',
      title: b.officialName,
      subtitle: b.subtitle,
      buildingId: b.id,
      nodeId: b.entranceNodeId,
      isPlacedOnMap: b.isPlacedOnMap,
      categories: b.categories,
      verificationStatus: b.verificationStatus,
    });
    if (b.floorPlanVerified) {
      for (const f of b.floors) {
        if (!f.planVerified) continue;
        for (const r of f.rooms) {
          results.push({
            id: `dir-r-${r.id}`,
            type: 'room',
            title: r.code ? `${r.code} · ${r.name}` : r.name,
            subtitle: `${b.shortName} · ${f.label}`,
            buildingId: b.id,
            floorId: f.id,
            floorIndex: f.levelIndex,
            roomId: r.id,
            nodeId: r.nodeId,
            isPlacedOnMap: b.isPlacedOnMap,
            categories: r.categories,
            verificationStatus: r.verificationStatus,
          });
        }
      }
    }
  }
  return results;
}
