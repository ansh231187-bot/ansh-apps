import React, {useEffect, useState} from 'react';
import {
  Activity,
  BatteryMedium,
  Bluetooth,
  CheckCircle2,
  HardDrive,
  RefreshCw,
  ShieldAlert,
  Wifi,
} from 'lucide-react';
import type {BatteryTelemetry, StorageEstimateInfo} from '../types';
import {formatMBGB} from '../utils/format';

interface NetworkDoctorViewProps {
  isOnline: boolean;
  signalingState: 'connecting' | 'online' | 'offline';
  connectedCount: number;
  battery: BatteryTelemetry;
  storage: StorageEstimateInfo;
}

interface PermState {
  camera: string;
  microphone: string;
  geolocation: string;
  notifications: string;
}

export const NetworkDoctorView: React.FC<NetworkDoctorViewProps> = ({
  isOnline,
  signalingState,
  connectedCount,
  battery,
  storage,
}) => {
  const [rttMs, setRttMs] = useState<number | null>(null);
  const [testingPing, setTestingPing] = useState(false);
  const [perms, setPerms] = useState<PermState>({
    camera: 'unknown',
    microphone: 'unknown',
    geolocation: 'unknown',
    notifications: 'unknown',
  });

  const runHealthPing = async () => {
    setTestingPing(true);
    const start = performance.now();
    try {
      const res = await fetch('/api/health', {cache: 'no-store'});
      if (res.ok) {
        setRttMs(Math.round(performance.now() - start));
      } else {
        setRttMs(null);
      }
    } catch {
      setRttMs(null);
    } finally {
      setTestingPing(false);
    }
  };

  useEffect(() => {
    void runHealthPing();
    const checkPerms = async () => {
      if (!navigator.permissions?.query) return;
      const names = ['camera', 'microphone', 'geolocation', 'notifications'] as const;
      const next: PermState = {
        camera: 'unknown',
        microphone: 'unknown',
        geolocation: 'unknown',
        notifications: 'unknown',
      };
      for (const name of names) {
        try {
          const status = await navigator.permissions.query({name: name as PermissionName});
          next[name] = status.state;
        } catch {
          next[name] = 'unsupported';
        }
      }
      setPerms(next);
    };
    void checkPerms();
  }, []);

  const navConn = (navigator as unknown as {
    connection?: {effectiveType?: string; downlink?: number; rtt?: number};
  }).connection;

  const qualityLabel =
    !isOnline
      ? 'Offline'
      : rttMs === null
        ? 'Unmeasured'
        : rttMs < 80
          ? 'Excellent (Measured)'
          : rttMs < 220
            ? 'Good (Measured)'
            : 'Fair / High Latency';

  const webrtcSupported = typeof RTCPeerConnection !== 'undefined';
  const availBytes =
    storage.quotaBytes > 0 ? Math.max(0, storage.quotaBytes - storage.usageBytes) : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Network Doctor
          </h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            Live diagnostics measured directly from real browser and device APIs—zero invented signal or speed values.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void runHealthPing()}
          disabled={testingPing}
          className="inline-flex min-h-[40px] items-center gap-2 self-start rounded-xl bg-cyan-500 px-4 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${testingPing ? 'animate-spin' : ''}`} />
          Run Latency Test
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#151923]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Connection Quality</span>
            <Activity className="h-4 w-4 text-cyan-500" />
          </div>
          <p className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-white">
            {qualityLabel}
          </p>
          <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
            HTTP RTT: {rttMs !== null ? `${rttMs} ms` : 'N/A'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#151923]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Wi-Fi / Signaling</span>
            <Wifi className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-white">
            {signalingState}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {connectedCount} active P2P link(s)
            {navConn?.effectiveType ? ` · ${navConn.effectiveType}` : ''}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#151923]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Storage Available</span>
            <HardDrive className="h-4 w-4 text-cyan-500" />
          </div>
          <p className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-white">
            {storage.quotaBytes > 0 ? formatMBGB(availBytes) : 'Unavailable'}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            DataBank: {formatMBGB(storage.databankBytes)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#151923]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Battery Telemetry</span>
            <BatteryMedium className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-white">
            {battery.supported && battery.level !== null ? `${battery.level}%` : 'Not exposed'}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {battery.supported ? (battery.charging ? 'Charging' : 'On battery') : 'Browser API unavailable'}
          </p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#151923]">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Transport & API Compatibility
          </h3>
          {[
            {name: 'WebRTC DataChannels', ok: webrtcSupported, note: 'Primary browser P2P transfer engine.'},
            {name: 'Bluetooth Hardware Scanning', ok: false, note: 'Requires native Android APK plugin (not exposed to web).'},
            {name: 'Wi-Fi Direct / Nearby API', ok: false, note: 'Requires native Android SDK integration.'},
            {name: 'Web Crypto (AES-256-GCM)', ok: Boolean(window.crypto?.subtle), note: 'Used for DataBank & encrypted backups.'},
          ].map((row) => (
            <div
              key={row.name}
              className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-white/10 dark:bg-white/[0.03]"
            >
              <div>
                <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  {row.name.includes('Bluetooth') && <Bluetooth className="h-3.5 w-3.5 text-amber-500" />}
                  {row.name}
                </p>
                <p className="mt-0.5 text-slate-500 dark:text-slate-400">{row.note}</p>
              </div>
              {row.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
              ) : (
                <ShieldAlert className="h-4 w-4 shrink-0 text-amber-500" />
              )}
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#151923]">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Browser Permission States
          </h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            {(Object.entries(perms) as [string, string][]).map(([key, val]) => (
              <div
                key={key}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.03]"
              >
                <p className="capitalize text-slate-500 dark:text-slate-400">{key}</p>
                <p className="mt-1 font-mono font-semibold uppercase text-slate-900 dark:text-white">
                  {val}
                </p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Reconnection tip: Keep both devices on the same Room ID. If latency rises above 250 ms, switch to a closer Wi-Fi network or local hotspot.
          </p>
        </div>
      </div>
    </div>
  );
};
