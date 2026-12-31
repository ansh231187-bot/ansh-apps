import React from 'react';
import {AlertCircle, BatteryCharging, CheckCircle2, Cpu, HardDrive, ShieldCheck} from 'lucide-react';
import type {
  AppRuntimeErrorLog,
  BatteryTelemetry,
  StorageEstimateInfo,
  TransferCheckpoint,
} from '../types';
import {formatMBGB, formatRelativeTime} from '../utils/format';

interface DeviceHealthViewProps {
  storage: StorageEstimateInfo;
  battery: BatteryTelemetry;
  transfers: TransferCheckpoint[];
  errorLogs: AppRuntimeErrorLog[];
  onClearErrors: () => void;
}

export const DeviceHealthView: React.FC<DeviceHealthViewProps> = ({
  storage,
  battery,
  transfers,
  errorLogs,
  onClearErrors,
}) => {
  const activeCount = transfers.filter(
    (t) => t.status === 'transferring' || t.status === 'pending' || t.status === 'verifying',
  ).length;
  const availBytes =
    storage.quotaBytes > 0 ? Math.max(0, storage.quotaBytes - storage.usageBytes) : 0;

  const features = [
    {label: 'IndexedDB Offline Vault', ok: typeof indexedDB !== 'undefined'},
    {label: 'Web Crypto (AES-256-GCM / SHA-256)', ok: Boolean(window.crypto?.subtle)},
    {label: 'WebRTC Peer-to-Peer', ok: typeof RTCPeerConnection !== 'undefined'},
    {label: 'MediaRecorder (Walkie-Talkie)', ok: typeof MediaRecorder !== 'undefined'},
    {label: 'Service Worker (PWA)', ok: 'serviceWorker' in navigator},
    {label: 'Geolocation API (Optional)', ok: 'geolocation' in navigator},
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Device Health
        </h2>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
          Real telemetry reported by supported browser APIs. Hardware sensors not exposed to the web are never fabricated.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#151923]">
          <HardDrive className="h-4 w-4 text-cyan-500" />
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">DataBank Storage Used</p>
          <p className="font-display text-xl font-bold text-slate-900 dark:text-white">
            {formatMBGB(storage.databankBytes)}
          </p>
          <p className="text-[11px] text-slate-500">
            Free quota: {storage.quotaBytes > 0 ? formatMBGB(availBytes) : 'Unknown'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#151923]">
          <BatteryCharging className="h-4 w-4 text-emerald-500" />
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Battery Status</p>
          <p className="font-display text-xl font-bold text-slate-900 dark:text-white">
            {battery.supported && battery.level !== null ? `${battery.level}%` : 'Unavailable'}
          </p>
          <p className="text-[11px] text-slate-500">
            {battery.supported ? (battery.charging ? 'Charging' : 'Discharging') : 'Not exposed on iOS/desktop'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#151923]">
          <Cpu className="h-4 w-4 text-cyan-500" />
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Active Transfers</p>
          <p className="font-display text-xl font-bold text-slate-900 dark:text-white">
            {activeCount}
          </p>
          <p className="text-[11px] text-slate-500">{transfers.length} total checkpoint(s)</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#151923]">
          <ShieldCheck className="h-4 w-4 text-emerald-500" />
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Recent App Errors</p>
          <p className="font-display text-xl font-bold text-slate-900 dark:text-white">
            {errorLogs.length}
          </p>
          <p className="text-[11px] text-slate-500">
            {errorLogs.length === 0 ? 'Healthy runtime' : 'Review log below'}
          </p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2.5 dark:border-white/10 dark:bg-[#151923]">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Supported App Capabilities
          </h3>
          {features.map((f) => (
            <div
              key={f.label}
              className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-white/[0.03]"
            >
              <span className="text-slate-800 dark:text-slate-200">{f.label}</span>
              <span className={`inline-flex items-center gap-1 font-semibold ${f.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                <CheckCircle2 className="h-3.5 w-3.5" />
                {f.ok ? 'Supported' : 'Limited'}
              </span>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#151923]">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Recent Application Errors
            </h3>
            {errorLogs.length > 0 && (
              <button
                type="button"
                onClick={onClearErrors}
                className="text-xs font-semibold text-cyan-600 dark:text-[#32D9FF]"
              >
                Clear
              </button>
            )}
          </div>
          {errorLogs.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No runtime errors captured in this session.
            </p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {errorLogs.map((err) => (
                <div
                  key={err.id}
                  className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-800 dark:text-rose-200"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium break-words">{err.message}</p>
                    <p className="text-[10px] opacity-80">
                      {err.source} · {formatRelativeTime(err.createdAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
