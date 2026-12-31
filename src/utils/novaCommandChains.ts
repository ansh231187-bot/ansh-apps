import type {
  CommandChainAction,
  CommandChainActionType,
  CommandChainRunLog,
  CommandChainWorkflow,
} from '../types';

export interface ApprovedActionSpec {
  type: CommandChainActionType;
  label: string;
  description: string;
  requiresConfirmation: boolean;
  defaultParams: Record<string, string | number | boolean>;
}

/**
 * Strictly allowlisted application actions NOVA Command Chains may execute.
 * Arbitrary code, shell execution, or unrestricted device control are forbidden.
 */
export const APPROVED_CHAIN_ACTIONS: ApprovedActionSpec[] = [
  {
    type: 'open_section',
    label: 'Open Workspace / Module',
    description: 'Navigate to an OBSIDIAN X screen or Experience Hub module.',
    requiresConfirmation: false,
    defaultParams: {section: 'dashboard'},
  },
  {
    type: 'show_tasks',
    label: 'Show Today’s Task List',
    description: 'Open Focus Arena with your active checklist.',
    requiresConfirmation: false,
    defaultParams: {},
  },
  {
    type: 'start_focus',
    label: 'Start Focus Timer',
    description: 'Launch Focus Arena with a chosen duration (15/25/45/60m).',
    requiresConfirmation: false,
    defaultParams: {minutes: 25, mode: 'study'},
  },
  {
    type: 'open_databank_filter',
    label: 'Open DataBank Documents',
    description: 'Open encrypted DataBank to inspect stored documents and media.',
    requiresConfirmation: false,
    defaultParams: {filter: 'all'},
  },
  {
    type: 'list_pdfs',
    label: 'List Downloaded PDFs',
    description: 'Scan your local DataBank and count PDF files.',
    requiresConfirmation: false,
    defaultParams: {},
  },
  {
    type: 'create_folder',
    label: 'Create DataBank Folder',
    description: 'Create an organized folder inside your local DataBank.',
    requiresConfirmation: true,
    defaultParams: {folderName: 'PDFs'},
  },
  {
    type: 'switch_theme',
    label: 'Switch Color Theme',
    description: 'Apply an approved OBSIDIAN X color theme preset.',
    requiresConfirmation: true,
    defaultParams: {preset: 'obsidian-red'},
  },
  {
    type: 'show_stats',
    label: 'Show Daily Activity Summary',
    description: 'Summarize files, battery, peers, and game/focus activity.',
    requiresConfirmation: false,
    defaultParams: {},
  },
  {
    type: 'announce_nova',
    label: 'NOVA Brief Announcement',
    description: 'Speak or show a short confirmation briefing.',
    requiresConfirmation: false,
    defaultParams: {message: 'Workflow completed successfully.'},
  },
];

export const BUILTIN_WORKFLOWS: CommandChainWorkflow[] = [
  {
    id: 'wf-work-mode',
    name: 'Prepare My Work Mode',
    description: 'Open documents, review tasks, launch a 45m work session, and brief you.',
    triggerPhrase: 'prepare my work mode',
    enabled: true,
    condition: 'none',
    isBuiltin: true,
    createdAt: 1,
    updatedAt: 1,
    actions: [
      {id: 'a1', type: 'show_stats', label: 'Review Daily Activity', params: {}},
      {id: 'a2', type: 'open_databank_filter', label: 'Open Selected Documents', params: {filter: 'all'}},
      {id: 'a3', type: 'start_focus', label: 'Start 45m Work Focus', params: {minutes: 45, mode: 'work'}},
      {id: 'a4', type: 'announce_nova', label: 'Briefing', params: {message: 'Work mode is ready. Stay focused!'}},
    ],
  },
  {
    id: 'wf-study-mode',
    name: 'Prepare My Study Mode',
    description: 'Launch a 25m Study Together timer with your checklist and quiet greeting.',
    triggerPhrase: 'prepare my study mode',
    enabled: true,
    condition: 'none',
    isBuiltin: true,
    createdAt: 2,
    updatedAt: 2,
    actions: [
      {id: 's1', type: 'list_pdfs', label: 'Check Study PDFs', params: {}},
      {id: 's2', type: 'show_tasks', label: 'Show Study Tasks', params: {}},
      {id: 's3', type: 'start_focus', label: 'Start 25m Study Focus', params: {minutes: 25, mode: 'study'}},
    ],
  },
  {
    id: 'wf-organize-pdfs',
    name: 'Organize Downloaded PDFs',
    description: 'Scan local DataBank PDFs and prepare an organized folder (asks confirmation).',
    triggerPhrase: 'organize my downloaded pdfs',
    enabled: true,
    condition: 'none',
    isBuiltin: true,
    createdAt: 3,
    updatedAt: 3,
    actions: [
      {id: 'p1', type: 'list_pdfs', label: 'Count Stored PDFs', params: {}},
      {id: 'p2', type: 'create_folder', label: 'Create "Organized PDFs" Folder', params: {folderName: 'Organized PDFs'}, requiresConfirmation: true},
      {id: 'p3', type: 'open_databank_filter', label: 'Open DataBank', params: {filter: 'pdf'}},
    ],
  },
  {
    id: 'wf-presentation',
    name: 'Prepare My Presentation',
    description: 'Open Pulse Wall Event Mode and summarize connected screens.',
    triggerPhrase: 'prepare my presentation',
    enabled: true,
    condition: 'none',
    isBuiltin: true,
    createdAt: 4,
    updatedAt: 4,
    actions: [
      {id: 'pr1', type: 'show_stats', label: 'Check Device & Peers', params: {}},
      {id: 'pr2', type: 'open_section', label: 'Open Pulse Wall', params: {section: 'pulsewall'}},
    ],
  },
  {
    id: 'wf-daily-activity',
    name: 'Show My Daily Activity',
    description: 'Summarize DataBank storage, battery, nearby peers, and focus sessions.',
    triggerPhrase: 'show my daily activity',
    enabled: true,
    condition: 'none',
    isBuiltin: true,
    createdAt: 5,
    updatedAt: 5,
    actions: [
      {id: 'd1', type: 'show_stats', label: 'Generate Activity Summary', params: {}},
      {id: 'd2', type: 'open_section', label: 'Open Focus Arena Stats', params: {section: 'focusarena'}},
    ],
  },
  {
    id: 'wf-gaming-session',
    name: 'Start My Gaming Session',
    description: 'Switch to Obsidian Blackout palette and launch NOVA Arcade.',
    triggerPhrase: 'start my gaming session',
    enabled: true,
    condition: 'none',
    isBuiltin: true,
    createdAt: 6,
    updatedAt: 6,
    actions: [
      {id: 'g1', type: 'switch_theme', label: 'Apply Blackout Crimson Theme', params: {preset: 'obsidian-red'}, requiresConfirmation: true},
      {id: 'g2', type: 'open_section', label: 'Launch NOVA Arcade', params: {section: 'novaarcade'}},
    ],
  },
  {
    id: 'wf-video-share',
    name: 'Prepare Video-Sharing Session',
    description: 'Open Video Sharing alongside Nearby Devices status.',
    triggerPhrase: 'prepare a video sharing session',
    enabled: true,
    condition: 'none',
    isBuiltin: true,
    createdAt: 7,
    updatedAt: 7,
    actions: [
      {id: 'v1', type: 'show_stats', label: 'Verify Nearby Peers', params: {}},
      {id: 'v2', type: 'open_section', label: 'Open Video Sharing', params: {section: 'videos'}},
    ],
  },
];

function wfKey(userId: string): string {
  return `obsidianx_command_chains_${userId || 'guest'}`;
}

function logKey(userId: string): string {
  return `obsidianx_command_chain_logs_${userId || 'guest'}`;
}

export function loadCommandChains(userId: string): CommandChainWorkflow[] {
  try {
    const raw = localStorage.getItem(wfKey(userId));
    if (!raw) return BUILTIN_WORKFLOWS;
    const parsed = JSON.parse(raw) as CommandChainWorkflow[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : BUILTIN_WORKFLOWS;
  } catch {
    return BUILTIN_WORKFLOWS;
  }
}

export function saveCommandChains(userId: string, list: CommandChainWorkflow[]): void {
  try {
    localStorage.setItem(wfKey(userId), JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function loadCommandChainLogs(userId: string): CommandChainRunLog[] {
  try {
    const raw = localStorage.getItem(logKey(userId));
    return raw ? (JSON.parse(raw) as CommandChainRunLog[]).slice(0, 30) : [];
  } catch {
    return [];
  }
}

export function saveCommandChainLogs(userId: string, logs: CommandChainRunLog[]): void {
  try {
    localStorage.setItem(logKey(userId), JSON.stringify(logs.slice(0, 30)));
  } catch {
    // ignore
  }
}

export function isApprovedAction(action: CommandChainAction): boolean {
  return APPROVED_CHAIN_ACTIONS.some((spec) => spec.type === action.type);
}

/**
 * Safely parses a natural-language prompt into an allowlisted draft workflow.
 */
export function buildWorkflowFromNaturalLanguage(prompt: string): CommandChainWorkflow {
  const q = prompt.toLowerCase();
  const actions: CommandChainAction[] = [];
  const push = (type: CommandChainActionType, label: string, params: Record<string, string | number | boolean> = {}, requiresConfirmation = false) => {
    actions.push({id: `act-${Date.now()}-${actions.length}`, type, label, params, requiresConfirmation});
  };

  if (/\bpdf|document|doc\b/.test(q)) push('list_pdfs', 'Check Stored PDFs');
  if (/\borganiz|folder|sort\b/.test(q)) push('create_folder', 'Create "Organized PDFs" Folder', {folderName: 'Organized PDFs'}, true);
  if (/\btask|checklist|todo\b/.test(q)) push('show_tasks', 'Show Task Checklist');
  if (/\bfocus|study|work|timer|pomodoro\b/.test(q)) {
    const mins = /\b60\b/.test(q) ? 60 : /\b45\b/.test(q) ? 45 : /\b15\b/.test(q) ? 15 : 25;
    push('start_focus', `Start ${mins}m Focus Timer`, {minutes: mins, mode: /\bwork\b/.test(q) ? 'work' : 'study'});
  }
  if (/\bvision|camera|scan\b/.test(q)) push('open_section', 'Open NOVA Vision', {section: 'novavision'});
  if (/\bmusic|beat|synth\b/.test(q)) push('open_section', 'Open NOVA Beat Lab', {section: 'beatlab'});
  if (/\bpulse|wall|present/.test(q)) push('open_section', 'Open Pulse Wall', {section: 'pulsewall'});
  if (/\bescape|puzzle\b/.test(q)) push('open_section', 'Open Escape Room', {section: 'escaperoom'});
  if (/\bgame|gaming|arcade\b/.test(q)) push('open_section', 'Launch NOVA Arcade', {section: 'novaarcade'});
  if (/\bvideo|share\b/.test(q)) push('open_section', 'Open Video Sharing', {section: 'videos'});
  if (/\bstat|activity|summary\b/.test(q)) push('show_stats', 'Show Daily Activity');
  if (/\btheme|cyan\b/.test(q)) push('switch_theme', 'Switch Theme', {preset: /\bcyan\b/.test(q) ? 'cyber-cyan' : 'obsidian-red'}, true);
  if (actions.length === 0) {
    push('show_stats', 'Review Daily Activity');
    push('open_section', 'Open Experience Hub', {section: 'experiencehub'});
  }

  return {
    id: `wf-${Date.now()}`,
    name: prompt.trim().slice(0, 44) || 'Custom Workflow',
    description: `Generated from instruction: "${prompt.trim()}"`,
    triggerPhrase: prompt.toLowerCase().replace(/^nova[,:\s]*/i, '').trim().slice(0, 60),
    enabled: true,
    condition: 'none',
    actions,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}
