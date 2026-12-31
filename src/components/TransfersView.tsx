import React, {useRef, useState} from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  Send,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type {ConnectedPeerMeta, TransferCheckpoint} from '../types';
import {formatBytes, formatEta, formatSpeed} from '../utils/format';

interface TransfersViewProps {
  peers: ConnectedPeerMeta[];
  transfers: TransferCheckpoint[];
  onSendFiles: (files: File[], targetPeerIds: string[]) => Promise<void>;
  onSaveToVault: (files: File[]) => Promise<void>;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
  onRemoveCheckpoint: (id: string) => void;
}

export const TransfersView: React.FC<TransfersViewProps> = ({
  peers,
  transfers,
  onSendFiles,
  onSaveToVault,
  onPause,
  onResume,
  onCancel,
  onRetry,
  onRemoveCheckpoint,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [selectedPeerIds, setSelectedPeerIds] = useState<string[]>([]);
  const [filter, setFilter] = useState<'all' | 'active' | 'paused' | 'done'>('all');
  const [busy, setBusy] = useState(false);

  const connectedPeers = peers.filter((p) => p.channelOpen);

  const togglePeer = (id: string) => {
    setSelectedPeerIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const selectAllPeers = () => {
    setSelectedPeerIds(connectedPeers.map((p) => p.peer.id));
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []);
    if (list.length > 0) {
      setSelectedFiles((prev) => [...prev, ...list]);
    }
    e.target.value = '';
  };

  const handleSend = async () => {
    const targets = selectedPeerIds.length > 0 ? selectedPeerIds : connectedPeers.map((p) => p.peer.id);
    if (selectedFiles.length === 0 || targets.length === 0) return;
    setBusy(true);
    try {
      await onSendFiles(selectedFiles, targets);
      setSelectedFiles([]);
    } finally {
      setBusy(false);
    }
  };

  const handleVaultSave = async () => {
    if (selectedFiles.length === 0) return;
    setBusy(true);
    try {
      await onSaveToVault(selectedFiles);
      setSelectedFiles([]);
    } finally {
      setBusy(false);
    }
  };

  const filteredTransfers = transfers.filter((t) => {
    if (filter === 'active') return t.status === 'transferring' || t.status === 'pending' || t.status === 'verifying';
    if (filter === 'paused') return t.status === 'paused';
    if (filter === 'done') return t.status === 'completed' || t.status === 'failed' || t.status === 'cancelled';
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">File transfers & queue</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Select multiple files to stream in 64 KB verified chunks with pause, resume, and saved restart checkpoints.
        </p>
      </div>

      {/* Multi-file sender panel */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">Send files</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Supports images, PDFs, documents, audio, videos, and any other file format.
            </p>
          </div>
          <div>
            <input
              ref={inputRef}
              type="file"
              multiple
              onChange={handleFilePick}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-500/40 dark:bg-blue-600/15 dark:text-sky-200 dark:hover:bg-blue-600/30 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              Choose files
            </button>
          </div>
        </div>

        {/* Selected files list */}
        {selectedFiles.length > 0 && (
          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-slate-50 px-4 dark:divide-slate-800/80 dark:border-white/10 dark:bg-[#050609]">
            {selectedFiles.map((file, idx) => (
              <div key={`${file.name}-${idx}`} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{file.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {formatBytes(file.size)} · {file.type || 'binary'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label={`Remove ${file.name}`}
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Target peer selection */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Target devices ({connectedPeers.length} connected)
            </p>
            {connectedPeers.length > 1 && (
              <button
                type="button"
                onClick={selectAllPeers}
                className="text-xs font-medium text-blue-600 hover:text-blue-500 dark:text-sky-400 dark:hover:text-sky-300"
              >
                Select all (group)
              </button>
            )}
          </div>

          {connectedPeers.length === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-white/10 dark:bg-[#050609] dark:text-slate-400">
              No paired peers connected right now. Pair a device in Nearby to send over WebRTC, or store your selected files directly in the encrypted DataBank.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {connectedPeers.map((p) => {
                const active = selectedPeerIds.includes(p.peer.id);
                return (
                  <button
                    key={p.peer.id}
                    type="button"
                    onClick={() => togglePeer(p.peer.id)}
                    className={`min-h-[40px] rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-400 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-300 dark:hover:border-slate-500'
                    }`}
                  >
                    {p.peer.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            disabled={busy || selectedFiles.length === 0 || connectedPeers.length === 0}
            onClick={() => void handleSend()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-45 whitespace-nowrap"
          >
            <Send className="h-4 w-4" />
            {busy ? 'Preparing...' : 'Send to paired devices'}
          </button>
          <button
            type="button"
            disabled={busy || selectedFiles.length === 0}
            onClick={() => void handleVaultSave()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:border-blue-400 disabled:opacity-45 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200 dark:hover:border-blue-500/50 whitespace-nowrap"
          >
            Save to DataBank
          </button>
        </div>
      </div>

      {/* Transfer queue with filter tabs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-slate-200 dark:border-white/10">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">Transfer manager</h3>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#050609]">
            {([
              {id: 'all', label: 'All'},
              {id: 'active', label: 'Active'},
              {id: 'paused', label: 'Paused'},
              {id: 'done', label: 'Finished'},
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[34px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredTransfers.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm text-slate-700 dark:text-slate-300">No transfers in this view</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Interrupted transfers keep their chunk checkpoint saved locally across restarts.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
            {filteredTransfers.map((t) => {
              const pct = t.fileSize > 0 ? Math.min(100, Math.round((t.bytesTransferred / t.fileSize) * 100)) : 0;
              const remaining = Math.max(0, t.fileSize - t.bytesTransferred);
              return (
                <div key={t.id} className="py-4 space-y-2.5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-blue-600 dark:bg-[#1D2330]/90 dark:text-sky-300">
                        {t.status === 'completed' ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-500 dark:text-emerald-400" />
                        ) : t.status === 'failed' || t.status === 'cancelled' ? (
                          <XCircle className="h-4 w-4 text-rose-500 dark:text-rose-400" />
                        ) : t.direction === 'send' ? (
                          <ArrowUpRight className="h-4 w-4" />
                        ) : (
                          <ArrowDownLeft className="h-4 w-4 text-emerald-500 dark:text-emerald-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{t.fileName}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {t.direction === 'send' ? 'To' : 'From'} {t.peerName} · Chunk {t.completedChunks}/{t.totalChunks} · {t.status}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {(t.status === 'transferring' || t.status === 'pending') && (
                        <button
                          type="button"
                          onClick={() => onPause(t.id)}
                          aria-label={`Pause ${t.fileName}`}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:border-amber-500/60 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200 dark:hover:border-amber-400/60"
                        >
                          <Pause className="h-3.5 w-3.5" />
                          Pause
                        </button>
                      )}
                      {t.status === 'paused' && (
                        <button
                          type="button"
                          onClick={() => onResume(t.id)}
                          aria-label={`Resume ${t.fileName}`}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-500"
                        >
                          <Play className="h-3.5 w-3.5" />
                          Resume
                        </button>
                      )}
                      {t.status === 'failed' && (
                        <button
                          type="button"
                          onClick={() => onRetry(t.id)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-500/50 dark:bg-blue-600/20 dark:text-sky-200 dark:hover:bg-blue-600/35"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Retry
                        </button>
                      )}
                      {(t.status === 'transferring' || t.status === 'paused' || t.status === 'pending') && (
                        <button
                          type="button"
                          onClick={() => onCancel(t.id)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:border-rose-400 hover:text-rose-600 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-300 dark:hover:border-rose-500/50 dark:hover:text-rose-200"
                        >
                          Cancel
                        </button>
                      )}
                      {(t.status === 'completed' || t.status === 'failed' || t.status === 'cancelled') && (
                        <button
                          type="button"
                          onClick={() => onRemoveCheckpoint(t.id)}
                          aria-label={`Remove ${t.fileName}`}
                          className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-rose-400 hover:text-rose-600 dark:border-white/10 dark:text-slate-400 dark:hover:border-rose-500/40 dark:hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1D2330]">
                    <div
                      className={`h-full rounded-full transition-all ${
                        t.status === 'completed'
                          ? 'bg-emerald-500'
                          : t.status === 'paused'
                            ? 'bg-amber-400'
                            : t.status === 'failed' || t.status === 'cancelled'
                              ? 'bg-rose-500'
                              : 'bg-blue-500'
                      }`}
                      style={{width: `${pct}%`}}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>
                      {formatBytes(t.bytesTransferred)} / {formatBytes(t.fileSize)} ({pct}%)
                      {t.status === 'transferring' && ` · ${formatSpeed(t.speedBytesPerSec)} · ${formatEta(remaining, t.speedBytesPerSec)}`}
                      {t.sha256Verified === true && ' · SHA-256 verified'}
                    </span>
                    {t.error && <span className="text-rose-600 dark:text-rose-300">{t.error}</span>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
