import React, {useRef, useState} from 'react';
import {Film, Pause, Play, Send, Trash2, Upload} from 'lucide-react';
import type {ConnectedPeerMeta, DataBankFileMeta, TransferCheckpoint} from '../types';
import {captureVideoThumbnail, formatBytes, formatSpeed} from '../utils/format';

interface VideosViewProps {
  peers: ConnectedPeerMeta[];
  savedVideos: DataBankFileMeta[];
  videoTransfers: TransferCheckpoint[];
  onSendVideos: (files: File[], targetPeerIds: string[]) => Promise<void>;
  onSaveVideoToVault: (files: File[]) => Promise<void>;
  onPreviewVideo: (file: DataBankFileMeta) => void;
  onDeleteVideo: (fileId: string) => void;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
}

interface StagedVideo {
  file: File;
  thumb?: string;
}

export const VideosView: React.FC<VideosViewProps> = ({
  peers,
  savedVideos,
  videoTransfers,
  onSendVideos,
  onSaveVideoToVault,
  onPreviewVideo,
  onDeleteVideo,
  onPause,
  onResume,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [staged, setStaged] = useState<StagedVideo[]>([]);
  const [busy, setBusy] = useState(false);

  const connectedPeers = peers.filter((p) => p.channelOpen);

  const handlePickVideos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const loaded: StagedVideo[] = [];
    for (const file of files) {
      const thumb = await captureVideoThumbnail(file);
      loaded.push({file, thumb});
    }
    setStaged((prev) => [...prev, ...loaded]);
  };

  const handleSendAll = async () => {
    if (staged.length === 0 || connectedPeers.length === 0) return;
    setBusy(true);
    try {
      await onSendVideos(
        staged.map((s) => s.file),
        connectedPeers.map((p) => p.peer.id),
      );
      setStaged([]);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAll = async () => {
    if (staged.length === 0) return;
    setBusy(true);
    try {
      await onSaveVideoToVault(staged.map((s) => s.file));
      setStaged([]);
    } finally {
      setBusy(false);
    }
  };

  const activeVideos = videoTransfers.filter(
    (t) => t.status === 'transferring' || t.status === 'paused' || t.status === 'pending' || t.status === 'verifying',
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">Video sharing</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Stream large videos in resumable chunks with thumbnail previews, or save directly into your encrypted offline DataBank.
          </p>
        </div>
        <div>
          <input
            ref={inputRef}
            type="file"
            accept="video/*"
            multiple
            onChange={(e) => void handlePickVideos(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap"
          >
            <Upload className="h-4 w-4" />
            Select videos
          </button>
        </div>
      </div>

      {/* Staged videos ready to send or save */}
      {staged.length > 0 && (
        <div className="rounded-2xl border border-blue-200 bg-white p-5 space-y-4 dark:border-blue-500/30 dark:bg-[#151923]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Selected videos ({staged.length})
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveAll()}
                className="min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-700 hover:border-blue-400 disabled:opacity-50 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200 dark:hover:border-blue-500/50"
              >
                Save to DataBank
              </button>
              <button
                type="button"
                disabled={busy || connectedPeers.length === 0}
                onClick={() => void handleSendAll()}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                Send to {connectedPeers.length} connected
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {staged.map((item, idx) => (
              <div key={`${item.file.name}-${idx}`} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#050609]">
                <div className="relative aspect-video bg-slate-900 flex items-center justify-center">
                  {item.thumb ? (
                    <img src={item.thumb} alt={item.file.name} className="h-full w-full object-cover" />
                  ) : (
                    <Film className="h-8 w-8 text-slate-600" />
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{item.file.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{formatBytes(item.file.size)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStaged((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove video"
                    className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active video transfers */}
      {activeVideos.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:border-[#2B3345]/40 dark:bg-[#151923]">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">Streaming video transfers</h3>
          <div className="space-y-4">
            {activeVideos.map((t) => {
              const pct = t.fileSize > 0 ? Math.min(100, Math.round((t.bytesTransferred / t.fileSize) * 100)) : 0;
              return (
                <div key={t.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center dark:border-white/10 dark:bg-[#050609]">
                  <div className="h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-slate-900 flex items-center justify-center">
                    {t.thumbnailDataUrl ? (
                      <img src={t.thumbnailDataUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <Film className="h-5 w-5 text-slate-500" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{t.fileName}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatBytes(t.bytesTransferred)} / {formatBytes(t.fileSize)} · {t.status === 'paused' ? 'Paused' : formatSpeed(t.speedBytesPerSec)} · {t.peerName}
                    </p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1D2330]">
                      <div
                        className={`h-full rounded-full ${t.status === 'paused' ? 'bg-amber-400' : 'bg-blue-500'}`}
                        style={{width: `${pct}%`}}
                      />
                    </div>
                  </div>
                  <div className="shrink-0">
                    {t.status === 'paused' ? (
                      <button
                        type="button"
                        onClick={() => onResume(t.id)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-medium text-white hover:bg-blue-500"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Resume
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onPause(t.id)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:border-amber-500/60 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200"
                      >
                        <Pause className="h-3.5 w-3.5" />
                        Pause
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Saved videos inside encrypted DataBank */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-white/10">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">Received & saved videos</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{savedVideos.length} stored offline in DataBank</p>
          </div>
        </div>

        {savedVideos.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <Film className="h-9 w-9 text-slate-400 dark:text-slate-500" />
            <p className="mt-3 text-sm font-medium text-slate-800 dark:text-slate-200">No videos stored in DataBank yet</p>
            <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
              Select videos above to send them directly to a nearby device or encrypt and archive them offline on this device.
            </p>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {savedVideos.map((vid) => (
              <div key={vid.id} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#050609]">
                <button
                  type="button"
                  onClick={() => onPreviewVideo(vid)}
                  className="group relative aspect-video w-full overflow-hidden bg-slate-900 flex items-center justify-center"
                >
                  {vid.thumbnailDataUrl ? (
                    <img
                      src={vid.thumbnailDataUrl}
                      alt={vid.name}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  ) : (
                    <Film className="h-8 w-8 text-slate-600" />
                  )}
                  <div className="absolute inset-0 flex items-center justify-center bg-black/35 transition-colors group-hover:bg-black/20">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-600/90 text-white shadow-lg">
                      <Play className="h-5 w-5 translate-x-0.5" />
                    </span>
                  </div>
                </button>
                <div className="flex items-center justify-between gap-2 p-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{vid.name}</p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatBytes(vid.size)} · {vid.sourcePeerName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteVideo(vid.id)}
                    aria-label={`Delete ${vid.name}`}
                    className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
