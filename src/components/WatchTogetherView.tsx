import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Film, FolderOpen, Pause, Play, Radio, Upload} from 'lucide-react';
import type {DataBankFileMeta, WatchSyncState} from '../types';
import {decryptDataBankFile} from '../services/databankService';
import {formatBytes} from '../utils/format';

interface WatchTogetherViewProps {
  files: DataBankFileMeta[];
  watchState: WatchSyncState | null;
  connectedCount: number;
  onSyncWatch: (state: Omit<WatchSyncState, 'hostName' | 'updatedAt'>) => void;
  onNotify: (msg: string) => void;
}

export const WatchTogetherView: React.FC<WatchTogetherViewProps> = ({
  files,
  watchState,
  connectedCount,
  onSyncWatch,
  onNotify,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [videoName, setVideoName] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [sessionId] = useState(() => 'watch-room');
  const applyingRemoteRef = useRef(false);

  const videoFiles = useMemo(() => files.filter((f) => f.isVideo), [files]);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  // Apply incoming sync state to the local player
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !watchState || !videoUrl) return;
    applyingRemoteRef.current = true;
    const diff = Math.abs(el.currentTime - watchState.currentTime);
    if (diff > 1.2) {
      el.currentTime = watchState.currentTime;
    }
    if (watchState.playing && el.paused) {
      el.play().catch(() => {
        // Autoplay may be blocked until user taps play
      });
    } else if (!watchState.playing && !el.paused) {
      el.pause();
    }
    window.setTimeout(() => {
      applyingRemoteRef.current = false;
    }, 350);
  }, [watchState, videoUrl]);

  const selectDataBankVideo = async (meta: DataBankFileMeta) => {
    setLoading(true);
    try {
      const {blob} = await decryptDataBankFile(meta.id);
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      const url = URL.createObjectURL(blob);
      setVideoUrl(url);
      setVideoName(meta.name);
      onNotify(`Loaded "${meta.name}" locally for Watch Together.`);
    } catch {
      onNotify('Could not decrypt this video.');
    } finally {
      setLoading(false);
    }
  };

  const handleLocalFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(URL.createObjectURL(file));
    setVideoName(file.name);
  };

  const broadcast = (playing: boolean) => {
    if (applyingRemoteRef.current) return;
    const el = videoRef.current;
    onSyncWatch({
      sessionId,
      fileName: videoName || 'Local video',
      playing,
      currentTime: el ? el.currentTime : 0,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Film className="w-5 h-5 text-cyan-600 dark:text-[#32D9FF]" />
            Watch Together
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Synchronize Play, Pause, and Seek controls with devices holding a local copy of the same video.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#151923] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-300">
          <Radio className="w-3.5 h-3.5 text-cyan-500" />
          {connectedCount + 1} synced device{connectedCount === 0 ? '' : 's'}
        </span>
      </div>

      <div className="rounded-xl p-3.5 bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/30 text-xs text-blue-800 dark:text-blue-200">
        Honest playback note: NetBank does not fake offline video streaming. Each participant opens their own local copy (send it first via <span className="font-semibold">Video Sharing</span>), and playback timestamps stay synchronized.
      </div>

      {watchState && (
        <div className="rounded-xl p-3.5 bg-white dark:bg-[#151923] border border-cyan-300 dark:border-[#FF174F]/35 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100">
            {watchState.playing ? (
              <Play className="w-4 h-4 text-emerald-500" />
            ) : (
              <Pause className="w-4 h-4 text-amber-500" />
            )}
            <span>
              <span className="font-bold">{watchState.hostName}</span>{' '}
              {watchState.playing ? 'is playing' : 'paused'}{' '}
              <span className="font-mono text-cyan-700 dark:text-[#FF174F]">{watchState.fileName}</span> at{' '}
              <span className="font-mono tabular-nums">{Math.round(watchState.currentTime)}s</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              const el = videoRef.current;
              if (el) el.currentTime = watchState.currentTime;
            }}
            className="px-3 py-1 rounded-lg bg-cyan-600 text-white font-semibold cursor-pointer"
          >
            Jump to timestamp
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-2xl overflow-hidden bg-slate-950 border border-slate-200 dark:border-white/10">
          {videoUrl ? (
            <video
              ref={videoRef}
              src={videoUrl}
              controls
              onPlay={() => broadcast(true)}
              onPause={() => broadcast(false)}
              onSeeked={() => broadcast(!videoRef.current?.paused)}
              className="w-full max-h-[420px] bg-black"
            />
          ) : (
            <div className="h-64 sm:h-80 flex flex-col items-center justify-center gap-3 text-slate-400 p-6 text-center">
              <Film className="w-10 h-10 text-cyan-500/70" />
              <p className="text-sm font-medium text-slate-200">Select a local video to start</p>
              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer">
                <Upload className="w-4 h-4" /> Open Local Video
                <input type="file" accept="video/*" onChange={handleLocalFile} className="hidden" />
              </label>
            </div>
          )}
          {videoName && (
            <div className="px-4 py-3 flex items-center justify-between gap-2 border-t border-slate-800">
              <p className="text-xs font-medium text-slate-200 truncate">{videoName}</p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    videoRef.current?.play().catch(() => {});
                    broadcast(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                >
                  <Play className="w-3.5 h-3.5" /> Sync Play
                </button>
                <button
                  type="button"
                  onClick={() => {
                    videoRef.current?.pause();
                    broadcast(false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                >
                  <Pause className="w-3.5 h-3.5" /> Sync Pause
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-2xl p-5 bg-white dark:bg-[#151923]/75 border border-slate-200 dark:border-white/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-cyan-600 dark:text-[#32D9FF]" />
              DataBank Videos
            </h3>
            <label className="text-xs font-semibold text-cyan-600 dark:text-[#32D9FF] hover:underline cursor-pointer">
              + Local
              <input type="file" accept="video/*" onChange={handleLocalFile} className="hidden" />
            </label>
          </div>
          {loading && <p className="text-xs text-cyan-600 dark:text-[#32D9FF]">Decrypting video...</p>}
          {videoFiles.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No videos saved in DataBank yet. Open a local file or receive one via Video Sharing.
            </p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {videoFiles.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => void selectDataBankVideo(f)}
                  className="w-full text-left p-3 rounded-xl bg-slate-50 dark:bg-[#1D2330]/70 hover:bg-cyan-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-[#2B3345]/70 transition-colors cursor-pointer"
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{f.name}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                    {formatBytes(f.size)}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
