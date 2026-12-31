import type {
  CampusBuilding,
  CampusGateNode,
  CampusLandscapeFeature,
  CampusMapOverlayConfig,
  CampusQRMarker,
  CampusRestrictedZone,
  CampusSuggestion,
  CustomCampusModelRecord,
  GpsTrackSubmission,
  OfflineCampusManifest,
  WalkingPathSegment,
} from './campusTypes';
import {CAMPUS_META} from './campusData';

const DB_NAME = 'obsidianx_campus_3d_v2';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const STORE_MODELS = 'models';

const KEY_MANIFEST = 'offline_manifest';
const KEY_CUSTOM_BUILDINGS = 'custom_buildings';
const KEY_WALKING_PATHS = 'walking_paths_v3';
const KEY_RESTRICTED_ZONES = 'restricted_zones_v3';
const KEY_GPS_TRACKS = 'gps_tracks_v3';
const KEY_CUSTOM_GATES = 'custom_gates_v3';
const KEY_LANDSCAPE_FEATURES = 'landscape_features_v4';
const KEY_MAP_OVERLAY = 'map_overlay_config';
const KEY_QR_MARKERS = 'qr_markers';
const KEY_FAVORITES = 'favorites';
const KEY_RECENTS = 'recents';
const KEY_SUGGESTIONS = 'suggestions';
const KEY_CURRENT_QR = 'current_qr_marker_id';
const KEY_FLOOR_PLANS = 'floor_plans';
const KEY_FOOTPRINT_NAMES = 'footprint_names_v1';
const KEY_NAMES_LOCKED = 'footprint_names_locked_v1';

export interface SavedFootprintMeta {
  name: string;
  floorCount?: number | null;
  updatedAt: number;
}

export interface CampusRecentEntry {
  id: string;
  label: string;
  buildingId: string;
  floorIndex?: number;
  roomId?: string;
  visitedAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) db.createObjectStore(STORE_KV);
      if (!db.objectStoreNames.contains(STORE_MODELS)) db.createObjectStore(STORE_MODELS);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function kvGet<T>(key: string): Promise<T | undefined> {
  try {
    const db = await openDb();
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return undefined;
  }
}

async function kvSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      const req = tx.objectStore(STORE_KV).put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // ignore storage quota errors cleanly
  }
}

export function createEmptyManifest(): OfflineCampusManifest {
  return {
    version: CAMPUS_META.version,
    lastUpdatedAt: 0,
    coreDownloaded: false,
    coreSizeBytes: 0,
    buildings: {},
  };
}

export async function loadOfflineManifest(): Promise<OfflineCampusManifest> {
  return (await kvGet<OfflineCampusManifest>(KEY_MANIFEST)) || createEmptyManifest();
}

export async function saveOfflineManifest(manifest: OfflineCampusManifest): Promise<void> {
  await kvSet(KEY_MANIFEST, manifest);
}

export async function downloadBuildingOffline(
  building: CampusBuilding,
): Promise<OfflineCampusManifest> {
  const serialized = JSON.stringify(building);
  const sizeBytes = new Blob([serialized]).size;
  await kvSet(`building_pkg:${building.id}`, serialized);

  const manifest = await loadOfflineManifest();
  manifest.buildings[building.id] = {
    buildingId: building.id,
    sizeBytes,
    downloadedAt: Date.now(),
    version: CAMPUS_META.version,
  };
  manifest.lastUpdatedAt = Date.now();
  await saveOfflineManifest(manifest);
  return manifest;
}

export async function removeBuildingOffline(buildingId: string): Promise<OfflineCampusManifest> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      const req = tx.objectStore(STORE_KV).delete(`building_pkg:${buildingId}`);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // ignore
  }
  const manifest = await loadOfflineManifest();
  delete manifest.buildings[buildingId];
  manifest.lastUpdatedAt = Date.now();
  await saveOfflineManifest(manifest);
  return manifest;
}

export async function downloadFullCampusOffline(
  buildings: CampusBuilding[],
  onProgress?: (pct: number, currentName: string) => void,
): Promise<OfflineCampusManifest> {
  const manifest = await loadOfflineManifest();
  const coreBlob = new Blob([JSON.stringify({meta: CAMPUS_META, count: buildings.length})]).size;
  await kvSet('campus_core_pkg', JSON.stringify(CAMPUS_META));
  manifest.coreDownloaded = true;
  manifest.coreSizeBytes = coreBlob;

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const serialized = JSON.stringify(b);
    const sizeBytes = new Blob([serialized]).size;
    await kvSet(`building_pkg:${b.id}`, serialized);
    manifest.buildings[b.id] = {
      buildingId: b.id,
      sizeBytes,
      downloadedAt: Date.now(),
      version: CAMPUS_META.version,
    };
    onProgress?.(Math.round(((i + 1) / Math.max(1, buildings.length)) * 100), b.shortName);
    await new Promise((r) => setTimeout(r, 25));
  }

  manifest.lastUpdatedAt = Date.now();
  await saveOfflineManifest(manifest);
  return manifest;
}

export async function saveCustomBuildings(buildings: CampusBuilding[]): Promise<void> {
  await kvSet(KEY_CUSTOM_BUILDINGS, buildings);
}

export async function loadCustomBuildings(): Promise<CampusBuilding[] | undefined> {
  return kvGet<CampusBuilding[]>(KEY_CUSTOM_BUILDINGS);
}

export async function clearCustomBuildings(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      const req = tx.objectStore(STORE_KV).delete(KEY_CUSTOM_BUILDINGS);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // ignore
  }
}

export async function saveMapOverlayConfig(overlay: CampusMapOverlayConfig | null): Promise<void> {
  await kvSet(KEY_MAP_OVERLAY, overlay);
}

export async function loadMapOverlayConfig(): Promise<CampusMapOverlayConfig | null> {
  return (await kvGet<CampusMapOverlayConfig | null>(KEY_MAP_OVERLAY)) ?? null;
}

export async function saveQrMarkers(markers: CampusQRMarker[]): Promise<void> {
  await kvSet(KEY_QR_MARKERS, markers);
}

export async function loadQrMarkers(): Promise<CampusQRMarker[] | undefined> {
  return kvGet<CampusQRMarker[]>(KEY_QR_MARKERS);
}

export async function saveCampusFavorites(ids: string[]): Promise<void> {
  await kvSet(KEY_FAVORITES, ids);
}

export async function loadCampusFavorites(): Promise<string[]> {
  return (await kvGet<string[]>(KEY_FAVORITES)) || [];
}

export async function saveCampusRecents(recents: CampusRecentEntry[]): Promise<void> {
  await kvSet(KEY_RECENTS, recents.slice(0, 12));
}

export async function loadCampusRecents(): Promise<CampusRecentEntry[]> {
  return (await kvGet<CampusRecentEntry[]>(KEY_RECENTS)) || [];
}

export async function saveCampusSuggestions(suggestions: CampusSuggestion[]): Promise<void> {
  await kvSet(KEY_SUGGESTIONS, suggestions);
}

export async function loadCampusSuggestions(): Promise<CampusSuggestion[]> {
  return (await kvGet<CampusSuggestion[]>(KEY_SUGGESTIONS)) || [];
}

export async function saveCurrentQrMarkerId(id: string | null): Promise<void> {
  await kvSet(KEY_CURRENT_QR, id);
}

export async function loadCurrentQrMarkerId(): Promise<string | null> {
  return (await kvGet<string | null>(KEY_CURRENT_QR)) ?? null;
}

export async function saveFloorPlanImage(floorId: string, dataUrl: string): Promise<void> {
  const map = (await kvGet<Record<string, string>>(KEY_FLOOR_PLANS)) || {};
  map[floorId] = dataUrl;
  await kvSet(KEY_FLOOR_PLANS, map);
}

export async function loadFloorPlanImages(): Promise<Record<string, string>> {
  return (await kvGet<Record<string, string>>(KEY_FLOOR_PLANS)) || {};
}

export async function saveWalkingPaths(paths: WalkingPathSegment[]): Promise<void> {
  await kvSet(KEY_WALKING_PATHS, paths);
}

export async function loadWalkingPaths(): Promise<WalkingPathSegment[] | undefined> {
  return kvGet<WalkingPathSegment[]>(KEY_WALKING_PATHS);
}

export async function saveRestrictedZones(zones: CampusRestrictedZone[]): Promise<void> {
  await kvSet(KEY_RESTRICTED_ZONES, zones);
}

export async function loadRestrictedZones(): Promise<CampusRestrictedZone[]> {
  return (await kvGet<CampusRestrictedZone[]>(KEY_RESTRICTED_ZONES)) || [];
}

export async function saveGpsTracks(tracks: GpsTrackSubmission[]): Promise<void> {
  await kvSet(KEY_GPS_TRACKS, tracks);
}

export async function loadGpsTracks(): Promise<GpsTrackSubmission[]> {
  return (await kvGet<GpsTrackSubmission[]>(KEY_GPS_TRACKS)) || [];
}

export async function saveCustomGates(gates: CampusGateNode[]): Promise<void> {
  await kvSet(KEY_CUSTOM_GATES, gates);
}

export async function loadCustomGates(): Promise<CampusGateNode[] | undefined> {
  return kvGet<CampusGateNode[]>(KEY_CUSTOM_GATES);
}

export async function saveLandscapeFeatures(features: CampusLandscapeFeature[]): Promise<void> {
  await kvSet(KEY_LANDSCAPE_FEATURES, features);
}

export async function loadLandscapeFeatures(): Promise<CampusLandscapeFeature[] | undefined> {
  return kvGet<CampusLandscapeFeature[]>(KEY_LANDSCAPE_FEATURES);
}

export async function saveOfflineWalkingNetwork(
  paths: WalkingPathSegment[],
  gates: CampusGateNode[],
  buildings: CampusBuilding[],
): Promise<OfflineCampusManifest> {
  const payload = JSON.stringify({meta: CAMPUS_META, paths, gates, buildings});
  const sizeBytes = new Blob([payload]).size;
  await kvSet('offline_walking_network_v3', payload);
  const manifest = await loadOfflineManifest();
  manifest.coreDownloaded = true;
  manifest.coreSizeBytes = sizeBytes;
  manifest.pathCount = paths.length;
  manifest.gateCount = gates.length;
  manifest.lastUpdatedAt = Date.now();
  await saveOfflineManifest(manifest);
  return manifest;
}

export async function saveCustomGlbModel(record: CustomCampusModelRecord): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MODELS, 'readwrite');
    const req = tx.objectStore(STORE_MODELS).put(record, record.buildingId);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function loadCustomGlbModel(
  buildingId: string,
): Promise<CustomCampusModelRecord | undefined> {
  try {
    const db = await openDb();
    return await new Promise<CustomCampusModelRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_MODELS, 'readonly');
      const req = tx.objectStore(STORE_MODELS).get(buildingId);
      req.onsuccess = () => resolve(req.result as CustomCampusModelRecord | undefined);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return undefined;
  }
}

export async function listCustomGlbIds(): Promise<string[]> {
  try {
    const db = await openDb();
    return await new Promise<string[]>((resolve, reject) => {
      const tx = db.transaction(STORE_MODELS, 'readonly');
      const req = tx.objectStore(STORE_MODELS).getAllKeys();
      req.onsuccess = () => resolve((req.result as string[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getStorageQuotaInfo(): Promise<{
  usageBytes: number;
  quotaBytes: number;
  availableBytes: number;
}> {
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      const usage = est.usage || 0;
      const quota = est.quota || 0;
      return {
        usageBytes: usage,
        quotaBytes: quota,
        availableBytes: quota > 0 ? Math.max(0, quota - usage) : 0,
      };
    }
  } catch {
    // ignore
  }
  return {usageBytes: 0, quotaBytes: 0, availableBytes: 0};
}

export async function loadFootprintNames(): Promise<Record<number, SavedFootprintMeta>> {
  return (await kvGet<Record<number, SavedFootprintMeta>>(KEY_FOOTPRINT_NAMES)) || {};
}

export async function saveFootprintNames(
  map: Record<number, SavedFootprintMeta>,
): Promise<void> {
  await kvSet(KEY_FOOTPRINT_NAMES, map);
}

export async function loadFootprintNamesLocked(): Promise<boolean> {
  return Boolean(await kvGet<boolean>(KEY_NAMES_LOCKED));
}

export async function saveFootprintNamesLocked(locked: boolean): Promise<void> {
  await kvSet(KEY_NAMES_LOCKED, locked);
}

