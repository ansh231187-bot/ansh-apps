import React, {useMemo, useState} from 'react';
import {ArrowDownLeft, ArrowUpRight, CheckCircle2, History, Search, Trash2, XCircle} from 'lucide-react';
import type {TransferHistoryEntry} from '../types';
import {formatBytes, formatMBGB, formatRelativeTime} from '../utils/format';

interface HistoryViewProps {
  history: TransferHistoryEntry[];
  onClearHistory: () => Promise<void>;
}

export const HistoryView: React.FC<HistoryViewProps> = ({history, onClearHistory}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'failed' | 'cancelled'>('all');
  const [search, setSearch] = useState('');

  const summary = useMemo(() => {
    let sentBytes = 0;
    let recvBytes = 0;
    let verifiedCount = 0;
    for (const h of history) {
      if (h.status === 'completed') {
        if (h.direction === 'send') sentBytes += h.fileSize;
        else recvBytes += h.fileSize;
        if (h.sha256Verified) verifiedCount += 1;
      }
    }
    return {sentBytes, recvBytes, verifiedCount};
  }, [history]);

  const query = search.trim().toLowerCase();
  const rows = history.filter((item) => {
    const statusOk = statusFilter === 'all' || item.status === statusFilter;
    const textOk =
      !query ||
      item.fileName.toLowerCase().includes(query) ||
      item.peerName.toLowerCase().includes(query);
    return statusOk && textOk;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">Transfer history</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Completed, failed, and cancelled transfers persisted locally inside your device.
          </p>
        </div>
        {history.length > 0 && (
          <button
            type="button"
            onClick={() => void onClearHistory()}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:border-rose-400 hover:text-rose-600 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-300 dark:hover:border-rose-500/50 dark:hover:text-rose-200 whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear history
          </button>
        )}
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#2B3345]/40 dark:bg-[#151923]">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total sent</p>
          <p className="mt-1 font-display text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {formatMBGB(summary.sentBytes)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#2B3345]/40 dark:bg-[#151923]">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total received</p>
          <p className="mt-1 font-display text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {formatMBGB(summary.recvBytes)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#2B3345]/40 dark:bg-[#151923]">
          <p className="text-xs text-slate-500 dark:text-slate-400">SHA-256 verified</p>
          <p className="mt-1 font-display text-xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {summary.verifiedCount}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 w-fit rounded-lg border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-[#151923]">
          {(['all', 'completed', 'failed', 'cancelled'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`min-h-[34px] rounded-md px-3 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                statusFilter === tab
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search file or device..."
            className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-[#2B3345] dark:bg-[#151923] dark:text-white"
          />
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden dark:border-[#2B3345]/40 dark:bg-[#151923]">
        {rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center px-4">
            <History className="h-9 w-9 text-slate-400 dark:text-slate-500" />
            <p className="mt-3 text-sm font-medium text-slate-800 dark:text-slate-200">No transfer records yet</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Completed sends and receives will be logged here with integrity verification details.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3.5 font-medium">File</th>
                  <th className="px-5 py-3.5 font-medium">Peer</th>
                  <th className="px-5 py-3.5 font-medium">Direction</th>
                  <th className="px-5 py-3.5 font-medium text-right">Size</th>
                  <th className="px-5 py-3.5 font-medium">Outcome</th>
                  <th className="px-5 py-3.5 font-medium text-right">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {rows.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/20">
                    <td className="px-5 py-3.5 max-w-[260px]">
                      <p className="truncate font-medium text-slate-900 dark:text-white">{entry.fileName}</p>
                      {entry.sha256 && (
                        <p className="truncate font-mono text-[11px] text-slate-500">
                          SHA-256: {entry.sha256.slice(0, 14)}...
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">{entry.peerName}</td>
                    <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs">
                        {entry.direction === 'send' ? (
                          <ArrowUpRight className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                        ) : (
                          <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        )}
                        {entry.direction === 'send' ? 'Sent' : 'Received'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {formatBytes(entry.fileSize)}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs">
                        {entry.status === 'completed' ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span className="text-emerald-700 dark:text-emerald-300">
                              {entry.sha256Verified ? 'Verified' : 'Completed'}
                            </span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                            <span className="capitalize text-rose-700 dark:text-rose-300">{entry.status}</span>
                          </>
                        )}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {formatRelativeTime(entry.completedAt)}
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
