import type {DataBankFileMeta, NavSection, TransferHistoryEntry} from '../types';
import {formatBytes} from './format';

export interface LocalAssistantReply {
  text: string;
  matchedFiles?: DataBankFileMeta[];
  suggestedNav?: {label: string; section: NavSection};
  requiresExternalModel?: boolean;
}

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'in', 'on', 'at', 'for', 'to', 'of', 'my',
  'me', 'find', 'show', 'list', 'search', 'where', 'what', 'how', 'please',
  'files', 'file', 'all', 'about', 'can', 'you',
]);

export function suggestFolderForFile(file: Pick<DataBankFileMeta, 'name' | 'isVideo' | 'isImage' | 'isAudio' | 'isPdf'>): string {
  const lower = file.name.toLowerCase();
  if (file.isVideo) return 'Videos';
  if (file.isImage) return 'Images';
  if (file.isAudio) return 'Audio';
  if (file.isPdf || lower.endsWith('.doc') || lower.endsWith('.docx') || lower.endsWith('.txt') || lower.endsWith('.md')) {
    return 'Documents';
  }
  if (lower.endsWith('.zip') || lower.endsWith('.rar') || lower.endsWith('.7z')) {
    return 'Archives';
  }
  return 'General';
}

export function summarizeTextLocally(rawText: string, maxSentences = 3): {
  summary: string;
  wordCount: number;
  sentenceCount: number;
} {
  const cleaned = rawText.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return {summary: '', wordCount: 0, sentenceCount: 0};
  }
  const words = cleaned.split(/\s+/);
  const sentences = cleaned
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (sentences.length <= maxSentences) {
    return {summary: sentences.join(' '), wordCount: words.length, sentenceCount: sentences.length};
  }

  // Frequency-based extractive scoring (100% on-device, no cloud API)
  const freq = new Map<string, number>();
  for (const w of words) {
    const token = w.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]/g, '');
    if (token.length < 3 || STOP_WORDS.has(token)) continue;
    freq.set(token, (freq.get(token) || 0) + 1);
  }

  const scored = sentences.map((sentence, idx) => {
    const tokens = sentence
      .toLowerCase()
      .split(/\s+/)
      .map((w) => w.replace(/[^a-z0-9\u0900-\u097f]/g, ''))
      .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
    const score =
      tokens.length === 0
        ? 0
        : tokens.reduce((sum, t) => sum + (freq.get(t) || 0), 0) / Math.sqrt(tokens.length);
    return {sentence, idx, score};
  });

  const picked = scored
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSentences)
    .sort((a, b) => a.idx - b.idx)
    .map((item) => item.sentence);

  return {
    summary: picked.join(' '),
    wordCount: words.length,
    sentenceCount: sentences.length,
  };
}

export function explainTransferError(errorText: string): string {
  const lower = errorText.toLowerCase();
  if (lower.includes('sha-256') || lower.includes('checksum') || lower.includes('integrity')) {
    return 'The received file bytes did not match the sender checksum. Retry the transfer over a stable Wi-Fi connection so chunks re-verify cleanly.';
  }
  if (lower.includes('declined') || lower.includes('reject')) {
    return 'The receiving device manually declined the offer. Ask them to tap Accept when you resend.';
  }
  if (lower.includes('disconnect') || lower.includes('interrupted') || lower.includes('closed')) {
    return 'The peer-to-peer WebRTC link dropped mid-transfer. Keep both screens awake on the same room code and tap Resume or Retry.';
  }
  if (lower.includes('quota') || lower.includes('storage')) {
    return 'Local browser storage is nearly full. Delete unused items in Storage Manager or back up and clear old videos.';
  }
  return 'Check that both devices share the same Room ID, stay on the same Wi-Fi/hotspot or internet connection, and retry from Transfers Queue.';
}

export function queryLocalAssistant(
  prompt: string,
  files: DataBankFileMeta[],
  history: TransferHistoryEntry[],
  connectedCount: number,
): LocalAssistantReply {
  const q = prompt.trim().toLowerCase();
  if (!q) {
    return {text: 'Ask me to find files, suggest folders, explain transfer errors, or navigate OBSIDIAN X.'};
  }

  // Troubleshooting / connection
  if (q.includes('bluetooth') || q.includes('wifi') || q.includes('not showing') || q.includes('connect') || q.includes('radar')) {
    return {
      text: `Currently ${connectedCount} live peer(s) connected. In a web browser, NetBank discovers peers over room signaling + WebRTC (raw Bluetooth and Wi-Fi Direct require the native Android APK). Open Network Doctor to run a real check.`,
      suggestedNav: {label: 'Open Network Doctor', section: 'doctor'},
    };
  }

  // Transfer error help
  if (q.includes('error') || q.includes('fail') || q.includes('stuck') || q.includes('retry')) {
    const lastFailed = history.find((h) => h.status === 'failed');
    if (lastFailed) {
      return {
        text: `Latest failed transfer: "${lastFailed.fileName}" (${lastFailed.error || 'Unknown error'}). ${explainTransferError(lastFailed.error || '')}`,
        suggestedNav: {label: 'Open Transfers Queue', section: 'transfers'},
      };
    }
    return {
      text: 'No failed transfers found in your local history. If a transfer pauses, keep both devices in the same room and tap Resume.',
      suggestedNav: {label: 'Open Transfers Queue', section: 'transfers'},
    };
  }

  // Organize / folder suggestion
  if (q.includes('organiz') || q.includes('folder') || q.includes('sort') || q.includes('large')) {
    const byFolder = new Map<string, number>();
    for (const f of files) {
      const target = suggestFolderForFile(f);
      byFolder.set(target, (byFolder.get(target) || 0) + 1);
    }
    const summary = Array.from(byFolder.entries())
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ');
    const largest = [...files].sort((a, b) => b.size - a.size)[0];
    return {
      text: files.length
        ? `On-device folder breakdown: ${summary}.${largest ? ` Largest file: "${largest.name}" (${formatBytes(largest.size)}).` : ''}`
        : 'Your DataBank is currently empty. Save files locally first to get organization suggestions.',
      suggestedNav: {label: 'Open My Data Bank', section: 'databank'},
    };
  }

  // Translate shortcut
  if (q.includes('translat') || q.includes('hindi')) {
    return {
      text: 'Use the Universal Translator for offline English ↔ Hindi phrase translation. Complex sentences require downloading a dedicated neural translation model in the native Android build.',
      suggestedNav: {label: 'Open Universal Translator', section: 'translator'},
    };
  }

  // PC Bridge shortcut
  if (q.includes('pc') || q.includes('windows') || q.includes('laptop') || q.includes('computer')) {
    return {
      text: 'Open OBSIDIAN X PC Bridge to view your LAN address, pair via QR, and download the standalone Python companion script for Windows file sharing.',
      suggestedNav: {label: 'Open PC Bridge', section: 'pcbridge'},
    };
  }

  // Backup shortcut
  if (q.includes('backup') || q.includes('export') || q.includes('restore')) {
    return {
      text: 'OBSIDIAN X Smart Backup can export your metadata, rules, saved pins, and translations into an optionally AES-256-GCM encrypted archive with SHA-256 verification.',
      suggestedNav: {label: 'Open Smart Backup', section: 'backup'},
    };
  }

  // Video / PDF / Document search in DataBank
  const tokens = q
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z0-9]/g, ''))
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));

  const wantsVideo = q.includes('video') || q.includes('mp4') || q.includes('movie') || q.includes('clip');
  const wantsPdf = q.includes('pdf') || q.includes('doc') || q.includes('document') || q.includes('note');
  const wantsAudio = q.includes('audio') || q.includes('music') || q.includes('song') || q.includes('mp3');
  const wantsImage = q.includes('image') || q.includes('photo') || q.includes('pic') || q.includes('png') || q.includes('jpg');

  const matched = files.filter((f) => {
    const name = f.name.toLowerCase();
    const tags = (f.tags || []).join(' ').toLowerCase();
    const desc = (f.description || '').toLowerCase();
    if (wantsVideo && f.isVideo) return true;
    if (wantsPdf && (f.isPdf || name.endsWith('.doc') || name.endsWith('.docx') || name.endsWith('.txt'))) return true;
    if (wantsAudio && f.isAudio) return true;
    if (wantsImage && f.isImage) return true;
    return tokens.some((t) => name.includes(t) || tags.includes(t) || desc.includes(t));
  });

  if (matched.length > 0) {
    return {
      text: `Found ${matched.length} matching item${matched.length === 1 ? '' : 's'} in your local encrypted DataBank (searched 100% on-device).`,
      matchedFiles: matched.slice(0, 8),
      suggestedNav: {label: 'Open My Data Bank', section: 'databank'},
    };
  }

  return {
    text: 'I searched locally and found no exact file matches. For open-ended AI chat or generative writing, an optional on-device LLM model pack or explicitly approved external AI service would be required.',
    requiresExternalModel: true,
    suggestedNav: {label: 'Open Feature Tracker', section: 'tracker'},
  };
}
