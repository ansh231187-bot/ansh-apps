import express from 'express';
import http from 'http';
import os from 'os';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import {fileURLToPath} from 'url';
import {WebSocketServer, WebSocket} from 'ws';
import {GoogleGenAI} from '@google/genai';

const novaAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
    })
  : null;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_WS_PAYLOAD_BYTES = 256 * 1024;
const MAX_PEERS_PER_ROOM = 64;
const MAX_CHAT_HISTORY_PER_ROOM = 150;
const MAX_GROUPS_PER_ROOM = 32;
const MAX_WHITEBOARD_ACTIONS = 240;
const MAX_HUB_POSTS = 100;
const RATE_LIMIT_WINDOW_MS = 2000;
const RATE_LIMIT_MAX_EVENTS = 120;

interface PeerRecord {
  id: string;
  name: string;
  deviceType: 'android' | 'desktop' | 'tablet' | 'ios';
  roomId: string;
  publicKeyJwk: JsonWebKey | null;
  joinedAt: number;
  connectedPeerIds: Set<string>;
  ws: WebSocket;
  rateTimestamps: number[];
}

interface PublicPeerInfo {
  id: string;
  name: string;
  deviceType: 'android' | 'desktop' | 'tablet' | 'ios';
  roomId: string;
  publicKeyJwk: JsonWebKey | null;
  joinedAt: number;
  connectedPeerIds: string[];
}

interface ChatGeoRecord {
  lat: number;
  lon: number;
  accuracy: number;
}

interface ChatGroupRecord {
  id: string;
  name: string;
  roomId: string;
  createdById: string;
  createdByName: string;
  memberIds: string[];
  createdAt: number;
  system?: boolean;
}

interface ChatMessageRecord {
  id: string;
  channelId: string;
  channelType: 'group' | 'direct' | 'emergency';
  targetPeerId?: string;
  senderId: string;
  senderName: string;
  text: string;
  priority: 'normal' | 'emergency';
  transport: 'mesh';
  coords?: ChatGeoRecord;
  createdAt: number;
  reactions?: Record<string, string[]>;
  audioDataUrl?: string;
}

interface GenericRoomRecord {
  id: string;
  [key: string]: unknown;
}

function sanitizeCoords(raw: unknown): ChatGeoRecord | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const lat = Number(obj.lat);
  const lon = Number(obj.lon);
  const accuracy = Number(obj.accuracy);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) return undefined;
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) return undefined;
  return {
    lat: Number(lat.toFixed(6)),
    lon: Number(lon.toFixed(6)),
    accuracy: Number.isFinite(accuracy) && accuracy >= 0 ? Math.round(accuracy) : 0,
  };
}

function sanitizeText(raw: unknown, maxLen: number, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizeRoomId(raw: unknown): string {
  if (typeof raw !== 'string') return 'LOCAL-MESH';
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
  return cleaned.length >= 3 ? cleaned : 'LOCAL-MESH';
}

function sanitizeDeviceType(raw: unknown): PeerRecord['deviceType'] {
  if (raw === 'android' || raw === 'desktop' || raw === 'tablet' || raw === 'ios') {
    return raw;
  }
  return 'desktop';
}

function sanitizePublicKey(raw: unknown): JsonWebKey | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  if (candidate.kty !== 'EC' || candidate.crv !== 'P-256') return null;
  if (typeof candidate.x !== 'string' || typeof candidate.y !== 'string') return null;
  if (candidate.x.length > 120 || candidate.y.length > 120) return null;
  return {
    kty: 'EC',
    crv: 'P-256',
    x: candidate.x,
    y: candidate.y,
    ext: true,
  };
}

function toPublicPeer(peer: PeerRecord): PublicPeerInfo {
  return {
    id: peer.id,
    name: peer.name,
    deviceType: peer.deviceType,
    roomId: peer.roomId,
    publicKeyJwk: peer.publicKeyJwk,
    joinedAt: peer.joinedAt,
    connectedPeerIds: Array.from(peer.connectedPeerIds),
  };
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function getLanAddresses(): string[] {
  const interfaces = os.networkInterfaces();
  const addresses: string[] = [];
  for (const name of Object.keys(interfaces)) {
    const entries = interfaces[name];
    if (!entries) continue;
    for (const iface of entries) {
      if (iface.family === 'IPv4' && !iface.internal) {
        addresses.push(iface.address);
      }
    }
  }
  return addresses;
}

const rooms = new Map<string, Map<string, PeerRecord>>();
const roomChatHistory = new Map<string, ChatMessageRecord[]>();
const roomChatGroups = new Map<string, Map<string, ChatGroupRecord>>();
const roomWhiteboard = new Map<string, GenericRoomRecord[]>();
const roomHubPosts = new Map<string, GenericRoomRecord[]>();
const roomPartyScores = new Map<string, Map<string, GenericRoomRecord>>();
const roomWatchState = new Map<string, Record<string, unknown>>();
const roomExchangeListings = new Map<string, GenericRoomRecord[]>();
const roomStudioPolls = new Map<string, GenericRoomRecord[]>();
const roomStudioNotes = new Map<string, GenericRoomRecord[]>();
const roomStudioTasks = new Map<string, GenericRoomRecord[]>();
const roomArcadeState = new Map<string, Record<string, unknown>>();
const roomGameSessions = new Map<string, Map<string, Record<string, unknown>>>();
interface ExpParticipantRecord {
  id: string;
  name: string;
  role: string;
  connected: boolean;
  joinedAt: number;
  lastSeenAt: number;
}
interface ExpSessionRecord {
  roomCode: string;
  module: 'escape' | 'pulse' | 'beat' | 'focus';
  hostId: string;
  participants: ExpParticipantRecord[];
  state: Record<string, unknown>;
  version: number;
  updatedBy: string;
  updatedByName: string;
  updatedAt: number;
}
const roomExpSessions = new Map<string, Map<string, ExpSessionRecord>>();
const peersBySocket = new Map<WebSocket, PeerRecord>();

function getRoomList(store: Map<string, GenericRoomRecord[]>, roomId: string): GenericRoomRecord[] {
  let list = store.get(roomId);
  if (!list) {
    list = [];
    store.set(roomId, list);
  }
  return list;
}

function getRoomMap(store: Map<string, Map<string, GenericRoomRecord>>, roomId: string): Map<string, GenericRoomRecord> {
  let map = store.get(roomId);
  if (!map) {
    map = new Map();
    store.set(roomId, map);
  }
  return map;
}

function getRoom(roomId: string): Map<string, PeerRecord> {
  let room = rooms.get(roomId);
  if (!room) {
    room = new Map();
    rooms.set(roomId, room);
  }
  return room;
}

function getRoomMessages(roomId: string): ChatMessageRecord[] {
  let list = roomChatHistory.get(roomId);
  if (!list) {
    list = [];
    roomChatHistory.set(roomId, list);
  }
  return list;
}

function getRoomGroups(roomId: string): Map<string, ChatGroupRecord> {
  let groups = roomChatGroups.get(roomId);
  if (!groups) {
    groups = new Map();
    roomChatGroups.set(roomId, groups);
  }
  return groups;
}

function broadcastToRoom(roomId: string, payload: Record<string, unknown>, excludePeerId?: string): void {
  const room = rooms.get(roomId);
  if (!room) return;
  for (const peer of room.values()) {
    if (peer.id !== excludePeerId) {
      sendJson(peer.ws, payload);
    }
  }
}

function removePeer(ws: WebSocket): void {
  const peer = peersBySocket.get(ws);
  if (!peer) return;
  peersBySocket.delete(ws);

  const room = rooms.get(peer.roomId);
  if (room) {
    room.delete(peer.id);
    for (const other of room.values()) {
      other.connectedPeerIds.delete(peer.id);
    }
    broadcastToRoom(peer.roomId, {
      type: 'peer:left',
      peerId: peer.id,
    });
    const expMap = roomExpSessions.get(peer.roomId);
    if (expMap) {
      for (const [code, session] of expMap.entries()) {
        const idx = session.participants.findIndex((p) => p.id === peer.id);
        if (idx === -1) continue;
        if (session.module === 'pulse') {
          // Pulse Wall only displays currently connected phones as active screens
          session.participants.splice(idx, 1);
        } else {
          session.participants[idx] = {
            ...session.participants[idx],
            connected: false,
            lastSeenAt: Date.now(),
          };
        }
        if (session.hostId === peer.id) {
          const nextHost = session.participants.find((p) => p.connected);
          if (nextHost) session.hostId = nextHost.id;
        }
        session.version += 1;
        session.updatedAt = Date.now();
        session.updatedBy = peer.id;
        session.updatedByName = peer.name;
        if (session.participants.filter((p) => p.connected).length === 0 && session.module === 'pulse') {
          expMap.delete(code);
        } else {
          broadcastToRoom(peer.roomId, {
            type: 'exp:room:state',
            session: {...session, serverTs: Date.now()},
          });
        }
      }
    }
    if (room.size === 0) {
      rooms.delete(peer.roomId);
    }
  }
}

function checkRateLimit(peer: PeerRecord): boolean {
  const now = Date.now();
  peer.rateTimestamps = peer.rateTimestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (peer.rateTimestamps.length >= RATE_LIMIT_MAX_EVENTS) {
    return false;
  }
  peer.rateTimestamps.push(now);
  return true;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  const standardJsonParser = express.json({limit: '32kb'});
  app.use((req, res, next) => {
    if (req.path === '/api/nova/vision') {
      next();
      return;
    }
    standardJsonParser(req, res, next);
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'netbank-signaling',
      rooms: rooms.size,
      activePeers: peersBySocket.size,
    });
  });

  app.get('/api/network-info', (_req, res) => {
    res.json({
      lanAddresses: getLanAddresses(),
      port: PORT,
      rooms: rooms.size,
      activePeers: peersBySocket.size,
    });
  });

  const novaSimpleCache = new Map<string, {reply: string; ts: number}>();
  const NOVA_CACHE_TTL_MS = 15 * 60 * 1000;
  const NOVA_SYSTEM_PROMPT =
    'You are NOVA, the confident, warm, intelligent personal AI assistant inside OBSIDIAN X by ANSH APPS. Give clear, short, direct answers in English or Hindi (match the user language). Do not repeat greetings or claim you executed device actions you did not perform.';

  function cacheNovaReply(key: string, reply: string): void {
    if (novaSimpleCache.size > 120) {
      const oldest = novaSimpleCache.keys().next().value;
      if (oldest) novaSimpleCache.delete(oldest);
    }
    novaSimpleCache.set(key, {reply, ts: Date.now()});
  }

  function isSimpleQuestion(prompt: string): boolean {
    return prompt.length <= 160 && !/\b(compare|architect|essay|analyze|write\s+a\s+full|step[\s-]*by[\s-]*step|debug\s+this)\b/i.test(prompt);
  }

  function buildNovaInput(
    prompt: string,
    body: Record<string, unknown> | undefined,
    simple: boolean,
  ): {input: string; hasPersonalOrHistory: boolean; systemExtra: string} {
    const rawHistory = Array.isArray(body?.history) ? body.history : [];
    const safeHistory = rawHistory
      .slice(-8)
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const rec = item as {role?: unknown; text?: unknown};
        const role = rec.role === 'user' ? 'User' : rec.role === 'assistant' || rec.role === 'nova' ? 'NOVA' : null;
        const text = sanitizeText(typeof rec.text === 'string' ? rec.text : '', 500, '');
        if (!role || !text) return null;
        return `${role}: ${text}`;
      })
      .filter((line): line is string => Boolean(line));

    const prof = (body?.userProfile && typeof body.userProfile === 'object'
      ? body.userProfile
      : {}) as {displayName?: unknown; username?: unknown; netbankId?: unknown; preferredLang?: unknown};
    const profileLines: string[] = [];
    const displayName = sanitizeText(typeof prof.displayName === 'string' ? prof.displayName : '', 80, '');
    const username = sanitizeText(typeof prof.username === 'string' ? prof.username : '', 40, '');
    const netbankId = sanitizeText(typeof prof.netbankId === 'string' ? prof.netbankId : '', 40, '');
    if (displayName) profileLines.push(`Name: ${displayName}`);
    if (username) profileLines.push(`Username: ${username}`);
    if (netbankId) profileLines.push(`NetBank ID: ${netbankId}`);

    const context = sanitizeText(
      typeof body?.contextSummary === 'string'
        ? body.contextSummary
        : typeof body?.context === 'string'
          ? body.context
          : '',
      400,
      '',
    );

    const hasPersonalOrHistory = safeHistory.length > 0 || profileLines.length > 0;
    const parts: string[] = [];
    if (profileLines.length > 0) {
      parts.push(`Authenticated user profile (non-secret):\n${profileLines.join(' | ')}`);
    }
    if (!simple && context) {
      parts.push(`App state: ${context}`);
    }
    if (safeHistory.length > 0) {
      parts.push(`Recent conversation:\n${safeHistory.join('\n')}`);
    }
    parts.push(`User: ${prompt}`);

    const langHint = body?.lang === 'hi' ? 'Respond in natural Hindi (Devanagari or Hinglish).' : '';
    return {
      input: parts.length > 1 ? parts.join('\n\n') : prompt,
      hasPersonalOrHistory,
      systemExtra: langHint,
    };
  }

  app.post('/api/nova/stream', async (req, res) => {
    if (!novaAi) {
      res.status(503).json({
        ok: false,
        error: 'Online AI provider is not configured on this server. NOVA remains available in Offline Mode.',
      });
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    const prompt = sanitizeText(typeof body?.prompt === 'string' ? body.prompt : '', 1200, '');
    if (!prompt) {
      res.status(400).json({ok: false, error: 'Prompt is required.'});
      return;
    }

    const simple = isSimpleQuestion(prompt);
    const {input: fullInput, hasPersonalOrHistory, systemExtra} = buildNovaInput(prompt, body, simple);
    const cacheable = simple && !hasPersonalOrHistory;
    const cacheKey = `${body?.lang === 'hi' ? 'hi' : 'en'}:${prompt.toLowerCase()}`;
    if (cacheable) {
      const hit = novaSimpleCache.get(cacheKey);
      if (hit && Date.now() - hit.ts < NOVA_CACHE_TTL_MS) {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.write(`data: ${JSON.stringify({delta: hit.reply, cached: true})}\n\n`);
        res.write(`data: ${JSON.stringify({done: true, cached: true})}\n\n`);
        res.end();
        return;
      }
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    let fullText = '';
    const abort = new AbortController();
    const timeoutId = setTimeout(() => abort.abort(), 14000);
    req.on('close', () => abort.abort());

    try {
      const stream = await novaAi.interactions.create({
        model: 'gemini-helium',
        input: fullInput,
        system_instruction: systemExtra ? `${NOVA_SYSTEM_PROMPT} ${systemExtra}` : NOVA_SYSTEM_PROMPT,
        generation_config: {thinking_level: simple ? 'minimal' : 'low'},
        stream: true,
        store: false,
      });

      for await (const event of stream) {
        if (abort.signal.aborted) break;
        if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          fullText += event.delta.text;
          res.write(`data: ${JSON.stringify({delta: event.delta.text})}\n\n`);
        }
      }
      if (cacheable && fullText.trim()) {
        cacheNovaReply(cacheKey, fullText.trim());
      }
      res.write(`data: ${JSON.stringify({done: true})}\n\n`);
      res.end();
    } catch (err) {
      const message = abort.signal.aborted
        ? 'Request timed out — please retry or use Offline Mode.'
        : err instanceof Error
          ? err.message
          : 'Unable to reach AI provider.';
      res.write(`data: ${JSON.stringify({error: message})}\n\n`);
      res.end();
    } finally {
      clearTimeout(timeoutId);
    }
  });

  app.post('/api/nova/chat', async (req, res) => {
    if (!novaAi) {
      res.status(503).json({
        ok: false,
        error: 'Online AI provider is not configured on this server. NOVA remains available in Offline Mode.',
      });
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    const prompt = sanitizeText(typeof body?.prompt === 'string' ? body.prompt : '', 1200, '');
    if (!prompt) {
      res.status(400).json({ok: false, error: 'Prompt is required.'});
      return;
    }
    const simple = isSimpleQuestion(prompt);
    const {input: fullInput, hasPersonalOrHistory, systemExtra} = buildNovaInput(prompt, body, simple);
    const cacheable = simple && !hasPersonalOrHistory;
    const cacheKey = `${body?.lang === 'hi' ? 'hi' : 'en'}:${prompt.toLowerCase()}`;
    if (cacheable) {
      const hit = novaSimpleCache.get(cacheKey);
      if (hit && Date.now() - hit.ts < NOVA_CACHE_TTL_MS) {
        res.json({ok: true, reply: hit.reply, text: hit.reply, model: 'gemini-helium', cached: true});
        return;
      }
    }
    try {
      const interaction = await novaAi.interactions.create({
        model: 'gemini-helium',
        input: fullInput,
        system_instruction: systemExtra ? `${NOVA_SYSTEM_PROMPT} ${systemExtra}` : NOVA_SYSTEM_PROMPT,
        generation_config: {thinking_level: simple ? 'minimal' : 'low'},
        store: false,
      });
      const reply = interaction.output_text || 'I processed your request, but no response text was returned.';
      if (cacheable && reply.trim()) cacheNovaReply(cacheKey, reply.trim());
      res.json({ok: true, reply, text: reply, model: 'gemini-helium'});
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach AI provider.';
      res.status(502).json({ok: false, error: message});
    }
  });

  app.post('/api/nova/vision', express.json({limit: '8mb'}), async (req, res) => {
    if (!novaAi) {
      res.status(503).json({
        ok: false,
        code: 'API_NOT_CONFIGURED',
        error: 'Invalid API configuration. Vision service is not configured on this server.',
      });
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({
        ok: false,
        code: 'INVALID_REQUEST',
        error: 'Image upload failed. Invalid request payload.',
      });
      return;
    }
    const rawMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedMimes.includes(rawMime)) {
      res.status(400).json({
        ok: false,
        code: 'UNSUPPORTED_FORMAT',
        error: 'Image format is not supported. Please use JPEG, PNG, or WebP.',
      });
      return;
    }
    const rawInputBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const rawBase64 = rawInputBase64.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '').trim();
    if (!rawBase64 || !/^[A-Za-z0-9+/=\s]+$/.test(rawBase64)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_IMAGE',
        error: 'Image upload failed. Image data could not be read.',
      });
      return;
    }
    if (rawBase64.length > 7_000_000) {
      res.status(413).json({
        ok: false,
        code: 'IMAGE_TOO_LARGE',
        error: 'Image upload failed. Please choose an image smaller than 5 MB.',
      });
      return;
    }
    const question = sanitizeText(
      typeof body.question === 'string' ? body.question : 'Identify and clearly explain what is shown in this image.',
      600,
      'Identify and clearly explain what is shown in this image.',
    );
    const langHint = body.lang === 'hi' ? 'Respond in clear Hindi (Devanagari or Hinglish).' : '';
    const systemInstruction = `You are NOVA VISION inside OBSIDIAN X by ANSH APPS. Analyze the provided image carefully and accurately. Read visible text verbatim when asked, explain diagrams step-by-step, identify objects honestly (state uncertainty when blurry or ambiguous), and never fabricate unreadable details. ${langHint}`.trim();

    let timeoutHandle: NodeJS.Timeout | undefined;
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(() => {
          reject(new Error('NOVA_VISION_TIMEOUT'));
        }, 45000);
      });
      const callPromise = novaAi.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: [
          {
            type: 'image',
            mime_type: rawMime,
            data: rawBase64.replace(/\s+/g, ''),
          },
          {
            type: 'text',
            text: question,
          },
        ],
        system_instruction: systemInstruction,
        generation_config: {thinking_level: 'minimal'},
        store: false,
      });
      const interaction = await Promise.race([callPromise, timeoutPromise]);
      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({
          ok: false,
          code: 'EMPTY_RESPONSE',
          error: 'Vision service returned an empty analysis. Please retry with a clearer photo.',
        });
        return;
      }
      res.json({
        ok: true,
        answer: reply,
        model: 'gemini-3.5-flash-lite',
        analyzedAt: Date.now(),
      });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      console.error('[NOVA VISION API ERROR]', rawMsg);
      if (rawMsg === 'NOVA_VISION_TIMEOUT') {
        res.status(504).json({
          ok: false,
          code: 'TIMEOUT',
          error: 'Request timed out. Please retry.',
        });
      } else if (/API_KEY_INVALID|PERMISSION_DENIED|401|403|unauthorized|invalid api key/i.test(rawMsg)) {
        res.status(503).json({
          ok: false,
          code: 'INVALID_CREDENTIALS',
          error: 'Invalid API configuration.',
        });
      } else if (/RESOURCE_EXHAUSTED|429|rate limit|quota/i.test(rawMsg)) {
        res.status(429).json({
          ok: false,
          code: 'RATE_LIMITED',
          error: 'Vision service rate limit reached. Please retry shortly.',
        });
      } else if (/NOT_FOUND|404|not support.*image|multimodal/i.test(rawMsg)) {
        res.status(502).json({
          ok: false,
          code: 'MODEL_UNSUPPORTED',
          error: 'The selected model does not support image analysis.',
        });
      } else {
        res.status(502).json({
          ok: false,
          code: 'PROVIDER_UNAVAILABLE',
          error: 'Vision service is currently unavailable.',
        });
      }
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_WS_PAYLOAD_BYTES,
  });

  server.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (url.pathname === '/ws') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws: WebSocket) => {
    let alive = true;
    ws.on('pong', () => {
      alive = true;
    });

    const heartbeat = setInterval(() => {
      if (!alive) {
        ws.terminate();
        return;
      }
      alive = false;
      ws.ping();
    }, 25000);

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        const text = typeof rawData === 'string' ? rawData : rawData.toString('utf8');
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object') return;
        msg = parsed as Record<string, unknown>;
      } catch {
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';

      if (type === 'ping') {
        sendJson(ws, {type: 'pong', ts: Date.now()});
        return;
      }

      if (type === 'peer:join') {
        removePeer(ws);
        const roomId = sanitizeRoomId(msg.roomId);
        const room = getRoom(roomId);
        if (room.size >= MAX_PEERS_PER_ROOM) {
          sendJson(ws, {type: 'error', message: 'Room is currently at maximum peer capacity.'});
          return;
        }

        const requestedId = sanitizeText(msg.peerId, 48, '');
        const id =
          requestedId && /^[a-zA-Z0-9_-]{8,48}$/.test(requestedId) && !room.has(requestedId)
            ? requestedId
            : `nb-${crypto.randomBytes(6).toString('hex')}`;

        const peer: PeerRecord = {
          id,
          name: sanitizeText(msg.name, 40, 'Android Device'),
          deviceType: sanitizeDeviceType(msg.deviceType),
          roomId,
          publicKeyJwk: sanitizePublicKey(msg.publicKeyJwk),
          joinedAt: Date.now(),
          connectedPeerIds: new Set(),
          ws,
          rateTimestamps: [],
        };

        room.set(peer.id, peer);
        peersBySocket.set(ws, peer);

        const existingPeers = Array.from(room.values())
          .filter((p) => p.id !== peer.id)
          .map(toPublicPeer);

        const roomMessages = getRoomMessages(roomId).filter(
          (m) => m.channelType !== 'direct' || m.senderId === peer.id || m.targetPeerId === peer.id,
        );
        const roomGroups = Array.from(getRoomGroups(roomId).values());

        sendJson(ws, {
          type: 'peer:self',
          self: toPublicPeer(peer),
          peers: existingPeers,
          lanAddresses: getLanAddresses(),
          chatGroups: roomGroups,
          chatMessages: roomMessages,
          whiteboard: getRoomList(roomWhiteboard, roomId),
          hubPosts: getRoomList(roomHubPosts, roomId),
          partyScores: Array.from(getRoomMap(roomPartyScores, roomId).values()),
          watchState: roomWatchState.get(roomId) || null,
          exchangeListings: getRoomList(roomExchangeListings, roomId),
          studioPolls: getRoomList(roomStudioPolls, roomId),
          studioNotes: getRoomList(roomStudioNotes, roomId),
          studioTasks: getRoomList(roomStudioTasks, roomId),
          arcadeState: roomArcadeState.get(roomId) || null,
        });

        broadcastToRoom(
          roomId,
          {
            type: 'peer:joined',
            peer: toPublicPeer(peer),
          },
          peer.id,
        );
        return;
      }

      const sender = peersBySocket.get(ws);
      if (!sender) return;
      if (!checkRateLimit(sender)) {
        sendJson(ws, {type: 'error', message: 'Too many signaling messages. Please slow down.'});
        return;
      }

      const room = rooms.get(sender.roomId);
      if (!room) return;

      if (type === 'peer:update') {
        if (msg.name !== undefined) {
          sender.name = sanitizeText(msg.name, 40, sender.name);
        }
        if (msg.deviceType !== undefined) {
          sender.deviceType = sanitizeDeviceType(msg.deviceType);
        }
        if (msg.publicKeyJwk !== undefined) {
          sender.publicKeyJwk = sanitizePublicKey(msg.publicKeyJwk);
        }
        broadcastToRoom(
          sender.roomId,
          {
            type: 'peer:updated',
            peer: toPublicPeer(sender),
          },
          sender.id,
        );
        return;
      }

      if (type === 'peer:refresh') {
        const peers = Array.from(room.values())
          .filter((p) => p.id !== sender.id)
          .map(toPublicPeer);
        sendJson(ws, {
          type: 'peer:list',
          peers,
        });
        return;
      }

      if (type === 'chat:group:create') {
        const groups = getRoomGroups(sender.roomId);
        if (groups.size >= MAX_GROUPS_PER_ROOM) {
          sendJson(ws, {type: 'error', message: 'Maximum group count reached for this room.'});
          return;
        }
        const rawId = sanitizeText(msg.id, 64, '');
        const groupId = rawId && /^[a-zA-Z0-9_-]{4,64}$/.test(rawId)
          ? rawId
          : `grp-${crypto.randomBytes(5).toString('hex')}`;
        if (groups.has(groupId)) {
          sendJson(ws, {type: 'chat:group:created', group: groups.get(groupId)});
          return;
        }
        const name = sanitizeText(msg.name, 40, 'Group Chat');
        const rawMembers = Array.isArray(msg.memberIds) ? msg.memberIds : [];
        const memberIds = Array.from(
          new Set(
            rawMembers
              .filter((m): m is string => typeof m === 'string' && m.length > 0 && m.length <= 48)
              .slice(0, 64),
          ),
        );
        const group: ChatGroupRecord = {
          id: groupId,
          name,
          roomId: sender.roomId,
          createdById: sender.id,
          createdByName: sender.name,
          memberIds,
          createdAt: Date.now(),
        };
        groups.set(group.id, group);
        broadcastToRoom(sender.roomId, {type: 'chat:group:created', group});
        return;
      }

      if (type === 'chat:send') {
        const text = sanitizeText(msg.text, 1000, '');
        if (!text) return;

        const rawId = sanitizeText(msg.id, 64, '');
        const msgId = rawId && /^[a-zA-Z0-9_-]{4,64}$/.test(rawId)
          ? rawId
          : `msg-${crypto.randomBytes(6).toString('hex')}`;

        const history = getRoomMessages(sender.roomId);
        const existing = history.find((m) => m.id === msgId);
        if (existing) {
          sendJson(ws, {type: 'chat:ack', id: msgId, transport: 'mesh'});
          return;
        }

        const channelType: ChatMessageRecord['channelType'] =
          msg.channelType === 'direct'
            ? 'direct'
            : msg.channelType === 'emergency'
              ? 'emergency'
              : 'group';
        const priority: ChatMessageRecord['priority'] =
          msg.priority === 'emergency' || channelType === 'emergency' ? 'emergency' : 'normal';
        const channelId = sanitizeText(msg.channelId, 80, channelType === 'emergency' ? 'emergency' : 'general');
        const targetPeerId =
          channelType === 'direct' && typeof msg.targetPeerId === 'string'
            ? sanitizeText(msg.targetPeerId, 48, '')
            : undefined;
        const coords = sanitizeCoords(msg.coords);
        const rawAudio = typeof msg.audioDataUrl === 'string' && msg.audioDataUrl.startsWith('data:audio/') && msg.audioDataUrl.length < 180_000
          ? msg.audioDataUrl
          : undefined;

        const record: ChatMessageRecord = {
          id: msgId,
          channelId,
          channelType,
          targetPeerId,
          senderId: sender.id,
          senderName: sender.name,
          text,
          priority,
          transport: 'mesh',
          coords,
          createdAt: Date.now(),
          reactions: {},
          audioDataUrl: rawAudio,
        };

        history.push(record);
        if (history.length > MAX_CHAT_HISTORY_PER_ROOM) {
          history.splice(0, history.length - MAX_CHAT_HISTORY_PER_ROOM);
        }

        sendJson(ws, {type: 'chat:ack', id: msgId, transport: 'mesh'});

        if (channelType === 'direct' && targetPeerId) {
          const recipient = room.get(targetPeerId);
          if (recipient) {
            sendJson(recipient.ws, {type: 'chat:message', message: record});
          }
          sendJson(ws, {type: 'chat:message', message: record});
        } else {
          broadcastToRoom(sender.roomId, {type: 'chat:message', message: record});
        }
        return;
      }

      if (type === 'chat:react') {
        const messageId = sanitizeText(msg.messageId, 64, '');
        const emoji = sanitizeText(msg.emoji, 8, '');
        if (!messageId || !emoji) return;
        const history = getRoomMessages(sender.roomId);
        const found = history.find((m) => m.id === messageId);
        if (found) {
          found.reactions = found.reactions || {};
          const list = new Set(found.reactions[emoji] || []);
          if (list.has(sender.id)) list.delete(sender.id);
          else list.add(sender.id);
          found.reactions[emoji] = Array.from(list);
          broadcastToRoom(sender.roomId, {
            type: 'chat:reaction',
            messageId,
            reactions: found.reactions,
          });
        }
        return;
      }

      if (type === 'chat:delete') {
        const messageId = sanitizeText(msg.messageId, 64, '');
        if (!messageId) return;
        const history = getRoomMessages(sender.roomId);
        const idx = history.findIndex((m) => m.id === messageId && m.senderId === sender.id);
        if (idx !== -1) {
          history.splice(idx, 1);
          broadcastToRoom(sender.roomId, {type: 'chat:deleted', messageId});
        }
        return;
      }

      if (type === 'whiteboard:action') {
        const action = msg.action as Record<string, unknown> | undefined;
        if (!action || typeof action.id !== 'string') return;
        const list = getRoomList(roomWhiteboard, sender.roomId);
        if (list.some((a) => a.id === action.id)) return;
        const points = Array.isArray(action.points)
          ? action.points.slice(0, 500).map((p) => ({
              x: Number((p as Record<string, unknown>).x) || 0,
              y: Number((p as Record<string, unknown>).y) || 0,
            }))
          : [];
        const record: GenericRoomRecord = {
          id: sanitizeText(action.id, 64, `wb-${Date.now()}`),
          tool: sanitizeText(action.tool, 12, 'pen'),
          color: sanitizeText(action.color, 20, '#38bdf8'),
          size: Math.min(32, Math.max(1, Number(action.size) || 3)),
          points,
          text: typeof action.text === 'string' ? sanitizeText(action.text, 120, '') : undefined,
          authorId: sender.id,
          authorName: sender.name,
          createdAt: Date.now(),
        };
        list.push(record);
        if (list.length > MAX_WHITEBOARD_ACTIONS) {
          list.splice(0, list.length - MAX_WHITEBOARD_ACTIONS);
        }
        broadcastToRoom(sender.roomId, {type: 'whiteboard:action', action: record}, sender.id);
        return;
      }

      if (type === 'whiteboard:clear') {
        roomWhiteboard.set(sender.roomId, []);
        broadcastToRoom(sender.roomId, {type: 'whiteboard:clear'});
        return;
      }

      if (type === 'whiteboard:undo') {
        const actionId = sanitizeText(msg.actionId, 64, '');
        if (!actionId) return;
        const list = getRoomList(roomWhiteboard, sender.roomId);
        const idx = list.findIndex((a) => a.id === actionId);
        if (idx !== -1) {
          list.splice(idx, 1);
          broadcastToRoom(sender.roomId, {type: 'whiteboard:undo', actionId});
        }
        return;
      }

      if (type === 'party:score') {
        const game = msg.game === 'word' || msg.game === 'number' ? msg.game : 'quiz';
        const score = Math.max(0, Math.min(99999, Math.round(Number(msg.score) || 0)));
        const scores = getRoomMap(roomPartyScores, sender.roomId);
        const entry: GenericRoomRecord = {
          id: `${sender.id}:${game}`,
          peerId: sender.id,
          peerName: sender.name,
          score,
          game,
          updatedAt: Date.now(),
        };
        scores.set(entry.id, entry);
        broadcastToRoom(sender.roomId, {type: 'party:score', entry});
        return;
      }

      if (type === 'watch:sync') {
        const state = {
          sessionId: sanitizeText(msg.sessionId, 64, 'default'),
          hostName: sender.name,
          fileName: sanitizeText(msg.fileName, 120, 'Shared video'),
          playing: msg.playing === true,
          currentTime: Math.max(0, Number(msg.currentTime) || 0),
          updatedAt: Date.now(),
        };
        roomWatchState.set(sender.roomId, state);
        broadcastToRoom(sender.roomId, {type: 'watch:sync', state}, sender.id);
        return;
      }

      if (type === 'hub:post') {
        const title = sanitizeText(msg.title, 80, '');
        const body = sanitizeText(msg.body, 800, '');
        if (!title && !body) return;
        const category =
          msg.category === 'group' ||
          msg.category === 'memory' ||
          msg.category === 'classroom' ||
          msg.category === 'event'
            ? msg.category
            : 'broadcast';
        const list = getRoomList(roomHubPosts, sender.roomId);
        const id = sanitizeText(msg.id, 64, `hub-${crypto.randomBytes(5).toString('hex')}`);
        if (list.some((p) => p.id === id)) return;
        const post: GenericRoomRecord = {
          id,
          category,
          title: title || 'Announcement',
          body,
          authorId: sender.id,
          authorName: sender.name,
          authorRole: msg.authorRole === 'admin' ? 'admin' : 'member',
          tag: typeof msg.tag === 'string' ? sanitizeText(msg.tag, 24, '') : undefined,
          attachmentName:
            typeof msg.attachmentName === 'string' ? sanitizeText(msg.attachmentName, 80, '') : undefined,
          createdAt: Date.now(),
        };
        list.unshift(post);
        if (list.length > MAX_HUB_POSTS) {
          list.splice(MAX_HUB_POSTS);
        }
        broadcastToRoom(sender.roomId, {type: 'hub:post', post});
        return;
      }

      if (type === 'hub:delete') {
        const postId = sanitizeText(msg.postId, 64, '');
        if (!postId) return;
        const list = getRoomList(roomHubPosts, sender.roomId);
        const idx = list.findIndex((p) => p.id === postId && p.authorId === sender.id);
        if (idx !== -1) {
          list.splice(idx, 1);
          broadcastToRoom(sender.roomId, {type: 'hub:deleted', postId});
        }
        return;
      }

      if (type === 'relay:invite') {
        const relayPeerId = typeof msg.relayPeerId === 'string' ? msg.relayPeerId : '';
        const relayPeer = room.get(relayPeerId);
        if (!relayPeer) return;
        sendJson(relayPeer.ws, {
          type: 'relay:invite',
          request: {
            id: sanitizeText(msg.id, 64, `rly-${crypto.randomBytes(5).toString('hex')}`),
            fromPeerId: sender.id,
            fromPeerName: sender.name,
            relayPeerId: relayPeer.id,
            relayPeerName: relayPeer.name,
            toPeerId: sanitizeText(msg.toPeerId, 48, ''),
            toPeerName: sanitizeText(msg.toPeerName, 40, 'Destination Device'),
            fileName: sanitizeText(msg.fileName, 120, 'relay_file'),
            fileSize: Math.max(0, Number(msg.fileSize) || 0),
            sha256: sanitizeText(msg.sha256, 80, ''),
            status: 'pending',
            createdAt: Date.now(),
          },
        });
        return;
      }

      if (type === 'relay:respond') {
        const fromPeerId = typeof msg.fromPeerId === 'string' ? msg.fromPeerId : '';
        const fromPeer = room.get(fromPeerId);
        if (!fromPeer) return;
        sendJson(fromPeer.ws, {
          type: 'relay:update',
          id: sanitizeText(msg.id, 64, ''),
          status: msg.accepted === true ? 'accepted' : 'declined',
          relayPeerName: sender.name,
        });
        return;
      }

      // --- NETBANK 4.0: Smart File Request ---
      if (type === 'file:request') {
        const toPeerId = typeof msg.toPeerId === 'string' ? msg.toPeerId : '';
        const toPeer = room.get(toPeerId);
        if (!toPeer) return;
        const req = {
          id: sanitizeText(msg.id, 64, `frq-${crypto.randomBytes(5).toString('hex')}`),
          fromPeerId: sender.id,
          fromPeerName: sender.name,
          toPeerId: toPeer.id,
          toPeerName: toPeer.name,
          description: sanitizeText(msg.description, 200, 'Requested file'),
          formatHint: typeof msg.formatHint === 'string' ? sanitizeText(msg.formatHint, 24, '') : undefined,
          status: 'pending',
          expiresAt: Date.now() + 15 * 60 * 1000,
          createdAt: Date.now(),
        };
        sendJson(toPeer.ws, {type: 'file:request', request: req});
        return;
      }

      if (type === 'file:request:respond') {
        const fromPeerId = typeof msg.fromPeerId === 'string' ? msg.fromPeerId : '';
        const fromPeer = room.get(fromPeerId);
        if (!fromPeer) return;
        sendJson(fromPeer.ws, {
          type: 'file:request:update',
          id: sanitizeText(msg.id, 64, ''),
          status: msg.approved === true ? 'approved' : 'declined',
          peerName: sender.name,
        });
        return;
      }

      // --- NETBANK 4.0: Nearby File Exchange ---
      if (type === 'exchange:post') {
        const list = getRoomList(roomExchangeListings, sender.roomId);
        const item: GenericRoomRecord = {
          id: sanitizeText(msg.id, 64, `exc-${crypto.randomBytes(5).toString('hex')}`),
          fileName: sanitizeText(msg.fileName, 120, 'shared_item'),
          fileSize: Math.max(0, Number(msg.fileSize) || 0),
          mimeType: sanitizeText(msg.mimeType, 80, 'application/octet-stream'),
          ownerId: sender.id,
          ownerName: sender.name,
          note: typeof msg.note === 'string' ? sanitizeText(msg.note, 180, '') : undefined,
          expiresAt: Date.now() + Math.min(48, Math.max(1, Number(msg.hours) || 6)) * 3600_000,
          allowDownload: msg.allowDownload !== false,
          createdAt: Date.now(),
        };
        list.unshift(item);
        if (list.length > 60) list.splice(60);
        broadcastToRoom(sender.roomId, {type: 'exchange:post', item});
        return;
      }

      if (type === 'exchange:delete') {
        const itemId = sanitizeText(msg.itemId, 64, '');
        const list = getRoomList(roomExchangeListings, sender.roomId);
        const idx = list.findIndex((x) => x.id === itemId && x.ownerId === sender.id);
        if (idx !== -1) {
          list.splice(idx, 1);
          broadcastToRoom(sender.roomId, {type: 'exchange:deleted', itemId});
        }
        return;
      }

      // --- NETBANK 4.0: Voluntary Shared Clipboard ---
      if (type === 'clipboard:send') {
        const toPeerId = typeof msg.toPeerId === 'string' ? msg.toPeerId : '';
        const text = sanitizeText(msg.text, 1000, '');
        if (!text) return;
        const item = {
          id: sanitizeText(msg.id, 64, `clp-${crypto.randomBytes(5).toString('hex')}`),
          fromPeerId: sender.id,
          fromPeerName: sender.name,
          text,
          sensitive: msg.sensitive === true,
          status: 'pending',
          createdAt: Date.now(),
        };
        if (toPeerId && room.has(toPeerId)) {
          sendJson(room.get(toPeerId)!.ws, {type: 'clipboard:receive', item});
        } else {
          broadcastToRoom(sender.roomId, {type: 'clipboard:receive', item}, sender.id);
        }
        return;
      }

      // --- NETBANK 4.0: Permission-based Offline Contact Card ---
      if (type === 'contact:share') {
        const toPeerId = typeof msg.toPeerId === 'string' ? msg.toPeerId : '';
        const card = {
          id: sanitizeText(msg.id, 64, `cnt-${crypto.randomBytes(5).toString('hex')}`),
          netbankId: sanitizeText(msg.netbankId, 40, 'NB-LOCAL'),
          name: sanitizeText(msg.name, 50, sender.name),
          phone: typeof msg.phone === 'string' ? sanitizeText(msg.phone, 24, '') : undefined,
          email: typeof msg.email === 'string' ? sanitizeText(msg.email, 80, '') : undefined,
          receivedAt: Date.now(),
        };
        if (toPeerId && room.has(toPeerId)) {
          sendJson(room.get(toPeerId)!.ws, {type: 'contact:receive', card});
        } else {
          broadcastToRoom(sender.roomId, {type: 'contact:receive', card}, sender.id);
        }
        return;
      }

      // --- NETBANK 4.0: Walkie-Talkie Push-to-Talk Voice Packet ---
      if (type === 'ptt:voice') {
        const rawAudio =
          typeof msg.audioDataUrl === 'string' &&
          msg.audioDataUrl.startsWith('data:audio/') &&
          msg.audioDataUrl.length < 180_000
            ? msg.audioDataUrl
            : '';
        if (!rawAudio) return;
        const packet = {
          id: sanitizeText(msg.id, 64, `ptt-${crypto.randomBytes(5).toString('hex')}`),
          fromPeerId: sender.id,
          fromPeerName: sender.name,
          audioDataUrl: rawAudio,
          durationSec: Math.min(12, Math.max(0.5, Number(msg.durationSec) || 2)),
          createdAt: Date.now(),
        };
        broadcastToRoom(sender.roomId, {type: 'ptt:voice', packet}, sender.id);
        return;
      }

      // --- NETBANK 4.0: Studio Polls, Shared Notes & Task Board ---
      if (type === 'studio:poll:create') {
        const question = sanitizeText(msg.question, 160, '');
        const rawOpts = Array.isArray(msg.options) ? msg.options : [];
        if (!question || rawOpts.length < 2) return;
        const options = rawOpts.slice(0, 6).map((opt, idx) => ({
          id: `opt-${idx}`,
          text: sanitizeText(opt, 60, `Option ${idx + 1}`),
          votes: [] as string[],
        }));
        const poll: GenericRoomRecord = {
          id: sanitizeText(msg.id, 64, `poll-${crypto.randomBytes(5).toString('hex')}`),
          question,
          options,
          authorId: sender.id,
          authorName: sender.name,
          createdAt: Date.now(),
        };
        const list = getRoomList(roomStudioPolls, sender.roomId);
        list.unshift(poll);
        if (list.length > 30) list.splice(30);
        broadcastToRoom(sender.roomId, {type: 'studio:poll:upsert', poll});
        return;
      }

      if (type === 'studio:poll:vote') {
        const pollId = sanitizeText(msg.pollId, 64, '');
        const optionId = sanitizeText(msg.optionId, 24, '');
        const list = getRoomList(roomStudioPolls, sender.roomId);
        const poll = list.find((p) => p.id === pollId);
        if (!poll || !Array.isArray(poll.options)) return;
        poll.options = (poll.options as {id: string; text: string; votes: string[]}[]).map((o) => {
          const filtered = (o.votes || []).filter((uid) => uid !== sender.id);
          return o.id === optionId ? {...o, votes: [...filtered, sender.id]} : {...o, votes: filtered};
        });
        broadcastToRoom(sender.roomId, {type: 'studio:poll:upsert', poll});
        return;
      }

      if (type === 'studio:note:save') {
        const id = sanitizeText(msg.id, 64, `note-${crypto.randomBytes(5).toString('hex')}`);
        const note: GenericRoomRecord = {
          id,
          title: sanitizeText(msg.title, 80, 'Untitled note'),
          body: sanitizeText(msg.body, 2000, ''),
          authorId: sender.id,
          authorName: sender.name,
          updatedAt: Date.now(),
        };
        const list = getRoomList(roomStudioNotes, sender.roomId);
        const idx = list.findIndex((n) => n.id === id);
        if (idx !== -1) list[idx] = note;
        else {
          list.unshift(note);
          if (list.length > 40) list.splice(40);
        }
        broadcastToRoom(sender.roomId, {type: 'studio:note:upsert', note});
        return;
      }

      if (type === 'studio:task:upsert') {
        const id = sanitizeText(msg.id, 64, `tsk-${crypto.randomBytes(5).toString('hex')}`);
        const status = msg.status === 'doing' || msg.status === 'done' ? msg.status : 'todo';
        const task: GenericRoomRecord = {
          id,
          title: sanitizeText(msg.title, 100, 'Task item'),
          status,
          assignee: typeof msg.assignee === 'string' ? sanitizeText(msg.assignee, 40, '') : undefined,
          authorId: sender.id,
          authorName: sender.name,
          updatedAt: Date.now(),
        };
        const list = getRoomList(roomStudioTasks, sender.roomId);
        const idx = list.findIndex((t) => t.id === id);
        if (idx !== -1) list[idx] = task;
        else {
          list.unshift(task);
          if (list.length > 60) list.splice(60);
        }
        broadcastToRoom(sender.roomId, {type: 'studio:task:upsert', task});
        return;
      }

      if (type === 'studio:task:delete') {
        const taskId = sanitizeText(msg.taskId, 64, '');
        const list = getRoomList(roomStudioTasks, sender.roomId);
        const idx = list.findIndex((t) => t.id === taskId);
        if (idx !== -1) {
          list.splice(idx, 1);
          broadcastToRoom(sender.roomId, {type: 'studio:task:deleted', taskId});
        }
        return;
      }

      // --- NETBANK 4.0: Arcade Multiplayer Sync (Tic-Tac-Toe) ---
      if (type === 'arcade:move') {
        const rawBoard = Array.isArray(msg.board) ? msg.board.slice(0, 9) : [];
        if (rawBoard.length !== 9) return;
        const board = rawBoard.map((c) => (c === 'X' || c === 'O' ? c : ''));
        const turn = msg.turn === 'O' ? 'O' : 'X';
        const winner =
          msg.winner === 'X' || msg.winner === 'O' || msg.winner === 'draw' ? msg.winner : '';
        const state = {
          game: 'tictactoe',
          board,
          turn,
          winner,
          updatedBy: sender.name,
          updatedAt: Date.now(),
        };
        roomArcadeState.set(sender.roomId, state);
        broadcastToRoom(sender.roomId, {type: 'arcade:state', state});
        return;
      }

      if (type === 'arcade:reset') {
        const state = {
          game: 'tictactoe',
          board: ['', '', '', '', '', '', '', '', ''],
          turn: 'X',
          winner: '',
          updatedBy: sender.name,
          updatedAt: Date.now(),
        };
        roomArcadeState.set(sender.roomId, state);
        broadcastToRoom(sender.roomId, {type: 'arcade:state', state});
        return;
      }

      // --- NETBANK 4.0: Room Safety Alert / Report ---
      if (type === 'room:report') {
        broadcastToRoom(sender.roomId, {
          type: 'room:alert',
          message: `Safety report submitted by ${sender.name}: ${sanitizeText(msg.reason, 120, 'Inappropriate content')}`,
        });
        return;
      }

      // --- NETBANK X: Business Card Exchange (opt-in fields only) ---
      if (type === 'bcard:share') {
        const toPeerId = typeof msg.toPeerId === 'string' ? msg.toPeerId : '';
        const card = msg.card as Record<string, unknown> | undefined;
        if (!card || typeof card.fullName !== 'string') return;
        const safeCard = {
          id: sanitizeText(card.id, 64, `bc-${crypto.randomBytes(5).toString('hex')}`),
          netbankId: sanitizeText(card.netbankId, 32, 'NB-LOCAL'),
          fullName: sanitizeText(card.fullName, 80, sender.name),
          designation: typeof card.designation === 'string' ? sanitizeText(card.designation, 80, '') : '',
          company: typeof card.company === 'string' ? sanitizeText(card.company, 80, '') : '',
          skills: typeof card.skills === 'string' ? sanitizeText(card.skills, 240, '') : '',
          email: typeof card.email === 'string' ? sanitizeText(card.email, 160, '') : '',
          phone: typeof card.phone === 'string' ? sanitizeText(card.phone, 32, '') : '',
          portfolioUrl: typeof card.portfolioUrl === 'string' ? sanitizeText(card.portfolioUrl, 240, '') : '',
          linkedinUrl: typeof card.linkedinUrl === 'string' ? sanitizeText(card.linkedinUrl, 240, '') : '',
          template: sanitizeText(card.template, 20, 'obsidian'),
          accentColor: sanitizeText(card.accentColor, 16, '#FF304F'),
          receivedAt: Date.now(),
        };
        if (toPeerId && room.has(toPeerId)) {
          sendJson(room.get(toPeerId)!.ws, {type: 'bcard:receive', card: safeCard});
        } else {
          broadcastToRoom(sender.roomId, {type: 'bcard:receive', card: safeCard}, sender.id);
        }
        return;
      }

      // --- NETBANK X: NOVA Arcade Multiplayer Rooms & State Sync ---
      if (type === 'game:room:upsert') {
        const gameRoomId = sanitizeText(msg.gameRoomId, 32, '').toUpperCase();
        const gameId = sanitizeText(msg.gameId, 24, 'chess');
        if (!gameRoomId) return;
        let map = roomGameSessions.get(sender.roomId);
        if (!map) {
          map = new Map();
          roomGameSessions.set(sender.roomId, map);
        }
        const existingRoom = map.get(gameRoomId);
        const players = Array.isArray(existingRoom?.players)
          ? [...(existingRoom.players as {id: string; name: string; ready: boolean}[])]
          : [];
        if (!players.some((p) => p.id === sender.id)) {
          if (players.length < 2) {
            players.push({id: sender.id, name: sender.name, ready: Boolean(msg.ready)});
          }
        } else {
          const idx = players.findIndex((p) => p.id === sender.id);
          players[idx] = {id: sender.id, name: sender.name, ready: Boolean(msg.ready)};
        }
        const session = {
          gameRoomId,
          gameId,
          hostId: (existingRoom?.hostId as string) || sender.id,
          players,
          state: msg.state && typeof msg.state === 'object' ? msg.state : existingRoom?.state || {},
          updatedBy: sender.id,
          updatedByName: sender.name,
          updatedAt: Date.now(),
        };
        map.set(gameRoomId, session);
        broadcastToRoom(sender.roomId, {type: 'game:room:state', session});
        return;
      }

      if (type === 'game:room:action') {
        const gameRoomId = sanitizeText(msg.gameRoomId, 32, '').toUpperCase();
        const map = roomGameSessions.get(sender.roomId);
        if (!gameRoomId || !map) return;
        const session = map.get(gameRoomId);
        if (!session) return;
        const updated = {
          ...session,
          state: msg.state && typeof msg.state === 'object' ? msg.state : session.state,
          updatedBy: sender.id,
          updatedByName: sender.name,
          updatedAt: Date.now(),
        };
        map.set(gameRoomId, updated);
        broadcastToRoom(sender.roomId, {type: 'game:room:state', session: updated});
        return;
      }

      if (type === 'game:invite') {
        const toPeerId = typeof msg.toPeerId === 'string' ? msg.toPeerId : '';
        const targetPeer = room.get(toPeerId);
        if (!targetPeer) return;
        sendJson(targetPeer.ws, {
          type: 'game:invite',
          invite: {
            gameRoomId: sanitizeText(msg.gameRoomId, 32, '').toUpperCase(),
            gameId: sanitizeText(msg.gameId, 24, 'chess'),
            fromPeerId: sender.id,
            fromPeerName: sender.name,
            createdAt: Date.now(),
          },
        });
        return;
      }

      // --- OBSIDIAN EXPERIENCE HUB: Escape Room, Pulse Wall, Beat Lab, Focus Arena ---
      if (type === 'exp:time_sync') {
        sendJson(ws, {
          type: 'exp:time_sync',
          clientTs: Number(msg.clientTs) || Date.now(),
          serverTs: Date.now(),
        });
        return;
      }

      if (type === 'exp:room:join') {
        const mod = msg.module;
        if (mod !== 'escape' && mod !== 'pulse' && mod !== 'beat' && mod !== 'focus') return;
        const roomCode = sanitizeText(msg.roomCode, 24, '').toUpperCase().replace(/[^A-Z0-9-]/g, '');
        if (!roomCode) return;
        let map = roomExpSessions.get(sender.roomId);
        if (!map) {
          map = new Map();
          roomExpSessions.set(sender.roomId, map);
        }
        let session = map.get(roomCode);
        const now = Date.now();
        const requestedRole = sanitizeText(msg.role, 24, mod === 'beat' ? 'all' : 'member');
        if (!session) {
          session = {
            roomCode,
            module: mod,
            hostId: sender.id,
            participants: [
              {
                id: sender.id,
                name: sender.name,
                role: requestedRole,
                connected: true,
                joinedAt: now,
                lastSeenAt: now,
              },
            ],
            state: msg.state && typeof msg.state === 'object' ? (msg.state as Record<string, unknown>) : {},
            version: 1,
            updatedBy: sender.id,
            updatedByName: sender.name,
            updatedAt: now,
          };
          map.set(roomCode, session);
        } else if (session.module === mod) {
          const existingIdx = session.participants.findIndex((p) => p.id === sender.id);
          if (existingIdx !== -1) {
            session.participants[existingIdx] = {
              ...session.participants[existingIdx],
              name: sender.name,
              role: msg.role ? requestedRole : session.participants[existingIdx].role,
              connected: true,
              lastSeenAt: now,
            };
          } else {
            if (mod === 'escape' && session.participants.filter((p) => p.connected).length >= 4) {
              sendJson(ws, {type: 'error', message: `Escape Room ${roomCode} is full (max 4 players).`});
              return;
            }
            if (session.participants.length >= 24) {
              sendJson(ws, {type: 'error', message: `Session ${roomCode} has reached maximum capacity.`});
              return;
            }
            session.participants.push({
              id: sender.id,
              name: sender.name,
              role: requestedRole,
              connected: true,
              joinedAt: now,
              lastSeenAt: now,
            });
          }
          if (!session.participants.some((p) => p.id === session!.hostId && p.connected)) {
            session.hostId = sender.id;
          }
          session.version += 1;
          session.updatedBy = sender.id;
          session.updatedByName = sender.name;
          session.updatedAt = now;
        } else {
          sendJson(ws, {type: 'error', message: `Room code ${roomCode} is already used by another module.`});
          return;
        }
        broadcastToRoom(sender.roomId, {
          type: 'exp:room:state',
          session: {...session, serverTs: Date.now()},
        });
        return;
      }

      if (type === 'exp:room:leave') {
        const roomCode = sanitizeText(msg.roomCode, 24, '').toUpperCase().replace(/[^A-Z0-9-]/g, '');
        const map = roomExpSessions.get(sender.roomId);
        const session = map?.get(roomCode);
        if (!map || !session) return;
        session.participants = session.participants.filter((p) => p.id !== sender.id);
        if (session.participants.length === 0) {
          map.delete(roomCode);
          return;
        }
        if (session.hostId === sender.id) {
          const next = session.participants.find((p) => p.connected) || session.participants[0];
          if (next) session.hostId = next.id;
        }
        session.version += 1;
        session.updatedBy = sender.id;
        session.updatedByName = sender.name;
        session.updatedAt = Date.now();
        broadcastToRoom(sender.roomId, {
          type: 'exp:room:state',
          session: {...session, serverTs: Date.now()},
        });
        return;
      }

      if (type === 'exp:room:update') {
        const roomCode = sanitizeText(msg.roomCode, 24, '').toUpperCase().replace(/[^A-Z0-9-]/g, '');
        const map = roomExpSessions.get(sender.roomId);
        const session = map?.get(roomCode);
        if (!session) return;
        if (msg.role !== undefined) {
          const targetPeerId = typeof msg.targetPeerId === 'string' ? msg.targetPeerId : sender.id;
          const pIdx = session.participants.findIndex((p) => p.id === targetPeerId);
          if (pIdx !== -1) {
            session.participants[pIdx] = {
              ...session.participants[pIdx],
              role: sanitizeText(msg.role, 24, session.participants[pIdx].role),
              lastSeenAt: Date.now(),
            };
          }
        }
        if (msg.state && typeof msg.state === 'object') {
          const merge = msg.merge !== false;
          session.state = merge
            ? {...session.state, ...(msg.state as Record<string, unknown>)}
            : (msg.state as Record<string, unknown>);
        }
        session.version += 1;
        session.updatedBy = sender.id;
        session.updatedByName = sender.name;
        session.updatedAt = Date.now();
        broadcastToRoom(sender.roomId, {
          type: 'exp:room:state',
          session: {...session, serverTs: Date.now()},
        });
        return;
      }

      if (type === 'exp:room:action') {
        const roomCode = sanitizeText(msg.roomCode, 24, '').toUpperCase().replace(/[^A-Z0-9-]/g, '');
        const mod = msg.module;
        if (mod !== 'escape' && mod !== 'pulse' && mod !== 'beat' && mod !== 'focus') return;
        if (!roomCode) return;
        const packet = {
          roomCode,
          module: mod,
          actionType: sanitizeText(msg.actionType, 40, 'event'),
          payload: msg.payload && typeof msg.payload === 'object' ? (msg.payload as Record<string, unknown>) : {},
          fromPeerId: sender.id,
          fromPeerName: sender.name,
          serverTs: Date.now(),
        };
        broadcastToRoom(
          sender.roomId,
          {type: 'exp:room:action', action: packet},
          msg.includeSelf === true ? undefined : sender.id,
        );
        return;
      }

      if (type === 'exp:invite') {
        const toPeerId = typeof msg.toPeerId === 'string' ? msg.toPeerId : '';
        const mod = msg.module;
        if (mod !== 'escape' && mod !== 'pulse' && mod !== 'beat' && mod !== 'focus') return;
        const targetPeer = room.get(toPeerId);
        if (!targetPeer) return;
        sendJson(targetPeer.ws, {
          type: 'exp:invite',
          invite: {
            roomCode: sanitizeText(msg.roomCode, 24, '').toUpperCase().replace(/[^A-Z0-9-]/g, ''),
            module: mod,
            fromPeerId: sender.id,
            fromPeerName: sender.name,
            title: typeof msg.title === 'string' ? sanitizeText(msg.title, 60, '') : undefined,
            createdAt: Date.now(),
          },
        });
        return;
      }

      const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
      const target = room.get(targetId);
      if (!target || target.id === sender.id) return;

      if (type === 'connect:request') {
        sendJson(target.ws, {
          type: 'connect:request',
          fromPeer: toPublicPeer(sender),
          verificationCode: sanitizeText(msg.verificationCode, 12, ''),
          mode: msg.mode === 'group' ? 'group' : 'direct',
        });
        return;
      }

      if (type === 'connect:response') {
        const accepted = msg.accepted === true;
        if (accepted) {
          sender.connectedPeerIds.add(target.id);
          target.connectedPeerIds.add(sender.id);
          broadcastToRoom(sender.roomId, {
            type: 'peer:updated',
            peer: toPublicPeer(sender),
          });
          broadcastToRoom(sender.roomId, {
            type: 'peer:updated',
            peer: toPublicPeer(target),
          });
        }
        sendJson(target.ws, {
          type: 'connect:response',
          fromPeer: toPublicPeer(sender),
          accepted,
          verificationCode: sanitizeText(msg.verificationCode, 12, ''),
        });
        return;
      }

      if (type === 'connect:disconnect') {
        sender.connectedPeerIds.delete(target.id);
        target.connectedPeerIds.delete(sender.id);
        sendJson(target.ws, {
          type: 'connect:disconnect',
          fromId: sender.id,
        });
        broadcastToRoom(sender.roomId, {
          type: 'peer:updated',
          peer: toPublicPeer(sender),
        });
        broadcastToRoom(sender.roomId, {
          type: 'peer:updated',
          peer: toPublicPeer(target),
        });
        return;
      }

      if (type === 'rtc:signal') {
        sendJson(target.ws, {
          type: 'rtc:signal',
          fromId: sender.id,
          signal: msg.signal,
        });
        return;
      }
    });

    ws.on('close', () => {
      clearInterval(heartbeat);
      removePeer(ws);
    });

    ws.on('error', () => {
      clearInterval(heartbeat);
      removePeer(ws);
    });
  });

  // Guarantee all missing /api/* routes return JSON instead of SPA HTML
  app.all('/api/*', (req, res) => {
    res.status(404).json({
      ok: false,
      code: 'ROUTE_NOT_FOUND',
      error: `API endpoint not found: ${req.method} ${req.path}`,
    });
  });

  // Guarantee Express body-parser/runtime errors on /api/* return JSON, never HTML
  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!req.path.startsWith('/api/')) {
      next(err);
      return;
    }
    const e = err as {type?: string; status?: number; message?: string};
    console.error('[API ERROR]', req.method, req.path, e?.type || e?.message || err);
    if (e?.type === 'entity.too.large' || e?.status === 413) {
      res.status(413).json({
        ok: false,
        code: 'PAYLOAD_TOO_LARGE',
        error: 'Image upload failed. Please choose a smaller image.',
      });
      return;
    }
    if (e instanceof SyntaxError || e?.type === 'entity.parse.failed') {
      res.status(400).json({
        ok: false,
        code: 'MALFORMED_JSON',
        error: 'Image upload failed. Invalid JSON request.',
      });
      return;
    }
    res.status(500).json({
      ok: false,
      code: 'INTERNAL_ERROR',
      error: req.path.startsWith('/api/nova/vision')
        ? 'Vision service is currently unavailable.'
        : 'An unexpected server error occurred. Please try again.',
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patched = result.code.replace(
          /transport\.connect\(\s*createHMRHandler\(\s*handleMessage\s*\)\s*\)\s*;?/,
          'void 0;',
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`OBSIDIAN X server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start OBSIDIAN X server:', err);
  process.exit(1);
});
