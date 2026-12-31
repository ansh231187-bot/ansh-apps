import React, {useMemo, useState} from 'react';
import {
  CopyCheck,
  Eye,
  HardDrive,
  Search,
  Trash2,
} from 'lucide-react';
import type {DataBankFileMeta, StorageEstimateInfo} from '../types';
import {formatBytes, formatMBGB, formatRelativeTime} from '../utils/format';

interface StorageManagerViewProps {
  files: DataBankFileMeta[];
  storage: StorageEstimateInfo;
  onPreviewFile: (file: DataBankFileMeta) => void;
  onDeleteFile: (fileId: string) => void;
}

type SortKey = 'date' | 'size' | 'name';

interface CategoryStat {
  id: string;
  label: string;
  bytes: number;
  count: number;
  barClass: string;
}

export const StorageManagerView: React.FC<StorageManagerViewProps> = ({
  files,
  storage,
  onPreviewFile,
  onDeleteFile,
}) => {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('size');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const categoryStats = useMemo<CategoryStat[]>(() => {
    const buckets: Record<string, {bytes: number; count: number}> = {
      videos: {bytes: 0, count: 0},
      images: {bytes: 0, count: 0},
      documents: {bytes: 0, count: 0},
      audio: {bytes: 0, count: 0},
      other: {bytes: 0, count: 0},
    };
    for (const f of files) {
      let key = 'other';
      if (f.isVideo) key = 'videos';
      else if (f.isImage) key = 'images';
      else if (f.isAudio) key = 'audio';
      else if (
        f.isPdf ||
        f.mimeType.includes('document') ||
        f.mimeType.includes('text/') ||
        /\.(docx?|pptx?|xlsx?|txt|csv|md)$/i.test(f.name)
      ) {
        key = 'documents';
      }
      buckets[key].bytes += f.size;
      buckets[key].count += 1;
    }

    return [
      {id: 'videos', label: 'Videos', ...buckets.videos, barClass: 'bg-blue-600'},
      {id: 'images', label: 'Images', ...buckets.images, barClass: 'bg-sky-500'},
      {id: 'documents', label: 'Documents & PDFs', ...buckets.documents, barClass: 'bg-indigo-500'},
      {id: 'audio', label: 'Audio', ...buckets.audio, barClass: 'bg-emerald-500'},
      {id: 'other', label: 'Other files', ...buckets.other, barClass: 'bg-slate-500'},
    ];
  }, [files]);

  // Real SHA-256 content-based duplicate file detection
  const duplicateGroups = useMemo(() => {
    const map = new Map<string, DataBankFileMeta[]>();
    for (const f of files) {
      if (!f.sha256) continue;
      const list = map.get(f.sha256) || [];
      list.push(f);
      map.set(f.sha256, list);
    }
    const groups: {sha256: string; items: DataBankFileMeta[]; wastedBytes: number}[] = [];
    for (const [sha256, list] of map.entries()) {
      if (list.length > 1) {
        const sorted = [...list].sort((a, b) => a.createdAt - b.createdAt);
        const wastedBytes = sorted.slice(1).reduce((s, item) => s + item.size, 0);
        groups.push({sha256, items: sorted, wastedBytes});
      }
    }
    return groups;
  }, [files]);

  const totalWastedBytes = duplicateGroups.reduce((s, g) => s + g.wastedBytes, 0);
  const availableBytes = storage.quotaBytes > 0 ? Math.max(0, storage.quotaBytes - storage.usageBytes) : 0;

  const visibleFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = files.filter((f) => {
      let key = 'other';
      if (f.isVideo) key = 'videos';
      else if (f.isImage) key = 'images';
      else if (f.isAudio) key = 'audio';
      else if (
        f.isPdf ||
        f.mimeType.includes('document') ||
        f.mimeType.includes('text/') ||
        /\.(docx?|pptx?|xlsx?|txt|csv|md)$/i.test(f.name)
      ) {
        key = 'documents';
      }
      const catOk = categoryFilter === 'all' || key === categoryFilter;
      const qOk = !q || f.name.toLowerCase().includes(q);
      return catOk && qOk;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'size') return b.size - a.size;
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      return b.createdAt - a.createdAt;
    });
  }, [files, search, sortBy, categoryFilter]);

  const usedTotal = Math.max(1, storage.databankBytes);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
          Storage manager
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Analyze offline DataBank usage in MB and GB, sort files, and remove byte-identical duplicates verified by SHA-256.
        </p>
      </div>

      {/* Top Storage Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Used DataBank storage</p>
          <p className="mt-2 font-display text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {formatMBGB(storage.databankBytes)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {storage.fileCount} stored files
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Available device space</p>
          <p className="mt-2 font-display text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {storage.quotaBytes > 0 ? formatMBGB(availableBytes) : 'Unknown'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {storage.quotaBytes > 0 ? `of ${formatMBGB(storage.quotaBytes)} browser quota` : 'Quota API unavailable'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Duplicate files found</p>
          <p className="mt-2 font-display text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {duplicateGroups.reduce((s, g) => s + (g.items.length - 1), 0)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {totalWastedBytes > 0 ? `${formatMBGB(totalWastedBytes)} recoverable` : 'Vault is clean'}
          </p>
        </div>
      </div>

      {/* Category Analytics */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Storage breakdown
          </h3>
          <HardDrive className="h-4 w-4 text-blue-600 dark:text-sky-400" />
        </div>

        <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#1D2330]">
          {storage.databankBytes > 0 &&
            categoryStats.map((cat) => {
              const widthPct = (cat.bytes / usedTotal) * 100;
              if (widthPct <= 0) return null;
              return (
                <div
                  key={cat.id}
                  className={`${cat.barClass} h-full transition-all`}
                  style={{width: `${Math.max(1.5, widthPct)}%`}}
                  title={`${cat.label}: ${formatMBGB(cat.bytes)}`}
                />
              );
            })}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {categoryStats.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter((prev) => (prev === cat.id ? 'all' : cat.id))}
              className={`rounded-xl border p-3.5 text-left transition-colors ${
                categoryFilter === cat.id
                  ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-600/15'
                  : 'border-slate-200 bg-slate-50/60 hover:border-blue-300 dark:border-white/10 dark:bg-[#050609] dark:hover:border-slate-600'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-sm ${cat.barClass}`} />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                  {cat.label}
                </span>
              </div>
              <p className="mt-2 font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                {formatMBGB(cat.bytes)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {cat.count} file{cat.count === 1 ? '' : 's'}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Duplicate Detection */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-white/10">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Duplicate files (SHA-256 verified)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Detects exact byte-for-byte duplicate copies even if they have different filenames.
            </p>
          </div>
          <CopyCheck className="h-4 w-4 text-blue-600 dark:text-sky-400 shrink-0" />
        </div>

        {duplicateGroups.length === 0 ? (
          <p className="py-6 text-xs text-slate-500 dark:text-slate-400">
            No duplicate files detected in your DataBank.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {duplicateGroups.map((group) => (
              <div key={group.sha256} className="py-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    Hash: {group.sha256.slice(0, 18)}...
                  </span>
                  <span className="font-medium text-amber-700 dark:text-amber-300 tabular-nums">
                    {group.items.length} copies · {formatMBGB(group.wastedBytes)} extra
                  </span>
                </div>
                <div className="space-y-2">
                  {group.items.map((item, idx) => (
                    <div
                      key={item.id}
                      className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between dark:border-white/10 dark:bg-[#050609]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                          {item.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {idx === 0 ? 'Original copy' : 'Duplicate copy'} · {formatBytes(item.size)} · {formatRelativeTime(item.createdAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onPreviewFile(item)}
                          className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:border-blue-400 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200"
                        >
                          View
                        </button>
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => onDeleteFile(item.id)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-rose-600 px-3 text-xs font-medium text-white hover:bg-rose-500"
                          >
                            <Trash2 className="h-3 w-3" />
                            Remove duplicate
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Search & Sortable File Index */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden dark:border-[#2B3345]/40 dark:bg-[#151923]">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search all saved files..."
              className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-[#2B3345] dark:bg-[#050609] dark:text-white"
            />
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="sm-sort" className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Sort by
            </label>
            <select
              id="sm-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none dark:border-[#2B3345] dark:bg-[#050609] dark:text-slate-200"
            >
              <option value="size">Largest size</option>
              <option value="name">Name (A–Z)</option>
              <option value="date">Newest date</option>
            </select>
          </div>
        </div>

        {visibleFiles.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
            No files found matching your filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-medium">File name</th>
                  <th className="px-5 py-3 font-medium">Origin</th>
                  <th className="px-5 py-3 font-medium text-right">Size</th>
                  <th className="px-5 py-3 font-medium text-right">Saved</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {visibleFiles.map((file) => (
                  <tr key={file.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/20">
                    <td className="px-5 py-3 font-medium text-slate-900 dark:text-white max-w-[260px] truncate">
                      {file.name}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {file.sourceKind === 'web-download'
                        ? 'Internet copy'
                        : file.sourcePeerName === 'This device'
                          ? 'Local device'
                          : file.sourcePeerName}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {formatBytes(file.size)}
                    </td>
                    <td className="px-5 py-3 text-right text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {formatRelativeTime(file.createdAt)}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onPreviewFile(file)}
                          aria-label={`Open ${file.name}`}
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-blue-400 dark:border-[#2B3345] dark:text-slate-300"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteFile(file.id)}
                          aria-label={`Delete ${file.name}`}
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-rose-400 hover:text-rose-600 dark:border-white/10 dark:text-slate-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
