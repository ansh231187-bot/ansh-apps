/**
 * Real WGS84 <-> local tangent-plane metric projection centered on the
 * verified Noida International University OpenStreetMap campus bounds
 * (way #977331672).
 *
 * Coordinate convention:
 *   +X = East  (meters)
 *   -Z = North (meters)  -> so +Z = South, matching Three.js right-handed top-down north-up
 */
export interface GeoPoint {
  lat: number;
  lon: number;
}

export interface LocalPoint {
  x: number;
  z: number;
}

export interface GeoBounds {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}

export const METERS_PER_DEG_LAT = 111_320;

export function latLonToLocal(lat: number, lon: number, origin: GeoPoint): LocalPoint {
  const cosLat = Math.cos((origin.lat * Math.PI) / 180);
  const x = (lon - origin.lon) * cosLat * METERS_PER_DEG_LAT;
  const z = -(lat - origin.lat) * METERS_PER_DEG_LAT;
  return {x, z};
}

export function localToLatLon(x: number, z: number, origin: GeoPoint): GeoPoint {
  const cosLat = Math.cos((origin.lat * Math.PI) / 180);
  const lat = origin.lat - z / METERS_PER_DEG_LAT;
  const lon = origin.lon + x / (cosLat * METERS_PER_DEG_LAT);
  return {lat, lon};
}

export function distanceMetersLatLon(a: GeoPoint, b: GeoPoint): number {
  const R = 6_371_000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function computePolygonCentroidLatLon(ring: [number, number][]): GeoPoint {
  if (ring.length === 0) return {lat: 0, lon: 0};
  const last = ring[ring.length - 1];
  const pts =
    ring.length > 2 && last[0] === ring[0][0] && last[1] === ring[0][1]
      ? ring.slice(0, -1)
      : ring;
  const lat = pts.reduce((sum, p) => sum + p[0], 0) / pts.length;
  const lon = pts.reduce((sum, p) => sum + p[1], 0) / pts.length;
  return {lat: +lat.toFixed(7), lon: +lon.toFixed(7)};
}

export function computePolygonAreaM2(ring: [number, number][], origin: GeoPoint): number {
  if (ring.length < 3) return 0;
  const pts = ring.map(([lat, lon]) => latLonToLocal(lat, lon, origin));
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.z - b.x * a.z;
  }
  return Math.round(Math.abs(sum) / 2);
}

export function computeLocalBounds(ring: [number, number][], origin: GeoPoint): {
  width: number;
  depth: number;
  centerX: number;
  centerZ: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
} {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [lat, lon] of ring) {
    const p = latLonToLocal(lat, lon, origin);
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  if (!Number.isFinite(minX)) {
    return {width: 0, depth: 0, centerX: 0, centerZ: 0, minX: 0, maxX: 0, minZ: 0, maxZ: 0};
  }
  return {
    width: Math.max(1, maxX - minX),
    depth: Math.max(1, maxZ - minZ),
    centerX: (minX + maxX) / 2,
    centerZ: (minZ + maxZ) / 2,
    minX,
    maxX,
    minZ,
    maxZ,
  };
}

export function closestPointOnRingLocal(
  target: LocalPoint,
  ring: [number, number][],
  origin: GeoPoint,
): LocalPoint {
  if (ring.length === 0) return target;
  let best: LocalPoint = latLonToLocal(ring[0][0], ring[0][1], origin);
  let bestDistSq = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = latLonToLocal(ring[i][0], ring[i][1], origin);
    const b = latLonToLocal(ring[(i + 1) % ring.length][0], ring[(i + 1) % ring.length][1], origin);
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz;
    let t = lenSq > 0 ? ((target.x - a.x) * dx + (target.z - a.z) * dz) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    const px = a.x + t * dx;
    const pz = a.z + t * dz;
    const dSq = (px - target.x) ** 2 + (pz - target.z) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = {x: px, z: pz};
    }
  }
  return best;
}

export interface CalibratedOverlayPlacement {
  centerX: number;
  centerZ: number;
  widthMeters: number;
  depthMeters: number;
  rotationY: number;
}

/**
 * Computes exact Three.js ground plane placement for an uploaded official campus
 * map image using two known reference anchor points (image UV fraction 0..1 <-> WGS84 lat/lon).
 *
 * imageU goes Left(0) -> Right(1), imageV goes Top(0) -> Bottom(1).
 */
export function computeTwoPointCalibration(
  anchor1: {u: number; v: number; lat: number; lon: number},
  anchor2: {u: number; v: number; lat: number; lon: number},
  imageAspect: number, // naturalWidth / naturalHeight
  origin: GeoPoint,
): CalibratedOverlayPlacement | null {
  const p1 = latLonToLocal(anchor1.lat, anchor1.lon, origin);
  const p2 = latLonToLocal(anchor2.lat, anchor2.lon, origin);
  const worldDx = p2.x - p1.x;
  const worldDz = p2.z - p1.z;
  const worldDist = Math.hypot(worldDx, worldDz);
  if (worldDist < 5 || !Number.isFinite(imageAspect) || imageAspect <= 0) return null;

  const imgDu = anchor2.u - anchor1.u;
  const imgDv = anchor2.v - anchor1.v;
  // Normalize image delta into aspect-corrected plane units (height = 1, width = aspect)
  const planeDx = imgDu * imageAspect;
  const planeDz = imgDv;
  const planeDist = Math.hypot(planeDx, planeDz);
  if (planeDist < 0.02) return null;

  const scale = worldDist / planeDist;
  const widthMeters = scale * imageAspect;
  const depthMeters = scale;

  const worldAngle = Math.atan2(worldDz, worldDx);
  const planeAngle = Math.atan2(planeDz, planeDx);
  // In Three.js rotating a horizontal plane around +Y by theta rotates +X toward -Z
  const rotationY = -(worldAngle - planeAngle);

  // Midpoint anchor mapping -> compute center of image in world space
  const midLocalX = (anchor1.u - 0.5) * widthMeters;
  const midLocalZ = (anchor1.v - 0.5) * depthMeters;
  const cosR = Math.cos(worldAngle - planeAngle);
  const sinR = Math.sin(worldAngle - planeAngle);
  const rotX = midLocalX * cosR - midLocalZ * sinR;
  const rotZ = midLocalX * sinR + midLocalZ * cosR;

  return {
    centerX: p1.x - rotX,
    centerZ: p1.z - rotZ,
    widthMeters,
    depthMeters,
    rotationY,
  };
}

/**
 * Web Mercator tile indices for georeferenced satellite / OSM base maps.
 */
export function latLonToTileXY(lat: number, lon: number, zoom: number): {x: number; y: number} {
  const n = 2 ** zoom;
  const x = Math.floor(((lon + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  return {x, y};
}

export function tileXYToLatLon(x: number, y: number, zoom: number): GeoPoint {
  const n = 2 ** zoom;
  const lon = (x / n) * 360 - 180;
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n)));
  return {lat: (latRad * 180) / Math.PI, lon};
}

/**
 * Parses uploaded GeoJSON Polygon / FeatureCollection into normalized [lat, lon][] rings.
 * Standard GeoJSON stores [lon, lat], so this swaps axes cleanly.
 */
export interface ParsedGeoJsonFootprint {
  name?: string;
  osmId?: number;
  floorCount?: number | null;
  polygon: [number, number][];
}

export function parseFootprintsGeoJson(rawText: string): ParsedGeoJsonFootprint[] {
  const parsed = JSON.parse(rawText) as {
    type?: string;
    features?: Array<{
      properties?: Record<string, unknown>;
      geometry?: {type?: string; coordinates?: unknown};
    }>;
    geometry?: {type?: string; coordinates?: unknown};
    coordinates?: unknown;
  };
  const features: Array<{
    properties?: Record<string, unknown>;
    geometry?: {type?: string; coordinates?: unknown};
  }> =
    parsed.type === 'FeatureCollection' && Array.isArray(parsed.features)
      ? parsed.features
      : parsed.type === 'Feature' && parsed.geometry
        ? [{properties: undefined, geometry: parsed.geometry}]
        : parsed.type === 'Polygon' || parsed.type === 'MultiPolygon'
          ? [{geometry: {type: parsed.type, coordinates: parsed.coordinates}}]
          : [];

  const results: ParsedGeoJsonFootprint[] = [];
  for (const f of features) {
    const geom = f.geometry;
    if (!geom) continue;
    const props = f.properties || {};
    const name = typeof props.name === 'string' && props.name.trim() ? props.name.trim() : undefined;
    const levelsRaw = props['building:levels'] ?? props.levels ?? props.floors;
    const floorCount =
      typeof levelsRaw === 'number'
        ? levelsRaw
        : typeof levelsRaw === 'string' && Number.isFinite(Number(levelsRaw))
          ? Number(levelsRaw)
          : null;

    const pushRing = (ring: unknown) => {
      if (!Array.isArray(ring) || ring.length < 3) return;
      const converted: [number, number][] = [];
      for (const coord of ring) {
        if (
          Array.isArray(coord) &&
          coord.length >= 2 &&
          typeof coord[0] === 'number' &&
          typeof coord[1] === 'number' &&
          Math.abs(coord[1]) <= 90 &&
          Math.abs(coord[0]) <= 180
        ) {
          converted.push([+coord[1].toFixed(7), +coord[0].toFixed(7)]);
        }
      }
      if (converted.length >= 3) {
        results.push({name, floorCount, polygon: converted});
      }
    };

    if (geom.type === 'Polygon' && Array.isArray(geom.coordinates)) {
      pushRing(geom.coordinates[0]);
    } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
      for (const poly of geom.coordinates) {
        if (Array.isArray(poly)) pushRing(poly[0]);
      }
    }
  }
  return results;
}
