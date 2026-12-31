import React, {useMemo, useState} from 'react';
import {
  Activity,
  Laptop,
  Network,
  Radio,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Tablet,
  Wifi,
  Zap,
} from 'lucide-react';
import type {ConnectedPeerMeta, DeviceType, PeerInfo, TransferCheckpoint} from '../types';
import {formatBytes} from '../utils/format';

interface UniverseViewProps {
  selfPeer: PeerInfo | null;
  deviceName: string;
  deviceType: DeviceType;
  roomId: string;
  peers: ConnectedPeerMeta[];
  transfers: TransferCheckpoint[];
  signalingState: 'connecting' | 'online' | 'offline';
  onRefreshPeers: () => void;
  onConnectPeer: (peerId: string, mode: 'direct' | 'group') => void;
  onDisconnectPeer: (peerId: string) => void;
}

interface PositionedNode {
  id: string;
  name: string;
  deviceType: DeviceType;
  x: number;
  y: number;
  state: 'self' | ConnectedPeerMeta['state'];
  channelOpen: boolean;
  mode: 'direct' | 'group';
  verificationCode?: string;
  activeTransfer?: TransferCheckpoint;
}

const CENTER_X = 400;
const CENTER_Y = 230;

function deviceLabel(type: DeviceType): string {
  if (type === 'android') return 'Android';
  if (type === 'ios') return 'iPhone / iPad';
  if (type === 'tablet') return 'Tablet';
  return 'Desktop';
}

function DeviceGlyph({type, className}: {type: DeviceType; className?: string}) {
  if (type === 'desktop') return <Laptop className={className} />;
  if (type === 'tablet') return <Tablet className={className} />;
  return <Smartphone className={className} />;
}

export const UniverseView: React.FC<UniverseViewProps> = ({
  selfPeer,
  deviceName,
  deviceType,
  roomId,
  peers,
  transfers,
  signalingState,
  onRefreshPeers,
  onConnectPeer,
  onDisconnectPeer,
}) => {
  const [selectedId, setSelectedId] = useState<string>('self');

  const activeTransfers = useMemo(
    () => transfers.filter((t) => t.status === 'transferring' || t.status === 'verifying'),
    [transfers],
  );

  const nodes: PositionedNode[] = useMemo(() => {
    const list: PositionedNode[] = [
      {
        id: 'self',
        name: deviceName || selfPeer?.name || 'This Device',
        deviceType,
        x: CENTER_X,
        y: CENTER_Y,
        state: 'self',
        channelOpen: true,
        mode: 'direct',
      },
    ];

    const count = peers.length;
    peers.forEach((meta, idx) => {
      const ringRadius = meta.channelOpen ? 128 : 178;
      const angle = (idx / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
      const activeTransfer = activeTransfers.find((t) => t.peerId === meta.peer.id);
      list.push({
        id: meta.peer.id,
        name: meta.peer.name,
        deviceType: meta.peer.deviceType,
        x: CENTER_X + Math.cos(angle) * ringRadius,
        y: CENTER_Y + Math.sin(angle) * ringRadius,
        state: meta.state,
        channelOpen: meta.channelOpen,
        mode: meta.mode,
        verificationCode: meta.verificationCode,
        activeTransfer,
      });
    });

    return list;
  }, [peers, deviceName, deviceType, selfPeer?.name, activeTransfers]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedId) || nodes[0],
    [nodes, selectedId],
  );

  const connectedCount = peers.filter((p) => p.channelOpen).length;
  const totalSpeed = activeTransfers.reduce((sum, t) => sum + t.speedBytesPerSec, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Network className="w-5 h-5 text-cyan-600 dark:text-[#32D9FF]" />
            OBSIDIAN X Universe
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Live topology of real devices in room <span className="font-mono font-semibold text-cyan-700 dark:text-[#FF174F]">{roomId}</span>. No simulated peers are displayed.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefreshPeers}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-[#151923] border border-slate-200 dark:border-[#FF174F]/35 text-sm font-medium text-slate-800 dark:text-cyan-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          Scan Room
        </button>
      </div>

      {/* Live metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl p-4 bg-white/85 dark:bg-[#151923]/80 backdrop-blur-md border border-slate-200 dark:border-white/10">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Visible Devices</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">{peers.length + 1}</p>
        </div>
        <div className="rounded-2xl p-4 bg-white/85 dark:bg-[#151923]/80 backdrop-blur-md border border-slate-200 dark:border-white/10">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Active P2P Links</p>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">{connectedCount}</p>
        </div>
        <div className="rounded-2xl p-4 bg-white/85 dark:bg-[#151923]/80 backdrop-blur-md border border-slate-200 dark:border-white/10">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Live Transfers</p>
          <p className="text-2xl font-bold text-cyan-600 dark:text-[#32D9FF] tabular-nums mt-1">{activeTransfers.length}</p>
        </div>
        <div className="rounded-2xl p-4 bg-white/85 dark:bg-[#151923]/80 backdrop-blur-md border border-slate-200 dark:border-white/10">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Throughput</p>
          <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 tabular-nums mt-1">
            {totalSpeed > 0 ? `${formatBytes(totalSpeed)}/s` : '0 B/s'}
          </p>
        </div>
      </div>

      {/* Topology Canvas + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 rounded-2xl overflow-hidden bg-slate-950 border border-slate-200 dark:border-cyan-500/25 shadow-lg relative">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-800/90 bg-slate-900/70">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <Radio className={`w-4 h-4 ${signalingState === 'online' ? 'text-emerald-400 animate-pulse' : 'text-amber-400'}`} />
              <span className="font-medium">
                {signalingState === 'online'
                  ? 'Mesh Signaling Active'
                  : signalingState === 'connecting'
                    ? 'Connecting to room...'
                    : 'Offline (showing local node)'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
                This Device
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                P2P Connected
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-400" />
                Discovered
              </span>
            </div>
          </div>

          <div className="relative aspect-[16/10] sm:aspect-[16/9] w-full bg-[radial-gradient(circle_at_center,rgba(6,182,212,0.12)_0%,rgba(2,6,23,0.98)_70%)]">
            <svg viewBox="0 0 800 460" className="w-full h-full select-none">
              <defs>
                <radialGradient id="nbGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="nbLinkActive" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#22d3ee" />
                  <stop offset="100%" stopColor="#34d399" />
                </linearGradient>
              </defs>

              {/* Orbital rings */}
              <circle cx={CENTER_X} cy={CENTER_Y} r={128} fill="none" stroke="rgba(56,189,248,0.16)" strokeDasharray="4 6" />
              <circle cx={CENTER_X} cy={CENTER_Y} r={178} fill="none" stroke="rgba(59,130,246,0.12)" strokeDasharray="2 8" />
              <circle cx={CENTER_X} cy={CENTER_Y} r={72} fill="url(#nbGlow)" />

              {/* Edges between self and peers */}
              {nodes
                .filter((n) => n.id !== 'self')
                .map((node) => {
                  const isActive = Boolean(node.activeTransfer);
                  const stroke = node.channelOpen
                    ? 'url(#nbLinkActive)'
                    : 'rgba(148,163,184,0.32)';
                  const pathId = `edge-${node.id}`;
                  const fromSend = node.activeTransfer?.direction === 'send';
                  const pathD = fromSend
                    ? `M ${CENTER_X} ${CENTER_Y} L ${node.x} ${node.y}`
                    : `M ${node.x} ${node.y} L ${CENTER_X} ${CENTER_Y}`;

                  return (
                    <g key={node.id}>
                      <line
                        x1={CENTER_X}
                        y1={CENTER_Y}
                        x2={node.x}
                        y2={node.y}
                        stroke={stroke}
                        strokeWidth={node.channelOpen ? (isActive ? 3 : 2) : 1.5}
                        strokeDasharray={node.channelOpen ? undefined : '5 6'}
                      />
                      {isActive && (
                        <>
                          <path id={pathId} d={pathD} fill="none" />
                          <circle r="5" fill="#22d3ee">
                            <animateMotion dur="1.15s" repeatCount="indefinite">
                              <mpath href={`#${pathId}`} />
                            </animateMotion>
                          </circle>
                          <circle r="3.5" fill="#34d399">
                            <animateMotion dur="1.15s" begin="0.45s" repeatCount="indefinite">
                              <mpath href={`#${pathId}`} />
                            </animateMotion>
                          </circle>
                        </>
                      )}
                    </g>
                  );
                })}

              {/* Nodes */}
              {nodes.map((node) => {
                const isSelf = node.id === 'self';
                const isSelected = node.id === selectedNode?.id;
                const fill = isSelf
                  ? '#0891b2'
                  : node.channelOpen
                    ? '#059669'
                    : node.state === 'connecting' || node.state === 'requesting'
                      ? '#d97706'
                      : '#1e3a8a';
                const ring = isSelf
                  ? '#67e8f9'
                  : node.channelOpen
                    ? '#6ee7b7'
                    : '#60a5fa';
                const r = isSelf ? 32 : 24;

                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    onClick={() => setSelectedId(node.id)}
                    className="cursor-pointer"
                  >
                    {isSelected && (
                      <circle r={r + 10} fill="none" stroke={ring} strokeWidth={2} strokeOpacity={0.75} />
                    )}
                    {isSelf && (
                      <circle r={r + 16} fill="none" stroke="#22d3ee" strokeWidth={1.5} strokeOpacity={0.3}>
                        <animate attributeName="r" values={`${r + 6};${r + 24};${r + 6}`} dur="3.4s" repeatCount="indefinite" />
                        <animate attributeName="stroke-opacity" values="0.5;0;0.5" dur="3.4s" repeatCount="indefinite" />
                      </circle>
                    )}
                    <circle r={r} fill={fill} stroke={ring} strokeWidth={2.5} />
                    <text
                      y={5}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize={isSelf ? 12 : 11}
                      fontWeight={700}
                      fontFamily="ui-sans-serif, system-ui, sans-serif"
                    >
                      {isSelf ? 'YOU' : node.name.slice(0, 2).toUpperCase()}
                    </text>
                    <text
                      y={r + 18}
                      textAnchor="middle"
                      fill="#e2e8f0"
                      fontSize={12}
                      fontWeight={600}
                      fontFamily="ui-sans-serif, system-ui, sans-serif"
                    >
                      {node.name.length > 16 ? `${node.name.slice(0, 15)}…` : node.name}
                    </text>
                    {node.activeTransfer && (
                      <text
                        y={r + 33}
                        textAnchor="middle"
                        fill="#22d3ee"
                        fontSize={10}
                        fontFamily="ui-monospace, SFMono-Regular, monospace"
                      >
                        {node.activeTransfer.direction === 'send' ? '↑ ' : '↓ '}
                        {Math.round((node.activeTransfer.bytesTransferred / Math.max(1, node.activeTransfer.fileSize)) * 100)}%
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            {peers.length === 0 && (
              <div className="absolute bottom-4 left-4 right-4 rounded-xl bg-slate-900/90 border border-slate-700/80 px-4 py-3 text-center">
                <p className="text-xs text-slate-300">
                  No other devices in room <span className="font-mono text-cyan-300">{roomId}</span> yet. Open this app on another phone/laptop or scan your QR code in <span className="text-white font-semibold">QR &amp; Identity</span> to expand your Universe.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Selected Node Inspector */}
        <div className="rounded-2xl p-5 bg-white/90 dark:bg-[#151923] backdrop-blur-md border border-slate-200 dark:border-white/10 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#FF174F] to-[#32D9FF] text-white flex items-center justify-center shrink-0">
                <DeviceGlyph type={selectedNode.deviceType} className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                  {selectedNode.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedNode.id === 'self' ? 'Host Device (You)' : `${deviceLabel(selectedNode.deviceType)} • ${selectedNode.mode}`}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-white/10">
                <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Wifi className="w-4 h-4" /> Status
                </span>
                <span
                  className={`font-semibold capitalize ${
                    selectedNode.id === 'self' || selectedNode.channelOpen
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-blue-600 dark:text-blue-400'
                  }`}
                >
                  {selectedNode.id === 'self' ? 'Online Hub' : selectedNode.channelOpen ? 'Encrypted P2P' : selectedNode.state}
                </span>
              </div>

              {selectedNode.verificationCode && (
                <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-white/10">
                  <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" /> Safety Code
                  </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-[#FF174F]">
                    {selectedNode.verificationCode}
                  </span>
                </div>
              )}

              {selectedNode.activeTransfer && (
                <div className="rounded-xl p-3 bg-cyan-50 dark:bg-cyan-500/10 border border-cyan-200 dark:border-[#FF174F]/35">
                  <p className="text-xs font-semibold text-cyan-800 dark:text-[#FF174F] flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5" /> Active Data Stream
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-200 truncate mt-1">
                    {selectedNode.activeTransfer.fileName}
                  </p>
                  <p className="text-[11px] font-mono text-cyan-700 dark:text-[#32D9FF] mt-1 tabular-nums">
                    {formatBytes(selectedNode.activeTransfer.bytesTransferred)} / {formatBytes(selectedNode.activeTransfer.fileSize)} • {formatBytes(selectedNode.activeTransfer.speedBytesPerSec)}/s
                  </p>
                </div>
              )}
            </div>
          </div>

          {selectedNode.id !== 'self' && (
            <div className="flex flex-col gap-2">
              {selectedNode.channelOpen ? (
                <button
                  type="button"
                  onClick={() => onDisconnectPeer(selectedNode.id)}
                  className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Disconnect Peer
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onConnectPeer(selectedNode.id, 'direct')}
                    className="py-2.5 rounded-xl bg-gradient-to-r from-[#FF174F] to-[#C60035] hover:from-[#ff2e63] hover:to-[#FF174F] text-white text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <Zap className="w-3.5 h-3.5" /> Direct Link
                  </button>
                  <button
                    type="button"
                    onClick={() => onConnectPeer(selectedNode.id, 'group')}
                    className="py-2.5 rounded-xl bg-slate-100 dark:bg-[#1D2330] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Group Invite
                  </button>
                </div>
              )}
            </div>
          )}

          {selectedNode.id === 'self' && (
            <div className="rounded-xl p-3 bg-slate-50 dark:bg-[#1D2330]/60 border border-slate-200 dark:border-[#2B3345]/60 text-xs text-slate-600 dark:text-slate-400">
              Click any orbiting peer node to inspect its SHA-256 pairing code, active transfer speed, or establish an encrypted WebRTC DataChannel.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
