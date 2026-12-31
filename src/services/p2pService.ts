import type {
  ArcadeMovePacket,
  ChatGeoPoint,
  ChatGroup,
  ChatMessage,
  ChatTransport,
  ConnectedPeerMeta,
  DataBankFileMeta,
  DeviceType,
  ExchangeListing,
  ExpInvitePacket,
  ExpModuleKind,
  ExpRoomActionPacket,
  ExpRoomSession,
  GameInvitePacket,
  GameRoomSession,
  HubPost,
  IncomingConnectionRequest,
  IncomingFileOffer,
  OfflineContactCard,
  PartyScoreEntry,
  PeerInfo,
  RelayRequest,
  SavedBusinessCardContact,
  SharedClipboardItem,
  SmartFileRequest,
  StudioNote,
  StudioPoll,
  StudioTask,
  TransferCheckpoint,
  TransferHistoryEntry,
  WalkieVoicePacket,
  WatchSyncState,
  WhiteboardAction,
} from '../types';
import {
  computeVerificationCode,
  generateEphemeralKeyPair,
  sha256FileHex,
  sha256Hex,
} from './cryptoService';
import {
  addHistoryEntry,
  assembleTransferChunks,
  clearTransferChunks,
  getReceivedChunkCount,
  saveEncryptedFile,
  saveTransferCheckpoint,
  saveTransferChunk,
} from './databankService';
import {captureVideoThumbnail, classifyMimeType, sanitizeFileName} from '../utils/format';

export const CHUNK_SIZE = 64 * 1024; // 64 KB SCTP-safe chunk size
const HEADER_ID_BYTES = 36; // UUID v4 ASCII length
const HEADER_BYTES = HEADER_ID_BYTES + 4; // 36 bytes UUID + 4 bytes uint32 chunkIndex
const MAX_BUFFERED_AMOUNT = 1024 * 1024; // 1 MB backpressure limit

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    {urls: 'stun:stun.l.google.com:19302'},
    {urls: 'stun:stun1.l.google.com:19302'},
    {urls: 'stun:stun2.l.google.com:19302'},
    {urls: 'stun:stun.cloudflare.com:3478'},
  ],
};

export interface P2PCallbacks {
  onSignalingState: (state: 'connecting' | 'online' | 'offline') => void;
  onSelfInfo: (self: PeerInfo, lanAddresses: string[]) => void;
  onPeersChanged: (peers: ConnectedPeerMeta[]) => void;
  onIncomingConnection: (req: IncomingConnectionRequest | null) => void;
  onIncomingFileOffer: (offer: IncomingFileOffer | null) => void;
  onTransferUpdate: (cp: TransferCheckpoint) => void;
  onHistoryAdded: (entry: TransferHistoryEntry) => void;
  onDataBankFileSaved: (file: DataBankFileMeta) => void;
  onChatSync?: (groups: ChatGroup[], messages: ChatMessage[]) => void;
  onChatMessage?: (message: ChatMessage) => void;
  onChatGroupCreated?: (group: ChatGroup) => void;
  onChatAck?: (messageId: string, transport: ChatTransport) => void;
  onChatReaction?: (messageId: string, reactions: Record<string, string[]>) => void;
  onChatDeleted?: (messageId: string) => void;
  onWhiteboardSync?: (actions: WhiteboardAction[]) => void;
  onWhiteboardAction?: (action: WhiteboardAction) => void;
  onWhiteboardClear?: () => void;
  onWhiteboardUndo?: (actionId: string) => void;
  onPartySync?: (scores: PartyScoreEntry[]) => void;
  onPartyScore?: (entry: PartyScoreEntry) => void;
  onWatchSync?: (state: WatchSyncState) => void;
  onHubSync?: (posts: HubPost[]) => void;
  onHubPost?: (post: HubPost) => void;
  onHubDeleted?: (postId: string) => void;
  onRelayInvite?: (req: RelayRequest) => void;
  onRelayUpdate?: (id: string, status: RelayRequest['status'], relayPeerName: string) => void;
  onExchangeSync?: (items: ExchangeListing[]) => void;
  onExchangePost?: (item: ExchangeListing) => void;
  onExchangeDeleted?: (itemId: string) => void;
  onFileRequest?: (req: SmartFileRequest) => void;
  onFileRequestUpdate?: (id: string, status: SmartFileRequest['status'], peerName: string) => void;
  onClipboardReceive?: (item: SharedClipboardItem) => void;
  onContactReceive?: (card: OfflineContactCard) => void;
  onWalkieVoice?: (packet: WalkieVoicePacket) => void;
  onStudioSync?: (data: {polls: StudioPoll[]; notes: StudioNote[]; tasks: StudioTask[]}) => void;
  onStudioPollUpsert?: (poll: StudioPoll) => void;
  onStudioNoteUpsert?: (note: StudioNote) => void;
  onStudioTaskUpsert?: (task: StudioTask) => void;
  onStudioTaskDeleted?: (taskId: string) => void;
  onArcadeState?: (state: ArcadeMovePacket) => void;
  onBusinessCardReceive?: (card: SavedBusinessCardContact) => void;
  onGameRoomState?: (session: GameRoomSession) => void;
  onGameInvite?: (invite: GameInvitePacket) => void;
  onExpRoomState?: (session: ExpRoomSession) => void;
  onExpRoomAction?: (action: ExpRoomActionPacket) => void;
  onExpInvite?: (invite: ExpInvitePacket) => void;
  onExpTimeSync?: (clientTs: number, serverTs: number) => void;
  onRoomAlert?: (message: string) => void;
  onError: (message: string) => void;
}

interface ActivePeerLink {
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  polite: boolean;
}

interface OutgoingContext {
  file: File;
  checkpoint: TransferCheckpoint;
  paused: boolean;
  cancelled: boolean;
  accepted: boolean;
  nextChunk: number;
  lastSpeedTs: number;
  lastSpeedBytes: number;
}

interface IncomingContext {
  offer: IncomingFileOffer;
  checkpoint: TransferCheckpoint;
  paused: boolean;
  cancelled: boolean;
  receivedCount: number;
  lastSpeedTs: number;
  lastSpeedBytes: number;
}

export class NetBankP2PEngine {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private keepaliveTimer: number | null = null;
  private reconnectAttempts = 0;
  private destroyed = false;
  private handleBrowserOnline = () => {
    if (!this.destroyed && (!this.ws || this.ws.readyState === WebSocket.CLOSED)) {
      this.reconnectAttempts = 0;
      if (this.reconnectTimer !== null) {
        window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.connectSocket();
    }
  };
  private handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      this.handleBrowserOnline();
    }
  };

  private selfPeer: PeerInfo | null = null;
  private deviceName: string;
  private deviceType: DeviceType;
  private roomId: string;
  private ephemeralKeyPair: CryptoKeyPair | null = null;
  private publicKeyJwk: JsonWebKey | null = null;
  private lanAddresses: string[] = [];

  private peers = new Map<string, ConnectedPeerMeta>();
  private links = new Map<string, ActivePeerLink>();
  private outgoing = new Map<string, OutgoingContext>();
  private incoming = new Map<string, IncomingContext>();
  private pendingOffers: IncomingFileOffer[] = [];
  private pendingConnRequests: IncomingConnectionRequest[] = [];
  private sendLoops = new Set<string>();

  private callbacks: P2PCallbacks;

  constructor(params: {
    deviceName: string;
    deviceType: DeviceType;
    roomId: string;
    callbacks: P2PCallbacks;
  }) {
    this.deviceName = params.deviceName;
    this.deviceType = params.deviceType;
    this.roomId = params.roomId;
    this.callbacks = params.callbacks;
  }

  public async start(): Promise<void> {
    this.destroyed = false;
    try {
      if (window.crypto?.subtle) {
        const identity = await generateEphemeralKeyPair();
        this.ephemeralKeyPair = identity.keyPair;
        this.publicKeyJwk = identity.publicKeyJwk;
      }
    } catch {
      // Proceed without ECDH key if restricted context
    }
    window.addEventListener('online', this.handleBrowserOnline);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.connectSocket();
  }

  public destroy(): void {
    this.destroyed = true;
    window.removeEventListener('online', this.handleBrowserOnline);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    if (this.keepaliveTimer !== null) {
      window.clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    for (const peerId of Array.from(this.links.keys())) {
      this.closeLink(peerId);
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  public getRoomId(): string {
    return this.roomId;
  }

  public getDeviceName(): string {
    return this.deviceName;
  }

  public getLanAddresses(): string[] {
    return this.lanAddresses;
  }

  public updateIdentity(deviceName: string, roomId?: string): void {
    this.deviceName = deviceName.trim() || this.deviceName;
    if (roomId && roomId.trim().toUpperCase() !== this.roomId) {
      this.roomId = roomId.trim().toUpperCase();
      for (const peerId of Array.from(this.links.keys())) {
        this.closeLink(peerId);
      }
      this.peers.clear();
      this.emitPeers();
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.sendJoin();
      }
      return;
    }
    this.sendSignal({
      type: 'peer:update',
      name: this.deviceName,
      deviceType: this.deviceType,
      publicKeyJwk: this.publicKeyJwk,
    });
  }

  public refreshPeers(): void {
    this.sendSignal({type: 'peer:refresh'});
  }

  private connectSocket(): void {
    if (this.destroyed) return;
    this.callbacks.onSignalingState('connecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        this.reconnectAttempts = 0;
        this.callbacks.onSignalingState('online');
        this.sendJoin();
        if (this.keepaliveTimer !== null) {
          window.clearInterval(this.keepaliveTimer);
        }
        this.keepaliveTimer = window.setInterval(() => {
          if (this.ws?.readyState === WebSocket.OPEN) {
            this.sendSignal({type: 'ping'});
          }
        }, 20000);
      };

      ws.onmessage = (event) => {
        if (typeof event.data !== 'string') return;
        try {
          const msg = JSON.parse(event.data) as Record<string, unknown>;
          void this.handleServerMessage(msg);
        } catch {
          // Ignore malformed JSON
        }
      };

      ws.onclose = () => {
        if (this.keepaliveTimer !== null) {
          window.clearInterval(this.keepaliveTimer);
          this.keepaliveTimer = null;
        }
        this.callbacks.onSignalingState('offline');
        this.scheduleReconnect();
      };

      ws.onerror = () => {
        this.callbacks.onSignalingState('offline');
      };
    } catch {
      this.callbacks.onSignalingState('offline');
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.destroyed || this.reconnectTimer !== null) return;
    const delay = Math.min(1000 * Math.pow(1.6, this.reconnectAttempts), 12000);
    this.reconnectAttempts += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connectSocket();
    }, delay);
  }

  private sendJoin(): void {
    let savedId = '';
    try {
      savedId = sessionStorage.getItem('netbank_peer_id') || '';
    } catch {
      savedId = '';
    }
    this.sendSignal({
      type: 'peer:join',
      peerId: savedId || undefined,
      name: this.deviceName,
      deviceType: this.deviceType,
      roomId: this.roomId,
      publicKeyJwk: this.publicKeyJwk,
    });
  }

  private sendSignal(payload: Record<string, unknown>): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private async upsertPeer(info: PeerInfo, overrideState?: ConnectedPeerMeta['state']): Promise<void> {
    if (this.selfPeer && info.id === this.selfPeer.id) return;
    const existing = this.peers.get(info.id);
    const code = await computeVerificationCode(
      this.publicKeyJwk,
      info.publicKeyJwk,
      this.selfPeer?.id || 'local',
      info.id,
    );
    const link = this.links.get(info.id);
    const channelOpen = link?.dc?.readyState === 'open';
    const nextState =
      overrideState ??
      (channelOpen ? 'connected' : existing?.state ?? 'discovered');

    this.peers.set(info.id, {
      peer: info,
      state: nextState,
      verificationCode: code,
      verifiedAt: existing?.verifiedAt,
      rtcState: link?.pc.connectionState,
      channelOpen,
      mode: existing?.mode ?? 'direct',
    });
    this.emitPeers();
  }

  private emitPeers(): void {
    this.callbacks.onPeersChanged(Array.from(this.peers.values()));
  }

  private async handleServerMessage(msg: Record<string, unknown>): Promise<void> {
    const type = typeof msg.type === 'string' ? msg.type : '';

    if (type === 'peer:self') {
      const self = msg.self as PeerInfo;
      this.selfPeer = self;
      this.lanAddresses = Array.isArray(msg.lanAddresses) ? (msg.lanAddresses as string[]) : [];
      try {
        sessionStorage.setItem('netbank_peer_id', self.id);
      } catch {
        // Ignore storage error
      }
      this.callbacks.onSelfInfo(self, this.lanAddresses);
      const syncGroups = Array.isArray(msg.chatGroups) ? (msg.chatGroups as ChatGroup[]) : [];
      const syncMessages = Array.isArray(msg.chatMessages) ? (msg.chatMessages as ChatMessage[]) : [];
      this.callbacks.onChatSync?.(syncGroups, syncMessages);
      if (Array.isArray(msg.whiteboard)) {
        this.callbacks.onWhiteboardSync?.(msg.whiteboard as WhiteboardAction[]);
      }
      if (Array.isArray(msg.hubPosts)) {
        this.callbacks.onHubSync?.(msg.hubPosts as HubPost[]);
      }
      if (Array.isArray(msg.partyScores)) {
        this.callbacks.onPartySync?.(msg.partyScores as PartyScoreEntry[]);
      }
      if (msg.watchState && typeof msg.watchState === 'object') {
        this.callbacks.onWatchSync?.(msg.watchState as WatchSyncState);
      }
      if (Array.isArray(msg.exchangeListings)) {
        this.callbacks.onExchangeSync?.(msg.exchangeListings as ExchangeListing[]);
      }
      if (Array.isArray(msg.studioPolls) || Array.isArray(msg.studioNotes) || Array.isArray(msg.studioTasks)) {
        this.callbacks.onStudioSync?.({
          polls: Array.isArray(msg.studioPolls) ? (msg.studioPolls as StudioPoll[]) : [],
          notes: Array.isArray(msg.studioNotes) ? (msg.studioNotes as StudioNote[]) : [],
          tasks: Array.isArray(msg.studioTasks) ? (msg.studioTasks as StudioTask[]) : [],
        });
      }
      if (msg.arcadeState && typeof msg.arcadeState === 'object') {
        this.callbacks.onArcadeState?.(msg.arcadeState as ArcadeMovePacket);
      }
      const list = Array.isArray(msg.peers) ? (msg.peers as PeerInfo[]) : [];
      this.peers.clear();
      for (const p of list) {
        await this.upsertPeer(p);
      }
      this.emitPeers();
      return;
    }

    if (type === 'peer:list') {
      const list = Array.isArray(msg.peers) ? (msg.peers as PeerInfo[]) : [];
      const activeIds = new Set(list.map((p) => p.id));
      for (const id of Array.from(this.peers.keys())) {
        if (!activeIds.has(id)) {
          this.closeLink(id);
          this.peers.delete(id);
        }
      }
      for (const p of list) {
        await this.upsertPeer(p);
      }
      this.emitPeers();
      return;
    }

    if (type === 'peer:joined' || type === 'peer:updated') {
      const p = msg.peer as PeerInfo;
      if (p) await this.upsertPeer(p);
      return;
    }

    if (type === 'peer:left') {
      const peerId = typeof msg.peerId === 'string' ? msg.peerId : '';
      if (!peerId) return;
      this.closeLink(peerId);
      this.peers.delete(peerId);
      this.pendingConnRequests = this.pendingConnRequests.filter((r) => r.fromPeer.id !== peerId);
      this.callbacks.onIncomingConnection(this.pendingConnRequests[0] || null);
      this.emitPeers();
      return;
    }

    if (type === 'connect:request') {
      const fromPeer = msg.fromPeer as PeerInfo;
      if (!fromPeer) return;
      await this.upsertPeer(fromPeer, 'incoming');
      const meta = this.peers.get(fromPeer.id);
      const req: IncomingConnectionRequest = {
        fromPeer,
        verificationCode: meta?.verificationCode || String(msg.verificationCode || '000 000'),
        mode: msg.mode === 'group' ? 'group' : 'direct',
        receivedAt: Date.now(),
      };
      this.pendingConnRequests = [
        ...this.pendingConnRequests.filter((r) => r.fromPeer.id !== fromPeer.id),
        req,
      ];
      this.callbacks.onIncomingConnection(this.pendingConnRequests[0] || null);
      return;
    }

    if (type === 'connect:response') {
      const fromPeer = msg.fromPeer as PeerInfo;
      const accepted = msg.accepted === true;
      if (!fromPeer) return;
      if (!accepted) {
        await this.upsertPeer(fromPeer, 'rejected');
        this.callbacks.onError(`${fromPeer.name} declined the connection request.`);
        return;
      }
      await this.upsertPeer(fromPeer, 'connecting');
      await this.initiateWebRTC(fromPeer.id, true);
      return;
    }

    if (type === 'connect:disconnect') {
      const fromId = typeof msg.fromId === 'string' ? msg.fromId : '';
      if (fromId) {
        this.closeLink(fromId);
        const existing = this.peers.get(fromId);
        if (existing) {
          existing.state = 'discovered';
          existing.channelOpen = false;
          existing.rtcState = 'closed';
          this.emitPeers();
        }
      }
      return;
    }

    if (type === 'rtc:signal') {
      const fromId = typeof msg.fromId === 'string' ? msg.fromId : '';
      const signal = msg.signal as Record<string, unknown>;
      if (!fromId || !signal) return;
      await this.handleRtcSignal(fromId, signal);
      return;
    }

    if (type === 'chat:group:created') {
      const group = msg.group as ChatGroup | undefined;
      if (group && group.id) {
        this.callbacks.onChatGroupCreated?.(group);
      }
      return;
    }

    if (type === 'chat:message') {
      const message = msg.message as ChatMessage | undefined;
      if (message && message.id) {
        this.callbacks.onChatMessage?.(message);
      }
      return;
    }

    if (type === 'chat:ack' && typeof msg.id === 'string') {
      const transport: ChatTransport = msg.transport === 'webrtc' ? 'webrtc' : 'mesh';
      this.callbacks.onChatAck?.(msg.id, transport);
      return;
    }

    if (type === 'chat:reaction' && typeof msg.messageId === 'string') {
      this.callbacks.onChatReaction?.(msg.messageId, (msg.reactions || {}) as Record<string, string[]>);
      return;
    }

    if (type === 'chat:deleted' && typeof msg.messageId === 'string') {
      this.callbacks.onChatDeleted?.(msg.messageId);
      return;
    }

    if (type === 'whiteboard:action' && msg.action) {
      this.callbacks.onWhiteboardAction?.(msg.action as WhiteboardAction);
      return;
    }

    if (type === 'whiteboard:clear') {
      this.callbacks.onWhiteboardClear?.();
      return;
    }

    if (type === 'whiteboard:undo' && typeof msg.actionId === 'string') {
      this.callbacks.onWhiteboardUndo?.(msg.actionId);
      return;
    }

    if (type === 'party:score' && msg.entry) {
      this.callbacks.onPartyScore?.(msg.entry as PartyScoreEntry);
      return;
    }

    if (type === 'watch:sync' && msg.state) {
      this.callbacks.onWatchSync?.(msg.state as WatchSyncState);
      return;
    }

    if (type === 'hub:post' && msg.post) {
      this.callbacks.onHubPost?.(msg.post as HubPost);
      return;
    }

    if (type === 'hub:deleted' && typeof msg.postId === 'string') {
      this.callbacks.onHubDeleted?.(msg.postId);
      return;
    }

    if (type === 'relay:invite' && msg.request) {
      this.callbacks.onRelayInvite?.(msg.request as RelayRequest);
      return;
    }

    if (type === 'relay:update' && typeof msg.id === 'string') {
      const status = msg.status === 'accepted' ? 'accepted' : 'declined';
      this.callbacks.onRelayUpdate?.(msg.id, status, String(msg.relayPeerName || 'Relay device'));
      return;
    }

    if (type === 'file:request' && msg.request) {
      this.callbacks.onFileRequest?.(msg.request as SmartFileRequest);
      return;
    }

    if (type === 'file:request:update' && typeof msg.id === 'string') {
      const status = msg.status === 'approved' ? 'approved' : 'declined';
      this.callbacks.onFileRequestUpdate?.(msg.id, status, String(msg.peerName || 'Peer'));
      return;
    }

    if (type === 'exchange:post' && msg.item) {
      this.callbacks.onExchangePost?.(msg.item as ExchangeListing);
      return;
    }

    if (type === 'exchange:deleted' && typeof msg.itemId === 'string') {
      this.callbacks.onExchangeDeleted?.(msg.itemId);
      return;
    }

    if (type === 'clipboard:receive' && msg.item) {
      this.callbacks.onClipboardReceive?.(msg.item as SharedClipboardItem);
      return;
    }

    if (type === 'contact:receive' && msg.card) {
      this.callbacks.onContactReceive?.(msg.card as OfflineContactCard);
      return;
    }

    if (type === 'ptt:voice' && msg.packet) {
      this.callbacks.onWalkieVoice?.(msg.packet as WalkieVoicePacket);
      return;
    }

    if (type === 'studio:poll:upsert' && msg.poll) {
      this.callbacks.onStudioPollUpsert?.(msg.poll as StudioPoll);
      return;
    }

    if (type === 'studio:note:upsert' && msg.note) {
      this.callbacks.onStudioNoteUpsert?.(msg.note as StudioNote);
      return;
    }

    if (type === 'studio:task:upsert' && msg.task) {
      this.callbacks.onStudioTaskUpsert?.(msg.task as StudioTask);
      return;
    }

    if (type === 'studio:task:deleted' && typeof msg.taskId === 'string') {
      this.callbacks.onStudioTaskDeleted?.(msg.taskId);
      return;
    }

    if (type === 'arcade:state' && msg.state) {
      this.callbacks.onArcadeState?.(msg.state as ArcadeMovePacket);
      return;
    }

    if (type === 'bcard:receive' && msg.card) {
      const c = msg.card as Record<string, unknown>;
      this.callbacks.onBusinessCardReceive?.({
        id: String(c.id || `bc-${Date.now()}`),
        netbankId: String(c.netbankId || 'NB-LOCAL'),
        fullName: String(c.fullName || 'Contact'),
        designation: typeof c.designation === 'string' ? c.designation : undefined,
        company: typeof c.company === 'string' ? c.company : undefined,
        skills: typeof c.skills === 'string' ? c.skills : undefined,
        email: typeof c.email === 'string' ? c.email : undefined,
        phone: typeof c.phone === 'string' ? c.phone : undefined,
        portfolioUrl: typeof c.portfolioUrl === 'string' ? c.portfolioUrl : undefined,
        linkedinUrl: typeof c.linkedinUrl === 'string' ? c.linkedinUrl : undefined,
        template: (c.template as SavedBusinessCardContact['template']) || 'obsidian',
        accentColor: typeof c.accentColor === 'string' ? c.accentColor : '#FF174F',
        favorite: false,
        receivedAt: Number(c.receivedAt) || Date.now(),
      });
      return;
    }

    if (type === 'game:room:state' && msg.session) {
      this.callbacks.onGameRoomState?.(msg.session as GameRoomSession);
      return;
    }

    if (type === 'game:invite' && msg.invite) {
      this.callbacks.onGameInvite?.(msg.invite as GameInvitePacket);
      return;
    }

    if (type === 'exp:room:state' && msg.session) {
      this.callbacks.onExpRoomState?.(msg.session as ExpRoomSession);
      return;
    }

    if (type === 'exp:room:action' && msg.action) {
      this.callbacks.onExpRoomAction?.(msg.action as ExpRoomActionPacket);
      return;
    }

    if (type === 'exp:invite' && msg.invite) {
      this.callbacks.onExpInvite?.(msg.invite as ExpInvitePacket);
      return;
    }

    if (type === 'exp:time_sync') {
      this.callbacks.onExpTimeSync?.(Number(msg.clientTs) || Date.now(), Number(msg.serverTs) || Date.now());
      return;
    }

    if (type === 'room:alert' && typeof msg.message === 'string') {
      this.callbacks.onRoomAlert?.(msg.message);
      return;
    }

    if (type === 'error' && typeof msg.message === 'string') {
      this.callbacks.onError(msg.message);
    }
  }

  public shareBusinessCard(card: Omit<SavedBusinessCardContact, 'favorite' | 'receivedAt'>, toPeerId?: string): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'bcard:share', toPeerId, card});
    return true;
  }

  public upsertGameRoom(params: {
    gameRoomId: string;
    gameId: GameRoomSession['gameId'];
    ready?: boolean;
    state?: Record<string, unknown>;
  }): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'game:room:upsert', ...params});
    return true;
  }

  public sendGameRoomAction(gameRoomId: string, state: Record<string, unknown>): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'game:room:action', gameRoomId, state});
    return true;
  }

  public sendGameInvite(params: {
    toPeerId: string;
    gameRoomId: string;
    gameId: GameRoomSession['gameId'];
  }): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'game:invite', ...params});
    return true;
  }

  public joinExpRoom(params: {
    roomCode: string;
    module: ExpModuleKind;
    role?: string;
    state?: Record<string, unknown>;
  }): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'exp:room:join', ...params});
    return true;
  }

  public leaveExpRoom(roomCode: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.sendSignal({type: 'exp:room:leave', roomCode});
  }

  public updateExpRoom(params: {
    roomCode: string;
    state?: Record<string, unknown>;
    merge?: boolean;
    role?: string;
    targetPeerId?: string;
  }): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'exp:room:update', ...params});
    return true;
  }

  public sendExpRoomAction(params: {
    roomCode: string;
    module: ExpModuleKind;
    actionType: string;
    payload: Record<string, unknown>;
    includeSelf?: boolean;
  }): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'exp:room:action', ...params});
    return true;
  }

  public sendExpInvite(params: {
    toPeerId: string;
    roomCode: string;
    module: ExpModuleKind;
    title?: string;
  }): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'exp:invite', ...params});
    return true;
  }

  public requestExpTimeSync(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.sendSignal({type: 'exp:time_sync', clientTs: Date.now()});
  }

  public sendChatReaction(messageId: string, emoji: string): void {
    this.sendSignal({type: 'chat:react', messageId, emoji});
  }

  public deleteChatMessage(messageId: string): void {
    this.sendSignal({type: 'chat:delete', messageId});
  }

  public sendWhiteboardAction(action: WhiteboardAction): void {
    this.sendSignal({type: 'whiteboard:action', action});
  }

  public sendWhiteboardClear(): void {
    this.sendSignal({type: 'whiteboard:clear'});
  }

  public sendWhiteboardUndo(actionId: string): void {
    this.sendSignal({type: 'whiteboard:undo', actionId});
  }

  public sendPartyScore(game: 'quiz' | 'word' | 'number', score: number): void {
    this.sendSignal({type: 'party:score', game, score});
  }

  public sendWatchSync(state: Omit<WatchSyncState, 'hostName' | 'updatedAt'>): void {
    this.sendSignal({type: 'watch:sync', ...state});
  }

  public sendHubPost(post: Omit<HubPost, 'authorId' | 'authorName' | 'createdAt'>): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'hub:post', ...post});
    return true;
  }

  public deleteHubPost(postId: string): void {
    this.sendSignal({type: 'hub:delete', postId});
  }

  public sendRelayInvite(params: {
    id: string;
    relayPeerId: string;
    toPeerId: string;
    toPeerName: string;
    fileName: string;
    fileSize: number;
    sha256: string;
  }): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'relay:invite', ...params});
    return true;
  }

  public respondRelayInvite(id: string, fromPeerId: string, accepted: boolean): void {
    this.sendSignal({type: 'relay:respond', id, fromPeerId, accepted});
  }

  public sendFileRequest(params: {
    id: string;
    toPeerId: string;
    description: string;
    formatHint?: string;
  }): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'file:request', ...params});
    return true;
  }

  public respondFileRequest(id: string, fromPeerId: string, approved: boolean): void {
    this.sendSignal({type: 'file:request:respond', id, fromPeerId, approved});
  }

  public postExchangeListing(params: {
    id: string;
    fileName: string;
    fileSize: number;
    mimeType: string;
    note?: string;
    hours: number;
    allowDownload: boolean;
  }): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'exchange:post', ...params});
    return true;
  }

  public deleteExchangeListing(itemId: string): void {
    this.sendSignal({type: 'exchange:delete', itemId});
  }

  public sendSharedClipboard(params: {
    id: string;
    toPeerId?: string;
    text: string;
    sensitive?: boolean;
  }): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'clipboard:send', ...params});
    return true;
  }

  public shareContactCard(params: {
    id: string;
    toPeerId?: string;
    netbankId: string;
    name: string;
    phone?: string;
    email?: string;
  }): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'contact:share', ...params});
    return true;
  }

  public sendWalkieVoice(params: {
    id: string;
    audioDataUrl: string;
    durationSec: number;
  }): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'ptt:voice', ...params});
    return true;
  }

  public createStudioPoll(params: {id: string; question: string; options: string[]}): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'studio:poll:create', ...params});
    return true;
  }

  public voteStudioPoll(pollId: string, optionId: string): void {
    this.sendSignal({type: 'studio:poll:vote', pollId, optionId});
  }

  public saveStudioNote(params: {id: string; title: string; body: string}): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'studio:note:save', ...params});
    return true;
  }

  public upsertStudioTask(params: {
    id: string;
    title: string;
    status: 'todo' | 'doing' | 'done';
    assignee?: string;
  }): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'studio:task:upsert', ...params});
    return true;
  }

  public deleteStudioTask(taskId: string): void {
    this.sendSignal({type: 'studio:task:delete', taskId});
  }

  public sendArcadeMove(params: {
    board: ('' | 'X' | 'O')[];
    turn: 'X' | 'O';
    winner: '' | 'X' | 'O' | 'draw';
  }): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'arcade:move', ...params});
    return true;
  }

  public resetArcadeGame(): void {
    this.sendSignal({type: 'arcade:reset'});
  }

  public reportRoomContent(reason: string): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({type: 'room:report', reason});
    return true;
  }

  public getSelfPeerId(): string {
    return this.selfPeer?.id || 'local';
  }

  public createChatGroup(params: {id: string; name: string; memberIds: string[]}): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.sendSignal({
      type: 'chat:group:create',
      id: params.id,
      name: params.name,
      memberIds: params.memberIds,
    });
    return true;
  }

  public sendChatMessage(params: {
    id: string;
    channelId: string;
    channelType: 'group' | 'direct' | 'emergency';
    targetPeerId?: string;
    text: string;
    priority: 'normal' | 'emergency';
    coords?: ChatGeoPoint;
    audioDataUrl?: string;
  }): ChatTransport {
    let sentOverRtc = false;
    const rtcPayload = {
      type: 'chat:message',
      message: {
        id: params.id,
        channelId: params.channelId,
        channelType: params.channelType,
        targetPeerId: params.targetPeerId,
        senderId: this.selfPeer?.id || 'local',
        senderName: this.deviceName,
        text: params.text,
        priority: params.priority,
        transport: 'webrtc' as const,
        coords: params.coords,
        audioDataUrl: params.audioDataUrl,
        createdAt: Date.now(),
      },
    };

    if (params.channelType === 'direct' && params.targetPeerId) {
      sentOverRtc = this.sendControl(params.targetPeerId, rtcPayload);
    } else {
      for (const peerId of this.links.keys()) {
        if (this.sendControl(peerId, rtcPayload)) {
          sentOverRtc = true;
        }
      }
    }

    const wsOpen = this.ws?.readyState === WebSocket.OPEN;
    if (wsOpen) {
      this.sendSignal({
        type: 'chat:send',
        id: params.id,
        channelId: params.channelId,
        channelType: params.channelType,
        targetPeerId: params.targetPeerId,
        text: params.text,
        priority: params.priority,
        coords: params.coords,
        audioDataUrl: params.audioDataUrl,
      });
    }

    if (sentOverRtc) return 'webrtc';
    if (wsOpen) return 'mesh';
    return 'queued';
  }

  public requestConnection(peerId: string, mode: 'direct' | 'group' = 'direct'): void {
    const meta = this.peers.get(peerId);
    if (!meta) return;
    meta.state = 'requesting';
    meta.mode = mode;
    this.emitPeers();
    this.sendSignal({
      type: 'connect:request',
      targetId: peerId,
      verificationCode: meta.verificationCode,
      mode,
    });
  }

  public respondToConnection(peerId: string, accepted: boolean): void {
    this.pendingConnRequests = this.pendingConnRequests.filter((r) => r.fromPeer.id !== peerId);
    this.callbacks.onIncomingConnection(this.pendingConnRequests[0] || null);

    const meta = this.peers.get(peerId);
    if (meta) {
      meta.state = accepted ? 'connecting' : 'rejected';
      if (accepted) meta.verifiedAt = Date.now();
      this.emitPeers();
    }

    this.sendSignal({
      type: 'connect:response',
      targetId: peerId,
      accepted,
      verificationCode: meta?.verificationCode || '',
    });

    if (accepted) {
      void this.initiateWebRTC(peerId, false);
    }
  }

  public disconnectPeer(peerId: string): void {
    this.closeLink(peerId);
    const meta = this.peers.get(peerId);
    if (meta) {
      meta.state = 'discovered';
      meta.channelOpen = false;
      meta.rtcState = 'closed';
      this.emitPeers();
    }
    this.sendSignal({
      type: 'connect:disconnect',
      targetId: peerId,
    });
  }

  private async initiateWebRTC(peerId: string, createOffer: boolean): Promise<ActivePeerLink> {
    const existing = this.links.get(peerId);
    if (existing && existing.pc.connectionState !== 'closed' && existing.pc.connectionState !== 'failed') {
      return existing;
    }

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const link: ActivePeerLink = {
      pc,
      dc: null,
      polite: !createOffer,
    };
    this.links.set(peerId, link);

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.sendSignal({
          type: 'rtc:signal',
          targetId: peerId,
          signal: {candidate: e.candidate.toJSON()},
        });
      }
    };

    pc.onconnectionstatechange = () => {
      const meta = this.peers.get(peerId);
      if (meta) {
        meta.rtcState = pc.connectionState;
        if (pc.connectionState === 'connected' && link.dc?.readyState === 'open') {
          meta.state = 'connected';
          meta.channelOpen = true;
        } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          meta.channelOpen = false;
        }
        this.emitPeers();
      }
    };

    pc.ondatachannel = (e) => {
      this.bindDataChannel(peerId, link, e.channel);
    };

    if (createOffer) {
      const dc = pc.createDataChannel('netbank-xfer-v2', {ordered: true});
      this.bindDataChannel(peerId, link, dc);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.sendSignal({
        type: 'rtc:signal',
        targetId: peerId,
        signal: {sdp: pc.localDescription?.toJSON()},
      });
    }

    return link;
  }

  private bindDataChannel(peerId: string, link: ActivePeerLink, dc: RTCDataChannel): void {
    dc.binaryType = 'arraybuffer';
    dc.bufferedAmountLowThreshold = MAX_BUFFERED_AMOUNT / 2;
    link.dc = dc;

    dc.onopen = () => {
      const meta = this.peers.get(peerId);
      if (meta) {
        meta.state = 'connected';
        meta.channelOpen = true;
        meta.verifiedAt = meta.verifiedAt || Date.now();
        this.emitPeers();
      }
    };

    dc.onclose = () => {
      const meta = this.peers.get(peerId);
      if (meta) {
        meta.channelOpen = false;
        if (meta.state === 'connected') {
          meta.state = 'discovered';
        }
        this.emitPeers();
      }
    };

    dc.onmessage = (event) => {
      if (typeof event.data === 'string') {
        try {
          const msg = JSON.parse(event.data) as Record<string, unknown>;
          void this.handleDataControlMessage(peerId, msg);
        } catch {
          // Ignore malformed control payload
        }
      } else if (event.data instanceof ArrayBuffer) {
        void this.handleBinaryChunk(peerId, event.data);
      }
    };
  }

  private async handleRtcSignal(fromId: string, signal: Record<string, unknown>): Promise<void> {
    const link = await this.initiateWebRTC(fromId, false);
    const pc = link.pc;

    try {
      if (signal.sdp) {
        const desc = new RTCSessionDescription(signal.sdp as RTCSessionDescriptionInit);
        await pc.setRemoteDescription(desc);
        if (desc.type === 'offer') {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          this.sendSignal({
            type: 'rtc:signal',
            targetId: fromId,
            signal: {sdp: pc.localDescription?.toJSON()},
          });
        }
      } else if (signal.candidate) {
        await pc.addIceCandidate(new RTCIceCandidate(signal.candidate as RTCIceCandidateInit));
      }
    } catch {
      // Handle transient ICE/SDP glare cleanly
    }
  }

  private closeLink(peerId: string): void {
    const link = this.links.get(peerId);
    if (!link) return;
    this.links.delete(peerId);
    try {
      link.dc?.close();
    } catch {
      // ignore
    }
    try {
      link.pc.close();
    } catch {
      // ignore
    }
  }

  private sendControl(peerId: string, payload: Record<string, unknown>): boolean {
    const link = this.links.get(peerId);
    if (!link?.dc || link.dc.readyState !== 'open') return false;
    link.dc.send(JSON.stringify(payload));
    return true;
  }

  public async sendFilesToPeers(files: File[], targetPeerIds: string[]): Promise<void> {
    if (files.length === 0) {
      this.callbacks.onError('Select at least one file to send.');
      return;
    }
    const openPeerIds = targetPeerIds.filter((id) => this.links.get(id)?.dc?.readyState === 'open');
    if (openPeerIds.length === 0) {
      this.callbacks.onError('Connect to at least one nearby device before sending files.');
      return;
    }

    for (const file of files) {
      const safeName = sanitizeFileName(file.name);
      const classification = classifyMimeType(file.type, safeName);
      const sha256 = await sha256FileHex(file);
      const thumbnailDataUrl = classification.isVideo ? await captureVideoThumbnail(file) : undefined;
      const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));

      for (const peerId of openPeerIds) {
        const peerMeta = this.peers.get(peerId);
        const peerName = peerMeta?.peer.name || 'Nearby Device';
        const transferId = crypto.randomUUID();
        const now = Date.now();

        const checkpoint: TransferCheckpoint = {
          id: transferId,
          peerId,
          peerName,
          direction: 'send',
          fileName: safeName,
          fileSize: file.size,
          mimeType: file.type || 'application/octet-stream',
          isVideo: classification.isVideo,
          chunkSize: CHUNK_SIZE,
          totalChunks,
          completedChunks: 0,
          bytesTransferred: 0,
          status: 'pending',
          speedBytesPerSec: 0,
          sha256Expected: sha256,
          startedAt: now,
          updatedAt: now,
          thumbnailDataUrl,
        };

        this.outgoing.set(transferId, {
          file,
          checkpoint,
          paused: false,
          cancelled: false,
          accepted: false,
          nextChunk: 0,
          lastSpeedTs: now,
          lastSpeedBytes: 0,
        });

        await saveTransferCheckpoint(checkpoint);
        this.callbacks.onTransferUpdate({...checkpoint});

        this.sendControl(peerId, {
          type: 'file:offer',
          transferId,
          fileName: safeName,
          fileSize: file.size,
          mimeType: checkpoint.mimeType,
          totalChunks,
          chunkSize: CHUNK_SIZE,
          sha256,
          isVideo: classification.isVideo,
          thumbnailDataUrl,
        });
      }
    }
  }

  public respondToFileOffer(transferId: string, accepted: boolean): void {
    const offer = this.pendingOffers.find((o) => o.transferId === transferId);
    this.pendingOffers = this.pendingOffers.filter((o) => o.transferId !== transferId);
    this.callbacks.onIncomingFileOffer(this.pendingOffers[0] || null);
    if (!offer) return;

    if (!accepted) {
      this.sendControl(offer.fromPeerId, {type: 'file:reject', transferId});
      return;
    }

    void this.acceptIncomingOffer(offer);
  }

  private async acceptIncomingOffer(offer: IncomingFileOffer): Promise<void> {
    const existingChunks = await getReceivedChunkCount(offer.transferId);
    const now = Date.now();
    const checkpoint: TransferCheckpoint = {
      id: offer.transferId,
      peerId: offer.fromPeerId,
      peerName: offer.fromPeerName,
      direction: 'receive',
      fileName: sanitizeFileName(offer.fileName),
      fileSize: offer.fileSize,
      mimeType: offer.mimeType,
      isVideo: offer.isVideo,
      chunkSize: offer.chunkSize,
      totalChunks: offer.totalChunks,
      completedChunks: existingChunks,
      bytesTransferred: Math.min(offer.fileSize, existingChunks * offer.chunkSize),
      status: 'transferring',
      speedBytesPerSec: 0,
      sha256Expected: offer.sha256,
      startedAt: now,
      updatedAt: now,
      thumbnailDataUrl: offer.thumbnailDataUrl,
    };

    this.incoming.set(offer.transferId, {
      offer,
      checkpoint,
      paused: false,
      cancelled: false,
      receivedCount: existingChunks,
      lastSpeedTs: now,
      lastSpeedBytes: checkpoint.bytesTransferred,
    });

    await saveTransferCheckpoint(checkpoint);
    this.callbacks.onTransferUpdate({...checkpoint});
    this.sendControl(offer.fromPeerId, {
      type: 'file:accept',
      transferId: offer.transferId,
      resumeFromChunk: existingChunks,
    });
  }

  public pauseTransfer(transferId: string): void {
    const out = this.outgoing.get(transferId);
    if (out) {
      out.paused = true;
      out.checkpoint.status = 'paused';
      out.checkpoint.speedBytesPerSec = 0;
      out.checkpoint.updatedAt = Date.now();
      void saveTransferCheckpoint(out.checkpoint);
      this.callbacks.onTransferUpdate({...out.checkpoint});
      this.sendControl(out.checkpoint.peerId, {type: 'file:pause', transferId});
      return;
    }

    const inc = this.incoming.get(transferId);
    if (inc) {
      inc.paused = true;
      inc.checkpoint.status = 'paused';
      inc.checkpoint.speedBytesPerSec = 0;
      inc.checkpoint.updatedAt = Date.now();
      void saveTransferCheckpoint(inc.checkpoint);
      this.callbacks.onTransferUpdate({...inc.checkpoint});
      this.sendControl(inc.checkpoint.peerId, {type: 'file:pause', transferId});
    }
  }

  public resumeTransfer(transferId: string): void {
    const out = this.outgoing.get(transferId);
    if (out) {
      out.paused = false;
      out.checkpoint.status = 'transferring';
      out.checkpoint.updatedAt = Date.now();
      out.lastSpeedTs = Date.now();
      out.lastSpeedBytes = out.checkpoint.bytesTransferred;
      void saveTransferCheckpoint(out.checkpoint);
      this.callbacks.onTransferUpdate({...out.checkpoint});
      this.sendControl(out.checkpoint.peerId, {type: 'file:resume', transferId, fromChunk: out.nextChunk});
      if (out.accepted) {
        void this.pumpSendLoop(transferId);
      }
      return;
    }

    const inc = this.incoming.get(transferId);
    if (inc) {
      inc.paused = false;
      inc.checkpoint.status = 'transferring';
      inc.checkpoint.updatedAt = Date.now();
      inc.lastSpeedTs = Date.now();
      inc.lastSpeedBytes = inc.checkpoint.bytesTransferred;
      void saveTransferCheckpoint(inc.checkpoint);
      this.callbacks.onTransferUpdate({...inc.checkpoint});
      this.sendControl(inc.checkpoint.peerId, {
        type: 'file:resume',
        transferId,
        fromChunk: inc.receivedCount,
      });
    }
  }

  public cancelTransfer(transferId: string): void {
    const out = this.outgoing.get(transferId);
    if (out) {
      out.cancelled = true;
      out.checkpoint.status = 'cancelled';
      out.checkpoint.speedBytesPerSec = 0;
      out.checkpoint.updatedAt = Date.now();
      void saveTransferCheckpoint(out.checkpoint);
      this.callbacks.onTransferUpdate({...out.checkpoint});
      this.sendControl(out.checkpoint.peerId, {type: 'file:cancel', transferId});
      const entry: TransferHistoryEntry = {
        id: `hist-${transferId}`,
        fileName: out.checkpoint.fileName,
        fileSize: out.checkpoint.fileSize,
        mimeType: out.checkpoint.mimeType,
        isVideo: out.checkpoint.isVideo,
        direction: 'send',
        peerName: out.checkpoint.peerName,
        status: 'cancelled',
        sha256Verified: false,
        completedAt: Date.now(),
        durationMs: Date.now() - out.checkpoint.startedAt,
      };
      void addHistoryEntry(entry);
      this.callbacks.onHistoryAdded(entry);
      this.outgoing.delete(transferId);
      return;
    }

    const inc = this.incoming.get(transferId);
    if (inc) {
      inc.cancelled = true;
      inc.checkpoint.status = 'cancelled';
      inc.checkpoint.speedBytesPerSec = 0;
      inc.checkpoint.updatedAt = Date.now();
      void saveTransferCheckpoint(inc.checkpoint);
      void clearTransferChunks(transferId);
      this.callbacks.onTransferUpdate({...inc.checkpoint});
      this.sendControl(inc.checkpoint.peerId, {type: 'file:cancel', transferId});
      const entry: TransferHistoryEntry = {
        id: `hist-${transferId}`,
        fileName: inc.checkpoint.fileName,
        fileSize: inc.checkpoint.fileSize,
        mimeType: inc.checkpoint.mimeType,
        isVideo: inc.checkpoint.isVideo,
        direction: 'receive',
        peerName: inc.checkpoint.peerName,
        status: 'cancelled',
        sha256Verified: false,
        completedAt: Date.now(),
        durationMs: Date.now() - inc.checkpoint.startedAt,
      };
      void addHistoryEntry(entry);
      this.callbacks.onHistoryAdded(entry);
      this.incoming.delete(transferId);
    }
  }

  public retryTransfer(transferId: string): void {
    const out = this.outgoing.get(transferId);
    if (out) {
      out.paused = false;
      out.cancelled = false;
      out.checkpoint.status = 'transferring';
      out.checkpoint.error = undefined;
      out.checkpoint.updatedAt = Date.now();
      void saveTransferCheckpoint(out.checkpoint);
      this.callbacks.onTransferUpdate({...out.checkpoint});
      if (!out.accepted) {
        this.sendControl(out.checkpoint.peerId, {
          type: 'file:offer',
          transferId,
          fileName: out.checkpoint.fileName,
          fileSize: out.checkpoint.fileSize,
          mimeType: out.checkpoint.mimeType,
          totalChunks: out.checkpoint.totalChunks,
          chunkSize: out.checkpoint.chunkSize,
          sha256: out.checkpoint.sha256Expected,
          isVideo: out.checkpoint.isVideo,
          thumbnailDataUrl: out.checkpoint.thumbnailDataUrl,
        });
      } else {
        void this.pumpSendLoop(transferId);
      }
      return;
    }

    const inc = this.incoming.get(transferId);
    if (inc) {
      this.resumeTransfer(transferId);
    } else {
      this.callbacks.onError('Reconnect with the peer and re-select the source file to restart.');
    }
  }

  private async handleDataControlMessage(peerId: string, msg: Record<string, unknown>): Promise<void> {
    const type = typeof msg.type === 'string' ? msg.type : '';
    const transferId = typeof msg.transferId === 'string' ? msg.transferId : '';
    const peerMeta = this.peers.get(peerId);
    const peerName = peerMeta?.peer.name || 'Nearby Device';

    if (type === 'chat:message') {
      const raw = msg.message as ChatMessage | undefined;
      if (raw && typeof raw.id === 'string' && typeof raw.text === 'string') {
        this.callbacks.onChatMessage?.({
          ...raw,
          senderId: raw.senderId || peerId,
          senderName: raw.senderName || peerName,
          transport: 'webrtc',
        });
      }
      return;
    }

    if (type === 'file:offer' && transferId) {
      const offer: IncomingFileOffer = {
        transferId,
        fromPeerId: peerId,
        fromPeerName: peerName,
        verificationCode: peerMeta?.verificationCode || '—',
        fileName: sanitizeFileName(String(msg.fileName || 'shared_file')),
        fileSize: Number(msg.fileSize) || 0,
        mimeType: String(msg.mimeType || 'application/octet-stream'),
        totalChunks: Math.max(1, Number(msg.totalChunks) || 1),
        chunkSize: Number(msg.chunkSize) || CHUNK_SIZE,
        sha256: String(msg.sha256 || ''),
        isVideo: Boolean(msg.isVideo),
        thumbnailDataUrl: typeof msg.thumbnailDataUrl === 'string' ? msg.thumbnailDataUrl : undefined,
      };
      this.pendingOffers = [
        ...this.pendingOffers.filter((o) => o.transferId !== transferId),
        offer,
      ];
      this.callbacks.onIncomingFileOffer(this.pendingOffers[0] || null);
      return;
    }

    if (type === 'file:accept' && transferId) {
      const out = this.outgoing.get(transferId);
      if (!out) return;
      out.accepted = true;
      out.paused = false;
      out.nextChunk = Math.max(0, Number(msg.resumeFromChunk) || 0);
      out.checkpoint.status = 'transferring';
      out.checkpoint.completedChunks = out.nextChunk;
      out.checkpoint.bytesTransferred = Math.min(out.checkpoint.fileSize, out.nextChunk * out.checkpoint.chunkSize);
      out.lastSpeedTs = Date.now();
      out.lastSpeedBytes = out.checkpoint.bytesTransferred;
      await saveTransferCheckpoint(out.checkpoint);
      this.callbacks.onTransferUpdate({...out.checkpoint});
      void this.pumpSendLoop(transferId);
      return;
    }

    if (type === 'file:reject' && transferId) {
      const out = this.outgoing.get(transferId);
      if (!out) return;
      out.cancelled = true;
      out.checkpoint.status = 'failed';
      out.checkpoint.error = `${peerName} declined the incoming file.`;
      out.checkpoint.updatedAt = Date.now();
      await saveTransferCheckpoint(out.checkpoint);
      this.callbacks.onTransferUpdate({...out.checkpoint});
      const entry: TransferHistoryEntry = {
        id: `hist-${transferId}`,
        fileName: out.checkpoint.fileName,
        fileSize: out.checkpoint.fileSize,
        mimeType: out.checkpoint.mimeType,
        isVideo: out.checkpoint.isVideo,
        direction: 'send',
        peerName,
        status: 'failed',
        sha256Verified: false,
        completedAt: Date.now(),
        durationMs: Date.now() - out.checkpoint.startedAt,
        error: out.checkpoint.error,
      };
      await addHistoryEntry(entry);
      this.callbacks.onHistoryAdded(entry);
      this.outgoing.delete(transferId);
      return;
    }

    if (type === 'file:pause' && transferId) {
      const out = this.outgoing.get(transferId);
      if (out) {
        out.paused = true;
        out.checkpoint.status = 'paused';
        out.checkpoint.speedBytesPerSec = 0;
        out.checkpoint.updatedAt = Date.now();
        await saveTransferCheckpoint(out.checkpoint);
        this.callbacks.onTransferUpdate({...out.checkpoint});
      }
      const inc = this.incoming.get(transferId);
      if (inc) {
        inc.paused = true;
        inc.checkpoint.status = 'paused';
        inc.checkpoint.speedBytesPerSec = 0;
        inc.checkpoint.updatedAt = Date.now();
        await saveTransferCheckpoint(inc.checkpoint);
        this.callbacks.onTransferUpdate({...inc.checkpoint});
      }
      return;
    }

    if (type === 'file:resume' && transferId) {
      const out = this.outgoing.get(transferId);
      if (out) {
        out.paused = false;
        if (typeof msg.fromChunk === 'number') {
          out.nextChunk = Math.max(0, msg.fromChunk);
        }
        out.checkpoint.status = 'transferring';
        out.checkpoint.updatedAt = Date.now();
        out.lastSpeedTs = Date.now();
        out.lastSpeedBytes = out.checkpoint.bytesTransferred;
        await saveTransferCheckpoint(out.checkpoint);
        this.callbacks.onTransferUpdate({...out.checkpoint});
        if (out.accepted) {
          void this.pumpSendLoop(transferId);
        }
      }
      const inc = this.incoming.get(transferId);
      if (inc) {
        inc.paused = false;
        inc.checkpoint.status = 'transferring';
        inc.checkpoint.updatedAt = Date.now();
        await saveTransferCheckpoint(inc.checkpoint);
        this.callbacks.onTransferUpdate({...inc.checkpoint});
      }
      return;
    }

    if (type === 'file:cancel' && transferId) {
      const out = this.outgoing.get(transferId);
      if (out) {
        out.cancelled = true;
        out.checkpoint.status = 'cancelled';
        out.checkpoint.speedBytesPerSec = 0;
        await saveTransferCheckpoint(out.checkpoint);
        this.callbacks.onTransferUpdate({...out.checkpoint});
        this.outgoing.delete(transferId);
      }
      const inc = this.incoming.get(transferId);
      if (inc) {
        inc.cancelled = true;
        inc.checkpoint.status = 'cancelled';
        inc.checkpoint.speedBytesPerSec = 0;
        await saveTransferCheckpoint(inc.checkpoint);
        await clearTransferChunks(transferId);
        this.callbacks.onTransferUpdate({...inc.checkpoint});
        this.incoming.delete(transferId);
      }
      return;
    }

    if (type === 'file:verified' && transferId) {
      const out = this.outgoing.get(transferId);
      if (out) {
        const ok = msg.ok === true;
        out.checkpoint.status = ok ? 'completed' : 'failed';
        out.checkpoint.sha256Verified = ok;
        out.checkpoint.completedChunks = out.checkpoint.totalChunks;
        out.checkpoint.bytesTransferred = out.checkpoint.fileSize;
        out.checkpoint.speedBytesPerSec = 0;
        out.checkpoint.updatedAt = Date.now();
        if (!ok) {
          out.checkpoint.error = 'Integrity verification failed on receiving device.';
        }
        await saveTransferCheckpoint(out.checkpoint);
        this.callbacks.onTransferUpdate({...out.checkpoint});
        const entry: TransferHistoryEntry = {
          id: `hist-${transferId}`,
          fileName: out.checkpoint.fileName,
          fileSize: out.checkpoint.fileSize,
          mimeType: out.checkpoint.mimeType,
          isVideo: out.checkpoint.isVideo,
          direction: 'send',
          peerName,
          status: ok ? 'completed' : 'failed',
          sha256Verified: ok,
          sha256: out.checkpoint.sha256Expected,
          completedAt: Date.now(),
          durationMs: Date.now() - out.checkpoint.startedAt,
          error: out.checkpoint.error,
        };
        await addHistoryEntry(entry);
        this.callbacks.onHistoryAdded(entry);
        this.outgoing.delete(transferId);
      }
    }
  }

  private async pumpSendLoop(transferId: string): Promise<void> {
    if (this.sendLoops.has(transferId)) return;
    this.sendLoops.add(transferId);

    try {
      const out = this.outgoing.get(transferId);
      if (!out) return;
      const link = this.links.get(out.checkpoint.peerId);
      const dc = link?.dc;
      if (!dc || dc.readyState !== 'open') {
        out.paused = true;
        out.checkpoint.status = 'paused';
        out.checkpoint.error = 'Peer disconnected. Resume when reconnected.';
        await saveTransferCheckpoint(out.checkpoint);
        this.callbacks.onTransferUpdate({...out.checkpoint});
        return;
      }

      const encoder = new TextEncoder();
      const idBytes = encoder.encode(transferId);

      while (out.nextChunk < out.checkpoint.totalChunks) {
        if (out.cancelled || out.paused) break;
        if (dc.readyState !== 'open') {
          out.paused = true;
          out.checkpoint.status = 'paused';
          out.checkpoint.error = 'Connection interrupted. Checkpoint saved.';
          await saveTransferCheckpoint(out.checkpoint);
          this.callbacks.onTransferUpdate({...out.checkpoint});
          break;
        }

        if (dc.bufferedAmount > MAX_BUFFERED_AMOUNT) {
          await new Promise<void>((resolve) => {
            const onLow = () => {
              dc.removeEventListener('bufferedamountlow', onLow);
              resolve();
            };
            dc.addEventListener('bufferedamountlow', onLow);
            window.setTimeout(() => {
              dc.removeEventListener('bufferedamountlow', onLow);
              resolve();
            }, 200);
          });
          continue;
        }

        const idx = out.nextChunk;
        const start = idx * out.checkpoint.chunkSize;
        const end = Math.min(out.file.size, start + out.checkpoint.chunkSize);
        const sliceBuffer = await out.file.slice(start, end).arrayBuffer();

        const frame = new Uint8Array(HEADER_BYTES + sliceBuffer.byteLength);
        frame.set(idBytes.subarray(0, HEADER_ID_BYTES), 0);
        const view = new DataView(frame.buffer);
        view.setUint32(HEADER_ID_BYTES, idx, false);
        frame.set(new Uint8Array(sliceBuffer), HEADER_BYTES);

        dc.send(frame.buffer);
        out.nextChunk += 1;
        out.checkpoint.completedChunks = out.nextChunk;
        out.checkpoint.bytesTransferred = end;
        const now = Date.now();
        out.checkpoint.updatedAt = now;

        const dt = now - out.lastSpeedTs;
        if (dt >= 250 || out.nextChunk === out.checkpoint.totalChunks) {
          const deltaBytes = out.checkpoint.bytesTransferred - out.lastSpeedBytes;
          out.checkpoint.speedBytesPerSec = dt > 0 ? Math.max(0, (deltaBytes / dt) * 1000) : 0;
          out.lastSpeedTs = now;
          out.lastSpeedBytes = out.checkpoint.bytesTransferred;
          this.callbacks.onTransferUpdate({...out.checkpoint});
        }

        if (out.nextChunk % 8 === 0 || out.nextChunk === out.checkpoint.totalChunks) {
          await saveTransferCheckpoint(out.checkpoint);
        }
      }

      if (!out.cancelled && !out.paused && out.nextChunk >= out.checkpoint.totalChunks) {
        out.checkpoint.status = 'verifying';
        out.checkpoint.speedBytesPerSec = 0;
        await saveTransferCheckpoint(out.checkpoint);
        this.callbacks.onTransferUpdate({...out.checkpoint});
      }
    } finally {
      this.sendLoops.delete(transferId);
    }
  }

  private async handleBinaryChunk(peerId: string, buffer: ArrayBuffer): Promise<void> {
    if (buffer.byteLength < HEADER_BYTES) return;
    const decoder = new TextDecoder();
    const transferId = decoder.decode(buffer.slice(0, HEADER_ID_BYTES));
    const view = new DataView(buffer);
    const chunkIndex = view.getUint32(HEADER_ID_BYTES, false);
    const chunkData = buffer.slice(HEADER_BYTES);

    const inc = this.incoming.get(transferId);
    if (!inc || inc.cancelled || inc.paused) return;

    await saveTransferChunk(transferId, chunkIndex, chunkData);
    inc.receivedCount = Math.min(inc.checkpoint.totalChunks, inc.receivedCount + 1);
    inc.checkpoint.completedChunks = inc.receivedCount;
    inc.checkpoint.bytesTransferred = Math.min(
      inc.checkpoint.fileSize,
      inc.checkpoint.bytesTransferred + chunkData.byteLength,
    );

    const now = Date.now();
    inc.checkpoint.updatedAt = now;
    const dt = now - inc.lastSpeedTs;
    if (dt >= 250 || inc.receivedCount >= inc.checkpoint.totalChunks) {
      const deltaBytes = inc.checkpoint.bytesTransferred - inc.lastSpeedBytes;
      inc.checkpoint.speedBytesPerSec = dt > 0 ? Math.max(0, (deltaBytes / dt) * 1000) : 0;
      inc.lastSpeedTs = now;
      inc.lastSpeedBytes = inc.checkpoint.bytesTransferred;
      this.callbacks.onTransferUpdate({...inc.checkpoint});
    }

    if (inc.receivedCount % 8 === 0) {
      await saveTransferCheckpoint(inc.checkpoint);
    }

    if (inc.receivedCount >= inc.checkpoint.totalChunks) {
      inc.checkpoint.status = 'verifying';
      inc.checkpoint.speedBytesPerSec = 0;
      this.callbacks.onTransferUpdate({...inc.checkpoint});

      try {
        const assembled = await assembleTransferChunks(transferId, inc.checkpoint.totalChunks);
        const computedHash = await sha256Hex(assembled);
        const verified = !inc.checkpoint.sha256Expected || computedHash === inc.checkpoint.sha256Expected;

        if (!verified) {
          throw new Error('SHA-256 checksum mismatch after transfer completion.');
        }

        const thumb =
          inc.checkpoint.thumbnailDataUrl ||
          (inc.checkpoint.isVideo
            ? await captureVideoThumbnail(new Blob([assembled], {type: inc.checkpoint.mimeType}))
            : undefined);

        const savedMeta = await saveEncryptedFile({
          name: inc.checkpoint.fileName,
          mimeType: inc.checkpoint.mimeType,
          bytes: assembled,
          sourcePeerName: inc.checkpoint.peerName,
          sha256: computedHash,
          thumbnailDataUrl: thumb,
        });

        await clearTransferChunks(transferId);

        inc.checkpoint.status = 'completed';
        inc.checkpoint.sha256Verified = true;
        inc.checkpoint.bytesTransferred = inc.checkpoint.fileSize;
        inc.checkpoint.savedFileId = savedMeta.id;
        inc.checkpoint.updatedAt = Date.now();
        await saveTransferCheckpoint(inc.checkpoint);
        this.callbacks.onTransferUpdate({...inc.checkpoint});
        this.callbacks.onDataBankFileSaved(savedMeta);

        this.sendControl(peerId, {type: 'file:verified', transferId, ok: true});

        const entry: TransferHistoryEntry = {
          id: `hist-${transferId}`,
          fileName: inc.checkpoint.fileName,
          fileSize: inc.checkpoint.fileSize,
          mimeType: inc.checkpoint.mimeType,
          isVideo: inc.checkpoint.isVideo,
          direction: 'receive',
          peerName: inc.checkpoint.peerName,
          status: 'completed',
          sha256Verified: true,
          sha256: computedHash,
          completedAt: Date.now(),
          durationMs: Date.now() - inc.checkpoint.startedAt,
        };
        await addHistoryEntry(entry);
        this.callbacks.onHistoryAdded(entry);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to verify and store file.';
        inc.checkpoint.status = 'failed';
        inc.checkpoint.error = message;
        inc.checkpoint.sha256Verified = false;
        inc.checkpoint.updatedAt = Date.now();
        await saveTransferCheckpoint(inc.checkpoint);
        this.callbacks.onTransferUpdate({...inc.checkpoint});
        this.sendControl(peerId, {type: 'file:verified', transferId, ok: false});

        const entry: TransferHistoryEntry = {
          id: `hist-${transferId}`,
          fileName: inc.checkpoint.fileName,
          fileSize: inc.checkpoint.fileSize,
          mimeType: inc.checkpoint.mimeType,
          isVideo: inc.checkpoint.isVideo,
          direction: 'receive',
          peerName: inc.checkpoint.peerName,
          status: 'failed',
          sha256Verified: false,
          completedAt: Date.now(),
          durationMs: Date.now() - inc.checkpoint.startedAt,
          error: message,
        };
        await addHistoryEntry(entry);
        this.callbacks.onHistoryAdded(entry);
      } finally {
        this.incoming.delete(transferId);
      }
    }
  }
}
