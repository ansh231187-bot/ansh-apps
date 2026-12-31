import QRCode from 'qrcode';
import jsQR from 'jsqr';
import type {CampusQRMarker} from './campusTypes';

export function computeMarkerChecksum(markerId: string, buildingId: string, floorId: string): string {
  const input = `OBX-NIU-2026|${markerId}|${buildingId}|${floorId}`;
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0).toString(36).slice(0, 6);
}

export function buildCampusQrPayload(markerId: string, buildingId: string, floorId: string): string {
  const sig = computeMarkerChecksum(markerId, buildingId, floorId);
  return `OBX-NIU-QR:v1|${markerId}|${buildingId}|${floorId}|${sig}`;
}

export async function generateMarkerQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    width: 320,
    margin: 2,
    color: {
      dark: '#050609',
      light: '#FFFFFF',
    },
    errorCorrectionLevel: 'M',
  });
}

export function resolveCampusQrPayload(
  rawText: string,
  markers: CampusQRMarker[],
): {ok: true; marker: CampusQRMarker} | {ok: false; error: string} {
  const cleaned = rawText.trim();
  if (!cleaned) return {ok: false, error: 'Empty QR payload.'};

  // Direct exact match against registered markers
  const direct = markers.find((m) => m.code === cleaned || m.id === cleaned.toLowerCase());
  if (direct) return {ok: true, marker: direct};

  // Parse structured OBX-NIU-QR:v1 format
  const parts = cleaned.split('|');
  if (parts[0] === 'OBX-NIU-QR:v1' && parts.length === 5) {
    const [, markerId, buildingId, floorId, sig] = parts;
    const found = markers.find((m) => m.id === markerId && m.buildingId === buildingId);
    if (!found) {
      return {ok: false, error: 'This QR marker is not registered in the current OBSIDIAN CAMPUS directory.'};
    }
    const expectedSig = computeMarkerChecksum(markerId, buildingId, floorId);
    // Allow initial template markers whose static code matches exact string above
    if (sig !== expectedSig && found.code !== cleaned) {
      return {ok: false, error: 'QR verification checksum mismatch. Ask an authorized campus admin to reissue this marker.'};
    }
    return {ok: true, marker: found};
  }

  return {ok: false, error: 'Unrecognized QR code. Scan an official OBX-NIU-QR campus marker.'};
}

export function decodeQrFromImageData(imageData: ImageData): string | null {
  try {
    const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
      inversionAttempts: 'dontInvert',
    });
    return decoded?.data ?? null;
  } catch {
    return null;
  }
}

export async function decodeQrFromFile(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const maxSide = 960;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const result = decodeQrFromImageData(data);
        URL.revokeObjectURL(url);
        resolve(result);
      } catch {
        URL.revokeObjectURL(url);
        resolve(null);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}
