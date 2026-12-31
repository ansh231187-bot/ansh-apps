import React, {useMemo, useState} from 'react';
import {
  ArrowRight,
  CheckCircle2,
  GitFork,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {ConnectedPeerMeta, DataBankFileMeta, RelayRequest} from '../types';
import {formatBytes} from '../utils/format';

interface RelayViewProps {
  selfPeerId: string;
  peers: ConnectedPeerMeta[];
  files: DataBankFileMeta[];
  relayRequests: RelayRequest[];
  onSendRelayInvite: (params: {
    fileId: string;
    relayPeerId: string;
    toPeerId: string;
  }) => boolean;
  onRespondRelayInvite: (id: string, fromPeerId: string, accepted: boolean) => void;
  onNotify: (msg: string) => void;
}

export const RelayView: React.FC<RelayViewProps> = ({
  selfPeerId,
  peers,
  files,
  relayRequests,
  onSendRelayInvite,
  onRespondRelayInvite,
  onNotify,
}) => {
  const [selectedFileId, setSelectedFileId] = useState('');
  const [relayPeerId, setRelayPeerId] = useState('');
  const [toPeerId, setToPeerId] = useState('');

  const incomingPending = useMemo(
    () => relayRequests.filter((r) => r.relayPeerId === selfPeerId && r.status === 'pending'),
    [relayRequests, selfPeerId],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFileId || !relayPeerId || !toPeerId) {
      onNotify('Select a file, a relay helper device, and a final destination peer.');
      return;
    }
    if (relayPeerId === toPeerId) {
      onNotify('Relay helper and destination device must be different.');
      return;
    }
    const ok = onSendRelayInvite({fileId: selectedFileId, relayPeerId, toPeerId});
    if (ok) {
      onNotify('Relay invitation sent. Waiting for explicit consent from the helper device.');
      setSelectedFileId('');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
          <GitFork className="w-5 h-5 text-cyan-600 dark:text-[#32D9FF]" />
          OBSIDIAN X Relay
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          Consent-based store-and-forward requests (<span className="font-mono">Device A → Relay B → Device C</span>). Every hop requires explicit approval.
        </p>
      </div>

      <div className="rounded-xl p-3.5 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 flex items-start gap-2.5 text-xs text-emerald-800 dark:text-emerald-200">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          Privacy guarantee: NetBank never silently forwards files through someone else&apos;s phone. Relay helpers see the file name, size, and SHA-256 integrity hash and must explicitly tap <strong>Accept</strong> or <strong>Decline</strong>.
        </span>
      </div>

      {/* Incoming relay invitations requiring consent */}
      {incomingPending.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-amber-700 dark:text-amber-300">
            Pending Relay Requests for You ({incomingPending.length})
          </h3>
          {incomingPending.map((req) => (
            <div
              key={req.id}
              className="rounded-2xl p-4 bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {req.fileName}{' '}
                  <span className="font-normal text-slate-600 dark:text-slate-300">
                    ({formatBytes(req.fileSize)})
                  </span>
                </p>
                <p className="text-xs text-slate-700 dark:text-slate-300 flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold">{req.fromPeerName}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span className="font-semibold text-cyan-700 dark:text-[#FF174F]">You</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span className="font-semibold">{req.toPeerName}</span>
                </p>
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  SHA-256: {req.sha256.slice(0, 24)}…
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onRespondRelayInvite(req.id, req.fromPeerId, true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" /> Accept Relay
                </button>
                <button
                  type="button"
                  onClick={() => onRespondRelayInvite(req.id, req.fromPeerId, false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <XCircle className="w-4 h-4" /> Decline
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Create Relay Invite */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl p-5 bg-white dark:bg-[#151923]/75 border border-slate-200 dark:border-white/10 space-y-4"
        >
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Request a Relay Hop
          </h3>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              File from DataBank
            </label>
            <select
              value={selectedFileId}
              onChange={(e) => setSelectedFileId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D2330] border border-slate-200 dark:border-[#2B3345] text-sm text-slate-900 dark:text-white"
            >
              <option value="">Choose a file...</option>
              {files.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({formatBytes(f.size)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Relay Helper Device (Middle Hop)
            </label>
            <select
              value={relayPeerId}
              onChange={(e) => setRelayPeerId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D2330] border border-slate-200 dark:border-[#2B3345] text-sm text-slate-900 dark:text-white"
            >
              <option value="">Choose relay peer...</option>
              {peers.map((p) => (
                <option key={p.peer.id} value={p.peer.id}>
                  {p.peer.name} ({p.channelOpen ? 'Connected' : 'Discovered'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Final Destination Device
            </label>
            <select
              value={toPeerId}
              onChange={(e) => setToPeerId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D2330] border border-slate-200 dark:border-[#2B3345] text-sm text-slate-900 dark:text-white"
            >
              <option value="">Choose destination peer...</option>
              {peers.map((p) => (
                <option key={p.peer.id} value={p.peer.id}>
                  {p.peer.name}
                </option>
              ))}
            </select>
          </div>

          {peers.length < 2 && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              You need at least 2 other devices in the same room to request a relay hop.
            </p>
          )}

          <button
            type="submit"
            disabled={peers.length < 2 || files.length === 0}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#FF174F] to-[#C60035] hover:from-[#ff2e63] hover:to-[#FF174F] disabled:opacity-45 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-4 h-4" /> Send Relay Invitation
          </button>
        </form>

        {/* Relay Log */}
        <div className="rounded-2xl p-5 bg-white dark:bg-[#151923]/75 border border-slate-200 dark:border-white/10 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Relay Activity ({relayRequests.length})
          </h3>
          {relayRequests.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
              No relay requests in this session yet.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {relayRequests.map((r) => (
                <div
                  key={r.id}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#1D2330]/70 border border-slate-200 dark:border-[#2B3345]/70 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{r.fileName}</p>
                    <span
                      className={`text-[11px] font-semibold capitalize px-2 py-0.5 rounded-md ${
                        r.status === 'accepted' || r.status === 'completed'
                          ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : r.status === 'declined'
                            ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    {r.fromPeerName} → {r.relayPeerName} → {r.toPeerName}
                  </p>
                  <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    {formatBytes(r.fileSize)} • {r.sha256.slice(0, 16)}…
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
