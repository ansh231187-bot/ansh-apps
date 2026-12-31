/**
 * Salted SHA-256 PIN hashing using the Web Crypto API for Private Vault lock.
 * Note: This protects against casual UI access in the browser; hardware-backed
 * Android Keystore / BiometricPrompt requires a native Android build.
 */
function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashVaultPin(pin: string, existingSalt?: string): Promise<{hash: string; salt: string}> {
  const saltBytes = new Uint8Array(16);
  if (existingSalt) {
    for (let i = 0; i < 16; i++) {
      saltBytes[i] = parseInt(existingSalt.slice(i * 2, i * 2 + 2), 16) || 0;
    }
  } else {
    crypto.getRandomValues(saltBytes);
  }
  const saltHex = existingSalt || toHex(saltBytes.buffer);
  const enc = new TextEncoder().encode(`${saltHex}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', enc);
  return {hash: toHex(digest), salt: saltHex};
}

export async function verifyVaultPin(pin: string, hash: string, salt: string): Promise<boolean> {
  const computed = await hashVaultPin(pin, salt);
  return computed.hash === hash;
}
