import React, {useRef, useState} from 'react';
import {
  Check,
  Clock,
  Database,
  Download,
  Eye,
  FileAudio,
  FileText,
  Film,
  FolderPlus,
  Image as ImageIcon,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {DataBankFileMeta, DataBankFolder, StorageEstimateInfo} from '../types';
import {formatBytes, formatMBGB, formatRelativeTime} from '../utils/format';

interface DataBankViewProps {
  files: DataBankFileMeta[];
  folders: DataBankFolder[];
  storage: StorageEstimateInfo;
  onImportFiles: (files: File[], targetFolderId?: string) => Promise<void>;
  onCreateFolder: (name: string) => Promise<void>;
  onDeleteFolder: (folderId: string) => Promise<void>;
  onMoveFile: (fileId: string, folderId: string) => Promise<void>;
  onRenameFile?: (fileId: string, nextName: string) => Promise<void>;
  onToggleFavorite?: (fileId: string) => Promise<void>;
  onPreviewFile: (file: DataBankFileMeta) => void;
  onDownloadFile: (file: DataBankFileMeta) => void;
  onDeleteFile: (fileId: string) => void;
}

type SortKey = 'date' | 'size' | 'name';

function FileGlyph({file}: {file: DataBankFileMeta}) {
  if (file.isVideo) return <Film className="h-5 w-5 text-blue-600 dark:text-sky-400" />;
  if (file.isImage) return <ImageIcon className="h-5 w-5 text-blue-600 dark:text-blue-400" />;
  if (file.isAudio) return <FileAudio className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />;
  return <FileText className="h-5 w-5 text-slate-500 dark:text-slate-300" />;
}

export const DataBankView: React.FC<DataBankViewProps> = ({
  files,
  folders,
  storage,
  onImportFiles,
  onCreateFolder,
  onDeleteFolder,
  onMoveFile,
  onRenameFile,
  onToggleFavorite,
  onPreviewFile,
  onDownloadFile,
  onDeleteFile,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [activeFolderId, setActiveFolderId] = useState('all');
  const [quickFilter, setQuickFilter] = useState<'none' | 'favorites' | 'recent'>('none');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('date');
  const [newFolderName, setNewFolderName] = useState('');
  const [showFolderForm, setShowFolderForm] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const query = search.trim().toLowerCase();
  const visibleFiles = files
    .filter((f) => {
      const folderMatch = activeFolderId === 'all' || f.folderId === activeFolderId;
      const favMatch = quickFilter !== 'favorites' || Boolean(f.favorite);
      const recentMatch = quickFilter !== 'recent' || Boolean(f.lastOpenedAt);
      const textMatch = !query || f.name.toLowerCase().includes(query) || f.sourcePeerName.toLowerCase().includes(query);
      return folderMatch && favMatch && recentMatch && textMatch;
    })
    .sort((a, b) => {
      if (quickFilter === 'recent') return (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0);
      if (sortBy === 'size') return b.size - a.size;
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      return b.createdAt - a.createdAt;
    });

  const quotaPct =
    storage.quotaBytes > 0
      ? Math.min(100, Math.max(storage.databankBytes > 0 ? 1 : 0, (storage.databankBytes / storage.quotaBytes) * 100))
      : 0;
  const availableBytes = storage.quotaBytes > 0 ? Math.max(0, storage.quotaBytes - storage.usageBytes) : 0;

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    await onCreateFolder(newFolderName.trim());
    setNewFolderName('');
    setShowFolderForm(false);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (picked.length === 0) return;
    const targetFolder = activeFolderId !== 'all' ? activeFolderId : undefined;
    await onImportFiles(picked, targetFolder);
  };

  const customFolders = folders.filter((f) => !f.system);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">My Data Bank</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Save, organize, download, and access encrypted files locally without internet or mobile carrier data.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <input ref={inputRef} type="file" multiple onChange={(e) => void handleImport(e)} className="hidden" />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload files
          </button>
          <button
            type="button"
            onClick={() => setShowFolderForm((v) => !v)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:border-blue-400 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200 dark:hover:border-blue-500/50 whitespace-nowrap"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            New folder
          </button>
        </div>
      </div>

      {/* Explicit Used/Available MB & GB Storage vs Cellular Data Distinction */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-12 md:items-center">
          <div className="md:col-span-8 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-900 dark:text-white">Used & available DataBank storage</span>
              <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                {formatMBGB(storage.databankBytes)} used
                {storage.quotaBytes > 0 ? ` · ${formatMBGB(availableBytes)} available` : ''}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1D2330]">
              <div className="h-full rounded-full bg-blue-600 transition-all" style={{width: `${quotaPct}%`}} />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {storage.fileCount} files encrypted with AES-256-GCM inside local device storage. Separate from SIM / cellular data.
            </p>
          </div>
          <div className="md:col-span-4 md:border-l md:border-slate-200 md:pl-5 dark:md:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">Mobile carrier data usage</p>
            <p className="mt-1 font-display text-2xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">0 B</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Offline vault never uses cellular data.</p>
          </div>
        </div>
      </div>

      {showFolderForm && (
        <form
          onSubmit={(e) => void handleCreateFolder(e)}
          className="flex flex-col gap-3 rounded-xl border border-blue-400/50 bg-white p-4 sm:flex-row dark:border-blue-500/30 dark:bg-[#151923]"
        >
          <input
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Folder name (e.g. Study Material)"
            maxLength={32}
            className="min-h-[42px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-[#2B3345] dark:bg-[#050609] dark:text-white"
          />
          <button
            type="submit"
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-5 text-sm font-medium text-white hover:bg-blue-500 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Create folder
          </button>
        </form>
      )}

      {/* Folder tabs + Search + Sort */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {folders.map((folder) => {
            const count =
              folder.id === 'all'
                ? files.length
                : files.filter((f) => f.folderId === folder.id).length;
            const active = activeFolderId === folder.id;
            return (
              <div key={folder.id} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => setActiveFolderId(folder.id)}
                  className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 dark:border-white/10 dark:bg-[#151923] dark:text-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  {folder.name} ({count})
                </button>
                {!folder.system && active && (
                  <button
                    type="button"
                    onClick={() => {
                      void onDeleteFolder(folder.id);
                      setActiveFolderId('all');
                    }}
                    aria-label={`Delete folder ${folder.name}`}
                    className="ml-1 flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => setQuickFilter((q) => (q === 'favorites' ? 'none' : 'favorites'))}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              quickFilter === 'favorites'
                ? 'border-amber-500 bg-amber-500 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-amber-400 dark:border-white/10 dark:bg-[#151923] dark:text-slate-300'
            }`}
          >
            <Star className="h-3.5 w-3.5" /> Favourites
          </button>
          <button
            type="button"
            onClick={() => setQuickFilter((q) => (q === 'recent' ? 'none' : 'recent'))}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              quickFilter === 'recent'
                ? 'border-cyan-600 bg-cyan-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-cyan-400 dark:border-white/10 dark:bg-[#151923] dark:text-slate-300'
            }`}
          >
            <Clock className="h-3.5 w-3.5" /> Recent
          </button>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search stored files..."
              className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-[#2B3345] dark:bg-[#151923] dark:text-white dark:placeholder:text-slate-500"
            />
          </div>
          <select
            aria-label="Sort files"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200"
          >
            <option value="date">Newest first</option>
            <option value="size">Largest size</option>
            <option value="name">Name (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Stored Files List */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden dark:border-[#2B3345]/40 dark:bg-[#151923]">
        {visibleFiles.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
            <Database className="h-9 w-9 text-slate-400 dark:text-slate-500" />
            <p className="mt-3 text-sm font-medium text-slate-800 dark:text-slate-200">
              {search ? 'No files match your search' : 'This folder is empty'}
            </p>
            <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
              Tap Upload files to save items locally, or receive files directly from a nearby peer.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {visibleFiles.map((file) => (
              <div
                key={file.id}
                className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between dark:hover:bg-slate-800/25"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => onPreviewFile(file)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 dark:bg-[#1D2330]/90 cursor-pointer"
                  >
                    {file.thumbnailDataUrl ? (
                      <img src={file.thumbnailDataUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <FileGlyph file={file} />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    {renamingId === file.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (renameDraft.trim() && onRenameFile) {
                            void onRenameFile(file.id, renameDraft.trim());
                          }
                          setRenamingId(null);
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          type="text"
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          autoFocus
                          maxLength={120}
                          className="min-h-[32px] flex-1 rounded-lg border border-cyan-400 bg-white px-2.5 text-xs text-slate-900 dark:bg-[#050609] dark:text-white"
                        />
                        <button type="submit" aria-label="Save name" className="p-1.5 text-emerald-600 cursor-pointer">
                          <Check className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => setRenamingId(null)} aria-label="Cancel rename" className="p-1.5 text-slate-500 cursor-pointer">
                          <X className="h-4 w-4" />
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onPreviewFile(file)}
                        className="block w-full truncate text-left text-sm font-medium text-slate-900 dark:text-white cursor-pointer"
                      >
                        {file.name}
                      </button>
                    )}
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatBytes(file.size)} · {file.sourceKind === 'web-download' ? 'Internet copy saved offline' : file.sourcePeerName === 'This device' ? 'Local device' : `From ${file.sourcePeerName}`} · {formatRelativeTime(file.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {onToggleFavorite && (
                    <button
                      type="button"
                      onClick={() => void onToggleFavorite(file.id)}
                      aria-label={file.favorite ? 'Remove from favourites' : 'Add to favourites'}
                      className={`flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                        file.favorite
                          ? 'border-amber-400 bg-amber-50 text-amber-500 dark:bg-amber-500/15'
                          : 'border-slate-200 text-slate-400 hover:border-amber-400 hover:text-amber-500 dark:border-[#2B3345]'
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 ${file.favorite ? 'fill-amber-400' : ''}`} />
                    </button>
                  )}
                  {onRenameFile && (
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(file.id);
                        setRenameDraft(file.name);
                      }}
                      aria-label={`Rename ${file.name}`}
                      className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-cyan-400 hover:text-cyan-600 dark:border-[#2B3345] dark:text-slate-300 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {customFolders.length > 0 && (
                    <select
                      aria-label={`Move ${file.name} to folder`}
                      value={file.folderId}
                      onChange={(e) => void onMoveFile(file.id, e.target.value)}
                      className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-[#2B3345] dark:bg-[#050609] dark:text-slate-200"
                    >
                      {folders
                        .filter((f) => f.id !== 'all')
                        .map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() => onPreviewFile(file)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 hover:border-blue-400 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200 dark:hover:border-blue-500/50 cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => onDownloadFile(file)}
                    aria-label={`Download ${file.name}`}
                    className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-blue-400 hover:text-blue-600 dark:border-[#2B3345] dark:text-slate-300 dark:hover:text-white cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteFile(file.id)}
                    aria-label={`Delete ${file.name}`}
                    className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-rose-400 hover:text-rose-600 dark:border-white/10 dark:text-slate-400 dark:hover:border-rose-500/40 dark:hover:text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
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
