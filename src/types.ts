export type DeviceType = 'android' | 'desktop' | 'tablet' | 'ios';

export type NavSection =
  | 'dashboard'
  | 'databank'
  | 'offline'
  | 'nearby'
  | 'universe'
  | 'identity'
  | 'chat'
  | 'relay'
  | 'exchange'
  | 'walkie'
  | 'studio'
  | 'arcade'
  | 'creator'
  | 'whiteboard'
  | 'party'
  | 'watch'
  | 'music'
  | 'hubs'
  | 'transfers'
  | 'videos'
  | 'history'
  | 'storage'
  | 'security'
  | 'achievements'
  | 'tracker'
  | 'assistant'
  | 'translator'
  | 'pcbridge'
  | 'doctor'
  | 'automation'
  | 'explorer'
  | 'permissions'
  | 'widgets'
  | 'backup'
  | 'health'
  | 'account'
  | 'businesscard'
  | 'contacts'
  | 'nova'
  | 'novaarcade'
  | 'experiencehub'
  | 'novavision'
  | 'escaperoom'
  | 'pulsewall'
  | 'beatlab'
  | 'focusarena'
  | 'commandchains'
  | 'campus3d'
  | 'settings';

export interface PeerInfo {
  id: string;
  name: string;
  deviceType: DeviceType;
  roomId: string;
  publicKeyJwk: JsonWebKey | null;
  joinedAt: number;
  connectedPeerIds: string[];
}

export type PeerConnectionState =
  | 'discovered'
  | 'requesting'
  | 'incoming'
  | 'connecting'
  | 'connected'
  | 'rejected';

export interface ConnectedPeerMeta {
  peer: PeerInfo;
  state: PeerConnectionState;
  verificationCode: string;
  verifiedAt?: number;
  rtcState?: RTCPeerConnectionState;
  channelOpen: boolean;
  mode: 'direct' | 'group';
}

export interface IncomingConnectionRequest {
  fromPeer: PeerInfo;
  verificationCode: string;
  mode: 'direct' | 'group';
  receivedAt: number;
}

export interface IncomingFileOffer {
  transferId: string;
  fromPeerId: string;
  fromPeerName: string;
  verificationCode: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  totalChunks: number;
  chunkSize: number;
  sha256: string;
  isVideo: boolean;
  thumbnailDataUrl?: string;
}

export type TransferDirection = 'send' | 'receive';

export type TransferStatus =
  | 'pending'
  | 'transferring'
  | 'paused'
  | 'verifying'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface TransferCheckpoint {
  id: string;
  peerId: string;
  peerName: string;
  direction: TransferDirection;
  fileName: string;
  fileSize: number;
  mimeType: string;
  isVideo: boolean;
  chunkSize: number;
  totalChunks: number;
  completedChunks: number;
  bytesTransferred: number;
  status: TransferStatus;
  speedBytesPerSec: number;
  sha256Expected: string;
  sha256Verified?: boolean;
  startedAt: number;
  updatedAt: number;
  error?: string;
  savedFileId?: string;
  thumbnailDataUrl?: string;
}

export interface TransferHistoryEntry {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  isVideo: boolean;
  direction: TransferDirection;
  peerName: string;
  status: 'completed' | 'failed' | 'cancelled';
  sha256Verified: boolean;
  sha256?: string;
  completedAt: number;
  durationMs: number;
  error?: string;
}

export interface DataBankFolder {
  id: string;
  name: string;
  createdAt: number;
  system?: boolean;
}

export interface DataBankFileMeta {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  folderId: string;
  isVideo: boolean;
  isImage: boolean;
  isAudio: boolean;
  isPdf: boolean;
  sha256: string;
  sourcePeerName: string;
  sourceKind?: 'local-upload' | 'peer-transfer' | 'web-download';
  encrypted: boolean;
  encryptionAlgorithm: 'AES-256-GCM';
  createdAt: number;
  thumbnailDataUrl?: string;
  favorite?: boolean;
  lastOpenedAt?: number;
  durationSec?: number;
  tags?: string[];
  description?: string;
  isPrivateVault?: boolean;
  expiresAt?: number;
}

export interface BatteryTelemetry {
  supported: boolean;
  level: number | null;
  charging: boolean | null;
  chargingTime: number | null;
  dischargingTime: number | null;
}

export interface StorageEstimateInfo {
  usageBytes: number;
  quotaBytes: number;
  databankBytes: number;
  fileCount: number;
}

export type ChatChannelType = 'group' | 'direct' | 'emergency';
export type ChatPriority = 'normal' | 'emergency';
export type ChatTransport = 'webrtc' | 'mesh' | 'queued';

export interface ChatGeoPoint {
  lat: number;
  lon: number;
  accuracy: number;
}

export interface ChatGroup {
  id: string;
  name: string;
  roomId: string;
  createdById: string;
  createdByName: string;
  memberIds: string[];
  createdAt: number;
  system?: boolean;
}

export interface ChatMessage {
  id: string;
  channelId: string;
  channelType: ChatChannelType;
  targetPeerId?: string;
  senderId: string;
  senderName: string;
  text: string;
  priority: ChatPriority;
  transport: ChatTransport;
  coords?: ChatGeoPoint;
  createdAt: number;
  reactions?: Record<string, string[]>;
  audioDataUrl?: string;
  readBy?: string[];
}

export interface EmergencyContactCard {
  name: string;
  phone: string;
  relation: string;
  bloodGroup: string;
  medicalNotes: string;
}

export interface UserIdentityProfile {
  netbankId: string;
  displayName: string;
  statusMessage: string;
  avatarDataUrl?: string;
  shareGpsByDefault: boolean;
  shakeToConnect: boolean;
  emergencyContact: EmergencyContactCard;
}

export interface PairingInvite {
  code: string;
  roomId: string;
  createdBy: string;
  createdAt: number;
  expiresAt: number;
  revoked?: boolean;
}

export interface RelayRequest {
  id: string;
  fromPeerId: string;
  fromPeerName: string;
  relayPeerId: string;
  relayPeerName: string;
  toPeerId: string;
  toPeerName: string;
  fileName: string;
  fileSize: number;
  sha256: string;
  status: 'pending' | 'accepted' | 'declined' | 'forwarded' | 'completed';
  createdAt: number;
}

export type WhiteboardTool = 'pen' | 'eraser' | 'line' | 'rect' | 'circle' | 'text';

export interface WhiteboardAction {
  id: string;
  tool: WhiteboardTool;
  color: string;
  size: number;
  points: {x: number; y: number}[];
  text?: string;
  authorId: string;
  authorName: string;
  createdAt: number;
}

export interface PartyScoreEntry {
  peerId: string;
  peerName: string;
  score: number;
  game: 'quiz' | 'word' | 'number';
  updatedAt: number;
}

export interface WatchSyncState {
  sessionId: string;
  hostName: string;
  fileName: string;
  playing: boolean;
  currentTime: number;
  updatedAt: number;
}

export interface AudioPlaylist {
  id: string;
  name: string;
  fileIds: string[];
  createdAt: number;
}

export type HubCategory = 'group' | 'memory' | 'classroom' | 'event' | 'broadcast';

export interface HubPost {
  id: string;
  category: HubCategory;
  title: string;
  body: string;
  authorId: string;
  authorName: string;
  authorRole: 'admin' | 'member';
  tag?: string;
  attachmentName?: string;
  createdAt: number;
}

export interface SmartFileRequest {
  id: string;
  fromPeerId: string;
  fromPeerName: string;
  toPeerId: string;
  toPeerName: string;
  description: string;
  formatHint?: string;
  status: 'pending' | 'approved' | 'declined' | 'expired';
  expiresAt: number;
  createdAt: number;
}

export interface ScheduledTransferItem {
  id: string;
  targetPeerName: string;
  targetPeerId: string;
  fileName: string;
  fileSize: number;
  fileId?: string;
  status: 'queued' | 'ready' | 'sent' | 'cancelled';
  createdAt: number;
}

export interface ExchangeListing {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  ownerId: string;
  ownerName: string;
  note?: string;
  expiresAt: number;
  allowDownload: boolean;
  createdAt: number;
}

export interface SharedClipboardItem {
  id: string;
  fromPeerId: string;
  fromPeerName: string;
  text: string;
  sensitive?: boolean;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: number;
}

export interface OfflineContactCard {
  id: string;
  netbankId: string;
  name: string;
  phone?: string;
  email?: string;
  avatarDataUrl?: string;
  receivedAt?: number;
}

export interface WalkieVoicePacket {
  id: string;
  fromPeerId: string;
  fromPeerName: string;
  audioDataUrl: string;
  durationSec: number;
  createdAt: number;
}

export interface StudioPoll {
  id: string;
  question: string;
  options: {id: string; text: string; votes: string[]}[];
  authorId: string;
  authorName: string;
  createdAt: number;
}

export interface StudioNote {
  id: string;
  title: string;
  body: string;
  authorId: string;
  authorName: string;
  updatedAt: number;
}

export interface StudioTask {
  id: string;
  title: string;
  status: 'todo' | 'doing' | 'done';
  assignee?: string;
  authorId: string;
  authorName: string;
  updatedAt: number;
}

export interface ArcadeMovePacket {
  game: 'tictactoe';
  board: ('' | 'X' | 'O')[];
  turn: 'X' | 'O';
  winner: '' | 'X' | 'O' | 'draw';
  updatedBy: string;
  updatedAt: number;
}

export interface FeatureTrackEntry {
  id: string;
  module: string;
  name: string;
  status:
    | 'Completed and tested'
    | 'Implemented but not tested'
    | 'Partially implemented'
    | 'Not implemented';
  location: string;
  permissions: string;
  compatibility: string;
  tested: boolean;
  limitations: string;
}

export type AccentTheme = 'cyan' | 'emerald' | 'violet' | 'amber' | 'rose';
export type InterfaceDensity = 'comfortable' | 'compact';

export interface PersonalizationPrefs {
  accent: AccentTheme;
  density: InterfaceDensity;
  reducedAnimations: boolean;
  soundEffects: boolean;
  language: 'en' | 'hi';
  visibility: 'visible' | 'invisible';
  blockedPeerIds: string[];
  favouritePeerIds: string[];
  onboardingDone: boolean;
  vaultPinHash?: string;
  vaultPinSalt?: string;
  roomSafetyAdminOnlyUpload: boolean;
  autoExpiryHours: number;
  assistantEnabled?: boolean;
  hapticsEnabled?: boolean;
  themePreset?: ThemePreset;
  novaAutoGreet?: boolean;
}

export interface TranslationEntry {
  id: string;
  sourceLang: 'en' | 'hi';
  targetLang: 'en' | 'hi';
  sourceText: string;
  translatedText: string;
  mode: 'offline-dictionary' | 'partial-dictionary';
  createdAt: number;
}

export type AutomationTrigger =
  | 'file-received'
  | 'large-video'
  | 'peer-trusted'
  | 'transfer-completed'
  | 'daily-report'
  | 'expired-cleanup';

export type AutomationAction =
  | 'suggest-folder'
  | 'ask-confirmation'
  | 'notify-user'
  | 'mark-trusted'
  | 'log-report'
  | 'cleanup-expired';

export interface AutomationRule {
  id: string;
  name: string;
  trigger: AutomationTrigger;
  action: AutomationAction;
  targetFolder?: string;
  enabled: boolean;
  requiresConfirm: boolean;
  lastRunAt?: number;
  runCount: number;
}

export interface AutomationLogEntry {
  id: string;
  ruleId: string;
  ruleName: string;
  status: 'ok' | 'pending-confirm' | 'error';
  message: string;
  createdAt: number;
}

export interface SavedLocationPin {
  id: string;
  label: string;
  lat: number;
  lon: number;
  accuracy?: number;
  note?: string;
  favorite?: boolean;
  sharedBy?: string;
  expiresAt?: number;
  createdAt: number;
}

export interface SharePermissionPolicy {
  id: string;
  resourceName: string;
  accessLevel: 'view' | 'download' | 'edit';
  recipientName: string;
  expiresAt: number;
  requireApproval: boolean;
  revoked?: boolean;
  createdAt: number;
}

export interface BackupRecord {
  id: string;
  fileName: string;
  sizeBytes: number;
  encrypted: boolean;
  sha256: string;
  itemCounts: {
    filesMeta: number;
    rules: number;
    pins: number;
    translations: number;
  };
  createdAt: number;
}

export interface AppRuntimeErrorLog {
  id: string;
  message: string;
  source: string;
  createdAt: number;
}

export type ThemePreset = 'obsidian-red' | 'cyber-cyan' | 'phantom-violet';

export type BusinessCardTemplate = 'obsidian' | 'slate' | 'crimson' | 'emerald';

export interface BusinessCardVisibility {
  email: boolean;
  phone: boolean;
  portfolioUrl: boolean;
  linkedinUrl: boolean;
  company: boolean;
  skills: boolean;
}

export interface BusinessCardProfile {
  fullName: string;
  designation: string;
  company: string;
  skills: string;
  email: string;
  phone: string;
  portfolioUrl: string;
  linkedinUrl: string;
  netbankId: string;
  photoUrl?: string;
  template: BusinessCardTemplate;
  accentColor: string;
  backgroundStyle: 'solid' | 'gradient' | 'grid';
  visibility: BusinessCardVisibility;
}

export interface SavedBusinessCardContact {
  id: string;
  netbankId: string;
  fullName: string;
  designation?: string;
  company?: string;
  skills?: string;
  email?: string;
  phone?: string;
  portfolioUrl?: string;
  linkedinUrl?: string;
  template?: BusinessCardTemplate;
  accentColor?: string;
  favorite: boolean;
  receivedAt: number;
}

export interface GameRoomPlayer {
  id: string;
  name: string;
  ready: boolean;
}

export interface GameRoomSession {
  gameRoomId: string;
  gameId: 'chess' | 'tictactoe' | 'armwrestling' | 'taprace' | 'shootingduel' | 'whackamole';
  hostId: string;
  players: GameRoomPlayer[];
  state: Record<string, unknown>;
  updatedBy: string;
  updatedByName: string;
  updatedAt: number;
}

export interface GameInvitePacket {
  gameRoomId: string;
  gameId: 'chess' | 'tictactoe' | 'armwrestling' | 'taprace' | 'shootingduel' | 'whackamole';
  fromPeerId: string;
  fromPeerName: string;
  createdAt: number;
}

/* ============================================================================
 * OBSIDIAN EXPERIENCE HUB (Modules 1, 2, 5, 6, 7, 8)
 * ============================================================================ */

export type ExpModuleKind = 'escape' | 'pulse' | 'beat' | 'focus';

export interface ExpParticipant {
  id: string;
  name: string;
  role: string;
  connected: boolean;
  joinedAt: number;
  lastSeenAt: number;
}

export interface ExpRoomSession {
  roomCode: string;
  module: ExpModuleKind;
  hostId: string;
  participants: ExpParticipant[];
  state: Record<string, unknown>;
  version: number;
  updatedBy: string;
  updatedByName: string;
  updatedAt: number;
  serverTs: number;
}

export interface ExpInvitePacket {
  roomCode: string;
  module: ExpModuleKind;
  fromPeerId: string;
  fromPeerName: string;
  title?: string;
  createdAt: number;
}

export interface ExpRoomActionPacket {
  roomCode: string;
  module: ExpModuleKind;
  actionType: string;
  payload: Record<string, unknown>;
  fromPeerId: string;
  fromPeerName: string;
  serverTs: number;
}

export interface VisionHistoryEntry {
  id: string;
  imageThumbDataUrl: string;
  mimeType: string;
  question: string;
  answer: string;
  mode: 'online_ai' | 'local_metadata';
  createdAt: number;
  error?: string;
}

export interface EscapeRoomMatchRecord {
  id: string;
  scenarioId: string;
  scenarioTitle: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  players: string[];
  score: number;
  hintsUsed: number;
  durationSec: number;
  won: boolean;
  completedAt: number;
}

export type PulseWallMode = 'unified' | 'wave' | 'sync_art' | 'event';
export type PulseWallPreset = 'crimson_helix' | 'obsidian_prism' | 'cyber_horizon' | 'nova_pulse';

export type BeatLabInstrument = 'all' | 'drums' | 'synth' | 'bass' | 'fx';

export interface BeatLabComposition {
  id: string;
  name: string;
  bpm: number;
  swing: number;
  drumSteps: Record<string, boolean[]>;
  bassSteps: number[];
  synthPreset: 'sawtooth' | 'square' | 'triangle' | 'sine';
  createdAt: number;
  updatedAt: number;
}

export type FocusArenaMode = 'study' | 'work' | 'silent' | 'challenge';

export interface FocusArenaTask {
  id: string;
  title: string;
  done: boolean;
  assigneeName?: string;
  createdAt: number;
}

export interface FocusArenaHistoryEntry {
  id: string;
  roomCode?: string;
  mode: FocusArenaMode;
  durationMinutes: number;
  completed: boolean;
  participantsCount: number;
  tasksCompleted: number;
  goal?: string;
  finishedAt: number;
}

export type CommandChainActionType =
  | 'open_section'
  | 'show_tasks'
  | 'start_focus'
  | 'open_databank_filter'
  | 'create_folder'
  | 'list_pdfs'
  | 'switch_theme'
  | 'show_stats'
  | 'announce_nova';

export interface CommandChainAction {
  id: string;
  type: CommandChainActionType;
  label: string;
  params: Record<string, string | number | boolean>;
  requiresConfirmation?: boolean;
}

export type CommandChainCondition = 'none' | 'online_only' | 'battery_above_20' | 'has_peers';

export interface CommandChainWorkflow {
  id: string;
  name: string;
  description: string;
  triggerPhrase: string;
  enabled: boolean;
  condition: CommandChainCondition;
  actions: CommandChainAction[];
  isBuiltin?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface CommandChainRunLog {
  id: string;
  workflowId: string;
  workflowName: string;
  status: 'completed' | 'partial' | 'cancelled' | 'failed';
  steps: {
    actionId: string;
    label: string;
    status: 'completed' | 'skipped' | 'failed' | 'cancelled';
    detail: string;
  }[];
  startedAt: number;
  finishedAt: number;
}


