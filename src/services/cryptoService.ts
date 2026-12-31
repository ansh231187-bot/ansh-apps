/**
 * Standard Web Crypto API utilities (ECDH P-256, AES-256-GCM, SHA-256).
 * Uses exclusively browser-native NIST/IETF cryptographic primitives.
 */

const DB_NAME = 'netbank_databank_v2';
const KEY_STORE = 'vault_keys';
const MASTER_KEY_ID = 'device_aes256_gcm_master';

export interface EphemeralIdentity {
  keyPair: CryptoKeyPair;
  publicKeyJwk: JsonWebKey;
}

export async function generateEphemeralKeyPair(): Promise<EphemeralIdentity> {
  const keyPair = await crypto.subtle.generateKey(
    {name: 'ECDH', namedCurve: 'P-256'},
    true,
    ['deriveKey', 'deriveBits'],
  );
  const publicKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  return {
    keyPair,
    publicKeyJwk: {
      kty: publicKeyJwk.kty,
      crv: publicKeyJwk.crv,
      x: publicKeyJwk.x,
      y: publicKeyJwk.y,
      ext: true,
    },
  };
}

/**
 * Derives a deterministic 6-digit Short Authentication String (SAS)
 * from the two peers' ECDH public keys so both screens show the exact same code.
 */
export async function computeVerificationCode(
  localJwk: JsonWebKey | null,
  remoteJwk: JsonWebKey | null,
  peerAId: string,
  peerBId: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  if (localJwk?.x && localJwk?.y && remoteJwk?.x && remoteJwk?.y) {
    const a = `${localJwk.x}.${localJwk.y}`;
    const b = `${remoteJwk.x}.${remoteJwk.y}`;
    parts.push(...[a, b].sort());
  } else {
    parts.push(...[peerAId, peerBId].sort());
  }
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(parts.join('|')));
  const bytes = new Uint8Array(digest);
  const num = ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
  const code = String(num % 1_000_000).padStart(6, '0');
  return `${code.slice(0, 3)} ${code.slice(3)}`;
}

export async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function sha256FileHex(file: Blob): Promise<string> {
  const buffer = await file.arrayBuffer();
  return sha256Hex(buffer);
}

/**
 * Retrieves or generates the device-local non-extractable AES-256-GCM vault key.
 * Stored as an opaque CryptoKey handle inside IndexedDB (web equivalent of Keystore-wrapped key).
 */
export async function getOrCreateVaultKey(db: IDBDatabase): Promise<CryptoKey> {
  const existing = await new Promise<CryptoKey | undefined>((resolve, reject) => {
    const tx = db.transaction(KEY_STORE, 'readonly');
    const store = tx.objectStore(KEY_STORE);
    const req = store.get(MASTER_KEY_ID);
    req.onsuccess = () => resolve(req.result as CryptoKey | undefined);
    req.onerror = () => reject(req.error);
  });
  if (existing) {
    return existing;
  }

  const key = await crypto.subtle.generateKey(
    {name: 'AES-GCM', length: 256},
    false, // Non-extractable key material
    ['encrypt', 'decrypt'],
  );

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(KEY_STORE, 'readwrite');
    const store = tx.objectStore(KEY_STORE);
    const req = store.put(key, MASTER_KEY_ID);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });

  return key;
}

export interface EncryptedPayload {
  iv: Uint8Array;
  ciphertext: ArrayBuffer;
}

export async function encryptBytes(key: CryptoKey, plaintext: ArrayBuffer): Promise<EncryptedPayload> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    {name: 'AES-GCM', iv},
    key,
    plaintext,
  );
  return {iv, ciphertext};
}

export async function decryptBytes(key: CryptoKey, iv: Uint8Array, ciphertext: ArrayBuffer): Promise<ArrayBuffer> {
  return crypto.subtle.decrypt(
    {name: 'AES-GCM', iv: new Uint8Array(iv)},
    key,
    ciphertext,
  );
}

export function isWebCryptoAvailable(): boolean {
  return typeof window !== 'undefined' && Boolean(window.crypto?.subtle);
}

export {DB_NAME, KEY_STORE};
