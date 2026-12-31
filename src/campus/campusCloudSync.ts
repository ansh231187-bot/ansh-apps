import type {User} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {auth, db, handleFirestoreError, OperationType} from '../lib/firebase';
import type {SavedFootprintMeta} from './campusStorage';

export const CAMPUS_ADMIN_EMAIL = 'ansh231187@gmail.com';
export const CAMPUS_BUILDINGS_COLLECTION = 'campusBuildings';
export const CAMPUS_CONFIG_COLLECTION = 'campusConfig';
export const CAMPUS_LOCK_DOC_ID = 'namesLock';

const MAX_NAME_LEN = 80;
const OSM_ID_RE = /^[0-9]{1,24}$/;

export interface CloudCampusNamesResult {
  names: Record<number, SavedFootprintMeta>;
  locked: boolean;
  hasCloudData: boolean;
}

export function isCampusAdminUser(user: User | null | undefined): boolean {
  if (!user) return false;
  return user.emailVerified === true && (user.email || '').trim().toLowerCase() === CAMPUS_ADMIN_EMAIL;
}

function isOfflineOrNetworkError(error: unknown): boolean {
  if (!error) return false;
  const msg = error instanceof Error ? error.message : String(error);
  const code = (error as {code?: string})?.code || '';
  return (
    code === 'unavailable' ||
    code === 'failed-precondition' ||
    /offline|unavailable|network|fetch|client is offline/i.test(msg)
  );
}

function sanitizeOsmId(osmId: number | string): string | null {
  const s = String(osmId).trim();
  return OSM_ID_RE.test(s) ? s : null;
}

function sanitizeBuildingName(raw: string): string {
  return raw.trim().slice(0, MAX_NAME_LEN);
}

function sanitizeFloorCount(raw: number | null | undefined): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
  return Math.max(1, Math.min(20, Math.round(raw)));
}

/**
 * Fetches public non-PII campus building names and the global lock flag from Firestore.
 * Returns null when offline so the caller seamlessly falls back to the IndexedDB cache.
 */
export async function fetchCloudCampusNames(): Promise<CloudCampusNamesResult | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  let locked = false;
  let hasCloudData = false;
  const names: Record<number, SavedFootprintMeta> = {};

  try {
    const lockRef = doc(db, CAMPUS_CONFIG_COLLECTION, CAMPUS_LOCK_DOC_ID);
    const lockSnap = await getDoc(lockRef);
    if (lockSnap.exists()) {
      hasCloudData = true;
      locked = Boolean(lockSnap.data()?.locked);
    }
  } catch (error) {
    if (isOfflineOrNetworkError(error)) return null;
    handleFirestoreError(error, OperationType.GET, `${CAMPUS_CONFIG_COLLECTION}/${CAMPUS_LOCK_DOC_ID}`);
  }

  try {
    const q = query(
      collection(db, CAMPUS_BUILDINGS_COLLECTION),
      where('publicVisible', '==', true),
      limit(50),
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      hasCloudData = true;
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const osmIdStr = sanitizeOsmId(d.osmId ?? docSnap.id);
        const name = typeof d.name === 'string' ? sanitizeBuildingName(d.name) : '';
        if (!osmIdStr || !name) return;
        const osmNum = Number(osmIdStr);
        const floorCount = sanitizeFloorCount(typeof d.floorCount === 'number' ? d.floorCount : undefined);
        const updatedAt =
          d.updatedAt && typeof d.updatedAt.toMillis === 'function'
            ? d.updatedAt.toMillis()
            : Date.now();
        names[osmNum] = {
          name,
          floorCount: floorCount ?? null,
          updatedAt,
        };
      });
    }
  } catch (error) {
    if (isOfflineOrNetworkError(error)) return null;
    handleFirestoreError(error, OperationType.LIST, CAMPUS_BUILDINGS_COLLECTION);
  }

  return {names, locked, hasCloudData};
}

/**
 * Admin-only: saves one building name to Firestore so every device sees it.
 */
export async function saveCloudBuildingName(
  osmId: number,
  meta: SavedFootprintMeta,
): Promise<void> {
  const user = auth.currentUser;
  if (!isCampusAdminUser(user) || !user) {
    throw new Error('Only the verified campus owner can save building names globally.');
  }
  const osmIdStr = sanitizeOsmId(osmId);
  const name = sanitizeBuildingName(meta.name);
  if (!osmIdStr || !name) return;

  const floorCount = sanitizeFloorCount(meta.floorCount);
  const payload: Record<string, unknown> = {
    osmId: osmIdStr,
    name,
    publicVisible: true,
    updatedBy: user.uid,
    updatedAt: serverTimestamp(),
  };
  if (floorCount !== undefined) {
    payload.floorCount = floorCount;
  }

  const path = `${CAMPUS_BUILDINGS_COLLECTION}/${osmIdStr}`;
  try {
    await setDoc(doc(db, CAMPUS_BUILDINGS_COLLECTION, osmIdStr), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Admin-only: deletes one building name from Firestore.
 */
export async function deleteCloudBuildingName(osmId: number): Promise<void> {
  const user = auth.currentUser;
  if (!isCampusAdminUser(user)) {
    throw new Error('Only the verified campus owner can clear global building names.');
  }
  const osmIdStr = sanitizeOsmId(osmId);
  if (!osmIdStr) return;

  const path = `${CAMPUS_BUILDINGS_COLLECTION}/${osmIdStr}`;
  try {
    await deleteDoc(doc(db, CAMPUS_BUILDINGS_COLLECTION, osmIdStr));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Admin-only: atomically publishes all local named buildings AND sets the global lock flag.
 */
export async function publishAllAndLockCloudNames(
  namesMap: Record<number, SavedFootprintMeta>,
  locked: boolean,
): Promise<number> {
  const user = auth.currentUser;
  if (!isCampusAdminUser(user) || !user) {
    throw new Error('Only the verified campus owner can publish and lock building names.');
  }

  const batch = writeBatch(db);
  let count = 0;

  for (const [k, v] of Object.entries(namesMap)) {
    const osmIdStr = sanitizeOsmId(k);
    const name = typeof v?.name === 'string' ? sanitizeBuildingName(v.name) : '';
    if (!osmIdStr || !name) continue;
    const floorCount = sanitizeFloorCount(v.floorCount);
    const payload: Record<string, unknown> = {
      osmId: osmIdStr,
      name,
      publicVisible: true,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    };
    if (floorCount !== undefined) {
      payload.floorCount = floorCount;
    }
    batch.set(doc(db, CAMPUS_BUILDINGS_COLLECTION, osmIdStr), payload);
    count++;
  }

  batch.set(doc(db, CAMPUS_CONFIG_COLLECTION, CAMPUS_LOCK_DOC_ID), {
    configId: CAMPUS_LOCK_DOC_ID,
    locked,
    updatedBy: user.uid,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${CAMPUS_CONFIG_COLLECTION}/${CAMPUS_LOCK_DOC_ID}`);
  }
  return count;
}

/**
 * Admin-only: toggles the global lock flag without overwriting building docs.
 */
export async function setCloudNamesLock(locked: boolean): Promise<void> {
  const user = auth.currentUser;
  if (!isCampusAdminUser(user) || !user) {
    throw new Error('Only the verified campus owner can lock or unlock building names.');
  }
  const path = `${CAMPUS_CONFIG_COLLECTION}/${CAMPUS_LOCK_DOC_ID}`;
  try {
    await setDoc(doc(db, CAMPUS_CONFIG_COLLECTION, CAMPUS_LOCK_DOC_ID), {
      configId: CAMPUS_LOCK_DOC_ID,
      locked,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
