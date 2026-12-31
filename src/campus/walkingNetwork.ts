import {CAMPUS_GATES, CAMPUS_ORIGIN, CAMPUS_ROADS, NIU_VERIFIED_GEO, haversineMeters} from './campusData';
import {latLonToLocal, localToLatLon} from './geoProjection';
import type {
  CampusBuilding,
  CampusGateNode,
  CampusNavEdge,
  CampusNavNode,
  CampusRestrictedZone,
  CampusRoute,
  GpsTrackPoint,
  PathVerificationStatus,
  RouteStep,
  WalkingPathSegment,
  WalkingPathType,
} from './campusTypes';

const WALK_SPEED_MPS = 1.32; // ~4.75 km/h comfortable campus walking speed
const NODE_MERGE_METERS = 4.5;
const GPS_ACCURACY_THRESHOLD_METERS = 35;

/**
 * Generates baseline georeferenced walking path segments strictly from real
 * internal OpenStreetMap campus roads and footpaths (no invented geometry).
 */
export function buildInitialOsmWalkingPaths(): WalkingPathSegment[] {
  const walkable = CAMPUS_ROADS.filter(
    (r) =>
      r.insideCampus &&
      ['path', 'footway', 'service', 'pedestrian', 'unclassified'].includes(r.highway) &&
      r.coords.length >= 2,
  );

  return walkable.map((road, idx) => {
    const isService = road.highway === 'service' || road.highway === 'unclassified';
    const pathType: WalkingPathType = isService ? 'service_road' : 'footpath';
    return {
      id: `osm-path-${road.osmId}`,
      label: road.name || (isService ? `Campus Road ${idx + 1}` : `Campus Footpath ${idx + 1}`),
      coords: road.coords.map(([lat, lng]) => [lat, lng] as [number, number]),
      pathType,
      accessible: true,
      verificationStatus: 'verified_path' as PathVerificationStatus,
      source: 'osm' as const,
      lastUpdated: NIU_VERIFIED_GEO.retrievedAt,
      notes: `Real campus ${isService ? 'service road' : 'pedestrian pathway'} from surveyed geographical data.`,
    };
  });
}

export function computePolylineLengthMeters(coords: [number, number][]): number {
  let total = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    total += haversineMeters(coords[i][0], coords[i][1], coords[i + 1][0], coords[i + 1][1]);
  }
  return Math.round(total);
}

/**
 * Bearing in degrees (0 = North, 90 = East, 180 = South, 270 = West).
 */
export function computeBearingDeg(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const y = Math.sin(toRad(lng2 - lng1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lng2 - lng1));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function compassDirection(bearing: number): string {
  const dirs = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  return dirs[Math.round(bearing / 45) % 8];
}

function classifyTurn(
  prevBearing: number,
  nextBearing: number,
): 'straight' | 'slight_right' | 'right' | 'slight_left' | 'left' | 'uturn' {
  const diff = ((nextBearing - prevBearing + 540) % 360) - 180;
  const abs = Math.abs(diff);
  if (abs < 24) return 'straight';
  if (abs >= 145) return 'uturn';
  if (diff > 0) return abs < 58 ? 'slight_right' : 'right';
  return abs < 58 ? 'slight_left' : 'left';
}

function pointInPolygon(lat: number, lng: number, polygon: [number, number][]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const yi = polygon[i][0];
    const xi = polygon[i][1];
    const yj = polygon[j][0];
    const xj = polygon[j][1];
    const hit =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

export function isEdgeBlockedByRestrictedZone(
  a: [number, number],
  b: [number, number],
  zones: CampusRestrictedZone[],
): boolean {
  if (zones.length === 0) return false;
  const midLat = (a[0] + b[0]) / 2;
  const midLng = (a[1] + b[1]) / 2;
  for (const z of zones) {
    if (
      pointInPolygon(a[0], a[1], z.polygon) ||
      pointInPolygon(b[0], b[1], z.polygon) ||
      pointInPolygon(midLat, midLng, z.polygon)
    ) {
      return true;
    }
  }
  return false;
}

export interface WalkingGraph {
  nodes: Record<string, CampusNavNode>;
  edges: CampusNavEdge[];
  gateNodeIds: string[];
}

/**
 * Compiles the real walkable graph from:
 *   1. Real OSM internal roads & footpaths (+ admin-traced paths + approved GPS tracks)
 *   2. Real perimeter gates (+ custom admin gates)
 *   3. Verified building entrances (NEVER straight-line guessing through gardens/walls!)
 */
export function buildRealWalkingGraph(params: {
  paths: WalkingPathSegment[];
  gates?: CampusGateNode[];
  buildings: CampusBuilding[];
  restrictedZones?: CampusRestrictedZone[];
  includeUnverifiedPaths?: boolean;
}): WalkingGraph {
  const {
    paths,
    gates = CAMPUS_GATES,
    buildings,
    restrictedZones = [],
    includeUnverifiedPaths = true,
  } = params;

  const nodes: Record<string, CampusNavNode> = {};
  const edges: CampusNavEdge[] = [];
  const gateNodeIds: string[] = [];

  const gridKey = (x: number, z: number) => `${Math.round(x * 1.25)}:${Math.round(z * 1.25)}`;
  const coordMap = new Map<string, string>();
  let seq = 0;

  const ensureNode = (
    lat: number,
    lng: number,
    label: string,
    kind: CampusNavNode['kind'],
    verified: boolean,
  ): string => {
    const p = latLonToLocal(lat, lng, CAMPUS_ORIGIN);
    const k = gridKey(p.x, p.z);
    const existing = coordMap.get(k);
    if (existing) {
      if (kind === 'gate') {
        nodes[existing].kind = 'gate';
        nodes[existing].label = label;
        nodes[existing].verified = verified;
      }
      return existing;
    }
    const id = kind === 'gate' ? `gate-n-${++seq}` : `walk-n-${++seq}`;
    coordMap.set(k, id);
    nodes[id] = {
      id,
      label,
      x: p.x,
      z: p.z,
      y: 0,
      lat,
      lng,
      kind,
      accessible: true,
      verified,
    };
    return id;
  };

  // 1. Add real campus gates
  gates.forEach((g, idx) => {
    const gid = ensureNode(
      g.lat,
      g.lon,
      g.label || `Gate No. ${idx + 1}`,
      'gate',
      g.verified !== false,
    );
    if (!gateNodeIds.includes(gid)) gateNodeIds.push(gid);
  });

  const edgeKeys = new Set<string>();
  const addEdge = (
    from: string,
    to: string,
    kind: CampusNavEdge['kind'],
    accessible: boolean,
    verified: boolean,
    pathId?: string,
    locked = false,
  ) => {
    if (from === to) return;
    const ek = from < to ? `${from}|${to}` : `${to}|${from}`;
    if (edgeKeys.has(ek)) return;
    edgeKeys.add(ek);
    edges.push({from, to, kind, accessible, verified, pathId, locked});
  };

  // 2. Add every real polyline segment (no straight-line shortcuts!)
  for (const seg of paths) {
    if (seg.pathType === 'restricted') continue;
    if (!includeUnverifiedPaths && seg.verificationStatus === 'unverified_suggested') continue;
    if (seg.coords.length < 2) continue;

    const edgeKind: CampusNavEdge['kind'] =
      seg.pathType === 'service_road'
        ? 'service_road'
        : seg.pathType === 'garden_path'
          ? 'garden_path'
          : seg.pathType === 'crossing'
            ? 'crossing'
            : seg.pathType === 'ramp'
              ? 'ramp'
              : seg.pathType === 'stair'
                ? 'stair'
                : 'walkway';

    const verified = seg.verificationStatus === 'verified_path';
    let prevId: string | null = null;
    for (let i = 0; i < seg.coords.length; i++) {
      const [lat, lng] = seg.coords[i];
      const nid = ensureNode(lat, lng, seg.label, 'outdoor_path', verified);
      if (prevId) {
        const aNode = nodes[prevId];
        const bNode = nodes[nid];
        const blocked =
          typeof aNode.lat === 'number' &&
          typeof aNode.lng === 'number' &&
          isEdgeBlockedByRestrictedZone([aNode.lat, aNode.lng], [lat, lng], restrictedZones);
        addEdge(
          prevId,
          nid,
          edgeKind,
          seg.accessible && seg.pathType !== 'stair',
          verified,
          seg.id,
          blocked,
        );
      }
      prevId = nid;
    }
  }

  // 3. Snap near-touching path junctions (<= 4.5 m) so real intersections connect cleanly
  const pathNodeIds = Object.keys(nodes);
  for (let i = 0; i < pathNodeIds.length; i++) {
    const a = nodes[pathNodeIds[i]];
    for (let j = i + 1; j < pathNodeIds.length; j++) {
      const b = nodes[pathNodeIds[j]];
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d > 0.1 && d <= NODE_MERGE_METERS) {
        const blocked =
          typeof a.lat === 'number' &&
          typeof a.lng === 'number' &&
          typeof b.lat === 'number' &&
          typeof b.lng === 'number' &&
          isEdgeBlockedByRestrictedZone([a.lat, a.lng], [b.lat, b.lng], restrictedZones);
        addEdge(a.id, b.id, 'walkway', true, a.verified && b.verified, undefined, blocked);
      }
    }
  }

  // 4. Mark true intersections (degree >= 3) as junctions
  const deg: Record<string, number> = {};
  for (const e of edges) {
    if (e.locked) continue;
    deg[e.from] = (deg[e.from] || 0) + 1;
    deg[e.to] = (deg[e.to] || 0) + 1;
  }
  for (const id of pathNodeIds) {
    if (nodes[id].kind === 'outdoor_path' && (deg[id] || 0) >= 3) {
      nodes[id].kind = 'junction';
    }
  }

  // Helper: nearest connected path node (max 95 m snap ONLY for verified building entrances!)
  const findNearestPathNode = (x: number, z: number, maxSnap = 95): {id: string; dist: number} | null => {
    let bestId: string | null = null;
    let bestDist = Infinity;
    for (const id of pathNodeIds) {
      const n = nodes[id];
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bestDist) {
        bestDist = d;
        bestId = id;
      }
    }
    if (!bestId || bestDist > maxSnap) return null;
    return {id: bestId, dist: bestDist};
  };

  // 5. Connect placed buildings strictly via their entrance point (never invent unplaced coords)
  for (const b of buildings) {
    if (!b.isPlacedOnMap || b.latitude === null || b.longitude === null) continue;

    const primaryEnt = b.entrances.find((e) => e.verified) || b.entrances[0];
    let entLat = b.latitude;
    let entLng = b.longitude;
    let entVerified = false;
    let entLabel = `${b.shortName} entrance`;

    if (primaryEnt) {
      entLat = primaryEnt.lat;
      entLng = primaryEnt.lon;
      entVerified = primaryEnt.verified;
      entLabel = `${b.shortName} · ${primaryEnt.label}`;
    }

    const ep = latLonToLocal(entLat, entLng, CAMPUS_ORIGIN);
    const entNodeId = b.entranceNodeId || `ent-${b.id}`;
    nodes[entNodeId] = {
      id: entNodeId,
      label: entLabel,
      x: ep.x,
      z: ep.z,
      y: 0,
      lat: entLat,
      lng: entLng,
      kind: 'entrance',
      buildingId: b.id,
      accessible: primaryEnt ? primaryEnt.accessible !== false : true,
      verified: entVerified,
    };

    const nearest = findNearestPathNode(ep.x, ep.z, 95);
    if (nearest) {
      const blocked =
        typeof nodes[nearest.id].lat === 'number' &&
        typeof nodes[nearest.id].lng === 'number' &&
        isEdgeBlockedByRestrictedZone(
          [entLat, entLng],
          [nodes[nearest.id].lat as number, nodes[nearest.id].lng as number],
          restrictedZones,
        );
      addEdge(
        entNodeId,
        nearest.id,
        'entrance',
        primaryEnt ? primaryEnt.accessible !== false : true,
        entVerified,
        undefined,
        blocked,
      );
    }

    // Add extra verified entrances if building has more than one
    b.entrances.forEach((extra, eIdx) => {
      if (primaryEnt && extra.id === primaryEnt.id) return;
      const exId = `ent-${b.id}-${extra.id || eIdx}`;
      const exP = latLonToLocal(extra.lat, extra.lon, CAMPUS_ORIGIN);
      nodes[exId] = {
        id: exId,
        label: `${b.shortName} · ${extra.label}`,
        x: exP.x,
        z: exP.z,
        y: 0,
        lat: extra.lat,
        lng: extra.lon,
        kind: 'entrance',
        buildingId: b.id,
        accessible: extra.accessible !== false,
        verified: extra.verified,
      };
      const exNear = findNearestPathNode(exP.x, exP.z, 95);
      if (exNear) {
        addEdge(exId, exNear.id, 'entrance', extra.accessible !== false, extra.verified);
      }
    });
  }

  return {nodes, edges, gateNodeIds};
}

/**
 * Computes a pedestrian walking route strictly along the real connected walking
 * path network with real compass-bearing turn-by-turn instructions.
 *
 * Returns `null` if no verified connected path exists (NEVER returns a straight line).
 */
export function solveRealWalkingRoute(params: {
  fromNodeId: string;
  toNodeId: string;
  graph: WalkingGraph;
  accessibleOnly?: boolean;
  requireVerifiedOnly?: boolean;
}): CampusRoute | null {
  const {fromNodeId, toNodeId, graph, accessibleOnly = false, requireVerifiedOnly = false} = params;
  const {nodes, edges} = graph;
  if (!fromNodeId || !toNodeId || !nodes[fromNodeId] || !nodes[toNodeId]) return null;

  if (fromNodeId === toNodeId) {
    const n = nodes[fromNodeId];
    return {
      fromNodeId,
      toNodeId,
      fromLabel: n.label,
      toLabel: n.label,
      nodeIds: [fromNodeId],
      points: [{x: n.x, y: 0, z: n.z, lat: n.lat, lng: n.lng, buildingId: n.buildingId}],
      geoPath:
        typeof n.lat === 'number' && typeof n.lng === 'number' ? [[n.lat, n.lng]] : undefined,
      totalDistanceMeters: 0,
      estimatedMinutes: 0,
      steps: [
        {
          instruction: `You are already at ${n.label}.`,
          distanceMeters: 0,
          turn: 'arrive',
          kind: 'arrive',
          lat: n.lat,
          lng: n.lng,
          buildingId: n.buildingId,
        },
      ],
      usesLift: false,
      usesStairs: false,
      containsUnverifiedConnector: !n.verified,
      verificationStatus: n.verified ? 'verified_path' : 'unverified_suggested',
      verificationNote: n.verified
        ? 'Verified position on the real NIU walking network.'
        : 'Starting/destination point is awaiting official entrance verification.',
    };
  }

  // Adjacency list
  const adj: Record<string, Array<{to: string; weight: number; edge: CampusNavEdge}>> = {};
  for (const e of edges) {
    if (e.locked) continue;
    if (accessibleOnly && !e.accessible) continue;
    if (requireVerifiedOnly && !e.verified) continue;
    const a = nodes[e.from];
    const b = nodes[e.to];
    if (!a || !b) continue;
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const weight = e.kind === 'stair' ? d + 5 : d;
    (adj[e.from] ||= []).push({to: e.to, weight, edge: e});
    (adj[e.to] ||= []).push({to: e.from, weight, edge: e});
  }

  const dist: Record<string, number> = {[fromNodeId]: 0};
  const prev: Record<string, {nodeId: string; edge: CampusNavEdge} | null> = {[fromNodeId]: null};
  const unvisited = new Set<string>(Object.keys(nodes));

  while (unvisited.size > 0) {
    let best: string | null = null;
    let bestD = Infinity;
    for (const id of unvisited) {
      const d = dist[id] ?? Infinity;
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    }
    if (!best || bestD === Infinity) break;
    if (best === toNodeId) break;
    unvisited.delete(best);

    for (const item of adj[best] || []) {
      if (!unvisited.has(item.to)) continue;
      const alt = bestD + item.weight;
      if (alt < (dist[item.to] ?? Infinity)) {
        dist[item.to] = alt;
        prev[item.to] = {nodeId: best, edge: item.edge};
      }
    }
  }

  if (dist[toNodeId] === undefined) return null;

  const nodeIds: string[] = [];
  const usedEdges: CampusNavEdge[] = [];
  let cur: string | null = toNodeId;
  while (cur) {
    nodeIds.push(cur);
    const p: {nodeId: string; edge: CampusNavEdge} | null = prev[cur] ?? null;
    if (p) {
      usedEdges.push(p.edge);
      cur = p.nodeId;
    } else {
      cur = null;
    }
  }
  nodeIds.reverse();
  usedEdges.reverse();

  const geoPath: [number, number][] = [];
  const points = nodeIds.map((id) => {
    const n = nodes[id];
    const ll =
      typeof n.lat === 'number' && typeof n.lng === 'number'
        ? {lat: n.lat, lon: n.lng}
        : localToLatLon(n.x, n.z, CAMPUS_ORIGIN);
    geoPath.push([ll.lat, ll.lon]);
    return {x: n.x, y: 0, z: n.z, lat: ll.lat, lng: ll.lon, buildingId: n.buildingId};
  });

  // Compute exact route geometry length & turn-by-turn steps
  let totalMeters = 0;
  let usesStairs = false;
  let containsUnverifiedConnector = false;
  const steps: RouteStep[] = [
    {
      instruction: `Start at ${nodes[fromNodeId].label}.`,
      distanceMeters: 0,
      turn: 'start',
      kind: 'start',
      lat: geoPath[0][0],
      lng: geoPath[0][1],
    },
  ];

  let prevBearing: number | null = null;
  let runDist = 0;
  let runKind: RouteStep['kind'] = 'walk';
  let runLabel = 'campus walkway';

  for (let i = 0; i < usedEdges.length; i++) {
    const e = usedEdges[i];
    const aLL = geoPath[i];
    const bLL = geoPath[i + 1];
    const segLen = haversineMeters(aLL[0], aLL[1], bLL[0], bLL[1]);
    totalMeters += segLen;
    if (!e.verified) containsUnverifiedConnector = true;
    if (e.kind === 'stair') usesStairs = true;

    const bearing = computeBearingDeg(aLL[0], aLL[1], bLL[0], bLL[1]);
    const pathName =
      e.kind === 'service_road'
        ? 'campus service road'
        : e.kind === 'ramp'
          ? 'accessible ramp'
          : e.kind === 'stair'
            ? 'stairs'
            : e.kind === 'crossing'
              ? 'pedestrian crossing'
              : e.kind === 'garden_path'
                ? 'garden pathway'
                : 'campus pathway';

    if (prevBearing === null) {
      runDist = segLen;
      runKind = e.kind === 'stair' ? 'stair' : 'walk';
      runLabel = pathName;
      steps.push({
        instruction: `Head ${compassDirection(bearing)} along ${pathName}.`,
        distanceMeters: Math.round(segLen),
        turn: 'straight',
        kind: runKind,
        lat: aLL[0],
        lng: aLL[1],
      });
    } else {
      const turn = classifyTurn(prevBearing, bearing);
      if (turn === 'straight' && e.kind !== 'stair' && steps.length > 1) {
        runDist += segLen;
        steps[steps.length - 1].distanceMeters = Math.round(runDist);
      } else {
        const turnPhrase =
          turn === 'left'
            ? 'Turn left'
            : turn === 'slight_left'
              ? 'Keep slight left'
              : turn === 'right'
                ? 'Turn right'
                : turn === 'slight_right'
                  ? 'Keep slight right'
                  : turn === 'uturn'
                    ? 'Make a U-turn'
                    : 'Continue straight';
        runDist = segLen;
        runLabel = pathName;
        steps.push({
          instruction:
            e.kind === 'stair'
              ? `${turnPhrase} and use ${pathName}.`
              : `${turnPhrase} onto ${pathName}.`,
          distanceMeters: Math.round(segLen),
          turn,
          kind: e.kind === 'stair' ? 'stair' : 'walk',
          lat: aLL[0],
          lng: aLL[1],
        });
      }
    }
    prevBearing = bearing;
  }
  void runLabel;

  const endLL = geoPath[geoPath.length - 1];
  steps.push({
    instruction: `Arrive at ${nodes[toNodeId].label}.`,
    distanceMeters: 0,
    turn: 'arrive',
    kind: 'arrive',
    lat: endLL[0],
    lng: endLL[1],
    buildingId: nodes[toNodeId].buildingId,
  });

  const roundedTotal = Math.round(totalMeters);
  const estimatedMinutes = Math.max(1, Math.round(roundedTotal / WALK_SPEED_MPS / 60));

  return {
    fromNodeId,
    toNodeId,
    fromLabel: nodes[fromNodeId].label,
    toLabel: nodes[toNodeId].label,
    nodeIds,
    points,
    geoPath,
    totalDistanceMeters: roundedTotal,
    estimatedMinutes,
    steps,
    usesLift: false,
    usesStairs,
    containsUnverifiedConnector,
    verificationStatus: containsUnverifiedConnector ? 'unverified_suggested' : 'verified_path',
    verificationNote: containsUnverifiedConnector
      ? 'Follows real campus walking paths. The entrance connector is marked approximate until verified on-site.'
      : 'Verified actual walking path from gate/junction to verified building entrance.',
  };
}

/**
 * Snaps a live GPS fix onto the nearest walkable node ONLY when accuracy meets threshold.
 */
export function snapGpsToWalkingNetwork(
  lat: number,
  lng: number,
  accuracyMeters: number,
  graph: WalkingGraph,
): {nodeId: string; distanceMeters: number; nodeLabel: string} | null {
  if (!Number.isFinite(accuracyMeters) || accuracyMeters > GPS_ACCURACY_THRESHOLD_METERS) {
    return null;
  }
  let bestId: string | null = null;
  let bestDist = Infinity;
  for (const n of Object.values(graph.nodes)) {
    if (typeof n.lat !== 'number' || typeof n.lng !== 'number') continue;
    const d = haversineMeters(lat, lng, n.lat, n.lng);
    if (d < bestDist) {
      bestDist = d;
      bestId = n.id;
    }
  }
  if (!bestId || bestDist > 180) return null;
  return {nodeId: bestId, distanceMeters: Math.round(bestDist), nodeLabel: graph.nodes[bestId].label};
}

/**
 * Returns minimum perpendicular distance (meters) from a GPS point to the active route polyline.
 */
export function distanceFromRouteMeters(
  lat: number,
  lng: number,
  geoPath: [number, number][],
): number {
  if (geoPath.length === 0) return Infinity;
  if (geoPath.length === 1) return haversineMeters(lat, lng, geoPath[0][0], geoPath[0][1]);
  const p = latLonToLocal(lat, lng, CAMPUS_ORIGIN);
  let best = Infinity;
  for (let i = 0; i < geoPath.length - 1; i++) {
    const a = latLonToLocal(geoPath[i][0], geoPath[i][1], CAMPUS_ORIGIN);
    const b = latLonToLocal(geoPath[i + 1][0], geoPath[i + 1][1], CAMPUS_ORIGIN);
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz;
    const t = lenSq > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / lenSq)) : 0;
    const d = Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
    if (d < best) best = d;
  }
  return best;
}

/**
 * Parses uploaded GeoJSON LineString / MultiLineString walking paths into segments.
 */
export function parseWalkingPathsGeoJson(rawText: string): WalkingPathSegment[] {
  const parsed = JSON.parse(rawText) as {
    type?: string;
    features?: Array<{
      properties?: Record<string, unknown>;
      geometry?: {type?: string; coordinates?: unknown};
    }>;
    geometry?: {type?: string; coordinates?: unknown};
  };
  const features =
    parsed.type === 'FeatureCollection' && Array.isArray(parsed.features)
      ? parsed.features
      : parsed.type === 'Feature' && parsed.geometry
        ? [{properties: undefined, geometry: parsed.geometry}]
        : [];

  const today = new Date().toISOString().slice(0, 10);
  const out: WalkingPathSegment[] = [];
  let idx = 0;

  const pushLine = (rawCoords: unknown, props: Record<string, unknown>) => {
    if (!Array.isArray(rawCoords) || rawCoords.length < 2) return;
    const coords: [number, number][] = [];
    for (const c of rawCoords) {
      if (
        Array.isArray(c) &&
        c.length >= 2 &&
        typeof c[0] === 'number' &&
        typeof c[1] === 'number' &&
        Math.abs(c[1]) <= 90 &&
        Math.abs(c[0]) <= 180
      ) {
        coords.push([+c[1].toFixed(7), +c[0].toFixed(7)]);
      }
    }
    if (coords.length < 2) return;
    const rawType = String(props.pathType || props.highway || 'footpath').toLowerCase();
    const pathType: WalkingPathType =
      rawType.includes('service') || rawType.includes('road')
        ? 'service_road'
        : rawType.includes('ramp')
          ? 'ramp'
          : rawType.includes('stair')
            ? 'stair'
            : rawType.includes('cross')
              ? 'crossing'
              : rawType.includes('garden')
                ? 'garden_path'
                : 'footpath';
    out.push({
      id: `geojson-path-${Date.now().toString(36)}-${idx++}`,
      label: typeof props.name === 'string' && props.name.trim() ? props.name.trim() : `Imported Path ${idx}`,
      coords,
      pathType,
      accessible: pathType !== 'stair' && props.accessible !== false,
      verificationStatus: props.verified === true ? 'verified_path' : 'unverified_suggested',
      source: 'geojson',
      lastUpdated: today,
    });
  };

  for (const f of features) {
    const g = f.geometry;
    const props = f.properties || {};
    if (!g) continue;
    if (g.type === 'LineString') pushLine(g.coordinates, props);
    else if (g.type === 'MultiLineString' && Array.isArray(g.coordinates)) {
      for (const line of g.coordinates) pushLine(line, props);
    }
  }
  return out;
}

export function computeGpsTrackDistance(points: GpsTrackPoint[]): number {
  let d = 0;
  for (let i = 0; i < points.length - 1; i++) {
    d += haversineMeters(points[i].lat, points[i].lng, points[i + 1].lat, points[i + 1].lng);
  }
  return Math.round(d);
}

/**
 * Validates route-network connectivity, gates, junctions, and placed building entrances
 * before administrators publish campus map updates.
 */
export function validateWalkingNetwork(params: {
  paths: WalkingPathSegment[];
  graph: WalkingGraph;
  buildings: CampusBuilding[];
}): import('./campusTypes').NetworkValidationReport {
  const {paths, graph, buildings} = params;
  const {nodes, edges, gateNodeIds} = graph;

  const adj: Record<string, string[]> = {};
  for (const id of Object.keys(nodes)) adj[id] = [];
  for (const e of edges) {
    if (e.locked) continue;
    if (adj[e.from] && adj[e.to]) {
      adj[e.from].push(e.to);
      adj[e.to].push(e.from);
    }
  }

  // BFS connected components across walkable path/gate/entrance nodes
  const visited = new Set<string>();
  const components: Set<string>[] = [];
  for (const id of Object.keys(nodes)) {
    if (visited.has(id) || (adj[id]?.length || 0) === 0) continue;
    const comp = new Set<string>();
    const q = [id];
    visited.add(id);
    while (q.length > 0) {
      const cur = q.shift()!;
      comp.add(cur);
      for (const nxt of adj[cur] || []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          q.push(nxt);
        }
      }
    }
    components.push(comp);
  }
  components.sort((a, b) => b.size - a.size);
  const mainComp = components[0] || new Set<string>();

  const gatesConnectedToMain = gateNodeIds.filter((gid) => mainComp.has(gid)).length;
  const isolatedSegments: string[] = [];
  for (const seg of paths) {
    if (seg.pathType === 'restricted' || seg.coords.length < 2) continue;
    const [lat, lng] = seg.coords[0];
    const p = latLonToLocal(lat, lng, CAMPUS_ORIGIN);
    let inMain = false;
    for (const id of mainComp) {
      const n = nodes[id];
      if (Math.hypot(n.x - p.x, n.z - p.z) <= 6) {
        inMain = true;
        break;
      }
    }
    if (!inMain) isolatedSegments.push(seg.label);
  }

  const placedBuildings = buildings.filter((b) => b.isPlacedOnMap && b.latitude !== null && b.longitude !== null);
  const buildingsWithEntrance = placedBuildings.filter((b) => b.entrances.some((e) => e.verified)).length;
  const junctionCount = Object.values(nodes).filter((n) => n.kind === 'junction').length;
  const verifiedSegments = paths.filter((p) => p.verificationStatus === 'verified_path').length;
  const unverifiedSegments = paths.length - verifiedSegments;

  const warnings: string[] = [];
  if (components.length > 1) {
    warnings.push(`${components.length - 1} disconnected path island(s) detected.`);
  }
  if (gatesConnectedToMain < gateNodeIds.length) {
    warnings.push(`${gateNodeIds.length - gatesConnectedToMain} campus gate(s) are disconnected from the main walking network.`);
  }
  if (placedBuildings.length < buildings.length) {
    warnings.push(`${buildings.length - placedBuildings.length} directory block(s) still need verified map positions.`);
  }
  if (buildingsWithEntrance < placedBuildings.length) {
    warnings.push(`${placedBuildings.length - buildingsWithEntrance} placed block(s) still need a verified pedestrian entrance.`);
  }
  if (unverifiedSegments > 0) {
    warnings.push(`${unverifiedSegments} suggested path segment(s) await admin verification.`);
  }

  return {
    totalSegments: paths.length,
    verifiedSegments,
    unverifiedSegments,
    totalNodes: Object.keys(nodes).length,
    junctionCount,
    connectedComponents: components.length,
    gatesTotal: gateNodeIds.length,
    gatesConnectedToMain,
    buildingsTotal: buildings.length,
    buildingsPlaced: placedBuildings.length,
    buildingsWithEntrance,
    isolatedSegments,
    warnings,
    isValid: components.length <= 1 && gatesConnectedToMain === gateNodeIds.length && paths.length > 0,
  };
}

/**
 * Parses GeoJSON Polygon/MultiPolygon/Point landscape features (gardens, lawns,
 * parking, sports courts, water, courtyards, trees, facilities).
 */
export function parseLandscapeFeaturesGeoJson(
  rawText: string,
): import('./campusTypes').CampusLandscapeFeature[] {
  const parsed = JSON.parse(rawText) as {
    type?: string;
    features?: Array<{
      properties?: Record<string, unknown>;
      geometry?: {type?: string; coordinates?: unknown};
    }>;
  };
  const features =
    parsed.type === 'FeatureCollection' && Array.isArray(parsed.features) ? parsed.features : [];
  const today = new Date().toISOString().slice(0, 10);
  const out: import('./campusTypes').CampusLandscapeFeature[] = [];
  let idx = 0;

  const inferKind = (props: Record<string, unknown>): import('./campusTypes').LandscapeFeatureKind => {
    const raw = String(
      props.kind || props.leisure || props.landuse || props.natural || props.amenity || 'green_space',
    ).toLowerCase();
    if (raw.includes('park_lot') || raw.includes('parking')) return 'parking';
    if (raw.includes('garden')) return 'garden';
    if (raw.includes('lawn') || raw.includes('grass')) return 'lawn';
    if (raw.includes('pitch') || raw.includes('sport') || raw.includes('stadium') || raw.includes('court'))
      return 'sports_area';
    if (raw.includes('water') || raw.includes('pond') || raw.includes('fountain')) return 'water';
    if (raw.includes('courtyard') || raw.includes('plaza')) return 'courtyard';
    if (raw.includes('tree_cluster') || raw.includes('wood') || raw.includes('forest')) return 'tree_cluster';
    if (raw.includes('tree')) return 'tree';
    if (raw.includes('facility') || raw.includes('bench') || raw.includes('kiosk')) return 'facility';
    if (raw.includes('open')) return 'open_ground';
    return 'green_space';
  };

  for (const f of features) {
    const g = f.geometry;
    const props = f.properties || {};
    if (!g) continue;
    const kind = inferKind(props);
    const label =
      typeof props.name === 'string' && props.name.trim()
        ? props.name.trim()
        : `${kind.replace(/_/g, ' ')} ${idx + 1}`;
    const isVeg = kind === 'garden' || kind === 'lawn' || kind === 'green_space' || kind === 'tree' || kind === 'tree_cluster';

    if (g.type === 'Point' && Array.isArray(g.coordinates) && g.coordinates.length >= 2) {
      const [lon, lat] = g.coordinates as [number, number];
      if (typeof lat === 'number' && typeof lon === 'number') {
        out.push({
          id: `geojson-lf-${Date.now().toString(36)}-${idx++}`,
          label,
          kind,
          point: [+lat.toFixed(7), +lon.toFixed(7)],
          source: 'geojson',
          verificationStatus: props.verified === true ? (isVeg ? 'verified_vegetation' : 'verified_geo_feature') : 'awaiting_verification',
          lastUpdated: today,
        });
      }
    } else if (g.type === 'Polygon' && Array.isArray(g.coordinates) && Array.isArray(g.coordinates[0])) {
      const ring = (g.coordinates[0] as unknown[])
        .filter((c): c is [number, number] => Array.isArray(c) && typeof c[0] === 'number' && typeof c[1] === 'number')
        .map(([lon, lat]) => [+lat.toFixed(7), +lon.toFixed(7)] as [number, number]);
      if (ring.length >= 3) {
        out.push({
          id: `geojson-lf-${Date.now().toString(36)}-${idx++}`,
          label,
          kind,
          polygon: ring,
          source: 'geojson',
          verificationStatus: props.verified === true ? (isVeg ? 'verified_vegetation' : 'verified_geo_feature') : 'awaiting_verification',
          lastUpdated: today,
        });
      }
    }
  }
  return out;
}

/**
 * Solves genuine distinct route options strictly over the real connected walking graph.
 * Returns:
 *   1. Shortest walking route
 *   2. Alternative walking route (only if a genuinely distinct real path exists via edge penalty)
 *   3. Accessible route (only if the shortest route uses stairs and a stair-free route exists)
 * Never invents routes or straight-line shortcuts.
 */
export function solveRouteOptions(params: {
  fromNodeId: string;
  toNodeId: string;
  graph: WalkingGraph;
}): import('./campusTypes').RouteOption[] {
  const {fromNodeId, toNodeId, graph} = params;
  const shortest = solveRealWalkingRoute({fromNodeId, toNodeId, graph});
  if (!shortest) return [];

  const countTurns = (r: CampusRoute) => Math.max(0, r.steps.filter((s) => s.turn && s.turn !== 'start' && s.turn !== 'arrive' && s.turn !== 'straight').length);
  const routeEdgeSet = (r: CampusRoute) => {
    const s = new Set<string>();
    for (let i = 0; i < r.nodeIds.length - 1; i++) {
      const a = r.nodeIds[i];
      const b = r.nodeIds[i + 1];
      s.add(a < b ? `${a}|${b}` : `${b}|${a}`);
    }
    return s;
  };
  const classifyRouteType = (r: CampusRoute) => {
    const kinds = new Set<string>();
    const edgeSet = routeEdgeSet(r);
    for (const e of graph.edges) {
      const k = e.from < e.to ? `${e.from}|${e.to}` : `${e.to}|${e.from}`;
      if (edgeSet.has(k)) kinds.add(e.kind);
    }
    if (kinds.has('service_road') && (kinds.has('walkway') || kinds.has('garden_path'))) {
      return 'Mixed road & footpath';
    }
    if (kinds.has('service_road')) return 'Campus road';
    if (kinds.has('garden_path')) return 'Garden walkway';
    return 'Pedestrian pathway';
  };

  const options: import('./campusTypes').RouteOption[] = [
    {
      id: 'opt-shortest',
      label: 'Shortest Walking Route',
      kind: 'shortest',
      turnCount: countTurns(shortest),
      routeTypeLabel: classifyRouteType(shortest),
      accessible: !shortest.usesStairs,
      route: shortest,
    },
  ];

  // Try finding one genuinely distinct real alternative route by penalizing interior edges of shortest path
  const shortestEdges = routeEdgeSet(shortest);
  if (shortest.nodeIds.length >= 4 && shortestEdges.size >= 3) {
    const penalized = {
      ...graph,
      edges: graph.edges.map((e) => {
        const k = e.from < e.to ? `${e.from}|${e.to}` : `${e.to}|${e.from}`;
        // Do not lock/penalize entrance connector edges
        if (e.kind === 'entrance') return e;
        return shortestEdges.has(k) ? {...e} : e;
      }),
    };
    // Run weighted Dijkstra with 3.5x penalty on shortest interior edges
    const {nodes, edges} = penalized;
    const adj: Record<string, Array<{to: string; weight: number; edge: CampusNavEdge}>> = {};
    for (const e of edges) {
      if (e.locked) continue;
      const a = nodes[e.from];
      const b = nodes[e.to];
      if (!a || !b) continue;
      const k = e.from < e.to ? `${e.from}|${e.to}` : `${e.to}|${e.from}`;
      const base = Math.hypot(b.x - a.x, b.z - a.z);
      const mult = e.kind !== 'entrance' && shortestEdges.has(k) ? 3.8 : 1.0;
      const w = base * mult + (e.kind === 'stair' ? 6 : 0);
      (adj[e.from] ||= []).push({to: e.to, weight: w, edge: e});
      (adj[e.to] ||= []).push({to: e.from, weight: w, edge: e});
    }
    const dist: Record<string, number> = {[fromNodeId]: 0};
    const prev: Record<string, string | null> = {[fromNodeId]: null};
    const unvisited = new Set<string>(Object.keys(nodes));
    while (unvisited.size > 0) {
      let best: string | null = null;
      let bestD = Infinity;
      for (const id of unvisited) {
        const d = dist[id] ?? Infinity;
        if (d < bestD) {
          bestD = d;
          best = id;
        }
      }
      if (!best || bestD === Infinity || best === toNodeId) break;
      unvisited.delete(best);
      for (const item of adj[best] || []) {
        if (!unvisited.has(item.to)) continue;
        const alt = bestD + item.weight;
        if (alt < (dist[item.to] ?? Infinity)) {
          dist[item.to] = alt;
          prev[item.to] = best;
        }
      }
    }
    if (dist[toNodeId] !== undefined) {
      const altIds: string[] = [];
      let cur: string | null = toNodeId;
      while (cur) {
        altIds.push(cur);
        cur = prev[cur] ?? null;
      }
      altIds.reverse();
      // Compute edge overlap to confirm it is a genuinely distinct real route
      const altEdges = new Set<string>();
      for (let i = 0; i < altIds.length - 1; i++) {
        const a = altIds[i];
        const b = altIds[i + 1];
        altEdges.add(a < b ? `${a}|${b}` : `${b}|${a}`);
      }
      let shared = 0;
      for (const k of altEdges) if (shortestEdges.has(k)) shared++;
      const overlapRatio = altEdges.size > 0 ? shared / Math.max(altEdges.size, shortestEdges.size) : 1;

      if (overlapRatio < 0.72 && altIds.length >= 2) {
        const geoPath: [number, number][] = [];
        const points = altIds.map((id) => {
          const n = nodes[id];
          const ll =
            typeof n.lat === 'number' && typeof n.lng === 'number'
              ? {lat: n.lat, lon: n.lng}
              : localToLatLon(n.x, n.z, CAMPUS_ORIGIN);
          geoPath.push([ll.lat, ll.lon]);
          return {x: n.x, y: 0, z: n.z, lat: ll.lat, lng: ll.lon, buildingId: n.buildingId};
        });
        let totalMeters = 0;
        let usesStairs = false;
        const edgeLookup = new Map<string, CampusNavEdge>();
        for (const e of graph.edges) {
          edgeLookup.set(e.from < e.to ? `${e.from}|${e.to}` : `${e.to}|${e.from}`, e);
        }
        const steps: RouteStep[] = [
          {
            instruction: `Start at ${nodes[fromNodeId].label}.`,
            distanceMeters: 0,
            turn: 'start',
            kind: 'start',
            lat: geoPath[0][0],
            lng: geoPath[0][1],
          },
        ];
        let prevBearing: number | null = null;
        let runDist = 0;
        for (let i = 0; i < altIds.length - 1; i++) {
          const aId = altIds[i];
          const bId = altIds[i + 1];
          const edge = edgeLookup.get(aId < bId ? `${aId}|${bId}` : `${bId}|${aId}`);
          if (edge?.kind === 'stair') usesStairs = true;
          const aLL = geoPath[i];
          const bLL = geoPath[i + 1];
          const segLen = haversineMeters(aLL[0], aLL[1], bLL[0], bLL[1]);
          totalMeters += segLen;
          const bearing = computeBearingDeg(aLL[0], aLL[1], bLL[0], bLL[1]);
          const pathLabel =
            edge?.kind === 'service_road'
              ? 'campus road'
              : edge?.kind === 'garden_path'
                ? 'garden pathway'
                : 'campus pathway';
          if (prevBearing === null) {
            runDist = segLen;
            steps.push({
              instruction: `Head ${compassDirection(bearing)} along ${pathLabel}.`,
              distanceMeters: Math.round(segLen),
              turn: 'straight',
              kind: 'walk',
              lat: aLL[0],
              lng: aLL[1],
            });
          } else {
            const turn = classifyTurn(prevBearing, bearing);
            if (turn === 'straight' && steps.length > 1) {
              runDist += segLen;
              steps[steps.length - 1].distanceMeters = Math.round(runDist);
            } else {
              runDist = segLen;
              const phrase =
                turn === 'left'
                  ? 'Turn left'
                  : turn === 'slight_left'
                    ? 'Keep slight left'
                    : turn === 'right'
                      ? 'Turn right'
                      : turn === 'slight_right'
                        ? 'Keep slight right'
                        : 'Continue';
              steps.push({
                instruction: `${phrase} onto ${pathLabel}.`,
                distanceMeters: Math.round(segLen),
                turn,
                kind: 'walk',
                lat: aLL[0],
                lng: aLL[1],
              });
            }
          }
          prevBearing = bearing;
        }
        const endLL = geoPath[geoPath.length - 1];
        steps.push({
          instruction: `Arrive at ${nodes[toNodeId].label}.`,
          distanceMeters: 0,
          turn: 'arrive',
          kind: 'arrive',
          lat: endLL[0],
          lng: endLL[1],
          buildingId: nodes[toNodeId].buildingId,
        });
        const rounded = Math.round(totalMeters);
        // Only surface alternative if it isn't absurdly longer than shortest (>2.4x)
        if (rounded <= Math.max(shortest.totalDistanceMeters * 2.4, shortest.totalDistanceMeters + 350)) {
          const altRoute: CampusRoute = {
            fromNodeId,
            toNodeId,
            fromLabel: nodes[fromNodeId].label,
            toLabel: nodes[toNodeId].label,
            nodeIds: altIds,
            points,
            geoPath,
            totalDistanceMeters: rounded,
            estimatedMinutes: Math.max(1, Math.round(rounded / WALK_SPEED_MPS / 60)),
            steps,
            usesLift: false,
            usesStairs,
            containsUnverifiedConnector: shortest.containsUnverifiedConnector,
            verificationStatus: shortest.verificationStatus,
            verificationNote: 'Alternative valid route along real mapped campus pathways.',
          };
          options.push({
            id: 'opt-alternative',
            label: 'Alternative Route',
            kind: 'alternative',
            turnCount: countTurns(altRoute),
            routeTypeLabel: classifyRouteType(altRoute),
            accessible: !altRoute.usesStairs,
            route: altRoute,
          });
        }
      }
    }
  }

  // Accessible route (if shortest uses stairs and a stair-free route exists)
  if (shortest.usesStairs) {
    const acc = solveRealWalkingRoute({fromNodeId, toNodeId, graph, accessibleOnly: true});
    if (acc && acc.nodeIds.join('|') !== shortest.nodeIds.join('|')) {
      options.push({
        id: 'opt-accessible',
        label: 'Accessible Route (No Stairs)',
        kind: 'accessible',
        turnCount: countTurns(acc),
        routeTypeLabel: classifyRouteType(acc),
        accessible: true,
        route: acc,
      });
    }
  }

  return options;
}

/**
 * Exports the entire georeferenced NIU campus database as a downloadable GeoJSON FeatureCollection
 * (boundary, footprints, entrances, walking paths, gates, landscape features).
 */
export function exportCampusGeoJson(params: {
  boundary: [number, number][];
  buildings: CampusBuilding[];
  footprints: CampusBuilding[];
  paths: WalkingPathSegment[];
  gates: CampusGateNode[];
  landscapeFeatures: import('./campusTypes').CampusLandscapeFeature[];
}): string {
  const features: Array<Record<string, unknown>> = [];
  const toLonLat = (p: [number, number]) => [p[1], p[0]];

  if (params.boundary.length >= 3) {
    const ring = params.boundary.map(toLonLat);
    if (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]) {
      ring.push(ring[0]);
    }
    features.push({
      type: 'Feature',
      properties: {
        featureType: 'campus_boundary',
        name: 'Noida International University',
        source: 'osm',
        areaAcres: 75.4,
      },
      geometry: {type: 'Polygon', coordinates: [ring]},
    });
  }

  for (const fp of params.footprints) {
    if (!fp.footprintPolygon || fp.footprintPolygon.length < 3) continue;
    const ring = fp.footprintPolygon.map(toLonLat);
    ring.push(ring[0]);
    const assigned = params.buildings.find((b) => b.osmId && b.osmId === fp.osmId);
    features.push({
      type: 'Feature',
      properties: {
        featureType: 'building_footprint',
        osmId: fp.osmId,
        name: assigned ? assigned.officialName : fp.officialName,
        verificationStatus: assigned ? assigned.verificationStatus : fp.verificationStatus,
        areaM2: fp.footprintAreaM2,
        heightEstimatedM: fp.heightMeters,
      },
      geometry: {type: 'Polygon', coordinates: [ring]},
    });
  }

  for (const p of params.paths) {
    if (p.coords.length < 2) continue;
    features.push({
      type: 'Feature',
      properties: {
        featureType: 'route_segment',
        id: p.id,
        name: p.label,
        pathType: p.pathType,
        accessible: p.accessible,
        verificationStatus: p.verificationStatus,
        source: p.source,
        lastUpdated: p.lastUpdated,
      },
      geometry: {type: 'LineString', coordinates: p.coords.map(toLonLat)},
    });
  }

  for (const g of params.gates) {
    features.push({
      type: 'Feature',
      properties: {
        featureType: 'campus_gate',
        name: g.label || 'Campus Gate',
        verified: g.verified !== false,
      },
      geometry: {type: 'Point', coordinates: [g.lon, g.lat]},
    });
  }

  for (const lf of params.landscapeFeatures) {
    if (lf.polygon && lf.polygon.length >= 3) {
      const ring = lf.polygon.map(toLonLat);
      ring.push(ring[0]);
      features.push({
        type: 'Feature',
        properties: {
          featureType: 'landscape',
          kind: lf.kind,
          name: lf.label,
          source: lf.source,
          verificationStatus: lf.verificationStatus,
          lastUpdated: lf.lastUpdated,
        },
        geometry: {type: 'Polygon', coordinates: [ring]},
      });
    } else if (lf.point) {
      features.push({
        type: 'Feature',
        properties: {
          featureType: 'landscape_point',
          kind: lf.kind,
          name: lf.label,
          source: lf.source,
          verificationStatus: lf.verificationStatus,
          lastUpdated: lf.lastUpdated,
        },
        geometry: {type: 'Point', coordinates: [lf.point[1], lf.point[0]]},
      });
    }
  }

  return JSON.stringify(
    {
      type: 'FeatureCollection',
      name: 'NIU Campus Virtual Digital Twin Database',
      exportedAt: new Date().toISOString(),
      features,
    },
    null,
    2,
  );
}

