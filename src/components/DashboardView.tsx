import React, {useState} from 'react';
import {
  Activity,
  Archive,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Award,
  BatteryCharging,
  BatteryMedium,
  Bluetooth,
  Bot,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Film,
  Gamepad2,
  GitFork,
  HardDrive,
  HeartPulse,
  History,
  KeyRound,
  Languages,
  Layers,
  LayoutGrid,
  MapPin,
  Megaphone,
  MessageSquare,
  MonitorSmartphone,
  Music,
  Network,
  PenTool,
  QrCode,
  Radar,
  Radio,
  Send,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Wifi,
  WifiOff,
  BadgeCheck,
  UserCheck,
  Users,
  Workflow,
  XCircle,
} from 'lucide-react';
import type {
  BatteryTelemetry,
  ConnectedPeerMeta,
  NavSection,
  StorageEstimateInfo,
  TransferCheckpoint,
  TransferHistoryEntry,
} from '../types';
import {formatBytes, formatMBGB, formatRelativeTime, formatSpeed} from '../utils/format';
import {RadarMap} from './RadarMap';
import {NetBankLogoMark} from './BrandLogo';
import obsidianHeroImg from '../assets/images/obsidian_x_hero_1798439000094.jpg';

interface DashboardViewProps {
  selfName: string;
  roomId: string;
  peers: ConnectedPeerMeta[];
  transfers: TransferCheckpoint[];
  history: TransferHistoryEntry[];
  battery: BatteryTelemetry;
  storage: StorageEstimateInfo;
  signalingState: 'connecting' | 'online' | 'offline';
  isOnline: boolean;
  onNavigate: (section: NavSection) => void;
  onQuickSendFiles: () => void;
  onQuickSendVideos: () => void;
  onConnectPeer: (peerId: string) => void;
  onRefreshPeers: () => void;
}

interface DashPrefs {
  showKpis: boolean;
  showRadar: boolean;
  showShortcuts: boolean;
  showTransfers: boolean;
}

const DEFAULT_PREFS: DashPrefs = {
  showKpis: true,
  showRadar: true,
  showShortcuts: true,
  showTransfers: true,
};

function loadDashPrefs(): DashPrefs {
  try {
    const raw = localStorage.getItem('netbank_dash_prefs');
    if (!raw) return DEFAULT_PREFS;
    const p = JSON.parse(raw) as Partial<DashPrefs>;
    return {
      showKpis: p.showKpis !== false,
      showRadar: p.showRadar !== false,
      showShortcuts: p.showShortcuts !== false,
      showTransfers: p.showTransfers !== false,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  selfName,
  roomId,
  peers,
  transfers,
  history,
  battery,
  storage,
  signalingState,
  isOnline,
  onNavigate,
  onQuickSendFiles,
  onQuickSendVideos,
  onConnectPeer,
  onRefreshPeers,
}) => {
  const [prefs, setPrefs] = useState<DashPrefs>(loadDashPrefs);
  const [showCustomize, setShowCustomize] = useState(false);

  const togglePref = (key: keyof DashPrefs) => {
    setPrefs((prev) => {
      const next = {...prev, [key]: !prev[key]};
      try {
        localStorage.setItem('netbank_dash_prefs', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const connectedPeers = peers.filter((p) => p.channelOpen);
  const activeTransfers = transfers.filter(
    (t) => t.status === 'transferring' || t.status === 'pending' || t.status === 'paused' || t.status === 'verifying',
  );
  const availableBytes = storage.quotaBytes > 0 ? Math.max(0, storage.quotaBytes - storage.usageBytes) : 0;

  const shortcutTiles: {id: NavSection; label: string; icon: React.FC<{className?: string}>}[] = [
    {id: 'campus3d', label: 'NIU 3D CAMPUS', icon: Building2},
    {id: 'nova', label: 'NOVA Assistant', icon: Sparkles},
    {id: 'novaarcade', label: 'NOVA Arcade', icon: Gamepad2},
    {id: 'businesscard', label: 'My Business Card', icon: BadgeCheck},
    {id: 'contacts', label: 'Contacts', icon: Users},
    {id: 'account', label: 'Account & PIN', icon: UserCheck},
    {id: 'assistant', label: 'AI Assistant', icon: Bot},
    {id: 'translator', label: 'Translator', icon: Languages},
    {id: 'pcbridge', label: 'PC Bridge', icon: MonitorSmartphone},
    {id: 'doctor', label: 'Network Doctor', icon: Activity},
    {id: 'automation', label: 'Automation', icon: Workflow},
    {id: 'explorer', label: 'Explorer', icon: MapPin},
    {id: 'permissions', label: 'Permissions', icon: KeyRound},
    {id: 'widgets', label: 'Home Widgets', icon: LayoutGrid},
    {id: 'backup', label: 'Smart Backup', icon: Archive},
    {id: 'health', label: 'Device Health', icon: HeartPulse},
    {id: 'exchange', label: 'Exchange & Queue', icon: ArrowLeftRight},
    {id: 'walkie', label: 'Walkie & Clipboard', icon: Radio},
    {id: 'studio', label: 'Live Studio', icon: Layers},
    {id: 'creator', label: 'Creator Studio X', icon: Sparkles},
    {id: 'achievements', label: 'Achievements', icon: Award},
    {id: 'tracker', label: 'Feature Tracker', icon: ClipboardCheck},
    {id: 'nearby', label: 'Nearby Devices', icon: Radar},
    {id: 'universe', label: 'Universe', icon: Network},
    {id: 'identity', label: 'QR & Identity', icon: QrCode},
    {id: 'chat', label: 'Messenger', icon: MessageSquare},
    {id: 'databank', label: 'DataBank', icon: Database},
    {id: 'videos', label: 'Video Sharing', icon: Film},
    {id: 'relay', label: 'Relay', icon: GitFork},
    {id: 'whiteboard', label: 'Whiteboard', icon: PenTool},
    {id: 'watch', label: 'Watch Together', icon: Film},
    {id: 'music', label: 'Music', icon: Music},
    {id: 'hubs', label: 'Classroom & Hubs', icon: Megaphone},
    {id: 'history', label: 'History', icon: History},
    {id: 'storage', label: 'Storage', icon: HardDrive},
    {id: 'security', label: 'Security', icon: ShieldCheck},
    {id: 'settings', label: 'Settings', icon: Settings},
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[#FF174F]/35 bg-[#090A0E] shadow-xl">
        <img
          src={obsidianHeroImg}
          alt="OBSIDIAN X Command Centre"
          className="absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#050609] via-[#050609]/85 to-transparent"
        />
        <div className="relative z-10 flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-xl">
            <div className="flex items-center gap-3">
              <NetBankLogoMark size={40} />
              <p className="text-xs font-semibold tracking-[0.18em] text-[#FF174F]">
                ANSH APPS · OBSIDIAN X · Room {roomId}
              </p>
            </div>
            <h2 className="mt-4 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white [text-wrap:balance]">
              Beyond connectivity. Beyond limits.
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#969EAF]">
              Powered by NOVA Intelligence. Connect nearby devices, share encrypted files &amp; videos, exchange digital business cards, and play six distinct games in NOVA Arcade.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onQuickSendFiles}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#FF174F] to-[#C60035] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:from-[#ff2e63] hover:to-[#FF174F] whitespace-nowrap cursor-pointer"
            >
              <Send className="h-4 w-4" />
              Send files
            </button>
            <button
              type="button"
              onClick={onQuickSendVideos}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-cyan-400/40 bg-[#050609]/80 px-5 py-2.5 text-sm font-medium text-slate-100 transition-colors hover:border-cyan-300 whitespace-nowrap cursor-pointer"
            >
              <Film className="h-4 w-4" />
              Videos
            </button>
            <button
              type="button"
              onClick={() => setShowCustomize((v) => !v)}
              aria-label="Customize dashboard"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-600/70 bg-[#050609]/80 px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:border-cyan-400/60 cursor-pointer"
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span className="hidden sm:inline">Customize</span>
            </button>
          </div>
        </div>
      </section>

      {showCustomize && (
        <div className="rounded-2xl border border-cyan-300/60 bg-white p-4 dark:border-[#FF174F]/35 dark:bg-[#151923] flex flex-wrap items-center gap-4 text-xs">
          <span className="font-semibold text-slate-900 dark:text-white">Show Dashboard Sections:</span>
          {([
            ['showKpis', 'Device & Storage Stats'],
            ['showRadar', 'Live Radar'],
            ['showShortcuts', 'OBSIDIAN X Modules'],
            ['showTransfers', 'Recent Activity'],
          ] as const).map(([key, label]) => (
            <label key={key} className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs[key]}
                onChange={() => togglePref(key)}
                className="accent-cyan-500 h-4 w-4"
              />
              {label}
            </label>
          ))}
        </div>
      )}

      {/* Primary KPI row */}
      {prefs.showKpis && (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <button
            type="button"
            onClick={() => onNavigate('databank')}
            className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-cyan-400 dark:border-white/10 dark:bg-[#151923] dark:hover:border-cyan-500/40 cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span className="text-xs font-medium">DataBank stored</span>
              <Database className="h-4 w-4 text-cyan-600 dark:text-[#32D9FF]" />
            </div>
            <p className="mt-3 font-display text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {formatMBGB(storage.databankBytes)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {storage.fileCount} encrypted file{storage.fileCount === 1 ? '' : 's'} · 0 B SIM data
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('storage')}
            className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-cyan-400 dark:border-white/10 dark:bg-[#151923] dark:hover:border-cyan-500/40 cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span className="text-xs font-medium">Available storage</span>
              <HardDrive className="h-4 w-4 text-cyan-600 dark:text-[#32D9FF]" />
            </div>
            <p className="mt-3 font-display text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {storage.quotaBytes > 0 ? formatMBGB(availableBytes) : 'N/A'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {storage.quotaBytes > 0 ? `of ${formatMBGB(storage.quotaBytes)} device quota` : 'Browser quota unavailable'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('universe')}
            className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-cyan-400 dark:border-white/10 dark:bg-[#151923] dark:hover:border-cyan-500/40 cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span className="text-xs font-medium">Connected devices</span>
              <Network className="h-4 w-4 text-cyan-600 dark:text-[#32D9FF]" />
            </div>
            <p className="mt-3 font-display text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {connectedPeers.length}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {peers.length} discovered · {signalingState}
            </p>
          </button>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#151923]">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span className="text-xs font-medium">Battery &amp; radios</span>
              {battery.charging ? (
                <BatteryCharging className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              ) : isOnline ? (
                <Wifi className="h-4 w-4 text-cyan-600 dark:text-[#32D9FF]" />
              ) : (
                <WifiOff className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              )}
            </div>
            <p className="mt-3 font-display text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {battery.supported && battery.level !== null
                ? `${battery.level}%${battery.charging ? ' ⚡' : ''}`
                : isOnline
                  ? 'Online'
                  : 'Offline'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <span className="inline-flex items-center gap-1">
                <BatteryMedium className="h-3.5 w-3.5" />
                {isOnline ? 'Wi-Fi/Net' : 'Offline'}
              </span>
              <span className="inline-flex items-center gap-1" title="Raw Bluetooth requires native Android APK">
                <Bluetooth className="h-3 w-3" />
                APK only
              </span>
            </p>
          </div>
        </section>
      )}

      {/* Quick Launch Grid for all OBSIDIAN X features */}
      {prefs.showShortcuts && (
        <section className="space-y-3">
          <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            OBSIDIAN X Command Centre
          </h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-4">
            {shortcutTiles.map((tile) => {
              const Icon = tile.icon;
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => onNavigate(tile.id)}
                  className="flex min-h-[72px] items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition-all hover:border-cyan-400 hover:shadow-md dark:border-white/10 dark:bg-[#151923] dark:hover:border-cyan-500/40 cursor-pointer"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-[#FF174F]/15 dark:text-[#FF174F]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white leading-tight">
                    {tile.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Radar + Transfers split */}
      {(prefs.showRadar || prefs.showTransfers) && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
          {prefs.showRadar && (
            <div className={prefs.showTransfers ? 'lg:col-span-5' : 'lg:col-span-12'}>
              <RadarMap
                peers={peers}
                selfName={selfName}
                signalingState={signalingState}
                onSelectPeer={(p) => {
                  if (!p.channelOpen) onConnectPeer(p.peer.id);
                  else onNavigate('nearby');
                }}
                onRefresh={onRefreshPeers}
                compact
              />
            </div>
          )}

          {prefs.showTransfers && (
            <div className={`${prefs.showRadar ? 'lg:col-span-7' : 'lg:col-span-12'} rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#151923]`}>
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {activeTransfers.length > 0 ? 'Active transfers' : 'Recent activity'}
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate(activeTransfers.length > 0 ? 'transfers' : 'history')}
                  className="text-xs font-medium text-cyan-600 hover:text-cyan-500 dark:text-[#32D9FF] whitespace-nowrap cursor-pointer"
                >
                  {activeTransfers.length > 0 ? 'Manage queue' : 'View history'}
                </button>
              </div>

              {activeTransfers.length > 0 ? (
                <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80">
                  {activeTransfers.slice(0, 5).map((t) => {
                    const pct = t.fileSize > 0 ? Math.min(100, Math.round((t.bytesTransferred / t.fileSize) * 100)) : 0;
                    return (
                      <div key={t.id} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            {t.direction === 'send' ? (
                              <ArrowUpRight className="h-4 w-4 shrink-0 text-cyan-600 dark:text-[#32D9FF]" />
                            ) : (
                              <ArrowDownLeft className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            )}
                            <span className="truncate text-sm font-medium text-slate-900 dark:text-white">{t.fileName}</span>
                          </div>
                          <span className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                            {pct}%
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1D2330]">
                          <div
                            className={`h-full rounded-full transition-all ${
                              t.status === 'paused' ? 'bg-amber-500' : 'bg-gradient-to-r from-[#FF174F] to-[#32D9FF]'
                            }`}
                            style={{width: `${pct}%`}}
                          />
                        </div>
                        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {t.status === 'paused' ? 'Paused' : t.status === 'verifying' ? 'Verifying SHA-256' : formatSpeed(t.speedBytesPerSec)} · {formatBytes(t.bytesTransferred)} / {formatBytes(t.fileSize)} · {t.peerName}
                        </p>
                      </div>
                    );
                  })}
                </div>
              ) : history.length > 0 ? (
                <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80">
                  {history.slice(0, 5).map((h) => (
                    <div key={h.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="flex min-w-0 items-center gap-2.5">
                        {h.status === 'completed' ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <XCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{h.fileName}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {h.direction === 'send' ? 'Sent to' : 'Received from'} {h.peerName} · {formatRelativeTime(h.completedAt)}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                        {formatBytes(h.fileSize)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No transfers recorded yet</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Scan a QR code or pair a device in Nearby Devices to start sharing directly.
                  </p>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
