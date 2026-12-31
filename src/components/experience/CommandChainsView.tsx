import React, {useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  History,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Workflow,
  XCircle,
} from 'lucide-react';
import type {
  BatteryTelemetry,
  CommandChainAction,
  CommandChainCondition,
  CommandChainRunLog,
  CommandChainWorkflow,
  DataBankFileMeta,
  FocusArenaMode,
  NavSection,
  ThemePreset,
} from '../../types';
import {
  APPROVED_CHAIN_ACTIONS,
  buildWorkflowFromNaturalLanguage,
  isApprovedAction,
  loadCommandChainLogs,
  loadCommandChains,
  saveCommandChainLogs,
  saveCommandChains,
} from '../../utils/novaCommandChains';

interface CommandChainsViewProps {
  userId: string;
  isOnline: boolean;
  battery: BatteryTelemetry;
  peersCount: number;
  files: DataBankFileMeta[];
  onNavigate: (section: NavSection) => void;
  onStartFocus: (minutes: number, mode: FocusArenaMode) => void;
  onCreateFolder: (name: string) => Promise<void> | void;
  onChangeThemePreset: (preset: ThemePreset) => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}

export const CommandChainsView: React.FC<CommandChainsViewProps> = ({
  userId,
  isOnline,
  battery,
  peersCount,
  files,
  onNavigate,
  onStartFocus,
  onCreateFolder,
  onChangeThemePreset,
  onBack,
  onToast,
}) => {
  const [workflows, setWorkflows] = useState<CommandChainWorkflow[]>(() => loadCommandChains(userId));
  const [logs, setLogs] = useState<CommandChainRunLog[]>(() => loadCommandChainLogs(userId));
  const [nlPrompt, setNlPrompt] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState<CommandChainWorkflow | null>(null);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [activeStepIdx, setActiveStepIdx] = useState<number>(-1);
  const cancelRef = useRef(false);

  // Create/Edit form state
  const [editing, setEditing] = useState<CommandChainWorkflow | null>(null);

  useEffect(() => {
    setWorkflows(loadCommandChains(userId));
    setLogs(loadCommandChainLogs(userId));
  }, [userId]);

  const persistWorkflows = (next: CommandChainWorkflow[]) => {
    setWorkflows(next);
    saveCommandChains(userId, next);
  };

  const checkCondition = (cond: CommandChainCondition): {ok: boolean; reason: string} => {
    if (cond === 'online_only' && !isOnline) return {ok: false, reason: 'Requires online connection.'};
    if (cond === 'battery_above_20' && battery.supported && battery.level !== null && battery.level < 20) {
      return {ok: false, reason: `Battery too low (${Math.round(battery.level)}%).`};
    }
    if (cond === 'has_peers' && peersCount === 0) return {ok: false, reason: 'No nearby peers connected.'};
    return {ok: true, reason: ''};
  };

  const executeWorkflow = async (wf: CommandChainWorkflow) => {
    const condCheck = checkCondition(wf.condition);
    if (!condCheck.ok) {
      const log: CommandChainRunLog = {
        id: `log-${Date.now()}`,
        workflowId: wf.id,
        workflowName: wf.name,
        status: 'failed',
        steps: [{actionId: 'cond', label: 'Condition Check', status: 'failed', detail: condCheck.reason}],
        startedAt: Date.now(),
        finishedAt: Date.now(),
      };
      const nextLogs = [log, ...logs].slice(0, 30);
      setLogs(nextLogs);
      saveCommandChainLogs(userId, nextLogs);
      onToast(`Skipped "${wf.name}": ${condCheck.reason}`);
      return;
    }

    cancelRef.current = false;
    setRunningId(wf.id);
    setPendingConfirm(null);
    const startedAt = Date.now();
    const stepResults: CommandChainRunLog['steps'] = [];
    let failedCount = 0;
    let cancelled = false;

    for (let i = 0; i < wf.actions.length; i++) {
      if (cancelRef.current) {
        cancelled = true;
        stepResults.push({actionId: wf.actions[i].id, label: wf.actions[i].label, status: 'cancelled', detail: 'Cancelled by user.'});
        continue;
      }
      setActiveStepIdx(i);
      const act = wf.actions[i];
      if (!isApprovedAction(act)) {
        failedCount++;
        stepResults.push({actionId: act.id, label: act.label, status: 'failed', detail: 'Blocked: action is not on approved allowlist.'});
        continue;
      }
      await new Promise((r) => window.setTimeout(r, 260));
      try {
        switch (act.type) {
          case 'open_section':
            onNavigate((act.params.section as NavSection) || 'dashboard');
            stepResults.push({actionId: act.id, label: act.label, status: 'completed', detail: `Opened ${String(act.params.section)}.`});
            break;
          case 'show_tasks':
            onNavigate('focusarena');
            stepResults.push({actionId: act.id, label: act.label, status: 'completed', detail: 'Opened Focus Arena checklist.'});
            break;
          case 'start_focus':
            onStartFocus(Number(act.params.minutes) || 25, (act.params.mode as FocusArenaMode) || 'study');
            stepResults.push({actionId: act.id, label: act.label, status: 'completed', detail: `Prepared ${Number(act.params.minutes) || 25}m ${String(act.params.mode || 'study')} session.`});
            break;
          case 'open_databank_filter':
            onNavigate('databank');
            stepResults.push({actionId: act.id, label: act.label, status: 'completed', detail: 'Opened DataBank.'});
            break;
          case 'list_pdfs': {
            const pdfCount = files.filter((f) => f.isPdf || f.name.toLowerCase().endsWith('.pdf')).length;
            stepResults.push({actionId: act.id, label: act.label, status: 'completed', detail: `Found ${pdfCount} PDF file(s) in DataBank.`});
            onToast(`DataBank scan: ${pdfCount} PDF file(s) found.`);
            break;
          }
          case 'create_folder': {
            const name = String(act.params.folderName || 'Organized PDFs').trim();
            await onCreateFolder(name);
            stepResults.push({actionId: act.id, label: act.label, status: 'completed', detail: `Created folder "${name}".`});
            break;
          }
          case 'switch_theme':
            onChangeThemePreset((act.params.preset as ThemePreset) || 'obsidian-red');
            stepResults.push({actionId: act.id, label: act.label, status: 'completed', detail: `Applied theme ${String(act.params.preset)}.`});
            break;
          case 'show_stats':
            stepResults.push({
              actionId: act.id,
              label: act.label,
              status: 'completed',
              detail: `${files.length} files • ${peersCount} peers • ${isOnline ? 'Online' : 'Offline'}.`,
            });
            onToast(`${files.length} files, ${peersCount} peer(s), ${isOnline ? 'Online' : 'Offline'}.`);
            break;
          case 'announce_nova':
            onToast(String(act.params.message || 'Workflow completed.'));
            stepResults.push({actionId: act.id, label: act.label, status: 'completed', detail: String(act.params.message || 'Announced.')});
            break;
        }
      } catch (err) {
        failedCount++;
        stepResults.push({
          actionId: act.id,
          label: act.label,
          status: 'failed',
          detail: err instanceof Error ? err.message : 'Action failed.',
        });
      }
    }

    const status: CommandChainRunLog['status'] = cancelled
      ? 'cancelled'
      : failedCount === 0
        ? 'completed'
        : failedCount < wf.actions.length
          ? 'partial'
          : 'failed';
    const log: CommandChainRunLog = {
      id: `log-${Date.now()}`,
      workflowId: wf.id,
      workflowName: wf.name,
      status,
      steps: stepResults,
      startedAt,
      finishedAt: Date.now(),
    };
    const nextLogs = [log, ...logs].slice(0, 30);
    setLogs(nextLogs);
    saveCommandChainLogs(userId, nextLogs);
    setRunningId(null);
    setActiveStepIdx(-1);
  };

  const requestRun = (wf: CommandChainWorkflow) => {
    if (!wf.enabled) {
      onToast(`"${wf.name}" is disabled. Enable it first.`);
      return;
    }
    const needsConfirm = wf.actions.some(
      (a) => a.requiresConfirmation || a.type === 'create_folder' || a.type === 'switch_theme',
    );
    if (needsConfirm) setPendingConfirm(wf);
    else void executeWorkflow(wf);
  };

  const handleGenerateFromNL = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nlPrompt.trim()) return;
    const draft = buildWorkflowFromNaturalLanguage(nlPrompt);
    setEditing(draft);
    setNlPrompt('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#1D2330] bg-[#0B0E15] text-[#D3D8E1] hover:border-[#FF174F]/50"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="font-['Outfit'] text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
              <Workflow className="h-5 w-5 text-[#FF174F]" />
              NOVA COMMAND CHAINS
            </h1>
            <p className="text-xs text-[#969EAF]">
              Safe, allowlisted multi-step workflows triggered by text or voice.
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          Allowlisted Actions Only
        </div>
      </div>

      {/* Natural Language Builder */}
      <form
        onSubmit={handleGenerateFromNL}
        className="flex flex-col gap-2.5 rounded-3xl border border-[#1D2330] bg-[#0B0E15] p-4 sm:flex-row sm:items-center"
      >
        <input
          value={nlPrompt}
          onChange={(e) => setNlPrompt(e.target.value)}
          placeholder='Describe a chain, e.g. "Prepare my study mode and organize PDFs"'
          className="flex-1 rounded-xl border border-[#1D2330] bg-[#06080D] px-3.5 py-2.5 text-sm text-white placeholder-[#5E6779] focus:border-[#FF174F]/60 focus:outline-none"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF174F] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#E01045]"
        >
          <Sparkles className="h-4 w-4" />
          Build Workflow
        </button>
      </form>

      {/* Running Bar */}
      {runningId && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#32D9FF]/40 bg-[#32D9FF]/10 px-4 py-3 text-xs text-white">
          <span>
            Running workflow step <strong>{activeStepIdx + 1}</strong>…
          </span>
          <button
            type="button"
            onClick={() => {
              cancelRef.current = true;
            }}
            className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white"
          >
            <Square className="h-3 w-3" /> Cancel
          </button>
        </div>
      )}

      {/* Confirmation Preview Modal */}
      {pendingConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-3xl border border-[#FF174F]/40 bg-[#0B0E15] p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-amber-300">
              <AlertTriangle className="h-5 w-5" />
              <h2 className="font-['Outfit'] text-base font-bold text-white">Confirm Workflow Actions</h2>
            </div>
            <p className="text-xs text-[#969EAF]">
              <strong className="text-white">{pendingConfirm.name}</strong> will execute these exact approved steps:
            </p>
            <ol className="space-y-1.5 rounded-2xl border border-[#1D2330] bg-[#06080D] p-3 text-xs text-[#D3D8E1]">
              {pendingConfirm.actions.map((a, i) => (
                <li key={a.id} className="flex justify-between gap-2">
                  <span>{i + 1}. {a.label}</span>
                  {(a.requiresConfirmation || a.type === 'create_folder' || a.type === 'switch_theme') && (
                    <span className="text-[10px] font-semibold text-amber-300">Modifies</span>
                  )}
                </li>
              ))}
            </ol>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="rounded-xl border border-[#1D2330] px-4 py-2 text-xs text-[#969EAF]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void executeWorkflow(pendingConfirm)}
                className="rounded-xl bg-[#FF174F] px-4 py-2 text-xs font-bold text-white"
              >
                Approve & Run
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Editor Modal */}
      {editing && (
        <div className="rounded-3xl border border-[#32D9FF]/40 bg-[#0B0E15] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-['Outfit'] text-sm font-bold text-white">Edit Workflow</h2>
            <button type="button" onClick={() => setEditing(null)} className="text-xs text-[#969EAF]">Close</button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              value={editing.name}
              onChange={(e) => setEditing({...editing, name: e.target.value})}
              placeholder="Workflow name"
              className="rounded-xl border border-[#1D2330] bg-[#06080D] px-3 py-2 text-xs text-white"
            />
            <input
              value={editing.triggerPhrase}
              onChange={(e) => setEditing({...editing, triggerPhrase: e.target.value})}
              placeholder="Voice/text trigger phrase"
              className="rounded-xl border border-[#1D2330] bg-[#06080D] px-3 py-2 text-xs text-white"
            />
            <select
              value={editing.condition}
              onChange={(e) => setEditing({...editing, condition: e.target.value as CommandChainCondition})}
              className="rounded-xl border border-[#1D2330] bg-[#06080D] px-3 py-2 text-xs text-white"
            >
              <option value="none">Condition: Always</option>
              <option value="online_only">Condition: Online Only</option>
              <option value="battery_above_20">Condition: Battery ≥ 20%</option>
              <option value="has_peers">Condition: Peers Connected</option>
            </select>
          </div>
          <div className="space-y-2">
            {editing.actions.map((a, i) => (
              <div key={a.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#1D2330] bg-[#0E121B] px-3 py-2 text-xs">
                <span className="text-white">{i + 1}. {a.label} <span className="text-[10px] text-[#7D879A]">({a.type})</span></span>
                <button
                  type="button"
                  onClick={() => setEditing({...editing, actions: editing.actions.filter((x) => x.id !== a.id)})}
                  className="text-[#64748B] hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {APPROVED_CHAIN_ACTIONS.map((spec) => (
              <button
                key={spec.type}
                type="button"
                onClick={() => {
                  const act: CommandChainAction = {
                    id: `act-${Date.now()}-${Math.random()}`,
                    type: spec.type,
                    label: spec.label,
                    params: {...spec.defaultParams},
                    requiresConfirmation: spec.requiresConfirmation,
                  };
                  setEditing({...editing, actions: [...editing.actions, act]});
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#1D2330] bg-[#151923] px-2.5 py-1 text-[10px] font-medium text-[#C5CCD9] hover:border-[#32D9FF]/50"
              >
                <Plus className="h-3 w-3" /> {spec.label}
              </button>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="rounded-xl border border-[#1D2330] px-4 py-2 text-xs text-[#969EAF]">Cancel</button>
            <button
              type="button"
              onClick={() => {
                const exists = workflows.some((w) => w.id === editing.id);
                const updated = exists
                  ? workflows.map((w) => (w.id === editing.id ? {...editing, updatedAt: Date.now()} : w))
                  : [{...editing, updatedAt: Date.now()}, ...workflows];
                persistWorkflows(updated);
                setEditing(null);
                onToast(`Saved workflow "${editing.name}".`);
              }}
              className="rounded-xl bg-[#32D9FF] px-4 py-2 text-xs font-bold text-[#050609]"
            >
              Save Workflow
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {workflows.map((wf) => (
            <div key={wf.id} className={`flex flex-col justify-between rounded-3xl border p-4 transition ${
              wf.enabled ? 'border-[#1D2330] bg-[#0B0E15]' : 'border-[#1D2330]/50 bg-[#080A0F] opacity-65'
            }`}>
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-['Outfit'] text-sm font-bold text-white">{wf.name}</h3>
                    <p className="text-[10px] font-['JetBrains_Mono'] text-[#32D9FF]">“NOVA, {wf.triggerPhrase}”</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => persistWorkflows(workflows.map((w) => (w.id === wf.id ? {...w, enabled: !w.enabled} : w)))}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      wf.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/5 text-[#64748B]'
                    }`}
                  >
                    {wf.enabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                <p className="text-xs text-[#969EAF]">{wf.description}</p>
                <div className="flex flex-wrap gap-1">
                  {wf.actions.map((a, i) => (
                    <span key={a.id} className="rounded-md border border-[#1D2330] bg-[#0E121B] px-2 py-0.5 text-[10px] text-[#C5CCD9]">
                      {i + 1}. {a.label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#1D2330] pt-3">
                <button
                  type="button"
                  onClick={() => requestRun(wf)}
                  disabled={Boolean(runningId) || !wf.enabled}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF174F] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-40"
                >
                  <Play className="h-3.5 w-3.5" /> Run
                </button>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setEditing(wf)} className="text-[11px] font-semibold text-[#32D9FF] hover:underline">
                    Edit
                  </button>
                  {!wf.isBuiltin && (
                    <button
                      type="button"
                      onClick={() => persistWorkflows(workflows.filter((w) => w.id !== wf.id))}
                      className="text-[#64748B] hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Execution History */}
        <div className="lg:col-span-4 rounded-3xl border border-[#1D2330] bg-[#0B0E15] p-5 space-y-3 max-h-[620px] flex flex-col">
          <h2 className="font-['Outfit'] text-sm font-bold text-white flex items-center gap-2">
            <History className="h-4 w-4 text-[#32D9FF]" />
            Run History ({logs.length})
          </h2>
          <div className="flex-1 space-y-2 overflow-y-auto">
            {logs.length === 0 ? (
              <p className="text-xs text-[#64748B]">Execute any workflow to inspect step-by-step logs here.</p>
            ) : (
              logs.map((log) => (
                <div key={log.id} className="rounded-2xl border border-[#1D2330] bg-[#0E121B] p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white truncate">{log.workflowName}</span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      log.status === 'completed'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : log.status === 'cancelled'
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-red-500/15 text-red-300'
                    }`}>
                      {log.status === 'completed' ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                      {log.status}
                    </span>
                  </div>
                  <div className="space-y-0.5 text-[10px] text-[#969EAF]">
                    {log.steps.map((s) => (
                      <p key={s.actionId}>• {s.label}: {s.detail}</p>
                    ))}
                  </div>
                  {log.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => {
                        const wf = workflows.find((w) => w.id === log.workflowId);
                        if (wf) requestRun(wf);
                      }}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#32D9FF] hover:underline"
                    >
                      <RotateCcw className="h-3 w-3" /> Retry workflow
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
