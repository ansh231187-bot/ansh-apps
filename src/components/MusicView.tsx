import React, {useEffect, useMemo, useState} from 'react';
import {
  Disc3,
  ListMusic,
  Music,
  Plus,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import type {AudioPlaylist, ConnectedPeerMeta, DataBankFileMeta} from '../types';
import {decryptDataBankFile} from '../services/databankService';
import {formatBytes} from '../utils/format';

interface MusicViewProps {
  files: DataBankFileMeta[];
  peers: ConnectedPeerMeta[];
  playlists: AudioPlaylist[];
  onCreatePlaylist: (name: string) => void;
  onDeletePlaylist: (id: string) => void;
  onToggleTrackInPlaylist: (playlistId: string, fileId: string) => void;
  onImportAudioToDataBank: (files: FileList) => Promise<void>;
  onSendAudioToPeers: (fileId: string, peerIds: string[]) => Promise<void>;
  onNotify: (msg: string) => void;
}

export const MusicView: React.FC<MusicViewProps> = ({
  files,
  peers,
  playlists,
  onCreatePlaylist,
  onDeletePlaylist,
  onToggleTrackInPlaylist,
  onImportAudioToDataBank,
  onSendAudioToPeers,
  onNotify,
}) => {
  const [activePlaylistId, setActivePlaylistId] = useState<string>('all');
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [currentTrack, setCurrentTrack] = useState<DataBankFileMeta | null>(null);
  const [audioUrl, setAudioUrl] = useState<string>('');
  const [selectedPeerIds, setSelectedPeerIds] = useState<string[]>([]);

  const audioFiles = useMemo(() => files.filter((f) => f.isAudio), [files]);
  const connectedPeers = useMemo(() => peers.filter((p) => p.channelOpen), [peers]);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const visibleTracks = useMemo(() => {
    if (activePlaylistId === 'all') return audioFiles;
    const pl = playlists.find((p) => p.id === activePlaylistId);
    if (!pl) return audioFiles;
    return audioFiles.filter((f) => pl.fileIds.includes(f.id));
  }, [audioFiles, playlists, activePlaylistId]);

  const playTrack = async (meta: DataBankFileMeta) => {
    try {
      const {blob} = await decryptDataBankFile(meta.id);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(URL.createObjectURL(blob));
      setCurrentTrack(meta);
    } catch {
      onNotify('Could not play audio file from DataBank.');
    }
  };

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newPlaylistName.trim();
    if (!clean) return;
    onCreatePlaylist(clean);
    setNewPlaylistName('');
  };

  const handleSendTrack = async (fileId: string) => {
    const targets = selectedPeerIds.length > 0 ? selectedPeerIds : connectedPeers.map((p) => p.peer.id);
    if (targets.length === 0) {
      onNotify('Connect to a nearby device first to send music.');
      return;
    }
    await onSendAudioToPeers(fileId, targets);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Music className="w-5 h-5 text-cyan-600 dark:text-[#32D9FF]" />
            Music Exchange
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Play encrypted offline audio, build playlists, and send tracks directly to connected peers.
          </p>
        </div>

        <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#FF174F] to-[#C60035] hover:from-[#ff2e63] hover:to-[#FF174F] text-white text-xs font-semibold cursor-pointer shadow-md">
          <Upload className="w-4 h-4" /> Add Audio to DataBank
          <input
            type="file"
            accept="audio/*"
            multiple
            onChange={(e) => {
              if (e.target.files?.length) void onImportAudioToDataBank(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
        </label>
      </div>

      {/* Player Card */}
      <div className="rounded-2xl p-5 bg-gradient-to-r from-slate-900 via-blue-950 to-slate-950 border border-cyan-500/30 text-white shadow-lg flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center shrink-0">
          <Disc3 className={`w-7 h-7 ${audioUrl ? 'animate-spin' : ''}`} style={{animationDuration: '6s'}} />
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <p className="text-sm font-bold truncate">
            {currentTrack ? currentTrack.name : 'No track selected'}
          </p>
          {audioUrl ? (
            <audio src={audioUrl} controls autoPlay className="w-full h-9" />
          ) : (
            <p className="text-xs text-slate-300">Tap any track below to play locally without internet.</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Playlists sidebar */}
        <div className="lg:col-span-4 rounded-2xl p-5 bg-white dark:bg-[#151923]/75 border border-slate-200 dark:border-white/10 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ListMusic className="w-4 h-4 text-cyan-600 dark:text-[#32D9FF]" />
            Playlists
          </h3>
          <form onSubmit={handleCreatePlaylist} className="flex gap-2">
            <input
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="New playlist..."
              maxLength={32}
              className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1D2330] border border-slate-200 dark:border-[#2B3345] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
            />
            <button
              type="submit"
              aria-label="Create playlist"
              className="px-3 py-2 rounded-xl bg-cyan-600 text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>

          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setActivePlaylistId('all')}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between cursor-pointer ${
                activePlaylistId === 'all'
                  ? 'bg-cyan-50 dark:bg-[#FF174F]/15 text-cyan-700 dark:text-[#FF174F]'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span>All Audio</span>
              <span className="tabular-nums">{audioFiles.length}</span>
            </button>
            {playlists.map((pl) => (
              <div
                key={pl.id}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl ${
                  activePlaylistId === pl.id
                    ? 'bg-cyan-50 dark:bg-[#FF174F]/15 text-cyan-700 dark:text-[#FF174F]'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActivePlaylistId(pl.id)}
                  className="flex-1 text-left text-xs font-semibold truncate cursor-pointer"
                >
                  {pl.name} ({pl.fileIds.length})
                </button>
                <button
                  type="button"
                  aria-label="Delete playlist"
                  onClick={() => {
                    onDeletePlaylist(pl.id);
                    if (activePlaylistId === pl.id) setActivePlaylistId('all');
                  }}
                  className="p-1 text-rose-500 hover:bg-rose-500/10 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {connectedPeers.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-white/10 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Share Recipients
              </p>
              <div className="space-y-1.5">
                {connectedPeers.map((p) => {
                  const checked = selectedPeerIds.includes(p.peer.id);
                  return (
                    <label key={p.peer.id} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedPeerIds((prev) =>
                            checked ? prev.filter((id) => id !== p.peer.id) : [...prev, p.peer.id],
                          )
                        }
                        className="accent-cyan-500"
                      />
                      <span className="truncate">{p.peer.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Track list */}
        <div className="lg:col-span-8 rounded-2xl p-5 bg-white dark:bg-[#151923]/75 border border-slate-200 dark:border-white/10 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Tracks ({visibleTracks.length})
          </h3>
          {visibleTracks.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
              No audio tracks here yet. Click &ldquo;Add Audio to DataBank&rdquo; to import MP3, WAV, OGG, or M4A files.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleTracks.map((track) => {
                const isPlaying = currentTrack?.id === track.id;
                return (
                  <div key={track.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => void playTrack(track)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isPlaying
                            ? 'bg-cyan-600 text-white'
                            : 'bg-slate-100 dark:bg-[#1D2330] text-slate-600 dark:text-[#FF174F]'
                        }`}
                      >
                        <Music className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {track.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatBytes(track.size)} • {track.sourcePeerName}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-2">
                      {activePlaylistId !== 'all' ? (
                        <button
                          type="button"
                          onClick={() => onToggleTrackInPlaylist(activePlaylistId, track.id)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-[#1D2330] text-slate-700 dark:text-slate-300 cursor-pointer"
                        >
                          Remove
                        </button>
                      ) : playlists.length > 0 ? (
                        <select
                          aria-label="Add to playlist"
                          defaultValue=""
                          onChange={(e) => {
                            if (e.target.value) {
                              onToggleTrackInPlaylist(e.target.value, track.id);
                              onNotify('Updated playlist.');
                              e.target.value = '';
                            }
                          }}
                          className="px-2 py-1.5 rounded-lg text-xs bg-slate-100 dark:bg-[#1D2330] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#2B3345]"
                        >
                          <option value="">+ Playlist</option>
                          {playlists.map((pl) => (
                            <option key={pl.id} value={pl.id}>
                              {pl.name}
                            </option>
                          ))}
                        </select>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => void handleSendTrack(track.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" /> Send
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
