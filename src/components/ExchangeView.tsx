import React, {useMemo, useState} from 'react';
import {
  ArrowLeftRight,
  CalendarClock,
  Check,
  Clock,
  FileQuestion,
  FolderSync,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ConnectedPeerMeta,
  DataBankFileMeta,
  DataBankFolder,
  ExchangeListing,
  ScheduledTransferItem,
  SmartFileRequest,
} from '../types';
import {formatBytes, formatRelativeTime} from '../utils/format';

interface ExchangeViewProps {
  selfPeerId: string;
  peers: ConnectedPeerMeta[];
  files: DataBankFileMeta[];
  folders: DataBankFolder[];
  listings: ExchangeListing[];
  fileRequests: SmartFileRequest[];
  scheduledQueue: ScheduledTransferItem[];
  adminOnlyUpload: boolean;
  isRoomOnline: boolean;
  onPostListing: (params: {
    fileName: string;
    fileSize: number;
    mimeType: string;
    note?: string;
    hours: number;
    allowDownload: boolean;
  }) => boolean;
  onDeleteListing: (id: string) => void;
  onSendFileRequest: (toPeerId: string, description: string, formatHint?: string) => boolean;
  onRespondFileRequest: (req: SmartFileRequest, approved: boolean) => void;
  onAddScheduled: (item: Omit<ScheduledTransferItem, 'id' | 'createdAt' | 'status'>) => void;
  onRemoveScheduled: (id: string) => void;
  onSendScheduledNow: (item: ScheduledTransferItem) => void;
  onReportRoom: (reason: string) => boolean;
  onToast: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

type ExchangeTab = 'exchange' | 'requests' | 'queue' | 'sync';

export const ExchangeView: React.FC<ExchangeViewProps> = ({
  selfPeerId,
  peers,
  files,
  folders,
  listings,
  fileRequests,
  scheduledQueue,
  adminOnlyUpload,
  isRoomOnline,
  onPostListing,
  onDeleteListing,
  onSendFileRequest,
  onRespondFileRequest,
  onAddScheduled,
  onRemoveScheduled,
  onSendScheduledNow,
  onReportRoom,
  onToast,
}) => {
  const [tab, setTab] = useState<ExchangeTab>('exchange');

  // Exchange form
  const [selectedFileId, setSelectedFileId] = useState<string>(files[0]?.id || '');
  const [note, setNote] = useState('');
  const [hours, setHours] = useState(6);
  const [allowDownload, setAllowDownload] = useState(true);

  // Request form
  const [reqPeerId, setReqPeerId] = useState<string>(peers[0]?.peer.id || '');
  const [reqDesc, setReqDesc] = useState('');
  const [reqFormat, setReqFormat] = useState('PDF');

  // Scheduled form
  const [schedPeerId, setSchedPeerId] = useState<string>(peers[0]?.peer.id || '');
  const [schedFileId, setSchedFileId] = useState<string>(files[0]?.id || '');

  // Sync plan
  const [syncFolderId, setSyncFolderId] = useState<string>(folders[0]?.id || 'all');
  const [syncMode, setSyncMode] = useState<'one-way' | 'two-way'>('one-way');
  const [syncConflictPolicy, setSyncConflictPolicy] = useState<'ask' | 'keep-newer' | 'keep-both'>('ask');
  const [syncStatus, setSyncStatus] = useState<string | null>(null);

  const connectedPeers = useMemo(
    () => peers.filter((p) => p.state === 'connected' || p.channelOpen),
    [peers],
  );

  const activeListings = useMemo(
    () => listings.filter((l) => l.expiresAt > Date.now()),
    [listings],
  );

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (adminOnlyUpload) {
      onToast('Room Safety currently restricts new exchange uploads to admins.', 'error');
      return;
    }
    const target = files.find((f) => f.id === selectedFileId);
    if (!target) {
      onToast('Select a saved DataBank file first.', 'error');
      return;
    }
    const ok = onPostListing({
      fileName: target.name,
      fileSize: target.size,
      mimeType: target.mimeType,
      note: note.trim() || undefined,
      hours,
      allowDownload,
    });
    if (ok) {
      setNote('');
      onToast(`Listed "${target.name}" in Nearby Exchange.`, 'success');
    } else {
      onToast('Connect to the local room to publish exchange listings.', 'error');
    }
  };

  const handleSendReq = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqPeerId || !reqDesc.trim()) {
      onToast('Choose a device and describe the file you need.', 'error');
      return;
    }
    const ok = onSendFileRequest(reqPeerId, reqDesc.trim(), reqFormat.trim() || undefined);
    if (ok) {
      setReqDesc('');
      onToast('Smart File Request sent.', 'success');
    } else {
      onToast('Room signaling is offline — request cannot be sent right now.', 'error');
    }
  };

  const handleSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    const peerMeta = peers.find((p) => p.peer.id === schedPeerId);
    const file = files.find((f) => f.id === schedFileId);
    if (!peerMeta || !file) {
      onToast('Select both a recipient device and a DataBank file.', 'error');
      return;
    }
    onAddScheduled({
      targetPeerId: peerMeta.peer.id,
      targetPeerName: peerMeta.peer.name,
      fileId: file.id,
      fileName: file.name,
      fileSize: file.size,
    });
    onToast(`Queued "${file.name}" for ${peerMeta.peer.name}.`, 'success');
  };

  const handlePrepareSync = () => {
    const count =
      syncFolderId === 'all'
        ? files.length
        : files.filter((f) => f.folderId === syncFolderId).length;
    if (connectedPeers.length === 0) {
      setSyncStatus(
        `Prepared ${count} local file(s) (${syncMode}, conflicts: ${syncConflictPolicy}). Connect a peer on the same room to run an actual transfer — offline delivery is never simulated.`,
      );
      return;
    }
    setSyncStatus(
      `Ready to sync ${count} file(s) with ${connectedPeers.length} connected peer(s) (${syncMode}, conflict rule: ${syncConflictPolicy}). Open Smart Send in Transfers to push selected files over WebRTC.`,
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Nearby Exchange & Queue
          </h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            Temporary room exchange, smart file requests, scheduled transfers, and DataBank sync planning.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            const ok = onReportRoom('Reported inappropriate exchange content');
            onToast(
              ok ? 'Room safety alert sent to connected devices.' : 'Connect to room first to submit a report.',
              ok ? 'info' : 'error',
            );
          }}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20"
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          Report Issue
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            {id: 'exchange', label: 'Nearby Exchange', icon: ArrowLeftRight},
            {id: 'requests', label: `File Requests (${fileRequests.length})`, icon: FileQuestion},
            {id: 'queue', label: `Scheduled Queue (${scheduledQueue.length})`, icon: CalendarClock},
            {id: 'sync', label: 'DataBank Sync', icon: FolderSync},
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'border-cyan-500 bg-cyan-500 text-slate-950 shadow-sm shadow-cyan-500/30'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* EXCHANGE TAB */}
      {tab === 'exchange' && (
        <div className="grid gap-5 lg:grid-cols-5">
          <form
            onSubmit={handlePublish}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.03] lg:col-span-2"
          >
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              List a File for Nearby Peers
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Publishes metadata to the active room so peers can request a verified peer-to-peer transfer. Listings expire automatically.
            </p>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                DataBank File
              </label>
              <select
                value={selectedFileId}
                onChange={(e) => setSelectedFileId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
              >
                <option value="">Select a file...</option>
                {files.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({formatBytes(f.size)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Optional Note
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Lab notes for today"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Expires After (hrs)
                </label>
                <input
                  type="number"
                  min={1}
                  max={48}
                  value={hours}
                  onChange={(e) => setHours(Number(e.target.value) || 6)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
                />
              </div>
              <label className="mt-5 flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={allowDownload}
                  onChange={(e) => setAllowDownload(e.target.checked)}
                  className="h-4 w-4 rounded accent-cyan-500"
                />
                Allow requests
              </label>
            </div>
            <button
              type="submit"
              disabled={!isRoomOnline || files.length === 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Publish to Exchange
            </button>
          </form>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.03] lg:col-span-3">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Active Exchange Listings ({activeListings.length})
            </h3>
            {activeListings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
                No temporary exchange items posted in this room yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeListings.map((item) => {
                  const isMine = item.ownerId === selfPeerId;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-white/10 dark:bg-white/[0.02]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {item.fileName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {formatBytes(item.fileSize)} · Shared by {item.ownerName} · Expires{' '}
                          {new Date(item.expiresAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                        {item.note && (
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{item.note}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {!isMine && item.allowDownload && (
                          <button
                            type="button"
                            onClick={() => {
                              const ok = onSendFileRequest(
                                item.ownerId,
                                `Requesting exchange item: ${item.fileName}`,
                              );
                              onToast(
                                ok
                                  ? `Requested "${item.fileName}" from ${item.ownerName}.`
                                  : 'Connect to room first.',
                                ok ? 'success' : 'error',
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 px-2.5 py-1.5 text-xs font-semibold text-cyan-700 hover:bg-cyan-500/25 dark:text-[#FF174F]"
                          >
                            <Send className="h-3.5 w-3.5" />
                            Request File
                          </button>
                        )}
                        {isMine && (
                          <button
                            type="button"
                            onClick={() => onDeleteListing(item.id)}
                            aria-label="Remove listing"
                            className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SMART FILE REQUESTS TAB */}
      {tab === 'requests' && (
        <div className="grid gap-5 lg:grid-cols-5">
          <form
            onSubmit={handleSendReq}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.03] lg:col-span-2"
          >
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Request a File from a Peer
            </h3>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Nearby Peer
              </label>
              <select
                value={reqPeerId}
                onChange={(e) => setReqPeerId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
              >
                <option value="">Select peer...</option>
                {peers.map((p) => (
                  <option key={p.peer.id} value={p.peer.id}>
                    {p.peer.name} ({p.state})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                What file do you need?
              </label>
              <input
                type="text"
                value={reqDesc}
                onChange={(e) => setReqDesc(e.target.value)}
                placeholder="e.g. Physics Chapter 4 PDF"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Format Hint (optional)
              </label>
              <input
                type="text"
                value={reqFormat}
                onChange={(e) => setReqFormat(e.target.value)}
                placeholder="PDF, MP4, ZIP..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={!isRoomOnline || peers.length === 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              Send Request
            </button>
          </form>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.03] lg:col-span-3">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Request History & Approvals
            </h3>
            {fileRequests.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
                No file requests yet. Requests expire after 15 minutes.
              </div>
            ) : (
              <div className="space-y-2.5">
                {fileRequests.map((req) => {
                  const expired = req.expiresAt < Date.now() && req.status === 'pending';
                  const isIncoming = req.toPeerId === selfPeerId;
                  return (
                    <div
                      key={req.id}
                      className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-white/10 dark:bg-white/[0.02]"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {req.description}
                          {req.formatHint ? ` (${req.formatHint})` : ''}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {isIncoming ? `From ${req.fromPeerName}` : `To ${req.toPeerName}`} ·{' '}
                          {formatRelativeTime(req.createdAt)} · Status:{' '}
                          <span className="font-semibold uppercase">
                            {expired ? 'expired' : req.status}
                          </span>
                        </p>
                      </div>
                      {isIncoming && req.status === 'pending' && !expired && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onRespondFileRequest(req, true)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => onRespondFileRequest(req, false)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400"
                          >
                            <X className="h-3.5 w-3.5" />
                            Decline
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SCHEDULED QUEUE TAB */}
      {tab === 'queue' && (
        <div className="grid gap-5 lg:grid-cols-5">
          <form
            onSubmit={handleSchedule}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.03] lg:col-span-2"
          >
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Queue for Reconnection
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Items remain honestly <span className="font-semibold">queued</span> while the peer is offline and never claim false delivery until sent over a live link.
            </p>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Target Device
              </label>
              <select
                value={schedPeerId}
                onChange={(e) => setSchedPeerId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
              >
                <option value="">Select peer...</option>
                {peers.map((p) => (
                  <option key={p.peer.id} value={p.peer.id}>
                    {p.peer.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                File from DataBank
              </label>
              <select
                value={schedFileId}
                onChange={(e) => setSchedFileId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
              >
                <option value="">Select file...</option>
                {files.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({formatBytes(f.size)})
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={peers.length === 0 || files.length === 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Clock className="h-4 w-4" />
              Add to Queue
            </button>
          </form>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.03] lg:col-span-3">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Pending Queue ({scheduledQueue.length})
            </h3>
            {scheduledQueue.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
                No scheduled transfers queued.
              </div>
            ) : (
              <div className="space-y-2.5">
                {scheduledQueue.map((item) => {
                  const isReady = connectedPeers.some((p) => p.peer.id === item.targetPeerId);
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-white/10 dark:bg-white/[0.02]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {item.fileName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          To {item.targetPeerName} · {formatBytes(item.fileSize)} ·{' '}
                          <span className="font-semibold uppercase">
                            {item.status === 'sent' ? 'sent' : isReady ? 'peer ready' : 'queued (offline)'}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {item.status !== 'sent' && isReady && (
                          <button
                            type="button"
                            onClick={() => onSendScheduledNow(item)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                          >
                            <Send className="h-3.5 w-3.5" />
                            Send Now
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemoveScheduled(item.id)}
                          aria-label="Remove queued transfer"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/[0.06]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* DATABANK SYNC TAB */}
      {tab === 'sync' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-white/[0.03]">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Local DataBank Sync Planner
          </h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Prepares a folder sync plan for active local peer connections. No background cloud sync runs here — files only move over verified WebRTC links when both devices are connected.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Folder Scope
              </label>
              <select
                value={syncFolderId}
                onChange={(e) => setSyncFolderId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
              >
                <option value="all">All DataBank Files ({files.length})</option>
                {folders.map((fo) => (
                  <option key={fo.id} value={fo.id}>
                    {fo.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Direction
              </label>
              <select
                value={syncMode}
                onChange={(e) => setSyncMode(e.target.value as 'one-way' | 'two-way')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
              >
                <option value="one-way">One-way backup (send only)</option>
                <option value="two-way">Two-way mirror</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Conflict Rule
              </label>
              <select
                value={syncConflictPolicy}
                onChange={(e) =>
                  setSyncConflictPolicy(e.target.value as 'ask' | 'keep-newer' | 'keep-both')
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
              >
                <option value="ask">Ask before overwriting</option>
                <option value="keep-newer">Keep newer file</option>
                <option value="keep-both">Keep both copies</option>
              </select>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handlePrepareSync}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400"
            >
              <RefreshCw className="h-4 w-4" />
              Check Sync Plan
            </button>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {connectedPeers.length} live peer connection(s) available
            </span>
          </div>
          {syncStatus && (
            <div className="mt-4 rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-3.5 text-xs text-cyan-800 dark:text-cyan-200">
              {syncStatus}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
