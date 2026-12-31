import React, {useEffect, useState} from 'react';
import {Download, FileText, Film, ShieldCheck, X} from 'lucide-react';
import type {
  DataBankFileMeta,
  IncomingConnectionRequest,
  IncomingFileOffer,
} from '../types';
import {formatBytes, triggerSafeDownload} from '../utils/format';

interface ConnectionModalProps {
  request: IncomingConnectionRequest | null;
  onRespond: (peerId: string, accepted: boolean) => void;
}

export const ConnectionConsentModal: React.FC<ConnectionModalProps> = ({request, onRespond}) => {
  if (!request) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="conn-req-title"
        className="w-full max-w-md rounded-2xl border border-blue-500/30 bg-[#151923] p-6 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600/20 text-sky-300">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 id="conn-req-title" className="font-display text-lg font-semibold text-white">
              Device connection request
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              {request.fromPeer.name} wants to establish a {request.mode === 'group' ? 'group' : 'direct'} encrypted link.
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-slate-700/50 bg-[#050609] p-4">
          <p className="text-xs text-slate-400">Verify matching 6-digit security code on both screens</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tracking-[0.2em] text-sky-300 tabular-nums">
            {request.verificationCode}
          </p>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={() => onRespond(request.fromPeer.id, false)}
            className="min-h-[44px] flex-1 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
          >
            Reject
          </button>
          <button
            type="button"
            onClick={() => onRespond(request.fromPeer.id, true)}
            className="min-h-[44px] flex-1 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap"
          >
            Accept & pair
          </button>
        </div>
      </div>
    </div>
  );
};

interface FileOfferModalProps {
  offer: IncomingFileOffer | null;
  onRespond: (transferId: string, accepted: boolean) => void;
}

export const FileConsentModal: React.FC<FileOfferModalProps> = ({offer, onRespond}) => {
  if (!offer) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="file-offer-title"
        className="w-full max-w-md rounded-2xl border border-blue-500/30 bg-[#151923] p-6 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600/20 text-sky-300">
            {offer.isVideo ? <Film className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
          </div>
          <div className="min-w-0">
            <h2 id="file-offer-title" className="font-display text-lg font-semibold text-white">
              Incoming {offer.isVideo ? 'video' : 'file'}
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              From {offer.fromPeerName} · Code {offer.verificationCode}
            </p>
          </div>
        </div>

        {offer.thumbnailDataUrl && (
          <div className="mt-4 overflow-hidden rounded-xl border border-slate-700/60 bg-black">
            <img
              src={offer.thumbnailDataUrl}
              alt={offer.fileName}
              referrerPolicy="no-referrer"
              className="aspect-video w-full object-cover"
            />
          </div>
        )}

        <div className="mt-4 space-y-1.5 rounded-xl border border-slate-700/50 bg-[#050609] p-4">
          <p className="truncate text-sm font-medium text-white">{offer.fileName}</p>
          <p className="text-xs text-slate-400 tabular-nums">
            {formatBytes(offer.fileSize)} · {offer.totalChunks} chunks · {offer.mimeType || 'binary'}
          </p>
          {offer.sha256 && (
            <p className="truncate font-mono text-[11px] text-slate-400">
              SHA-256: {offer.sha256.slice(0, 20)}...
            </p>
          )}
        </div>

        <p className="mt-3 text-xs text-slate-400">
          Accepted files are integrity-checked and encrypted with AES-256-GCM inside your offline DataBank.
        </p>

        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            onClick={() => onRespond(offer.transferId, false)}
            className="min-h-[44px] flex-1 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
          >
            Decline
          </button>
          <button
            type="button"
            onClick={() => onRespond(offer.transferId, true)}
            className="min-h-[44px] flex-1 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap"
          >
            Receive & save
          </button>
        </div>
      </div>
    </div>
  );
};

interface FilePreviewModalProps {
  file: DataBankFileMeta | null;
  blob: Blob | null;
  onClose: () => void;
}

export const FilePreviewModal: React.FC<FilePreviewModalProps> = ({file, blob, onClose}) => {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!blob) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(blob);
    setObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [blob]);

  if (!file || !blob) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={file.name}
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700/60 bg-[#151923] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate font-display text-base font-semibold text-white">{file.name}</h2>
            <p className="text-xs text-slate-400 tabular-nums">
              {formatBytes(file.size)} · Encrypted AES-256-GCM · From {file.sourcePeerName}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => triggerSafeDownload(blob, file.name)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#FF174F] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#C60035] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-[#050609] p-5">
          {objectUrl && file.isVideo && (
            <video
              src={objectUrl}
              controls
              playsInline
              className="mx-auto max-h-[60vh] w-full rounded-xl bg-black"
            />
          )}
          {objectUrl && file.isImage && (
            <img
              src={objectUrl}
              alt={file.name}
              className="mx-auto max-h-[60vh] rounded-xl object-contain"
            />
          )}
          {objectUrl && file.isAudio && (
            <div className="flex flex-col items-center justify-center gap-4 py-12">
              <p className="text-sm text-slate-300">Audio decrypted in memory for offline playback</p>
              <audio src={objectUrl} controls className="w-full max-w-md" />
            </div>
          )}
          {objectUrl && file.isPdf && (
            <iframe
              src={objectUrl}
              title={file.name}
              className="h-[60vh] w-full rounded-xl border border-slate-800 bg-white"
            />
          )}
          {!file.isVideo && !file.isImage && !file.isAudio && !file.isPdf && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <FileText className="h-10 w-10 text-sky-400" />
              <p className="mt-3 text-sm text-slate-200">Ready to export safely to your device</p>
              <p className="mt-1 font-mono text-xs text-slate-400">
                SHA-256: {file.sha256.slice(0, 32)}...
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
