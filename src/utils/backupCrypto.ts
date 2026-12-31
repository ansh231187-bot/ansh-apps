/**
 * Real PBKDF2 + AES-256-GCM backup archive encryption/decryption using Web Crypto.
 */
function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {name: 'PBKDF2', salt: salt.buffer as ArrayBuffer, iterations: 120_000, hash: 'SHA-256'},
    baseKey,
    {name: 'AES-GCM', length: 256},
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function sha256Text(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function encryptBackupPayload(jsonText: string, password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const cipher = await crypto.subtle.encrypt(
    {name: 'AES-GCM', iv},
    key,
    new TextEncoder().encode(jsonText),
  );
  return JSON.stringify({
    format: 'netbank-x-encrypted-backup-v1',
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256-120000',
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipher)),
  });
}

export async function decryptBackupPayload(envelopeText: string, password: string): Promise<string> {
  const parsed = JSON.parse(envelopeText) as {
    format?: string;
    salt?: string;
    iv?: string;
    ciphertext?: string;
  };
  if (parsed.format !== 'netbank-x-encrypted-backup-v1' || !parsed.salt || !parsed.iv || !parsed.ciphertext) {
    throw new Error('Invalid encrypted backup envelope.');
  }
  const salt = base64ToBytes(parsed.salt);
  const iv = base64ToBytes(parsed.iv);
  const ciphertext = base64ToBytes(parsed.ciphertext);
  const key = await deriveKey(password, salt);
  const plain = await crypto.subtle.decrypt(
    {name: 'AES-GCM', iv: iv.buffer as ArrayBuffer},
    key,
    ciphertext.buffer as ArrayBuffer,
  );
  return new TextDecoder().decode(plain);
}
