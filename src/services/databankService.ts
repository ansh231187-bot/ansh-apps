import type {
  DataBankFileMeta,
  DataBankFolder,
  StorageEstimateInfo,
  TransferCheckpoint,
  TransferHistoryEntry,
} from '../types';
import {
  DB_NAME,
  KEY_STORE,
  decryptBytes,
  encryptBytes,
  getOrCreateVaultKey,
  sha256Hex,
} from './cryptoService';
import {classifyMimeType, sanitizeFileName} from '../utils/format';

const DB_VERSION = 1;
const STORE_FILES = 'files';
const STORE_FOLDERS = 'folders';
const STORE_TRANSFERS = 'transfers';
const STORE_HISTORY = 'history';
const STORE_CHUNKS = 'transfer_chunks';

interface StoredEncryptedFile extends DataBankFileMeta {
  iv: Uint8Array;
  ciphertext: ArrayBuffer;
}

interface StoredChunkRecord {
  key: string;
  transferId: string;
  index: number;
  data: ArrayBuffer;
}

export const SYSTEM_FOLDERS: DataBankFolder[] = [
  {id: 'all', name: 'All Files', createdAt: 0, system: true},
  {id: 'videos', name: 'Received Videos', createdAt: 1, system: true},
  {id: 'images', name: 'Images', createdAt: 2, system: true},
  {id: 'documents', name: 'Documents & PDFs', createdAt: 3, system: true},
  {id: 'audio', name: 'Audio', createdAt: 4, system: true},
  {id: 'other', name: 'Other Files', createdAt: 5, system: true},
];

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDataBank(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(KEY_STORE)) {
        db.createObjectStore(KEY_STORE);
      }
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        const filesStore = db.createObjectStore(STORE_FILES, {keyPath: 'id'});
        filesStore.createIndex('folderId', 'folderId', {unique: false});
        filesStore.createIndex('createdAt', 'createdAt', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORE_FOLDERS)) {
        db.createObjectStore(STORE_FOLDERS, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORE_TRANSFERS)) {
        db.createObjectStore(STORE_TRANSFERS, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORE_HISTORY)) {
        db.createObjectStore(STORE_HISTORY, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORE_CHUNKS)) {
        const chunksStore = db.createObjectStore(STORE_CHUNKS, {keyPath: 'key'});
        chunksStore.createIndex('transferId', 'transferId', {unique: false});
      }
    };

    req.onsuccess = () => {
      const db = req.result;
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });

  return dbPromise;
}

function defaultFolderForMime(mimeType: string, fileName: string): string {
  const c = classifyMimeType(mimeType, fileName);
  if (c.isVideo) return 'videos';
  if (c.isImage) return 'images';
  if (c.isAudio) return 'audio';
  if (c.isPdf || mimeType.includes('document') || mimeType.includes('text/') || /\.(docx?|pptx?|xlsx?|txt|csv|md)$/i.test(fileName)) {
    return 'documents';
  }
  return 'other';
}

export async function saveEncryptedFile(params: {
  name: string;
  mimeType: string;
  bytes: ArrayBuffer;
  sourcePeerName: string;
  sourceKind?: 'local-upload' | 'peer-transfer' | 'web-download';
  folderId?: string;
  sha256?: string;
  thumbnailDataUrl?: string;
  id?: string;
}): Promise<DataBankFileMeta> {
  const db = await openDataBank();
  const key = await getOrCreateVaultKey(db);
  const safeName = sanitizeFileName(params.name);
  const mime = params.mimeType || 'application/octet-stream';
  const classification = classifyMimeType(mime, safeName);
  const folderId = params.folderId || defaultFolderForMime(mime, safeName);
  const digest = params.sha256 || (await sha256Hex(params.bytes));
  const {iv, ciphertext} = await encryptBytes(key, params.bytes);

  const inferredKind: 'local-upload' | 'peer-transfer' | 'web-download' =
    params.sourceKind ??
    (params.sourcePeerName === 'This device' ? 'local-upload' : 'peer-transfer');

  const id = params.id || `file-${crypto.randomUUID()}`;
  const record: StoredEncryptedFile = {
    id,
    name: safeName,
    mimeType: mime,
    size: params.bytes.byteLength,
    folderId,
    isVideo: classification.isVideo,
    isImage: classification.isImage,
    isAudio: classification.isAudio,
    isPdf: classification.isPdf,
    sha256: digest,
    sourcePeerName: params.sourcePeerName,
    sourceKind: inferredKind,
    encrypted: true,
    encryptionAlgorithm: 'AES-256-GCM',
    createdAt: Date.now(),
    thumbnailDataUrl: params.thumbnailDataUrl,
    iv,
    ciphertext,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readwrite');
    tx.objectStore(STORE_FILES).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  const {iv: _iv, ciphertext: _ct, ...meta} = record;
  return meta;
}

export async function listDataBankFiles(): Promise<DataBankFileMeta[]> {
  const db = await openDataBank();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readonly');
    const req = tx.objectStore(STORE_FILES).getAll();
    req.onsuccess = () => {
      const items = (req.result as StoredEncryptedFile[]).map(({iv: _iv, ciphertext: _ct, ...meta}) => meta);
      items.sort((a, b) => b.createdAt - a.createdAt);
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function decryptDataBankFile(fileId: string): Promise<{meta: DataBankFileMeta; blob: Blob}> {
  const db = await openDataBank();
  const key = await getOrCreateVaultKey(db);

  const record = await new Promise<StoredEncryptedFile | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readonly');
    const req = tx.objectStore(STORE_FILES).get(fileId);
    req.onsuccess = () => resolve(req.result as StoredEncryptedFile | undefined);
    req.onerror = () => reject(req.error);
  });

  if (!record) {
    throw new Error('File not found in encrypted DataBank.');
  }

  const plaintext = await decryptBytes(key, record.iv, record.ciphertext);
  const {iv: _iv, ciphertext: _ct, ...meta} = record;
  return {
    meta,
    blob: new Blob([plaintext], {type: record.mimeType || 'application/octet-stream'}),
  };
}

export async function moveFileToFolder(fileId: string, folderId: string): Promise<void> {
  const db = await openDataBank();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readwrite');
    const store = tx.objectStore(STORE_FILES);
    const req = store.get(fileId);
    req.onsuccess = () => {
      const rec = req.result as StoredEncryptedFile | undefined;
      if (rec) {
        rec.folderId = folderId;
        store.put(rec);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteDataBankFile(fileId: string): Promise<void> {
  const db = await openDataBank();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readwrite');
    tx.objectStore(STORE_FILES).delete(fileId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listCustomFolders(): Promise<DataBankFolder[]> {
  const db = await openDataBank();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FOLDERS, 'readonly');
    const req = tx.objectStore(STORE_FOLDERS).getAll();
    req.onsuccess = () => {
      const rows = (req.result as DataBankFolder[]).sort((a, b) => a.createdAt - b.createdAt);
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function createCustomFolder(name: string): Promise<DataBankFolder> {
  const cleanName = name.replace(/[\u0000-\u001F<>]/g, '').trim().slice(0, 32);
  if (!cleanName) throw new Error('Folder name cannot be empty.');
  const folder: DataBankFolder = {
    id: `fld-${crypto.randomUUID().slice(0, 8)}`,
    name: cleanName,
    createdAt: Date.now(),
  };
  const db = await openDataBank();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_FOLDERS, 'readwrite');
    tx.objectStore(STORE_FOLDERS).put(folder);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return folder;
}

export async function deleteCustomFolder(folderId: string): Promise<void> {
  const db = await openDataBank();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_FOLDERS, STORE_FILES], 'readwrite');
    tx.objectStore(STORE_FOLDERS).delete(folderId);
    const filesStore = tx.objectStore(STORE_FILES);
    const idx = filesStore.index('folderId');
    const cursorReq = idx.openCursor(IDBKeyRange.only(folderId));
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        const rec = cursor.value as StoredEncryptedFile;
        rec.folderId = defaultFolderForMime(rec.mimeType, rec.name);
        cursor.update(rec);
        cursor.continue();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveTransferCheckpoint(cp: TransferCheckpoint): Promise<void> {
  const db = await openDataBank();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_TRANSFERS, 'readwrite');
    tx.objectStore(STORE_TRANSFERS).put(cp);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listTransferCheckpoints(): Promise<TransferCheckpoint[]> {
  const db = await openDataBank();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TRANSFERS, 'readonly');
    const req = tx.objectStore(STORE_TRANSFERS).getAll();
    req.onsuccess = () => {
      const rows = (req.result as TransferCheckpoint[]).sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function deleteTransferCheckpoint(id: string): Promise<void> {
  const db = await openDataBank();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_TRANSFERS, STORE_CHUNKS], 'readwrite');
    tx.objectStore(STORE_TRANSFERS).delete(id);
    const chunksStore = tx.objectStore(STORE_CHUNKS);
    const idx = chunksStore.index('transferId');
    const cur = idx.openCursor(IDBKeyRange.only(id));
    cur.onsuccess = () => {
      const c = cur.result;
      if (c) {
        c.delete();
        c.continue();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveTransferChunk(transferId: string, index: number, data: ArrayBuffer): Promise<void> {
  const db = await openDataBank();
  const record: StoredChunkRecord = {
    key: `${transferId}:${index}`,
    transferId,
    index,
    data,
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_CHUNKS, 'readwrite');
    tx.objectStore(STORE_CHUNKS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function assembleTransferChunks(transferId: string, totalChunks: number): Promise<ArrayBuffer> {
  const db = await openDataBank();
  const records = await new Promise<StoredChunkRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_CHUNKS, 'readonly');
    const idx = tx.objectStore(STORE_CHUNKS).index('transferId');
    const req = idx.getAll(IDBKeyRange.only(transferId));
    req.onsuccess = () => resolve(req.result as StoredChunkRecord[]);
    req.onerror = () => reject(req.error);
  });

  const sorted = records.sort((a, b) => a.index - b.index);
  if (sorted.length !== totalChunks) {
    throw new Error(`Incomplete transfer chunks (${sorted.length}/${totalChunks}).`);
  }

  let totalBytes = 0;
  for (const r of sorted) totalBytes += r.data.byteLength;
  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const r of sorted) {
    combined.set(new Uint8Array(r.data), offset);
    offset += r.data.byteLength;
  }
  return combined.buffer;
}

export async function clearTransferChunks(transferId: string): Promise<void> {
  const db = await openDataBank();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_CHUNKS, 'readwrite');
    const idx = tx.objectStore(STORE_CHUNKS).index('transferId');
    const cur = idx.openCursor(IDBKeyRange.only(transferId));
    cur.onsuccess = () => {
      const c = cur.result;
      if (c) {
        c.delete();
        c.continue();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getReceivedChunkCount(transferId: string): Promise<number> {
  const db = await openDataBank();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CHUNKS, 'readonly');
    const idx = tx.objectStore(STORE_CHUNKS).index('transferId');
    const req = idx.count(IDBKeyRange.only(transferId));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function addHistoryEntry(entry: TransferHistoryEntry): Promise<void> {
  const db = await openDataBank();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_HISTORY, 'readwrite');
    tx.objectStore(STORE_HISTORY).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listHistoryEntries(): Promise<TransferHistoryEntry[]> {
  const db = await openDataBank();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_HISTORY, 'readonly');
    const req = tx.objectStore(STORE_HISTORY).getAll();
    req.onsuccess = () => {
      const rows = (req.result as TransferHistoryEntry[]).sort((a, b) => b.completedAt - a.completedAt);
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function clearHistoryEntries(): Promise<void> {
  const db = await openDataBank();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_HISTORY, 'readwrite');
    tx.objectStore(STORE_HISTORY).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getStorageStats(files: DataBankFileMeta[]): Promise<StorageEstimateInfo> {
  const databankBytes = files.reduce((sum, f) => sum + f.size, 0);
  let usageBytes = databankBytes;
  let quotaBytes = 0;

  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      usageBytes = est.usage ?? databankBytes;
      quotaBytes = est.quota ?? 0;
    } catch {
      // Ignore storage API errors
    }
  }

  return {
    usageBytes,
    quotaBytes,
    databankBytes,
    fileCount: files.length,
  };
}

export async function clearAllDataBankFiles(): Promise<void> {
  const db = await openDataBank();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_FILES], 'readwrite');
    tx.objectStore(STORE_FILES).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function renameDataBankFile(fileId: string, nextName: string): Promise<string> {
  const safeName = sanitizeFileName(nextName);
  const db = await openDataBank();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readwrite');
    const store = tx.objectStore(STORE_FILES);
    const req = store.get(fileId);
    req.onsuccess = () => {
      const rec = req.result as StoredEncryptedFile | undefined;
      if (rec) {
        rec.name = safeName;
        store.put(rec);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return safeName;
}

export async function toggleFavoriteDataBankFile(fileId: string): Promise<boolean> {
  const db = await openDataBank();
  let nextFav = false;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readwrite');
    const store = tx.objectStore(STORE_FILES);
    const req = store.get(fileId);
    req.onsuccess = () => {
      const rec = req.result as StoredEncryptedFile | undefined;
      if (rec) {
        rec.favorite = !rec.favorite;
        nextFav = rec.favorite;
        store.put(rec);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return nextFav;
}

export async function markDataBankFileOpened(fileId: string): Promise<number> {
  const db = await openDataBank();
  const ts = Date.now();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readwrite');
    const store = tx.objectStore(STORE_FILES);
    const req = store.get(fileId);
    req.onsuccess = () => {
      const rec = req.result as StoredEncryptedFile | undefined;
      if (rec) {
        rec.lastOpenedAt = ts;
        store.put(rec);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return ts;
}

export async function updateDataBankFileMetadata(
  fileId: string,
  patch: Partial<Pick<DataBankFileMeta, 'tags' | 'description' | 'isPrivateVault' | 'expiresAt'>>,
): Promise<DataBankFileMeta | null> {
  const db = await openDataBank();
  let updated: DataBankFileMeta | null = null;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readwrite');
    const store = tx.objectStore(STORE_FILES);
    const req = store.get(fileId);
    req.onsuccess = () => {
      const rec = req.result as StoredEncryptedFile | undefined;
      if (rec) {
        if (patch.tags !== undefined) rec.tags = patch.tags.slice(0, 12);
        if (patch.description !== undefined) rec.description = patch.description.slice(0, 300);
        if (patch.isPrivateVault !== undefined) rec.isPrivateVault = patch.isPrivateVault;
        if (patch.expiresAt !== undefined) rec.expiresAt = patch.expiresAt;
        store.put(rec);
        const {iv: _iv, ciphertext: _ct, ...meta} = rec;
        updated = meta;
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return updated;
}

