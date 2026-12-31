import React, {useState} from 'react';
import {
  ArrowDownLeft,
  Check,
  Copy,
  Laptop,
  Link2,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Tablet,
  Unlink,
  Users,
} from 'lucide-react';
import type {ConnectedPeerMeta} from '../types';
import {RadarMap} from './RadarMap';

interface NearbyViewProps {
  selfName: string;
  roomId: string;
  lanAddresses: string[];
  peers: ConnectedPeerMeta[];
  signalingState: 'connecting' | 'online' | 'offline';
  onUpdateIdentity: (name: string, roomId: string) => void;
  onConnectPeer: (peerId: string, mode: 'direct' | 'group') => void;
  onDisconnectPeer: (peerId: string) => void;
  onRefreshPeers: () => void;
  onOpenTransfers: () => void;
  onNotify: (msg: string) => void;
}

function DeviceGlyph({type}: {type: ConnectedPeerMeta['peer']['deviceType']}) {
  if (type === 'android' || type === 'ios') return <Smartphone className="h-5 w-5" />;
  if (type === 'tablet') return <Tablet className="h-5 w-5" />;
  return <Laptop className="h-5 w-5" />;
}

export const NearbyView: React.FC<NearbyViewProps> = ({
  selfName,
  roomId,
  lanAddresses,
  peers,
  signalingState,
  onUpdateIdentity,
  onConnectPeer,
  onDisconnectPeer,
  onRefreshPeers,
  onOpenTransfers,
  onNotify,
}) => {
  const [nameInput, setNameInput] = useState(selfName);
  const [roomInput, setRoomInput] = useState(roomId);
  const [copied, setCopied] = useState(false);

  const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}?room=${encodeURIComponent(roomId)}` : '';
  const connectedPeers = peers.filter((p) => p.channelOpen);
  const discoveredPeers = peers.filter((p) => !p.channelOpen);

  const handleSaveIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim() || selfName;
    const cleanRoom = roomInput.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16) || 'LOCAL-MESH';
    setRoomInput(cleanRoom);
    onUpdateIdentity(cleanName, cleanRoom);
    onNotify(`Updated identity in room ${cleanRoom}.`);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onNotify('Discovery link copied to clipboard.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Could not copy automatically. Share the room code manually.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Nearby devices
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Pair devices with a verified 6-digit security code, then send or receive files directly without mobile internet.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenTransfers}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 whitespace-nowrap"
          >
            <Send className="h-3.5 w-3.5" />
            Send files
          </button>
          <button
            type="button"
            onClick={onOpenTransfers}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:border-blue-400 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200 whitespace-nowrap"
          >
            <ArrowDownLeft className="h-3.5 w-3.5" />
            Receive queue
          </button>
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-500/40 dark:bg-blue-600/15 dark:text-sky-200 dark:hover:bg-blue-600/30 whitespace-nowrap"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy room link'}
          </button>
        </div>
      </div>

      {/* Device Identity & Room Form */}
      <form
        onSubmit={handleSaveIdentity}
        className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-12 md:items-end dark:border-[#2B3345]/40 dark:bg-[#151923]"
      >
        <div className="md:col-span-5">
          <label htmlFor="nb-device-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            This device name
          </label>
          <input
            id="nb-device-name"
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            maxLength={40}
            className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-[#2B3345] dark:bg-[#050609] dark:text-white"
          />
        </div>
        <div className="md:col-span-4">
          <label htmlFor="nb-room-code" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Mesh room code
          </label>
          <input
            id="nb-room-code"
            type="text"
            value={roomInput}
            onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
            maxLength={16}
            className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-[#2B3345] dark:bg-[#050609] dark:text-white"
          />
        </div>
        <div className="md:col-span-3">
          <button
            type="submit"
            className="min-h-[42px] w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap"
          >
            Update & join
          </button>
        </div>
        <p className="md:col-span-12 text-xs text-slate-500 dark:text-slate-400">
          Browser mode uses encrypted WebRTC peer-to-peer links
          {lanAddresses.length > 0 ? ` · Local interfaces: ${lanAddresses.join(', ')}` : ''}. Native Bluetooth, Wi-Fi Direct, and Nearby Connections require an Android APK wrapper.
        </p>
      </form>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 flex flex-col gap-6">
          {/* Connected Devices Section */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-white/10">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Connected devices ({connectedPeers.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Ready for encrypted file and video transfers
                </p>
              </div>
              {connectedPeers.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenTransfers}
                  className="text-xs font-medium text-blue-600 hover:text-blue-500 dark:text-sky-400 whitespace-nowrap"
                >
                  Transfer files
                </button>
              )}
            </div>

            {connectedPeers.length === 0 ? (
              <p className="py-5 text-xs text-slate-500 dark:text-slate-400">
                No devices are paired yet. Connect to a nearby device below to start sharing.
              </p>
            ) : (
              <div className="mt-1 divide-y divide-slate-100 dark:divide-slate-800/80">
                {connectedPeers.map((item) => (
                  <div key={item.peer.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-600/25 dark:text-sky-300">
                        <DeviceGlyph type={item.peer.deviceType} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{item.peer.name}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="capitalize">{item.peer.deviceType}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-600 dark:text-emerald-400">Paired</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-mono text-blue-700 dark:text-sky-300 tabular-nums">
                            <ShieldCheck className="h-3 w-3" />
                            {item.verificationCode}
                          </span>
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDisconnectPeer(item.peer.id)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:border-rose-400 hover:text-rose-600 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200 dark:hover:border-rose-500/60 dark:hover:text-rose-200 whitespace-nowrap"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      Disconnect
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Discovered Available Devices */}
          <div className="flex-1 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-white/10">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Available nearby ({discoveredPeers.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Devices discovered in room {roomId}
                </p>
              </div>
              <button
                type="button"
                onClick={onRefreshPeers}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200 dark:hover:border-blue-500/50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
            </div>

            {discoveredPeers.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <Users className="h-8 w-8 text-slate-400 dark:text-slate-500" />
                <p className="mt-3 text-sm font-medium text-slate-800 dark:text-slate-200">
                  No unpaired devices in room {roomId}
                </p>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Open this room link on a second phone or browser tab to see live peer discovery and pair securely.
                </p>
              </div>
            ) : (
              <div className="mt-1 divide-y divide-slate-100 dark:divide-slate-800/80">
                {discoveredPeers.map((item) => (
                  <div
                    key={item.peer.id}
                    className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-[#1D2330] dark:text-slate-300">
                        <DeviceGlyph type={item.peer.deviceType} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{item.peer.name}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="capitalize">{item.peer.deviceType}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {item.state === 'requesting'
                              ? 'Awaiting approval'
                              : item.state === 'connecting'
                                ? 'Pairing'
                                : item.state === 'rejected'
                                  ? 'Declined'
                                  : 'Available'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-mono text-blue-700 dark:text-sky-300 tabular-nums">
                            <ShieldCheck className="h-3 w-3" />
                            {item.verificationCode}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onConnectPeer(item.peer.id, 'direct')}
                        disabled={item.state === 'requesting' || item.state === 'connecting'}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#FF174F] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#C60035] disabled:opacity-50 whitespace-nowrap"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        {item.state === 'requesting' ? 'Pending' : 'Connect'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onConnectPeer(item.peer.id, 'group')}
                        disabled={item.state === 'requesting' || item.state === 'connecting'}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:border-blue-400 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200 disabled:opacity-50 whitespace-nowrap"
                      >
                        <Users className="h-3.5 w-3.5" />
                        Group
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Interactive Radar */}
        <div className="lg:col-span-5">
          <RadarMap
            peers={peers}
            selfName={selfName}
            signalingState={signalingState}
            onSelectPeer={(p) => {
              if (!p.channelOpen) onConnectPeer(p.peer.id, 'direct');
            }}
            onRefresh={onRefreshPeers}
          />
        </div>
      </div>
    </div>
  );
};
