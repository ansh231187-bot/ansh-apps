import type {DeviceType} from '../types';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, exp);
  return `${val >= 100 || exp === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[exp]}`;
}

export function formatMBGB(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0.00 MB';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${mb >= 10 ? mb.toFixed(1) : mb.toFixed(2)} MB`;
}

export function formatSpeed(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return '0 KB/s';
  return `${formatBytes(bytesPerSec)}/s`;
}

export function formatEta(remainingBytes: number, speedBytesPerSec: number): string {
  if (!Number.isFinite(speedBytesPerSec) || speedBytesPerSec <= 0 || remainingBytes <= 0) {
    return '—';
  }
  const seconds = Math.ceil(remainingBytes / speedBytesPerSec);
  if (seconds < 60) return `${seconds}s left`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${secs}s left`;
}

export function formatRelativeTime(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return new Date(ts).toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
}

export function sanitizeFileName(name: string): string {
  const base = name.split(/[/\\]/).pop() || 'file';
  const cleaned = base.replace(/[\u0000-\u001F\u007F<>:"|?*]/g, '_').trim();
  return cleaned.length > 0 ? cleaned.slice(0, 120) : 'shared_file';
}

export function classifyMimeType(mime: string, fileName: string) {
  const lower = (mime || '').toLowerCase();
  const ext = fileName.toLowerCase();
  const isVideo = lower.startsWith('video/') || /\.(mp4|webm|mov|mkv|avi|m4v)$/.test(ext);
  const isImage = lower.startsWith('image/') || /\.(png|jpe?g|gif|webp|avif|svg)$/.test(ext);
  const isAudio = lower.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac)$/.test(ext);
  const isPdf = lower === 'application/pdf' || ext.endsWith('.pdf');
  return {isVideo, isImage, isAudio, isPdf};
}

export function detectDeviceType(): DeviceType {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent.toLowerCase();
  if (/ipad|tablet/.test(ua)) return 'tablet';
  if (/android/.test(ua)) return 'android';
  if (/iphone|ipod/.test(ua)) return 'ios';
  return 'desktop';
}

export function generateDefaultDeviceName(): string {
  const type = detectDeviceType();
  const label =
    type === 'android'
      ? 'Android Phone'
      : type === 'ios'
        ? 'iPhone'
        : type === 'tablet'
          ? 'Tablet'
          : 'Desktop Station';
  const suffix = Math.floor(100 + Math.random() * 900);
  return `${label} ${suffix}`;
}

/**
 * Deterministic polar coordinates on radar for each discovered peer ID.
 * Keeps peer positions stable while clearly reflecting connected vs discovered proximity.
 */
export function peerRadarPosition(peerId: string, isConnected: boolean): {angleRad: number; radiusPct: number} {
  let hash = 0;
  for (let i = 0; i < peerId.length; i++) {
    hash = (hash * 31 + peerId.charCodeAt(i)) >>> 0;
  }
  const angleDeg = (hash % 360);
  const angleRad = (angleDeg * Math.PI) / 180;
  const radiusPct = isConnected ? 28 + ((hash >> 8) % 14) : 52 + ((hash >> 8) % 28);
  return {angleRad, radiusPct};
}

/**
 * Extracts a lightweight JPEG thumbnail frame from a local video Blob/File.
 */
export async function captureVideoThumbnail(blob: Blob): Promise<string | undefined> {
  if (typeof document === 'undefined') return undefined;
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const cleanup = () => {
      video.removeAttribute('src');
      URL.revokeObjectURL(url);
    };

    const timer = window.setTimeout(() => {
      cleanup();
      resolve(undefined);
    }, 3500);

    video.onloadeddata = () => {
      try {
        video.currentTime = Math.min(0.5, (video.duration || 1) * 0.15);
      } catch {
        clearTimeout(timer);
        cleanup();
        resolve(undefined);
      }
    };

    video.onseeked = () => {
      clearTimeout(timer);
      try {
        const maxW = 320;
        const scale = Math.min(1, maxW / (video.videoWidth || maxW));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(120, Math.round((video.videoWidth || 320) * scale));
        canvas.height = Math.max(68, Math.round((video.videoHeight || 180) * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          resolve(undefined);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        cleanup();
        resolve(dataUrl);
      } catch {
        cleanup();
        resolve(undefined);
      }
    };

    video.onerror = () => {
      clearTimeout(timer);
      cleanup();
      resolve(undefined);
    };

    video.src = url;
  });
}

export function triggerSafeDownload(blob: Blob, fileName: string): void {
  const safeName = sanitizeFileName(fileName);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
