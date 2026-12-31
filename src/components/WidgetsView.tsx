import React from 'react';
import {
  ArrowDownLeft,
  HardDrive,
  LayoutGrid,
  Radar,
  Send,
  Smartphone,
  Wifi,
} from 'lucide-react';
import type {
  ConnectedPeerMeta,
  NavSection,
  StorageEstimateInfo,
  TransferCheckpoint,
} from '../types';
import {formatMBGB} from '../utils/format';

interface WidgetsViewProps {
  peers: ConnectedPeerMeta[];
  storage: StorageEstimateInfo;
  transfers: TransferCheckpoint[];
  signalingState: 'connecting' | 'online' | 'offline';
  onNavigate: (section: NavSection) => void;
}

export const WidgetsView: React.FC<WidgetsViewProps> = ({
  peers,
  storage,
  transfers,
  signalingState,
  onNavigate,
}) => {
  const connected = peers.filter((p) => p.channelOpen);
  const activeTransfers = transfers.filter(
    (t) => t.status === 'transferring' || t.status === 'pending' || t.status === 'verifying',
  );
  const pct =
    storage.quotaBytes > 0
      ? Math.min(100, Math.round((storage.databankBytes / storage.quotaBytes) * 100))
      : 0;
  const favPeer = connected[0] || peers[0];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          OBSIDIAN X Widgets
        </h2>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
          Interactive in-app quick-launch widgets backed by your live device data.
        </p>
      </div>

      <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200">
        <strong>Android Home-Screen Note:</strong> Pinned OS home-screen widgets require native Android <span className="font-mono">AppWidgetProvider</span> XML/Kotlin code added inside Android Studio after running <span className="font-mono">npx cap add android</span>. The interactive cards below work directly inside the web/PWA app right now.
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* Nearby scanner widget */}
        <button
          type="button"
          onClick={() => onNavigate('nearby')}
          className="rounded-3xl border border-cyan-500/30 bg-[#0B1426] p-5 text-left text-white shadow-lg transition hover:border-cyan-400"
        >
          <div className="flex items-center justify-between">
            <Radar className="h-6 w-6 text-cyan-400" />
            <span className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
              {signalingState}
            </span>
          </div>
          <p className="mt-4 font-display text-lg font-bold">Nearby Scanner</p>
          <p className="text-xs text-slate-300">
            {peers.length} discovered · {connected.length} connected
          </p>
        </button>

        {/* Storage widget */}
        <button
          type="button"
          onClick={() => onNavigate('storage')}
          className="rounded-3xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-cyan-400 dark:border-white/10 dark:bg-[#151923]"
        >
          <div className="flex items-center justify-between">
            <HardDrive className="h-6 w-6 text-emerald-500" />
            <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
              {pct}%
            </span>
          </div>
          <p className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-white">
            {formatMBGB(storage.databankBytes)}
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1D2330]">
            <div className="h-full bg-emerald-500" style={{width: `${pct}%`}} />
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            {storage.fileCount} encrypted file(s) in DataBank
          </p>
        </button>

        {/* Quick Send / Receive widget */}
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#151923]">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <LayoutGrid className="h-4 w-4 text-cyan-500" />
            Quick Transfer
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('transfers')}
              className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400"
            >
              <Send className="h-4 w-4" />
              Send
            </button>
            <button
              type="button"
              onClick={() => onNavigate('exchange')}
              className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border border-slate-200 bg-slate-50 text-slate-800 font-semibold text-xs hover:border-cyan-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
            >
              <ArrowDownLeft className="h-4 w-4" />
              Receive
            </button>
          </div>
        </div>

        {/* Active transfer widget */}
        <button
          type="button"
          onClick={() => onNavigate('transfers')}
          className="rounded-3xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-cyan-400 dark:border-white/10 dark:bg-[#151923]"
        >
          <Wifi className="h-5 w-5 text-cyan-500" />
          <p className="mt-3 font-display text-lg font-bold text-slate-900 dark:text-white">
            {activeTransfers.length} Active
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {activeTransfers[0] ? activeTransfers[0].fileName : 'No transfers running'}
          </p>
        </button>

        {/* Favourite device widget */}
        <button
          type="button"
          onClick={() => onNavigate('nearby')}
          className="rounded-3xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-cyan-400 dark:border-white/10 dark:bg-[#151923]"
        >
          <Smartphone className="h-5 w-5 text-emerald-500" />
          <p className="mt-3 font-display text-lg font-bold text-slate-900 dark:text-white truncate">
            {favPeer ? favPeer.peer.name : 'No peer yet'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {favPeer ? `Status: ${favPeer.state}` : 'Open Nearby Devices to pair'}
          </p>
        </button>
      </div>
    </div>
  );
};
