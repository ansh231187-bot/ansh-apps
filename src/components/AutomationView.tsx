import React, {useState} from 'react';
import {CheckCircle2, Play, Plus, ShieldAlert, Trash2, Workflow} from 'lucide-react';
import type {
  AutomationAction,
  AutomationLogEntry,
  AutomationRule,
  AutomationTrigger,
} from '../types';
import {formatRelativeTime} from '../utils/format';

interface AutomationViewProps {
  rules: AutomationRule[];
  logs: AutomationLogEntry[];
  onAddRule: (rule: Omit<AutomationRule, 'id' | 'runCount'>) => void;
  onToggleRule: (id: string) => void;
  onDeleteRule: (id: string) => void;
  onRunRule: (rule: AutomationRule) => void;
}

const TRIGGER_LABELS: Record<AutomationTrigger, string> = {
  'file-received': 'When a PDF/document is received',
  'large-video': 'When a large video (> 25 MB) arrives',
  'peer-trusted': 'When a known peer connects',
  'transfer-completed': 'When any transfer finishes',
  'daily-report': 'Manual / daily storage report',
  'expired-cleanup': 'Clear expired temporary items',
};

const ACTION_LABELS: Record<AutomationAction, string> = {
  'suggest-folder': 'Suggest target folder',
  'ask-confirmation': 'Ask before saving',
  'notify-user': 'Show local notification',
  'mark-trusted': 'Mark peer as trusted',
  'log-report': 'Generate storage summary log',
  'cleanup-expired': 'Clean expired items (requires confirm)',
};

export const AutomationView: React.FC<AutomationViewProps> = ({
  rules,
  logs,
  onAddRule,
  onToggleRule,
  onDeleteRule,
  onRunRule,
}) => {
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState<AutomationTrigger>('file-received');
  const [action, setAction] = useState<AutomationAction>('suggest-folder');
  const [targetFolder, setTargetFolder] = useState('Documents');
  const [confirmingRule, setConfirmingRule] = useState<AutomationRule | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const destructive = action === 'cleanup-expired' || action === 'mark-trusted';
    onAddRule({
      name: name.trim(),
      trigger,
      action,
      targetFolder: action === 'suggest-folder' ? targetFolder.trim() || 'Documents' : undefined,
      enabled: true,
      requiresConfirm: destructive,
    });
    setName('');
  };

  const handleRunClick = (rule: AutomationRule) => {
    if (rule.requiresConfirm) {
      setConfirmingRule(rule);
      return;
    }
    onRunRule(rule);
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Smart Automation Studio
        </h2>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
          Create local trigger-and-action rules for file organization, notifications, and reports. Sensitive actions always require confirmation.
        </p>
      </div>

      {confirmingRule && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Confirm running sensitive rule <strong>{confirmingRule.name}</strong> ({ACTION_LABELS[confirmingRule.action]})?
            </span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmingRule(null)}
              className="rounded-lg border border-amber-500/30 px-3 py-1.5 font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onRunRule(confirmingRule);
                setConfirmingRule(null);
              }}
              className="rounded-lg bg-amber-500 px-3 py-1.5 font-semibold text-slate-950"
            >
              Confirm &amp; Run
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#151923] lg:col-span-5"
        >
          <div className="flex items-center gap-2">
            <Workflow className="h-4 w-4 text-cyan-500" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              New Automation Rule
            </h3>
          </div>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Sort PDFs into Documents"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
          />
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Trigger
            </label>
            <select
              value={trigger}
              onChange={(e) => setTrigger(e.target.value as AutomationTrigger)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
            >
              {(Object.entries(TRIGGER_LABELS) as [AutomationTrigger, string][]).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Action
            </label>
            <select
              value={action}
              onChange={(e) => setAction(e.target.value as AutomationAction)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
            >
              {(Object.entries(ACTION_LABELS) as [AutomationAction, string][]).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          {action === 'suggest-folder' && (
            <input
              type="text"
              value={targetFolder}
              onChange={(e) => setTargetFolder(e.target.value)}
              placeholder="Target folder name"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
            />
          )}
          <button
            type="submit"
            disabled={!name.trim()}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-cyan-500 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Save Rule
          </button>
        </form>

        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#151923] lg:col-span-7">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Active Rules ({rules.length})
          </h3>
          {rules.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No automation rules yet. Create one on the left to get started.
            </p>
          ) : (
            <div className="space-y-2.5">
              {rules.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-white/10 dark:bg-white/[0.03]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{r.name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {TRIGGER_LABELS[r.trigger]} → {ACTION_LABELS[r.action]}
                      {r.targetFolder ? ` (${r.targetFolder})` : ''} · Runs: {r.runCount}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={r.enabled}
                        onChange={() => onToggleRule(r.id)}
                        className="accent-cyan-500"
                      />
                      On
                    </label>
                    <button
                      type="button"
                      disabled={!r.enabled}
                      onClick={() => handleRunClick(r)}
                      className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-700 disabled:opacity-40 dark:text-[#FF174F]"
                    >
                      <Play className="h-3 w-3" />
                      Run
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRule(r.id)}
                      aria-label="Delete rule"
                      className="rounded p-1.5 text-slate-400 hover:text-red-500"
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

      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#151923]">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Execution History ({logs.length})
        </h3>
        {logs.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            No automation runs recorded yet.
          </p>
        ) : (
          <div className="mt-3 space-y-2 max-h-60 overflow-y-auto">
            {logs.map((l) => (
              <div
                key={l.id}
                className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-white/[0.03]"
              >
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900 dark:text-white">{l.ruleName}</p>
                  <p className="text-slate-600 dark:text-slate-300">{l.message}</p>
                </div>
                <span className="shrink-0 text-[10px] text-slate-500">
                  {formatRelativeTime(l.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
