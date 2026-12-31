import React, {useState} from 'react';
import {Ban, Lock, Plus, ShieldCheck} from 'lucide-react';
import type {ConnectedPeerMeta, SharePermissionPolicy} from '../types';
import {formatRelativeTime} from '../utils/format';

interface PermissionsViewProps {
  peers: ConnectedPeerMeta[];
  policies: SharePermissionPolicy[];
  blockedPeerIds: string[];
  favouritePeerIds: string[];
  onAddPolicy: (policy: Omit<SharePermissionPolicy, 'id' | 'createdAt'>) => void;
  onRevokePolicy: (id: string) => void;
  onToggleBlocked: (peerId: string) => void;
  onToggleFavourite: (peerId: string) => void;
}

export const PermissionsView: React.FC<PermissionsViewProps> = ({
  peers,
  policies,
  blockedPeerIds,
  favouritePeerIds,
  onAddPolicy,
  onRevokePolicy,
  onToggleBlocked,
  onToggleFavourite,
}) => {
  const [resourceName, setResourceName] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [accessLevel, setAccessLevel] = useState<'view' | 'download' | 'edit'>('view');
  const [hours, setHours] = useState(24);
  const [requireApproval, setRequireApproval] = useState(true);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resourceName.trim() || !recipientName.trim()) return;
    onAddPolicy({
      resourceName: resourceName.trim(),
      recipientName: recipientName.trim(),
      accessLevel,
      expiresAt: Date.now() + hours * 3600_000,
      requireApproval,
    });
    setResourceName('');
    setRecipientName('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Smart Permission Manager
        </h2>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
          Review view, download, and edit permissions clearly before sharing. Revoke access or block devices any time.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#151923] lg:col-span-5"
        >
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-cyan-500" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Create Share Policy
            </h3>
          </div>
          <input
            type="text"
            value={resourceName}
            onChange={(e) => setResourceName(e.target.value)}
            placeholder="File or folder name"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
          />
          <input
            type="text"
            value={recipientName}
            onChange={(e) => setRecipientName(e.target.value)}
            placeholder="Trusted recipient or group name"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Access Level
              </label>
              <select
                value={accessLevel}
                onChange={(e) => setAccessLevel(e.target.value as 'view' | 'download' | 'edit')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
              >
                <option value="view">View-only</option>
                <option value="download">View + Download</option>
                <option value="edit">Edit (collab notes)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Expires (hrs)
              </label>
              <input
                type="number"
                min={1}
                max={720}
                value={hours}
                onChange={(e) => setHours(Number(e.target.value) || 24)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={requireApproval}
              onChange={(e) => setRequireApproval(e.target.checked)}
              className="h-4 w-4 accent-cyan-500"
            />
            Require manual approval before every transfer
          </label>
          <button
            type="submit"
            disabled={!resourceName.trim() || !recipientName.trim()}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-cyan-500 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Save Policy
          </button>
        </form>

        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#151923] lg:col-span-7">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Active &amp; Revoked Policies ({policies.length})
          </h3>
          {policies.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No sharing policies defined yet.
            </p>
          ) : (
            <div className="space-y-2">
              {policies.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-white/10 dark:bg-white/[0.03]"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {p.resourceName} → {p.recipientName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {p.accessLevel.toUpperCase()} · Created {formatRelativeTime(p.createdAt)} ·{' '}
                      {p.revoked ? 'REVOKED' : `Expires ${new Date(p.expiresAt).toLocaleString()}`}
                    </p>
                  </div>
                  {!p.revoked && (
                    <button
                      type="button"
                      onClick={() => onRevokePolicy(p.id)}
                      className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-slate-200 pt-4 dark:border-white/10">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              Trusted &amp; Blocked Nearby Devices ({peers.length})
            </h4>
            {peers.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                No peers currently visible in room.
              </p>
            ) : (
              <div className="mt-2 space-y-1.5">
                {peers.map((pm) => {
                  const isBlocked = blockedPeerIds.includes(pm.peer.id);
                  const isFav = favouritePeerIds.includes(pm.peer.id);
                  return (
                    <div
                      key={pm.peer.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-white/[0.03]"
                    >
                      <span className="font-medium text-slate-900 dark:text-white">{pm.peer.name}</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleFavourite(pm.peer.id)}
                          className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                            isFav
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : 'border border-slate-300 text-slate-600 dark:border-white/15 dark:text-slate-300'
                          }`}
                        >
                          {isFav ? 'Trusted' : 'Trust'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleBlocked(pm.peer.id)}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ${
                            isBlocked
                              ? 'bg-rose-600 text-white'
                              : 'border border-slate-300 text-slate-600 dark:border-white/15 dark:text-slate-300'
                          }`}
                        >
                          <Ban className="h-3 w-3" />
                          {isBlocked ? 'Blocked' : 'Block'}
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
    </div>
  );
};
