/**
 * Per-user isolated conversation memory for NOVA.
 * Stores recent messages separately for each authenticated account key.
 */

export interface StoredNovaMessage {
  id: string;
  role: 'user' | 'nova';
  text: string;
  mode: 'offline' | 'online';
  status?: 'ok' | 'pending' | 'error' | 'streaming';
  route?: string;
  latencyMs?: number;
  createdAt: number;
}

const KEY_PREFIX = 'obsidianx_nova_memory_v1_';
const MAX_MESSAGES = 40;

function sanitizeUserKey(userId?: string): string {
  const cleaned = (userId || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned || 'guest';
}

export function loadNovaMemory(userId?: string): StoredNovaMessage[] {
  try {
    const raw = localStorage.getItem(KEY_PREFIX + sanitizeUserKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m): m is StoredNovaMessage =>
          Boolean(m) &&
          typeof m === 'object' &&
          typeof (m as StoredNovaMessage).id === 'string' &&
          ((m as StoredNovaMessage).role === 'user' || (m as StoredNovaMessage).role === 'nova') &&
          typeof (m as StoredNovaMessage).text === 'string',
      )
      .slice(-MAX_MESSAGES);
  } catch {
    return [];
  }
}

export function saveNovaMemory(userId: string | undefined, messages: StoredNovaMessage[]): void {
  try {
    const safe = messages
      .filter((m) => m.status !== 'streaming' && m.status !== 'pending')
      .slice(-MAX_MESSAGES);
    localStorage.setItem(KEY_PREFIX + sanitizeUserKey(userId), JSON.stringify(safe));
  } catch {
    // ignore storage quota errors
  }
}

export function clearNovaMemory(userId?: string): void {
  try {
    localStorage.removeItem(KEY_PREFIX + sanitizeUserKey(userId));
  } catch {
    // ignore
  }
}

export function buildOnlineHistoryPayload(
  messages: StoredNovaMessage[],
  maxTurns = 8,
): {role: 'user' | 'assistant'; text: string}[] {
  return messages
    .filter((m) => m.status !== 'error' && m.status !== 'streaming' && m.text.trim().length > 0)
    .slice(-maxTurns)
    .map((m) => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      text: m.text.trim().slice(0, 600),
    }));
}
