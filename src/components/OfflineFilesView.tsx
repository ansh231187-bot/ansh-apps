import React, {useMemo, useState} from 'react';
import {
  Download,
  Eye,
  FileAudio,
  FileText,
  Film,
  Image as ImageIcon,
  Search,
  Trash2,
  WifiOff,
} from 'lucide-react';
import type {DataBankFileMeta} from '../types';
import {formatBytes, formatMBGB, formatRelativeTime} from '../utils/format';

interface OfflineFilesViewProps {
  files: DataBankFileMeta[];
  isOnline: boolean;
  onPreviewFile: (file: DataBankFileMeta) => void;
  onDownloadFile: (file: DataBankFileMeta) => void;
  onDeleteFile: (fileId: string) => void;
  onGoToDataBank: () => void;
}

type MediaCategory = 'all' | 'documents' | 'images' | 'videos' | 'audio' | 'other';

function getCategory(f: DataBankFileMeta): Exclude<MediaCategory, 'all'> {
  if (f.isVideo) return 'videos';
  if (f.isImage) return 'images';
  if (f.isAudio) return 'audio';
  if (
    f.isPdf ||
    f.mimeType.includes('document') ||
    f.mimeType.includes('text/') ||
    /\.(docx?|pptx?|xlsx?|txt|csv|md)$/i.test(f.name)
  ) {
    return 'documents';
  }
  return 'other';
}

function originLabel(file: DataBankFileMeta): string {
  if (file.sourceKind === 'web-download') return 'Internet copy saved offline';
  if (file.sourceKind === 'peer-transfer' || (file.sourcePeerName && file.sourcePeerName !== 'This device')) {
    return `Received from ${file.sourcePeerName}`;
  }
  return 'Stored locally on device';
}

function FileIcon({file}: {file: DataBankFileMeta}) {
  if (file.isVideo) return <Film className="h-5 w-5 text-blue-600 dark:text-sky-400" />;
  if (file.isImage) return <ImageIcon className="h-5 w-5 text-blue-600 dark:text-blue-400" />;
  if (file.isAudio) return <FileAudio className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />;
  return <FileText className="h-5 w-5 text-slate-600 dark:text-slate-300" />;
}

export const OfflineFilesView: React.FC<OfflineFilesViewProps> = ({
  files,
  isOnline,
  onPreviewFile,
  onDownloadFile,
  onDeleteFile,
  onGoToDataBank,
}) => {
  const [category, setCategory] = useState<MediaCategory>('all');
  const [search, setSearch] = useState('');

  const counts = useMemo(() => {
    const c = {all: files.length, documents: 0, images: 0, videos: 0, audio: 0, other: 0};
    for (const f of files) {
      c[getCategory(f)] += 1;
    }
    return c;
  }, [files]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return files.filter((f) => {
      const catOk = category === 'all' || getCategory(f) === category;
      const qOk = !q || f.name.toLowerCase().includes(q) || originLabel(f).toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [files, category, search]);

  const totalBytes = useMemo(() => files.reduce((s, f) => s + f.size, 0), [files]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Offline files
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Open your saved documents, images, videos, and audio even when mobile data and Wi-Fi are turned off.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToDataBank}
          className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
        >
          Add offline files
        </button>
      </div>

      {/* Offline availability card */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between dark:border-[#2B3345]/40 dark:bg-[#151923]">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-600/20 dark:text-sky-300">
            <WifiOff className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {isOnline ? 'Ready for offline access' : 'Airplane / offline mode active'}
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              {files.length} files cached securely on this device · {formatMBGB(totalBytes)} ready with zero mobile data
            </p>
          </div>
        </div>
        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
          0 B cellular data required
        </p>
      </div>

      {/* Category tabs + Search */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {([
            {id: 'all', label: 'All'},
            {id: 'documents', label: 'Documents'},
            {id: 'images', label: 'Images'},
            {id: 'videos', label: 'Videos'},
            {id: 'audio', label: 'Audio'},
            {id: 'other', label: 'Other'},
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                category === tab.id
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 dark:border-white/10 dark:bg-[#151923] dark:text-slate-300 dark:hover:border-slate-600'
              }`}
            >
              {tab.label} ({counts[tab.id]})
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter offline files..."
            className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-[#2B3345] dark:bg-[#151923] dark:text-white dark:placeholder:text-slate-500"
          />
        </div>
      </div>

      {/* File Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center dark:border-[#2B3345]/40 dark:bg-[#151923]">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            {search ? 'No offline files match that search' : 'No files saved in this category yet'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Upload files in My Data Bank or receive them from a nearby device to keep them available without internet.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((file) => (
            <div
              key={file.id}
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-colors hover:border-blue-300 dark:border-[#2B3345]/40 dark:bg-[#151923] dark:hover:border-blue-500/40"
            >
              <button
                type="button"
                onClick={() => onPreviewFile(file)}
                className="flex aspect-video w-full items-center justify-center overflow-hidden bg-slate-100 dark:bg-[#050609]"
              >
                {file.thumbnailDataUrl ? (
                  <img
                    src={file.thumbnailDataUrl}
                    alt={file.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <FileIcon file={file} />
                )}
              </button>

              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{file.name}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {formatBytes(file.size)} · {formatRelativeTime(file.createdAt)}
                  </p>
                  <p className="mt-1 text-xs text-blue-700 dark:text-sky-300">
                    {originLabel(file)}
                  </p>
                </div>

                <div className="mt-4 flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => onPreviewFile(file)}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-500"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Open offline
                  </button>
                  <button
                    type="button"
                    onClick={() => onDownloadFile(file)}
                    aria-label={`Download ${file.name}`}
                    className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-blue-400 hover:text-blue-600 dark:border-[#2B3345] dark:text-slate-300 dark:hover:text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteFile(file.id)}
                    aria-label={`Delete ${file.name}`}
                    className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-rose-400 hover:text-rose-600 dark:border-white/10 dark:text-slate-400 dark:hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
