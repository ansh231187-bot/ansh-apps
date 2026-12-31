import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowLeftRight,
  Award,
  BadgeCheck,
  Bot,
  Building2,
  ClipboardCheck,
  Database,
  Film,
  Gamepad2,
  GitFork,
  HardDrive,
  HeartPulse,
  History,
  KeyRound,
  Languages,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  MapPin,
  Maximize2,
  Megaphone,
  Menu,
  MessageSquare,
  Minimize2,
  MonitorSmartphone,
  Moon,
  Music,
  Network,
  PenTool,
  QrCode,
  Radar,
  Radio,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCheck,
  Users,
  WifiOff,
  Workflow,
  X,
} from 'lucide-react';
import type {
  AppRuntimeErrorLog,
  ArcadeMovePacket,
  AudioPlaylist,
  AutomationLogEntry,
  AutomationRule,
  BackupRecord,
  BusinessCardProfile,
  ChatChannelType,
  ChatGeoPoint,
  ChatGroup,
  ChatMessage,
  ChatPriority,
  ChatTransport,
  ConnectedPeerMeta,
  DataBankFileMeta,
  DataBankFolder,
  ExchangeListing,
  ExpInvitePacket,
  ExpModuleKind,
  ExpRoomActionPacket,
  ExpRoomSession,
  FocusArenaMode,
  GameInvitePacket,
  GameRoomSession,
  HubPost,
  IncomingConnectionRequest,
  IncomingFileOffer,
  NavSection,
  OfflineContactCard,
  PairingInvite,
  PartyScoreEntry,
  PersonalizationPrefs,
  RelayRequest,
  SavedBusinessCardContact,
  SavedLocationPin,
  ScheduledTransferItem,
  SharePermissionPolicy,
  SharedClipboardItem,
  SmartFileRequest,
  StorageEstimateInfo,
  StudioNote,
  StudioPoll,
  StudioTask,
  ThemePreset,
  TransferCheckpoint,
  TransferHistoryEntry,
  TranslationEntry,
  UserIdentityProfile,
  WalkieVoicePacket,
  WatchSyncState,
  WhiteboardAction,
} from './types';
import {
  SYSTEM_FOLDERS,
  clearAllDataBankFiles,
  clearHistoryEntries,
  createCustomFolder,
  decryptDataBankFile,
  deleteCustomFolder,
  deleteDataBankFile,
  deleteTransferCheckpoint,
  getStorageStats,
  listCustomFolders,
  listDataBankFiles,
  listHistoryEntries,
  listTransferCheckpoints,
  markDataBankFileOpened,
  moveFileToFolder,
  renameDataBankFile,
  saveEncryptedFile,
  saveTransferCheckpoint,
  toggleFavoriteDataBankFile,
} from './services/databankService';
import {NetBankP2PEngine} from './services/p2pService';
import {useBatteryStatus, useOnlineStatus} from './hooks/useDeviceStatus';
import {
  captureVideoThumbnail,
  classifyMimeType,
  detectDeviceType,
  generateDefaultDeviceName,
  triggerSafeDownload,
} from './utils/format';
import {SplashScreen} from './components/SplashScreen';
import {NetBankLogoMark} from './components/BrandLogo';
import {PWAInstallButton} from './components/PWAInstallButton';
import {DashboardView} from './components/DashboardView';
import {AuthGate} from './components/AuthGate';
import {NovaFloatingOrb} from './components/NovaFloatingOrb';
const DataBankView = React.lazy(() => import('./components/DataBankView').then((m) => ({default: m.DataBankView})));
const OfflineFilesView = React.lazy(() => import('./components/OfflineFilesView').then((m) => ({default: m.OfflineFilesView})));
const NearbyView = React.lazy(() => import('./components/NearbyView').then((m) => ({default: m.NearbyView})));
const HistoryView = React.lazy(() => import('./components/HistoryView').then((m) => ({default: m.HistoryView})));
const StorageManagerView = React.lazy(() => import('./components/StorageManagerView').then((m) => ({default: m.StorageManagerView})));
const SettingsView = React.lazy(() => import('./components/SettingsView').then((m) => ({default: m.SettingsView})));
const TransfersView = React.lazy(() => import('./components/TransfersView').then((m) => ({default: m.TransfersView})));
const VideosView = React.lazy(() => import('./components/VideosView').then((m) => ({default: m.VideosView})));
const SecurityView = React.lazy(() => import('./components/SecurityView').then((m) => ({default: m.SecurityView})));
const ChatView = React.lazy(() => import('./components/ChatView').then((m) => ({default: m.ChatView})));
const UniverseView = React.lazy(() => import('./components/UniverseView').then((m) => ({default: m.UniverseView})));
const IdentityQRView = React.lazy(() => import('./components/IdentityQRView').then((m) => ({default: m.IdentityQRView})));
const WhiteboardView = React.lazy(() => import('./components/WhiteboardView').then((m) => ({default: m.WhiteboardView})));
const PartyView = React.lazy(() => import('./components/PartyView').then((m) => ({default: m.PartyView})));
const WatchTogetherView = React.lazy(() => import('./components/WatchTogetherView').then((m) => ({default: m.WatchTogetherView})));
const MusicView = React.lazy(() => import('./components/MusicView').then((m) => ({default: m.MusicView})));
const RelayView = React.lazy(() => import('./components/RelayView').then((m) => ({default: m.RelayView})));
const HubsView = React.lazy(() => import('./components/HubsView').then((m) => ({default: m.HubsView})));
const ExchangeView = React.lazy(() => import('./components/ExchangeView').then((m) => ({default: m.ExchangeView})));
const WalkieView = React.lazy(() => import('./components/WalkieView').then((m) => ({default: m.WalkieView})));
const StudioView = React.lazy(() => import('./components/StudioView').then((m) => ({default: m.StudioView})));
const ArcadeView = React.lazy(() => import('./components/ArcadeView').then((m) => ({default: m.ArcadeView})));
const CreatorView = React.lazy(() => import('./components/CreatorView').then((m) => ({default: m.CreatorView})));
const AchievementsView = React.lazy(() => import('./components/AchievementsView').then((m) => ({default: m.AchievementsView})));
const FeatureTrackerView = React.lazy(() => import('./components/FeatureTrackerView').then((m) => ({default: m.FeatureTrackerView})));
const AssistantView = React.lazy(() => import('./components/AssistantView').then((m) => ({default: m.AssistantView})));
const TranslatorView = React.lazy(() => import('./components/TranslatorView').then((m) => ({default: m.TranslatorView})));
const PCBridgeView = React.lazy(() => import('./components/PCBridgeView').then((m) => ({default: m.PCBridgeView})));
const NetworkDoctorView = React.lazy(() => import('./components/NetworkDoctorView').then((m) => ({default: m.NetworkDoctorView})));
const AutomationView = React.lazy(() => import('./components/AutomationView').then((m) => ({default: m.AutomationView})));
const ExplorerView = React.lazy(() => import('./components/ExplorerView').then((m) => ({default: m.ExplorerView})));
const PermissionsView = React.lazy(() => import('./components/PermissionsView').then((m) => ({default: m.PermissionsView})));
const WidgetsView = React.lazy(() => import('./components/WidgetsView').then((m) => ({default: m.WidgetsView})));
const BackupView = React.lazy(() => import('./components/BackupView').then((m) => ({default: m.BackupView})));
const DeviceHealthView = React.lazy(() => import('./components/DeviceHealthView').then((m) => ({default: m.DeviceHealthView})));
const AccountView = React.lazy(() => import('./components/AccountView').then((m) => ({default: m.AccountView})));
const BusinessCardView = React.lazy(() => import('./components/BusinessCardView').then((m) => ({default: m.BusinessCardView})));
const ContactsView = React.lazy(() => import('./components/ContactsView').then((m) => ({default: m.ContactsView})));
const NovaView = React.lazy(() => import('./components/NovaView').then((m) => ({default: m.NovaView})));
const NovaArcadeView = React.lazy(() => import('./components/NovaArcadeView').then((m) => ({default: m.NovaArcadeView})));
const ExperienceHubView = React.lazy(() => import('./components/ExperienceHubView').then((m) => ({default: m.ExperienceHubView})));
const NovaVisionView = React.lazy(() => import('./components/experience/NovaVisionView').then((m) => ({default: m.NovaVisionView})));
const EscapeRoomView = React.lazy(() => import('./components/experience/EscapeRoomView').then((m) => ({default: m.EscapeRoomView})));
const PulseWallView = React.lazy(() => import('./components/experience/PulseWallView').then((m) => ({default: m.PulseWallView})));
const BeatLabView = React.lazy(() => import('./components/experience/BeatLabView').then((m) => ({default: m.BeatLabView})));
const FocusArenaView = React.lazy(() => import('./components/experience/FocusArenaView').then((m) => ({default: m.FocusArenaView})));
const CommandChainsView = React.lazy(() => import('./components/experience/CommandChainsView').then((m) => ({default: m.CommandChainsView})));
const Campus3DView = React.lazy(() =>
  import('./components/campus/Campus3DView').then((m) => ({default: m.Campus3DView})),
);
import type {CampusActionCommand} from './campus/campusTypes';
import {loadNovaVoicePrefs, speakNovaText} from './utils/novaVoice';
import {loadCommandChains} from './utils/novaCommandChains';
import {auth, testConnection} from './lib/firebase';
import {
  type AccountProfile,
  type GameStat,
  type NovaGameId,
  loadLocalGameStats,
  loadTrustedAccountCache,
  logoutAccount,
  recordGameResult,
  subscribeAuth,
  syncVerifiedProfile,
} from './services/authService';
import {CommandSearchModal} from './components/CommandSearchModal';
import {OnboardingModal} from './components/OnboardingModal';
import {
  ConnectionConsentModal,
  FileConsentModal,
  FilePreviewModal,
} from './components/ConsentModals';

interface NavItem {
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: React.FC<{className?: string}>;
}

const PRIMARY_NAV_ITEMS: NavItem[] = [
  {id: 'dashboard', label: 'Command Centre', shortLabel: 'Home', icon: LayoutDashboard},
  {id: 'nearby', label: 'Nearby Devices', shortLabel: 'Nearby', icon: Radar},
  {id: 'universe', label: 'OBSIDIAN X Universe', shortLabel: 'Universe', icon: Network},
  {id: 'exchange', label: 'Exchange & Queue', shortLabel: 'Exchange', icon: ArrowLeftRight},
  {id: 'chat', label: 'Messenger & SOS', shortLabel: 'Chat', icon: MessageSquare},
  {id: 'walkie', label: 'Walkie & Clipboard', shortLabel: 'Walkie', icon: Radio},
  {id: 'identity', label: 'QR & Identity', shortLabel: 'QR & ID', icon: QrCode},
  {id: 'relay', label: 'OBSIDIAN X Relay', shortLabel: 'Relay', icon: GitFork},
];

const SOCIAL_NAV_ITEMS: NavItem[] = [
  {id: 'studio', label: 'Live Studio', shortLabel: 'Studio', icon: Layers},
  {id: 'whiteboard', label: 'Whiteboard', shortLabel: 'Board', icon: PenTool},
  {id: 'creator', label: 'Creator Studio', shortLabel: 'Creator', icon: Sparkles},
  {id: 'watch', label: 'Watch Together', shortLabel: 'Watch', icon: Film},
  {id: 'music', label: 'Music Exchange', shortLabel: 'Music', icon: Music},
  {id: 'hubs', label: 'Classroom & Hubs', shortLabel: 'Hubs', icon: Megaphone},
];

const TOOL_NAV_ITEMS: NavItem[] = [
  {id: 'databank', label: 'My Data Bank', shortLabel: 'Data Bank', icon: Database},
  {id: 'offline', label: 'Offline Files', shortLabel: 'Offline', icon: WifiOff},
  {id: 'transfers', label: 'Transfers Queue', shortLabel: 'Transfers', icon: ArrowLeftRight},
  {id: 'videos', label: 'Video Sharing', shortLabel: 'Videos', icon: Film},
  {id: 'history', label: 'Transfer History', shortLabel: 'History', icon: History},
  {id: 'storage', label: 'Storage Manager', shortLabel: 'Storage', icon: HardDrive},
  {id: 'security', label: 'Security & Keys', shortLabel: 'Security', icon: ShieldCheck},
  {id: 'achievements', label: 'Achievements 2.0', shortLabel: 'Badges', icon: Award},
  {id: 'tracker', label: 'Feature Tracker', shortLabel: 'Tracker', icon: ClipboardCheck},
  {id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings},
];

const X_NAV_ITEMS: NavItem[] = [
  {id: 'assistant', label: 'AI Assistant', shortLabel: 'Assistant', icon: Bot},
  {id: 'translator', label: 'Translator', shortLabel: 'Translate', icon: Languages},
  {id: 'pcbridge', label: 'PC Bridge', shortLabel: 'PC Bridge', icon: MonitorSmartphone},
  {id: 'doctor', label: 'Network Doctor', shortLabel: 'Doctor', icon: Activity},
  {id: 'automation', label: 'Automation Studio', shortLabel: 'Automate', icon: Workflow},
  {id: 'explorer', label: 'Explorer & Pins', shortLabel: 'Explorer', icon: MapPin},
  {id: 'permissions', label: 'Permissions', shortLabel: 'Perms', icon: KeyRound},
  {id: 'widgets', label: 'Home Widgets', shortLabel: 'Widgets', icon: LayoutGrid},
  {id: 'backup', label: 'Smart Backup', shortLabel: 'Backup', icon: Archive},
  {id: 'health', label: 'Device Health', shortLabel: 'Health', icon: HeartPulse},
];

const OBSIDIAN_NAV_ITEMS: NavItem[] = [
  {id: 'campus3d', label: 'NIU 3D Campus', shortLabel: 'Campus', icon: Building2},
  {id: 'nova', label: 'NOVA Assistant', shortLabel: 'NOVA', icon: Sparkles},
  {id: 'experiencehub', label: 'Experience Hub', shortLabel: 'Hub', icon: LayoutGrid},
  {id: 'novaarcade', label: 'NOVA Arcade', shortLabel: 'Games', icon: Gamepad2},
  {id: 'businesscard', label: 'My Business Card', shortLabel: 'Card', icon: BadgeCheck},
  {id: 'contacts', label: 'Contacts', shortLabel: 'Contacts', icon: Users},
  {id: 'account', label: 'Account & PIN', shortLabel: 'Account', icon: UserCheck},
];

const ALL_NAV_ITEMS = [
  ...OBSIDIAN_NAV_ITEMS,
  ...PRIMARY_NAV_ITEMS,
  ...X_NAV_ITEMS,
  ...SOCIAL_NAV_ITEMS,
  ...TOOL_NAV_ITEMS,
];
const MOBILE_PRIMARY_TABS: NavSection[] = ['dashboard', 'databank', 'chat', 'nearby'];

function loadStoredProfile(fallbackName: string): UserIdentityProfile {
  try {
    const raw = localStorage.getItem('netbank_profile_v3');
    if (raw) {
      const p = JSON.parse(raw) as Partial<UserIdentityProfile>;
      if (p && typeof p.netbankId === 'string') {
        return {
          netbankId: p.netbankId,
          displayName: typeof p.displayName === 'string' && p.displayName.trim() ? p.displayName : fallbackName,
          statusMessage: typeof p.statusMessage === 'string' ? p.statusMessage : 'Ready for offline sharing',
          avatarDataUrl: typeof p.avatarDataUrl === 'string' ? p.avatarDataUrl : undefined,
          shareGpsByDefault: Boolean(p.shareGpsByDefault),
          shakeToConnect: Boolean(p.shakeToConnect),
          emergencyContact: {
            name: p.emergencyContact?.name || '',
            phone: p.emergencyContact?.phone || '',
            relation: p.emergencyContact?.relation || '',
            bloodGroup: p.emergencyContact?.bloodGroup || '',
            medicalNotes: p.emergencyContact?.medicalNotes || '',
          },
        };
      }
    }
  } catch {
    // ignore
  }
  const generatedId = `NB-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const created: UserIdentityProfile = {
    netbankId: generatedId,
    displayName: fallbackName,
    statusMessage: 'Ready for offline sharing',
    shareGpsByDefault: false,
    shakeToConnect: false,
    emergencyContact: {name: '', phone: '', relation: '', bloodGroup: '', medicalNotes: ''},
  };
  try {
    localStorage.setItem('netbank_profile_v3', JSON.stringify(created));
  } catch {
    // ignore
  }
  return created;
}

function loadStoredPlaylists(): AudioPlaylist[] {
  try {
    const raw = localStorage.getItem('netbank_playlists_v3');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadStoredInvites(): PairingInvite[] {
  try {
    const raw = localStorage.getItem('netbank_invites_v3');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadStoredChatGroups(): ChatGroup[] {
  try {
    const raw = localStorage.getItem('netbank_chat_groups');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (g): g is ChatGroup =>
        Boolean(g) &&
        typeof g === 'object' &&
        typeof g.id === 'string' &&
        typeof g.name === 'string' &&
        Array.isArray(g.memberIds),
    );
  } catch {
    return [];
  }
}

function loadStoredChatMessages(): ChatMessage[] {
  try {
    const raw = localStorage.getItem('netbank_chat_messages');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (m): m is ChatMessage =>
        Boolean(m) &&
        typeof m === 'object' &&
        typeof m.id === 'string' &&
        typeof m.channelId === 'string' &&
        typeof m.text === 'string',
    );
  } catch {
    return [];
  }
}

function getInitialTheme(): 'dark' | 'light' {
  try {
    const saved = localStorage.getItem('netbank_theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  return 'dark';
}

function getInitialDeviceName(): string {
  try {
    const stored = localStorage.getItem('netbank_device_name');
    if (stored && stored.trim()) return stored.trim();
    const generated = generateDefaultDeviceName();
    localStorage.setItem('netbank_device_name', generated);
    return generated;
  } catch {
    return generateDefaultDeviceName();
  }
}

function getInitialRoomId(): string {
  try {
    const urlRoom = new URLSearchParams(window.location.search).get('room');
    if (urlRoom) {
      const cleaned = urlRoom.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16);
      if (cleaned.length >= 3) {
        localStorage.setItem('netbank_room_id', cleaned);
        return cleaned;
      }
    }
    const stored = localStorage.getItem('netbank_room_id');
    if (stored && stored.length >= 3) return stored;
  } catch {
    // ignore
  }
  return 'LOCAL-MESH';
}

const DEFAULT_PREFS_V4: PersonalizationPrefs = {
  accent: 'cyan',
  density: 'comfortable',
  reducedAnimations: false,
  soundEffects: true,
  language: 'en',
  visibility: 'visible',
  blockedPeerIds: [],
  favouritePeerIds: [],
  onboardingDone: false,
  roomSafetyAdminOnlyUpload: false,
  autoExpiryHours: 6,
  assistantEnabled: true,
  hapticsEnabled: true,
  themePreset: 'obsidian-red',
  novaAutoGreet: true,
};

function loadPrefsV4(): PersonalizationPrefs {
  try {
    const raw = localStorage.getItem('netbank_prefs_v4');
    if (raw) {
      return {...DEFAULT_PREFS_V4, ...(JSON.parse(raw) as Partial<PersonalizationPrefs>)};
    }
  } catch {
    // ignore
  }
  return DEFAULT_PREFS_V4;
}

function loadScheduledQueue(): ScheduledTransferItem[] {
  try {
    const raw = localStorage.getItem('netbank_scheduled_v4');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadStoredArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [theme, setTheme] = useState<'dark' | 'light'>(getInitialTheme);
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [showCommandSearch, setShowCommandSearch] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [prefs, setPrefs] = useState<PersonalizationPrefs>(loadPrefsV4);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showMobileMenu) setShowMobileMenu(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showMobileMenu]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } else if (document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if blocked by browser/iframe policy
    }
  }, []);

  const [authReady, setAuthReady] = useState(false);
  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState<string | null>(null);
  const [offlineUnlocked, setOfflineUnlocked] = useState(false);
  const [cachedAccount, setCachedAccount] = useState<AccountProfile | null>(() => loadTrustedAccountCache());
  const [activeGameId, setActiveGameId] = useState<NovaGameId | null>(null);
  const [pendingCampusCommand, setPendingCampusCommand] = useState<CampusActionCommand | null>(null);
  const [gameStats, setGameStats] = useState<Record<NovaGameId, GameStat>>(() => loadLocalGameStats());
  const [gameRoomSession, setGameRoomSession] = useState<GameRoomSession | null>(null);
  const [gameInvite, setGameInvite] = useState<GameInvitePacket | null>(null);
  const [expSessions, setExpSessions] = useState<Partial<Record<ExpModuleKind, ExpRoomSession>>>({});
  const [expInvite, setExpInvite] = useState<ExpInvitePacket | null>(null);
  const [expLastAction, setExpLastAction] = useState<ExpRoomActionPacket | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [focusPreset, setFocusPreset] = useState<{minutes?: number; mode?: FocusArenaMode}>({});
  const [savedContacts, setSavedContacts] = useState<SavedBusinessCardContact[]>(() =>
    loadStoredArray<SavedBusinessCardContact>('netbank_saved_contacts_x'),
  );
  const [businessCard, setBusinessCard] = useState<BusinessCardProfile>(() => {
    try {
      const raw = localStorage.getItem('netbank_business_card_x');
      if (raw) return JSON.parse(raw) as BusinessCardProfile;
    } catch {
      // ignore
    }
    return {
      fullName: '',
      designation: '',
      company: '',
      skills: '',
      email: '',
      phone: '',
      portfolioUrl: '',
      linkedinUrl: '',
      netbankId: '',
      template: 'obsidian',
      accentColor: '#FF174F',
      backgroundStyle: 'gradient',
      visibility: {
        email: true,
        phone: false,
        portfolioUrl: true,
        linkedinUrl: true,
        company: true,
        skills: true,
      },
    };
  });

  const [selfId, setSelfId] = useState<string>('local');
  const [selfName, setSelfName] = useState<string>(getInitialDeviceName);
  const [roomId, setRoomId] = useState<string>(getInitialRoomId);
  const [lanAddresses, setLanAddresses] = useState<string[]>([]);
  const [signalingState, setSignalingState] = useState<'connecting' | 'online' | 'offline'>('connecting');

  const [peers, setPeers] = useState<ConnectedPeerMeta[]>([]);
  const [incomingConn, setIncomingConn] = useState<IncomingConnectionRequest | null>(null);
  const [incomingOffer, setIncomingOffer] = useState<IncomingFileOffer | null>(null);

  const [chatGroups, setChatGroups] = useState<ChatGroup[]>(loadStoredChatGroups);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(loadStoredChatMessages);
  const [unreadChat, setUnreadChat] = useState(0);
  const [sosBanner, setSosBanner] = useState<ChatMessage | null>(null);

  const [profile, setProfile] = useState<UserIdentityProfile>(() => loadStoredProfile(getInitialDeviceName()));
  const [invites, setInvites] = useState<PairingInvite[]>(loadStoredInvites);
  const [playlists, setPlaylists] = useState<AudioPlaylist[]>(loadStoredPlaylists);
  const [whiteboardActions, setWhiteboardActions] = useState<WhiteboardAction[]>([]);
  const [partyScores, setPartyScores] = useState<PartyScoreEntry[]>([]);
  const [watchState, setWatchState] = useState<WatchSyncState | null>(null);
  const [hubPosts, setHubPosts] = useState<HubPost[]>([]);
  const [relayRequests, setRelayRequests] = useState<RelayRequest[]>([]);
  const [exchangeListings, setExchangeListings] = useState<ExchangeListing[]>([]);
  const [fileRequests, setFileRequests] = useState<SmartFileRequest[]>([]);
  const [scheduledQueue, setScheduledQueue] = useState<ScheduledTransferItem[]>(loadScheduledQueue);
  const [voicePackets, setVoicePackets] = useState<WalkieVoicePacket[]>([]);
  const [clipboardItems, setClipboardItems] = useState<SharedClipboardItem[]>([]);
  const [contactCards, setContactCards] = useState<OfflineContactCard[]>([]);
  const [studioPolls, setStudioPolls] = useState<StudioPoll[]>([]);
  const [studioNotes, setStudioNotes] = useState<StudioNote[]>([]);
  const [studioTasks, setStudioTasks] = useState<StudioTask[]>([]);
  const [arcadeState, setArcadeState] = useState<ArcadeMovePacket | null>(null);

  const [translations, setTranslations] = useState<TranslationEntry[]>(() =>
    loadStoredArray<TranslationEntry>('netbank_translations_x'),
  );
  const [automationRules, setAutomationRules] = useState<AutomationRule[]>(() =>
    loadStoredArray<AutomationRule>('netbank_automation_rules_x'),
  );
  const [automationLogs, setAutomationLogs] = useState<AutomationLogEntry[]>(() =>
    loadStoredArray<AutomationLogEntry>('netbank_automation_logs_x'),
  );
  const [savedPins, setSavedPins] = useState<SavedLocationPin[]>(() =>
    loadStoredArray<SavedLocationPin>('netbank_explorer_pins_x'),
  );
  const [sharePolicies, setSharePolicies] = useState<SharePermissionPolicy[]>(() =>
    loadStoredArray<SharePermissionPolicy>('netbank_share_policies_x'),
  );
  const [backupRecords, setBackupRecords] = useState<BackupRecord[]>(() =>
    loadStoredArray<BackupRecord>('netbank_backup_records_x'),
  );
  const [errorLogs, setErrorLogs] = useState<AppRuntimeErrorLog[]>([]);

  const [transfers, setTransfers] = useState<TransferCheckpoint[]>([]);
  const [history, setHistory] = useState<TransferHistoryEntry[]>([]);
  const [files, setFiles] = useState<DataBankFileMeta[]>([]);
  const [customFolders, setCustomFolders] = useState<DataBankFolder[]>([]);
  const [storage, setStorage] = useState<StorageEstimateInfo>({
    usageBytes: 0,
    quotaBytes: 0,
    databankBytes: 0,
    fileCount: 0,
  });

  const [previewFile, setPreviewFile] = useState<DataBankFileMeta | null>(null);
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const engineRef = useRef<NetBankP2PEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const activeNavRef = useRef<NavSection>(activeNav);
  const selfIdRef = useRef<string>(selfId);
  useEffect(() => {
    activeNavRef.current = activeNav;
    if (activeNav === 'chat') {
      setUnreadChat(0);
    }
  }, [activeNav]);
  useEffect(() => {
    selfIdRef.current = selfId;
  }, [selfId]);

  useEffect(() => {
    try {
      localStorage.setItem('netbank_chat_groups', JSON.stringify(chatGroups.slice(0, 64)));
    } catch {
      // ignore storage limit
    }
  }, [chatGroups]);

  useEffect(() => {
    try {
      localStorage.setItem('netbank_chat_messages', JSON.stringify(chatMessages.slice(-200)));
    } catch {
      // ignore storage limit
    }
  }, [chatMessages]);

  useEffect(() => {
    try {
      localStorage.setItem('netbank_profile_v3', JSON.stringify(profile));
    } catch {
      // ignore
    }
  }, [profile]);

  useEffect(() => {
    try {
      localStorage.setItem('netbank_playlists_v3', JSON.stringify(playlists));
    } catch {
      // ignore
    }
  }, [playlists]);

  useEffect(() => {
    try {
      localStorage.setItem('netbank_invites_v3', JSON.stringify(invites.slice(0, 20)));
    } catch {
      // ignore
    }
  }, [invites]);

  useEffect(() => {
    try {
      localStorage.setItem('netbank_prefs_v4', JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs]);

  useEffect(() => {
    try {
      localStorage.setItem('netbank_scheduled_v4', JSON.stringify(scheduledQueue.slice(0, 40)));
    } catch {
      // ignore
    }
  }, [scheduledQueue]);

  useEffect(() => {
    try {
      localStorage.setItem('netbank_translations_x', JSON.stringify(translations.slice(0, 100)));
    } catch {
      // ignore
    }
  }, [translations]);

  useEffect(() => {
    try {
      localStorage.setItem('netbank_automation_rules_x', JSON.stringify(automationRules.slice(0, 50)));
    } catch {
      // ignore
    }
  }, [automationRules]);

  useEffect(() => {
    try {
      localStorage.setItem('netbank_automation_logs_x', JSON.stringify(automationLogs.slice(0, 80)));
    } catch {
      // ignore
    }
  }, [automationLogs]);

  useEffect(() => {
    try {
      localStorage.setItem('netbank_explorer_pins_x', JSON.stringify(savedPins.slice(0, 150)));
    } catch {
      // ignore
    }
  }, [savedPins]);

  useEffect(() => {
    try {
      localStorage.setItem('netbank_share_policies_x', JSON.stringify(sharePolicies.slice(0, 80)));
    } catch {
      // ignore
    }
  }, [sharePolicies]);

  useEffect(() => {
    try {
      localStorage.setItem('netbank_backup_records_x', JSON.stringify(backupRecords.slice(0, 30)));
    } catch {
      // ignore
    }
  }, [backupRecords]);

  useEffect(() => {
    const onWinError = (event: ErrorEvent) => {
      if (!event.message) return;
      setErrorLogs((prev) =>
        [
          {
            id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            message: event.message,
            source: event.filename ? event.filename.split('/').pop() || 'app' : 'runtime',
            createdAt: Date.now(),
          },
          ...prev,
        ].slice(0, 30),
      );
    };
    window.addEventListener('error', onWinError);
    return () => window.removeEventListener('error', onWinError);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandSearch((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const battery = useBatteryStatus();
  const isOnline = useOnlineStatus();

  // Sync Tailwind v4 `.dark` class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('netbank_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Sync Obsidian Red / Cyber Cyan / Phantom Violet preset
  useEffect(() => {
    document.documentElement.setAttribute('data-preset', prefs.themePreset || 'obsidian-red');
  }, [prefs.themePreset]);

  // Persist Business Card & Saved Contacts locally
  useEffect(() => {
    try {
      localStorage.setItem('netbank_business_card_x', JSON.stringify(businessCard));
    } catch {
      // ignore
    }
  }, [businessCard]);

  useEffect(() => {
    try {
      localStorage.setItem('netbank_saved_contacts_x', JSON.stringify(savedContacts.slice(0, 100)));
    } catch {
      // ignore
    }
  }, [savedContacts]);

  // Firebase Auth listener + initial non-blocking connection check
  useEffect(() => {
    void testConnection();
    const safetyTimer = window.setTimeout(() => {
      setAuthReady(true);
    }, 2200);
    const unsub = subscribeAuth((user) => {
      window.clearTimeout(safetyTimer);
      if (!user) {
        setAccount(null);
        setPendingVerifyEmail(null);
        setCachedAccount(loadTrustedAccountCache());
        setAuthReady(true);
        return;
      }
      if (!user.emailVerified) {
        setAccount(null);
        setPendingVerifyEmail(user.email || 'your email');
        setAuthReady(true);
        return;
      }
      setPendingVerifyEmail(null);
      const cached = loadTrustedAccountCache();
      if (cached && cached.uid === user.uid) {
        setAccount(cached);
        setCachedAccount(cached);
        setAuthReady(true);
      }
      void syncVerifiedProfile(user)
        .then((prof) => {
          setAccount(prof);
          setCachedAccount(prof);
          setOfflineUnlocked(false);
          setBusinessCard((prev) => ({
            ...prev,
            fullName: prev.fullName || prof.fullName,
            email: prev.email || prof.email,
            netbankId: prev.netbankId || prof.netbankId,
            photoUrl: prev.photoUrl || prof.photoUrl,
          }));
          setAuthReady(true);
        })
        .catch(() => {
          const fallback = loadTrustedAccountCache();
          if (fallback) setAccount(fallback);
          setAuthReady(true);
        });
    });
    return () => {
      window.clearTimeout(safetyTimer);
      unsub();
    };
  }, []);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3600);
  }, []);

  const refreshStorage = useCallback(async (currentFiles: DataBankFileMeta[]) => {
    const est = await getStorageStats(currentFiles);
    setStorage(est);
  }, []);

  // Hydrate persistent encrypted DataBank, folders, history, and transfer checkpoints
  useEffect(() => {
    let active = true;
    async function hydrate() {
      try {
        const [loadedFiles, loadedFolders, loadedHistory, loadedCheckpoints] = await Promise.all([
          listDataBankFiles(),
          listCustomFolders(),
          listHistoryEntries(),
          listTransferCheckpoints(),
        ]);
        if (!active) return;

        const normalizedCheckpoints: TransferCheckpoint[] = [];
        for (const cp of loadedCheckpoints) {
          if (cp.status === 'transferring' || cp.status === 'pending' || cp.status === 'verifying') {
            const pausedCp: TransferCheckpoint = {
              ...cp,
              status: 'paused',
              speedBytesPerSec: 0,
              error: 'Session restarted. Checkpoint preserved.',
            };
            await saveTransferCheckpoint(pausedCp);
            normalizedCheckpoints.push(pausedCp);
          } else {
            normalizedCheckpoints.push(cp);
          }
        }

        setFiles(loadedFiles);
        setCustomFolders(loadedFolders);
        setHistory(loadedHistory);
        setTransfers(normalizedCheckpoints);
        await refreshStorage(loadedFiles);
      } catch {
        notify('Local encrypted storage is initializing.');
      }
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, [notify, refreshStorage]);

  // Start real WebSocket + WebRTC P2P engine
  useEffect(() => {
    const engine = new NetBankP2PEngine({
      deviceName: selfName,
      deviceType: detectDeviceType(),
      roomId,
      callbacks: {
        onSignalingState: setSignalingState,
        onSelfInfo: (self, lan) => {
          setSelfId(self.id);
          setSelfName(self.name);
          setRoomId(self.roomId);
          setLanAddresses(lan);
        },
        onPeersChanged: setPeers,
        onIncomingConnection: setIncomingConn,
        onIncomingFileOffer: setIncomingOffer,
        onChatSync: (syncGroups, syncMessages) => {
          if (syncGroups.length > 0) {
            setChatGroups((prev) => {
              const map = new Map(prev.map((g) => [g.id, g]));
              for (const g of syncGroups) map.set(g.id, g);
              return Array.from(map.values()).sort((a, b) => a.createdAt - b.createdAt);
            });
          }
          if (syncMessages.length > 0) {
            setChatMessages((prev) => {
              const map = new Map(prev.map((m) => [m.id, m]));
              for (const m of syncMessages) {
                const existing = map.get(m.id);
                if (!existing || existing.transport === 'queued') {
                  map.set(m.id, m);
                }
              }
              return Array.from(map.values())
                .sort((a, b) => a.createdAt - b.createdAt)
                .slice(-200);
            });
          }
        },
        onChatGroupCreated: (group) => {
          setChatGroups((prev) => {
            if (prev.some((g) => g.id === group.id)) return prev;
            return [...prev, group];
          });
        },
        onChatMessage: (message) => {
          let isNew = false;
          setChatMessages((prev) => {
            const idx = prev.findIndex((m) => m.id === message.id);
            if (idx !== -1) {
              if (prev[idx].transport === 'queued' && message.transport !== 'queued') {
                const next = [...prev];
                next[idx] = {...prev[idx], transport: message.transport};
                return next;
              }
              return prev;
            }
            isNew = true;
            return [...prev, message].sort((a, b) => a.createdAt - b.createdAt).slice(-200);
          });
          if (isNew && message.senderId !== selfIdRef.current) {
            if (activeNavRef.current !== 'chat') {
              setUnreadChat((c) => c + 1);
            }
            if (message.priority === 'emergency' || message.channelType === 'emergency') {
              setSosBanner(message);
            }
          }
        },
        onChatAck: (messageId, transport: ChatTransport) => {
          setChatMessages((prev) =>
            prev.map((m) => (m.id === messageId && m.transport === 'queued' ? {...m, transport} : m)),
          );
        },
        onChatReaction: (messageId, reactions) => {
          setChatMessages((prev) =>
            prev.map((m) => (m.id === messageId ? {...m, reactions} : m)),
          );
        },
        onChatDeleted: (messageId) => {
          setChatMessages((prev) => prev.filter((m) => m.id !== messageId));
        },
        onWhiteboardSync: (actions) => setWhiteboardActions(actions),
        onWhiteboardAction: (action) => {
          setWhiteboardActions((prev) =>
            prev.some((a) => a.id === action.id) ? prev : [...prev, action].slice(-400),
          );
        },
        onWhiteboardClear: () => setWhiteboardActions([]),
        onWhiteboardUndo: (actionId) => {
          setWhiteboardActions((prev) => prev.filter((a) => a.id !== actionId));
        },
        onPartySync: (scores) => setPartyScores(scores),
        onPartyScore: (entry) => {
          setPartyScores((prev) => [entry, ...prev].slice(0, 60));
        },
        onWatchSync: (state) => setWatchState(state),
        onHubSync: (posts) => setHubPosts(posts),
        onHubPost: (post) => {
          setHubPosts((prev) =>
            prev.some((p) => p.id === post.id) ? prev : [post, ...prev].slice(0, 120),
          );
        },
        onHubDeleted: (postId) => {
          setHubPosts((prev) => prev.filter((p) => p.id !== postId));
        },
        onRelayInvite: (req) => {
          setRelayRequests((prev) => [req, ...prev.filter((r) => r.id !== req.id)]);
          notify(`Relay request from ${req.fromPeerName} for "${req.fileName}".`);
        },
        onRelayUpdate: (id, status, relayPeerName) => {
          setRelayRequests((prev) =>
            prev.map((r) => (r.id === id ? {...r, status} : r)),
          );
          notify(`${relayPeerName} ${status} your relay request.`);
        },
        onExchangeSync: (items) => setExchangeListings(items),
        onExchangePost: (item) => {
          setExchangeListings((prev) => [item, ...prev.filter((x) => x.id !== item.id)]);
        },
        onExchangeDeleted: (itemId) => {
          setExchangeListings((prev) => prev.filter((x) => x.id !== itemId));
        },
        onFileRequest: (req) => {
          setFileRequests((prev) => [req, ...prev.filter((r) => r.id !== req.id)]);
          notify(`File request from ${req.fromPeerName}: ${req.description}`);
        },
        onFileRequestUpdate: (id, status, peerName) => {
          setFileRequests((prev) => prev.map((r) => (r.id === id ? {...r, status} : r)));
          notify(`${peerName} ${status} your file request.`);
        },
        onClipboardReceive: (item) => {
          setClipboardItems((prev) => [item, ...prev.filter((c) => c.id !== item.id)].slice(0, 40));
          notify(`Shared clipboard snippet from ${item.fromPeerName}.`);
        },
        onContactReceive: (card) => {
          setContactCards((prev) => [card, ...prev.filter((c) => c.id !== card.id)].slice(0, 50));
          notify(`Received contact card from ${card.name}.`);
        },
        onWalkieVoice: (packet) => {
          setVoicePackets((prev) => [packet, ...prev.filter((v) => v.id !== packet.id)].slice(0, 25));
          notify(`Voice clip from ${packet.fromPeerName}.`);
        },
        onStudioSync: ({polls, notes, tasks}) => {
          setStudioPolls(polls);
          setStudioNotes(notes);
          setStudioTasks(tasks);
        },
        onStudioPollUpsert: (poll) => {
          setStudioPolls((prev) => {
            const idx = prev.findIndex((p) => p.id === poll.id);
            if (idx === -1) return [poll, ...prev];
            const next = [...prev];
            next[idx] = poll;
            return next;
          });
        },
        onStudioNoteUpsert: (note) => {
          setStudioNotes((prev) => {
            const idx = prev.findIndex((n) => n.id === note.id);
            if (idx === -1) return [note, ...prev];
            const next = [...prev];
            next[idx] = note;
            return next;
          });
        },
        onStudioTaskUpsert: (task) => {
          setStudioTasks((prev) => {
            const idx = prev.findIndex((t) => t.id === task.id);
            if (idx === -1) return [task, ...prev];
            const next = [...prev];
            next[idx] = task;
            return next;
          });
        },
        onStudioTaskDeleted: (taskId) => {
          setStudioTasks((prev) => prev.filter((t) => t.id !== taskId));
        },
        onArcadeState: (state) => setArcadeState(state),
        onBusinessCardReceive: (card) => {
          setSavedContacts((prev) => [card, ...prev.filter((c) => c.id !== card.id)].slice(0, 100));
          notify(`Received business card from ${card.fullName}.`);
        },
        onGameRoomState: (session) => {
          setGameRoomSession(session);
        },
        onGameInvite: (invite) => {
          setGameInvite(invite);
          notify(`${invite.fromPeerName} invited you to play ${invite.gameId}!`);
        },
        onExpRoomState: (session) => {
          setExpSessions((prev) => ({...prev, [session.module]: session}));
          if (typeof session.serverTs === 'number') {
            setClockOffsetMs(session.serverTs - Date.now());
          }
        },
        onExpRoomAction: (action) => {
          setExpLastAction(action);
        },
        onExpInvite: (invite) => {
          setExpInvite(invite);
          notify(`${invite.fromPeerName} invited you to ${invite.module.toUpperCase()} room ${invite.roomCode}!`);
        },
        onExpTimeSync: (clientTs, serverTs) => {
          const rtt = Math.max(0, Date.now() - clientTs);
          setClockOffsetMs(serverTs + rtt / 2 - Date.now());
        },
        onRoomAlert: (message) => notify(message),
        onTransferUpdate: (cp) => {
          setTransfers((prev) => {
            const idx = prev.findIndex((item) => item.id === cp.id);
            if (idx === -1) return [cp, ...prev];
            const next = [...prev];
            next[idx] = cp;
            return next.sort((a, b) => b.updatedAt - a.updatedAt);
          });
        },
        onHistoryAdded: (entry) => {
          setHistory((prev) => [entry, ...prev.filter((item) => item.id !== entry.id)]);
        },
        onDataBankFileSaved: (saved) => {
          setFiles((prev) => {
            const next = [saved, ...prev.filter((item) => item.id !== saved.id)];
            void refreshStorage(next);
            return next;
          });
          notify(`Encrypted & saved "${saved.name}" to DataBank.`);
        },
        onError: notify,
      },
    });
    engineRef.current = engine;
    void engine.start();

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allFolders = useMemo(() => [...SYSTEM_FOLDERS, ...customFolders], [customFolders]);
  const savedVideos = useMemo(() => files.filter((f) => f.isVideo), [files]);
  const videoTransfers = useMemo(() => transfers.filter((t) => t.isVideo), [transfers]);
  const connectedCount = useMemo(() => peers.filter((p) => p.channelOpen).length, [peers]);

  const navigate = useCallback((section: NavSection) => {
    setActiveNav(section);
    setShowMobileMenu(false);
  }, []);

  // Shake-to-Connect listener (only runs when user explicitly enables it)
  useEffect(() => {
    if (!profile.shakeToConnect || typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      return;
    }
    let lastShakeAt = 0;
    const onMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity;
      if (!acc) return;
      const magnitude = Math.sqrt((acc.x || 0) ** 2 + (acc.y || 0) ** 2 + (acc.z || 0) ** 2);
      const now = Date.now();
      if (magnitude > 24 && now - lastShakeAt > 4000) {
        lastShakeAt = now;
        engineRef.current?.refreshPeers();
        setActiveNav('nearby');
        notify('Shake detected — scanning nearby devices. Tap a device to confirm connection.');
      }
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [profile.shakeToConnect, notify]);

  const handleUpdateIdentity = useCallback((name: string, nextRoom: string) => {
    setSelfName(name);
    setRoomId(nextRoom);
    setProfile((prev) => ({...prev, displayName: name}));
    try {
      localStorage.setItem('netbank_device_name', name);
      localStorage.setItem('netbank_room_id', nextRoom);
    } catch {
      // ignore
    }
    engineRef.current?.updateIdentity(name, nextRoom);
  }, []);

  const handleSaveProfile = useCallback((next: UserIdentityProfile) => {
    setProfile(next);
    if (next.displayName !== selfName) {
      setSelfName(next.displayName);
      try {
        localStorage.setItem('netbank_device_name', next.displayName);
      } catch {
        // ignore
      }
      engineRef.current?.updateIdentity(next.displayName, roomId);
    }
  }, [roomId, selfName]);

  const handleCreateInvite = useCallback(() => {
    const code = `PAIR-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const inv: PairingInvite = {
      code,
      roomId,
      createdBy: selfName,
      createdAt: Date.now(),
      expiresAt: Date.now() + 10 * 60 * 1000,
    };
    setInvites((prev) => [inv, ...prev]);
    notify(`Generated pairing code ${code} (valid 10 min).`);
  }, [roomId, selfName, notify]);

  const handleRevokeInvite = useCallback((code: string) => {
    setInvites((prev) => prev.map((i) => (i.code === code ? {...i, revoked: true} : i)));
    notify(`Revoked pairing code ${code}.`);
  }, [notify]);

  const handleSaveFilesToVault = useCallback(
    async (pickedFiles: File[], targetFolderId?: string) => {
      const updated = [...files];
      for (const file of pickedFiles) {
        const bytes = await file.arrayBuffer();
        const isVid = classifyMimeType(file.type, file.name).isVideo;
        const thumb = isVid ? await captureVideoThumbnail(file) : undefined;
        const saved = await saveEncryptedFile({
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          bytes,
          sourcePeerName: 'This device',
          sourceKind: 'local-upload',
          folderId: targetFolderId,
          thumbnailDataUrl: thumb,
        });
        updated.unshift(saved);
      }
      setFiles(updated);
      await refreshStorage(updated);
      notify(`Encrypted ${pickedFiles.length} file${pickedFiles.length === 1 ? '' : 's'} into DataBank.`);
    },
    [files, notify, refreshStorage],
  );

  const handlePreviewFile = useCallback(
    async (meta: DataBankFileMeta) => {
      try {
        const {blob} = await decryptDataBankFile(meta.id);
        setPreviewFile(meta);
        setPreviewBlob(blob);
        const ts = await markDataBankFileOpened(meta.id);
        setFiles((prev) => prev.map((f) => (f.id === meta.id ? {...f, lastOpenedAt: ts} : f)));
      } catch {
        notify('Unable to decrypt this file from local storage.');
      }
    },
    [notify],
  );

  const handleRenameFile = useCallback(
    async (fileId: string, nextName: string) => {
      const savedName = await renameDataBankFile(fileId, nextName);
      setFiles((prev) => prev.map((f) => (f.id === fileId ? {...f, name: savedName} : f)));
      notify(`Renamed file to "${savedName}".`);
    },
    [notify],
  );

  const handleToggleFavorite = useCallback(
    async (fileId: string) => {
      const fav = await toggleFavoriteDataBankFile(fileId);
      setFiles((prev) => prev.map((f) => (f.id === fileId ? {...f, favorite: fav} : f)));
    },
    [],
  );

  const handleDownloadFile = useCallback(
    async (meta: DataBankFileMeta) => {
      try {
        const {blob} = await decryptDataBankFile(meta.id);
        triggerSafeDownload(blob, meta.name);
        notify(`Downloaded "${meta.name}".`);
      } catch {
        notify('Unable to decrypt and export this file.');
      }
    },
    [notify],
  );

  const handleDeleteFile = useCallback(
    async (fileId: string) => {
      await deleteDataBankFile(fileId);
      setFiles((prev) => {
        const next = prev.filter((f) => f.id !== fileId);
        void refreshStorage(next);
        return next;
      });
      notify('Removed file from DataBank.');
    },
    [notify, refreshStorage],
  );

  const handleCreateFolder = useCallback(
    async (name: string) => {
      const created = await createCustomFolder(name);
      setCustomFolders((prev) => [...prev, created]);
      notify(`Created folder "${created.name}".`);
    },
    [notify],
  );

  const handleDeleteFolder = useCallback(
    async (folderId: string) => {
      await deleteCustomFolder(folderId);
      setCustomFolders((prev) => prev.filter((f) => f.id !== folderId));
      const refreshed = await listDataBankFiles();
      setFiles(refreshed);
      notify('Folder deleted; files moved to default categories.');
    },
    [notify],
  );

  const handleMoveFile = useCallback(
    async (fileId: string, folderId: string) => {
      await moveFileToFolder(fileId, folderId);
      setFiles((prev) => prev.map((f) => (f.id === fileId ? {...f, folderId} : f)));
      notify('Moved file to folder.');
    },
    [notify],
  );

  const handleRemoveCheckpoint = useCallback(async (id: string) => {
    await deleteTransferCheckpoint(id);
    setTransfers((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleClearHistory = useCallback(async () => {
    await clearHistoryEntries();
    setHistory([]);
    notify('Transfer history cleared.');
  }, [notify]);

  const handleClearVault = useCallback(async () => {
    await clearAllDataBankFiles();
    setFiles([]);
    await refreshStorage([]);
    notify('DataBank vault cleared.');
  }, [notify, refreshStorage]);

  const handleSendChatMessage = useCallback(
    (params: {
      channelId: string;
      channelType: ChatChannelType;
      targetPeerId?: string;
      text: string;
      priority: ChatPriority;
      coords?: ChatGeoPoint;
      audioDataUrl?: string;
    }) => {
      const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const transport =
        engineRef.current?.sendChatMessage({
          id,
          channelId: params.channelId,
          channelType: params.channelType,
          targetPeerId: params.targetPeerId,
          text: params.text,
          priority: params.priority,
          coords: params.coords,
          audioDataUrl: params.audioDataUrl,
        }) || 'queued';

      const msg: ChatMessage = {
        id,
        channelId: params.channelId,
        channelType: params.channelType,
        targetPeerId: params.targetPeerId,
        senderId: engineRef.current?.getSelfPeerId() || selfId,
        senderName: selfName,
        text: params.text,
        priority: params.priority,
        transport,
        coords: params.coords,
        audioDataUrl: params.audioDataUrl,
        createdAt: Date.now(),
      };
      setChatMessages((prev) => [...prev, msg].slice(-200));
      if (params.priority === 'emergency') {
        notify(
          transport === 'queued'
            ? 'SOS saved offline — will broadcast automatically when reconnected.'
            : 'Emergency SOS broadcast sent.',
        );
      }
    },
    [notify, selfId, selfName],
  );

  const handleCreateChatGroup = useCallback(
    (name: string, memberIds: string[]) => {
      const id = `grp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const group: ChatGroup = {
        id,
        name: name.trim(),
        roomId,
        createdById: engineRef.current?.getSelfPeerId() || selfId,
        createdByName: selfName,
        memberIds,
        createdAt: Date.now(),
      };
      setChatGroups((prev) => [...prev, group]);
      const sent = engineRef.current?.createChatGroup({id, name: group.name, memberIds});
      notify(
        sent
          ? `Created group "${group.name}".`
          : `Saved group "${group.name}" locally.`,
      );
    },
    [notify, roomId, selfId, selfName],
  );

  const handleRetryQueuedChat = useCallback(() => {
    const queued = chatMessages.filter((m) => m.transport === 'queued');
    if (queued.length === 0 || !engineRef.current) return;
    let flushed = 0;
    const updates = new Map<string, ChatTransport>();
    for (const m of queued) {
      const transport = engineRef.current.sendChatMessage({
        id: m.id,
        channelId: m.channelId,
        channelType: m.channelType,
        targetPeerId: m.targetPeerId,
        text: m.text,
        priority: m.priority,
        coords: m.coords,
      });
      if (transport !== 'queued') {
        updates.set(m.id, transport);
        flushed += 1;
      }
    }
    if (updates.size > 0) {
      setChatMessages((prev) =>
        prev.map((m) => (updates.has(m.id) ? {...m, transport: updates.get(m.id)!} : m)),
      );
      notify(`Sent ${flushed} queued message${flushed === 1 ? '' : 's'}.`);
    }
  }, [chatMessages, notify]);

  // Auto-flush offline queued messages once when signaling transitions back online
  const lastSignalingRef = useRef(signalingState);
  useEffect(() => {
    const cameOnline = lastSignalingRef.current !== 'online' && signalingState === 'online';
    lastSignalingRef.current = signalingState;
    if (cameOnline && chatMessages.some((m) => m.transport === 'queued')) {
      handleRetryQueuedChat();
    }
  }, [signalingState, chatMessages, handleRetryQueuedChat]);

  const activeTransferBadge = transfers.filter(
    (t) => t.status === 'transferring' || t.status === 'paused' || t.status === 'pending',
  ).length;

  const activeAccount = account || (offlineUnlocked ? cachedAccount : null);

  const handleVerifiedRefresh = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    await user.reload();
    if (user.emailVerified) {
      setPendingVerifyEmail(null);
      const prof = await syncVerifiedProfile(user);
      setAccount(prof);
      setCachedAccount(prof);
      notify('Email verified — welcome to OBSIDIAN X Obsidian Red!');
    } else {
      notify('Email is not verified yet. Please click the link in your inbox.');
    }
  }, [notify]);

  const handleLogout = useCallback(async () => {
    await logoutAccount();
    setAccount(null);
    setOfflineUnlocked(false);
    setCachedAccount(null);
    setPendingVerifyEmail(null);
    setActiveNav('dashboard');
    notify('Signed out safely.');
  }, [notify]);

  const handleRecordGameMatch = useCallback(
    (gameId: NovaGameId, outcome: 'win' | 'loss' | 'draw', score: number) => {
      void recordGameResult(activeAccount?.uid || null, gameId, outcome, score).then((next) => {
        setGameStats((prev) => ({...prev, [gameId]: next}));
      });
    },
    [activeAccount?.uid],
  );

  const handleSendGameInviteFromApp = useCallback(
    (gameId: NovaGameId, peerId: string, gameRoomId?: string) => {
      const rid = gameRoomId || `NBG-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      engineRef.current?.upsertGameRoom({gameRoomId: rid, gameId, ready: true});
      const ok = engineRef.current?.sendGameInvite({toPeerId: peerId, gameRoomId: rid, gameId});
      if (ok) {
        setActiveGameId(gameId);
        setActiveNav('novaarcade');
        notify(`Sent ${gameId} invitation (Room ${rid}).`);
      } else {
        notify('Peer is not reachable over signaling right now.');
      }
    },
    [notify],
  );

  const novaContext = useMemo(
    () => ({
      userId: activeAccount?.uid || activeAccount?.username || 'guest',
      userName: activeAccount?.fullName || selfName,
      username: activeAccount?.username || '',
      netbankId: activeAccount?.netbankId || profile.netbankId || '',
      preferredLang: 'en-IN' as const,
      themeMode: theme,
      themePreset: prefs.themePreset,
      autoGreet: prefs.novaAutoGreet !== false,
      isOnline,
      files,
      storage,
      battery,
      peers,
      gameStats,
    }),
    [
      activeAccount?.uid,
      activeAccount?.username,
      activeAccount?.fullName,
      activeAccount?.netbankId,
      profile.netbankId,
      selfName,
      theme,
      prefs.themePreset,
      prefs.novaAutoGreet,
      isOnline,
      files,
      storage,
      battery,
      peers,
      gameStats,
    ],
  );

  if (showSplash) {
    return <SplashScreen onComplete={() => setShowSplash(false)} />;
  }

  if (!authReady) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-[#050609] text-[#D3D8E1] pt-safe pb-safe">
        <NetBankLogoMark size={52} />
        <p className="text-xs font-semibold tracking-[0.28em] text-[#969EAF] uppercase">
          Loading OBSIDIAN X
        </p>
      </div>
    );
  }

  if (!activeAccount) {
    return (
      <AuthGate
        isOnline={isOnline}
        cachedAccount={cachedAccount}
        pendingVerificationEmail={pendingVerifyEmail}
        onUnlockOffline={(prof) => {
          setOfflineUnlocked(true);
          setAccount(prof);
          notify(`Unlocked offline session for ${prof.fullName}.`);
        }}
        onVerifiedRefresh={handleVerifiedRefresh}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <div className="min-h-[100dvh] overflow-x-hidden bg-[#F4F7FB] text-slate-900 dark:bg-[#050609] dark:text-[#D3D8E1] transition-colors">
      {gmpQuotaExceeded && (
        <div
          role="alert"
          className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/50 bg-amber-950/95 px-4 py-2 text-xs text-amber-100 backdrop-blur-md"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
            <span>
              The demo Google Maps API key has reached its quota limit. Please switch to your own Google Cloud API key to restore live 3D tiles and map lookups.{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-200 hover:text-white"
              >
                Learn more
              </a>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setGmpQuotaExceeded(false)}
            aria-label="Dismiss quota notice"
            className="rounded-md p-1 text-amber-200 hover:bg-amber-800/60 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-slate-200 bg-white lg:flex dark:border-white/10 dark:bg-[#090A0E]">
        <div className="flex h-16 items-center gap-2.5 px-5 border-b border-slate-200 dark:border-white/10">
          <NetBankLogoMark size={30} />
          <span className="font-display text-base font-bold tracking-wide text-slate-900 dark:text-white whitespace-nowrap">
            OBSIDIAN X
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto scrollbar-thin p-3 space-y-4" aria-label="Primary navigation">
          <div className="space-y-0.5">
            <p className="px-3.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#FF174F]">
              OBSIDIAN X
            </p>
            {OBSIDIAN_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#FF174F]/15 text-[#FF174F] border border-[#FF174F]/40'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-[#FF174F]' : 'text-slate-500 dark:text-slate-400'}`} />
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="border-t border-slate-200 pt-3 space-y-0.5 dark:border-white/10">
            <p className="px-3.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Core &amp; Mesh
            </p>
            {PRIMARY_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`flex min-h-[38px] w-full items-center justify-between rounded-xl px-3.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-cyan-50 text-cyan-700 border border-cyan-200 dark:bg-[#FF174F]/15 dark:text-white dark:border-[#FF174F]/35'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`h-4 w-4 ${active ? 'text-cyan-600 dark:text-[#FF174F]' : 'text-slate-500 dark:text-slate-400'}`} />
                    {item.label}
                  </span>
                  {item.id === 'nearby' && connectedCount > 0 && (
                    <span className="font-mono text-xs text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {connectedCount}
                    </span>
                  )}
                  {item.id === 'chat' && unreadChat > 0 && (
                    <span className="font-mono text-xs font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                      {unreadChat}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="border-t border-slate-200 pt-3 space-y-0.5 dark:border-white/10">
            <p className="px-3.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-cyan-600 dark:text-[#32D9FF]">
              Intelligence &amp; X
            </p>
            {X_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-cyan-50 text-cyan-700 border border-cyan-200 dark:bg-[#FF174F]/15 dark:text-white dark:border-[#FF174F]/35'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-cyan-600 dark:text-[#FF174F]' : 'text-slate-500 dark:text-slate-400'}`} />
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="border-t border-slate-200 pt-3 space-y-0.5 dark:border-white/10">
            <p className="px-3.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Create &amp; Social
            </p>
            {SOCIAL_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-cyan-50 text-cyan-700 border border-cyan-200 dark:bg-[#FF174F]/15 dark:text-white dark:border-[#FF174F]/35'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-cyan-600 dark:text-[#FF174F]' : 'text-slate-500 dark:text-slate-400'}`} />
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="border-t border-slate-200 pt-3 space-y-0.5 dark:border-white/10">
            <p className="px-3.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Storage &amp; Tools
            </p>
            {TOOL_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`flex min-h-[38px] w-full items-center justify-between rounded-xl px-3.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-cyan-50 text-cyan-700 border border-cyan-200 dark:bg-[#FF174F]/15 dark:text-white dark:border-[#FF174F]/35'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`h-4 w-4 ${active ? 'text-cyan-600 dark:text-[#FF174F]' : 'text-slate-500 dark:text-slate-400'}`} />
                    {item.label}
                  </span>
                  {item.id === 'transfers' && activeTransferBadge > 0 && (
                    <span className="font-mono text-xs text-cyan-600 dark:text-[#FF174F] tabular-nums">
                      {activeTransferBadge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-1 dark:border-white/10">
          <p className="text-xs font-medium text-slate-800 dark:text-slate-300 truncate">{selfName}</p>
          <p className="text-[11px] text-slate-500 font-mono">
            Room {roomId} · ANSH APPS
          </p>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-h-[100dvh] flex-col lg:pl-60">
        {/* Clean top bar with safe-area top inset for fullscreen notched phones */}
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 pt-safe backdrop-blur-md dark:border-white/10 dark:bg-[#050609]/90">
          <div className="flex h-14 lg:h-16 items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5 lg:hidden shrink-0">
            <NetBankLogoMark size={26} />
            <span className="font-display text-sm font-bold tracking-wide text-slate-900 dark:text-white whitespace-nowrap">
              OBSIDIAN X
            </span>
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-sm text-slate-500 dark:text-slate-400" aria-label="Quick views">
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 ${activeNav === 'dashboard' ? 'text-slate-900 dark:text-white font-medium' : ''}`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => navigate('databank')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 ${activeNav === 'databank' ? 'text-slate-900 dark:text-white font-medium' : ''}`}
            >
              Data Bank
            </button>
            <button
              type="button"
              onClick={() => navigate('offline')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 ${activeNav === 'offline' ? 'text-slate-900 dark:text-white font-medium' : ''}`}
            >
              Offline Files
            </button>
            <button
              type="button"
              onClick={() => navigate('storage')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 ${activeNav === 'storage' ? 'text-slate-900 dark:text-white font-medium' : ''}`}
            >
              Storage
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowCommandSearch(true)}
              aria-label="Quick search"
              title="Quick Search (Ctrl+K)"
              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:border-cyan-400 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200 dark:hover:border-cyan-500/50"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-400 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200 dark:hover:border-blue-500/50"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {typeof document !== 'undefined' && document.fullscreenEnabled && (
              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen mode'}
                className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:border-[#FF174F]/60 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200"
              >
                {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            )}
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => navigate('transfers')}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#FF174F] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#C60035] whitespace-nowrap shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-[calc(5.75rem+env(safe-area-inset-bottom))] sm:px-6 lg:py-8 lg:pb-10">
          {sosBanner && (
            <div
              role="alert"
              className="mb-5 flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-rose-400 bg-rose-50 px-4 py-3.5 text-rose-950 shadow-sm dark:border-rose-500/60 dark:bg-rose-950/60 dark:text-rose-100"
            >
              <div className="flex min-w-0 items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-300" />
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide text-rose-700 dark:text-rose-200">
                    Emergency SOS from {sosBanner.senderName}
                  </p>
                  <p className="mt-0.5 text-sm break-words">{sosBanner.text}</p>
                  {sosBanner.coords && (
                    <p className="mt-1 font-mono text-[11px] text-rose-700 dark:text-rose-200">
                      GPS: {sosBanner.coords.lat.toFixed(5)}, {sosBanner.coords.lon.toFixed(5)} (±{sosBanner.coords.accuracy}m)
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    navigate('chat');
                    setSosBanner(null);
                  }}
                  className="min-h-[36px] rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  Open SOS
                </button>
                <button
                  type="button"
                  onClick={() => setSosBanner(null)}
                  aria-label="Dismiss SOS alert"
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-rose-600 hover:bg-rose-100 dark:text-rose-200 dark:hover:bg-rose-900/50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          <React.Suspense
            fallback={
              <div className="flex min-h-[45dvh] items-center justify-center rounded-2xl border border-white/10 bg-[#090A0E]/80 text-xs text-slate-400">
                Loading view…
              </div>
            }
          >
          {activeNav === 'account' && (
            <AccountView
              account={activeAccount}
              themePreset={prefs.themePreset || 'obsidian-red'}
              onChangeThemePreset={(preset: ThemePreset) => {
                setPrefs((prev) => ({...prev, themePreset: preset}));
                notify(`Theme preset switched to ${preset}.`);
              }}
              onUpdateAccount={(next) => {
                setAccount(next);
                setCachedAccount(next);
              }}
              onLogout={handleLogout}
              onToast={notify}
            />
          )}

          {activeNav === 'businesscard' && (
            <BusinessCardView
              accountUid={activeAccount.uid}
              card={{
                ...businessCard,
                fullName: businessCard.fullName || activeAccount.fullName,
                email: businessCard.email || activeAccount.email,
                netbankId: businessCard.netbankId || activeAccount.netbankId,
              }}
              peers={peers}
              onSaveCard={(next) => setBusinessCard(next)}
              onShareToPeer={(payload, toPeerId) =>
                engineRef.current?.shareBusinessCard(payload, toPeerId) || false
              }
              onOpenContacts={() => navigate('contacts')}
              onToast={notify}
            />
          )}

          {activeNav === 'contacts' && (
            <ContactsView
              contacts={savedContacts}
              onAddContact={(c) => {
                setSavedContacts((prev) => [c, ...prev.filter((x) => x.id !== c.id)].slice(0, 100));
                notify(`Saved ${c.fullName} to Contacts.`);
              }}
              onToggleFavorite={(id) =>
                setSavedContacts((prev) =>
                  prev.map((c) => (c.id === id ? {...c, favorite: !c.favorite} : c)),
                )
              }
              onDeleteContact={(id) => {
                setSavedContacts((prev) => prev.filter((c) => c.id !== id));
                notify('Contact deleted.');
              }}
              onToast={notify}
            />
          )}

          {activeNav === 'nova' && (
            <NovaView
              ctx={novaContext}
              autoGreet={prefs.novaAutoGreet !== false}
              onToggleAutoGreet={(val) => setPrefs((prev) => ({...prev, novaAutoGreet: val}))}
              onNavigate={navigate}
              onOpenGame={(gameId) => {
                setActiveGameId(gameId);
                navigate('novaarcade');
              }}
              onCreateFolder={(name) => void handleCreateFolder(name)}
              onSendGameInvite={(gameId, peerId) => handleSendGameInviteFromApp(gameId, peerId)}
              onChangeThemePreset={(preset) => setPrefs((prev) => ({...prev, themePreset: preset}))}
              onCampusCommand={(action) => {
                setPendingCampusCommand(action);
                navigate('campus3d');
              }}
            />
          )}

          {activeNav === 'campus3d' && (
            <React.Suspense
              fallback={
                <div className="flex h-[70dvh] flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#050609] text-center">
                  <Building2 className="h-9 w-9 text-[#FF174F]" />
                  <p className="mt-3 font-display text-sm font-semibold text-white">
                    Loading OBSIDIAN CAMPUS 3D
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Preparing interactive Noida International University environment...
                  </p>
                </div>
              }
            >
              <Campus3DView
                userId={activeAccount.uid}
                userName={activeAccount.fullName || selfName}
                pendingCommand={pendingCampusCommand}
                onConsumeCommand={() => setPendingCampusCommand(null)}
                onSpeak={(text) => {
                  const vPrefs = loadNovaVoicePrefs();
                  speakNovaText(text, vPrefs, undefined, true);
                }}
                onBack={() => navigate('dashboard')}
                onToast={notify}
              />
            </React.Suspense>
          )}

          {activeNav === 'novaarcade' && (
            <NovaArcadeView
              myPeerId={selfId}
              myName={activeAccount.fullName || selfName}
              peers={peers}
              gameStats={gameStats}
              activeGameId={activeGameId}
              roomSession={gameRoomSession}
              incomingInvite={gameInvite}
              onSelectGame={setActiveGameId}
              onRecordMatch={handleRecordGameMatch}
              onCreateOrJoinRoom={(gameRoomId, gameId, ready) => {
                const ok = engineRef.current?.upsertGameRoom({gameRoomId, gameId, ready});
                if (ok) notify(`Joined game room ${gameRoomId}.`);
                else notify('Room server offline — playing locally.');
              }}
              onSendGameState={(gameRoomId, _gameId, state) => {
                engineRef.current?.sendGameRoomAction(gameRoomId, state);
              }}
              onSendInvite={(gameId, toPeerId, gameRoomId) =>
                handleSendGameInviteFromApp(gameId, toPeerId, gameRoomId)
              }
              onAcceptInvite={(invite) => {
                setGameInvite(null);
                setActiveGameId(invite.gameId);
                engineRef.current?.upsertGameRoom({
                  gameRoomId: invite.gameRoomId,
                  gameId: invite.gameId,
                  ready: true,
                });
                notify(`Joined ${invite.fromPeerName}'s ${invite.gameId} room.`);
              }}
              onDismissInvite={() => setGameInvite(null)}
            />
          )}

          {activeNav === 'experiencehub' && (
            <ExperienceHubView
              isOnline={isOnline}
              connectedPeersCount={peers.length}
              savedWorkflowsCount={loadCommandChains(activeAccount.uid).length}
              focusSessionsCount={(() => {
                try {
                  const raw = localStorage.getItem(`obsidianx_focus_history_${activeAccount.uid}`);
                  return raw ? (JSON.parse(raw) as unknown[]).length : 0;
                } catch {
                  return 0;
                }
              })()}
              escapeWinsCount={(() => {
                try {
                  const raw = localStorage.getItem(`obsidianx_escape_history_${activeAccount.uid}`);
                  return raw ? (JSON.parse(raw) as {won?: boolean}[]).filter((x) => x.won).length : 0;
                } catch {
                  return 0;
                }
              })()}
              onNavigate={navigate}
            />
          )}

          {activeNav === 'novavision' && (
            <NovaVisionView
              userId={activeAccount.uid}
              isOnline={isOnline}
              onBack={() => navigate('experiencehub')}
              onToast={notify}
            />
          )}

          {activeNav === 'escaperoom' && (
            <EscapeRoomView
              userId={activeAccount.uid}
              myPeerId={selfId}
              myName={activeAccount.fullName || selfName}
              peers={peers}
              session={expSessions.escape || null}
              incomingInvite={expInvite}
              onJoinRoom={(roomCode, state) =>
                Boolean(engineRef.current?.joinExpRoom({roomCode, module: 'escape', state}))
              }
              onLeaveRoom={(roomCode) => {
                engineRef.current?.leaveExpRoom(roomCode);
                setExpSessions((prev) => ({...prev, escape: undefined}));
              }}
              onUpdateState={(roomCode, state) => {
                engineRef.current?.updateExpRoom({roomCode, state});
              }}
              onSendInvite={(toPeerId, roomCode, title) => {
                engineRef.current?.sendExpInvite({toPeerId, roomCode, module: 'escape', title});
              }}
              onAcceptInvite={(invite) => {
                setExpInvite(null);
                engineRef.current?.joinExpRoom({roomCode: invite.roomCode, module: 'escape'});
                notify(`Joined Escape Room ${invite.roomCode}.`);
              }}
              onDismissInvite={() => setExpInvite(null)}
              onBack={() => navigate('experiencehub')}
              onToast={notify}
            />
          )}

          {activeNav === 'pulsewall' && (
            <PulseWallView
              myPeerId={selfId}
              myName={activeAccount.fullName || selfName}
              peers={peers}
              session={expSessions.pulse || null}
              clockOffsetMs={clockOffsetMs}
              lastAction={expLastAction}
              incomingInvite={expInvite}
              onJoinRoom={(roomCode, state) =>
                Boolean(engineRef.current?.joinExpRoom({roomCode, module: 'pulse', role: 'screen', state}))
              }
              onLeaveRoom={(roomCode) => {
                engineRef.current?.leaveExpRoom(roomCode);
                setExpSessions((prev) => ({...prev, pulse: undefined}));
              }}
              onUpdateState={(roomCode, state) => {
                engineRef.current?.updateExpRoom({roomCode, state});
              }}
              onSendAction={(roomCode, actionType, payload) => {
                engineRef.current?.sendExpRoomAction({roomCode, module: 'pulse', actionType, payload});
              }}
              onSendInvite={(toPeerId, roomCode) => {
                engineRef.current?.sendExpInvite({toPeerId, roomCode, module: 'pulse'});
              }}
              onRequestTimeSync={() => engineRef.current?.requestExpTimeSync()}
              onAcceptInvite={(invite) => {
                setExpInvite(null);
                engineRef.current?.joinExpRoom({roomCode: invite.roomCode, module: 'pulse', role: 'screen'});
                notify(`Joined Pulse Wall ${invite.roomCode}.`);
              }}
              onDismissInvite={() => setExpInvite(null)}
              onBack={() => navigate('experiencehub')}
              onToast={notify}
            />
          )}

          {activeNav === 'beatlab' && (
            <BeatLabView
              userId={activeAccount.uid}
              myPeerId={selfId}
              peers={peers}
              session={expSessions.beat || null}
              lastAction={expLastAction}
              incomingInvite={expInvite}
              onJoinRoom={(roomCode, role, state) =>
                Boolean(engineRef.current?.joinExpRoom({roomCode, module: 'beat', role, state}))
              }
              onLeaveRoom={(roomCode) => {
                engineRef.current?.leaveExpRoom(roomCode);
                setExpSessions((prev) => ({...prev, beat: undefined}));
              }}
              onUpdateRoom={(roomCode, params) => {
                engineRef.current?.updateExpRoom({roomCode, ...params});
              }}
              onSendAction={(roomCode, actionType, payload) => {
                engineRef.current?.sendExpRoomAction({roomCode, module: 'beat', actionType, payload});
              }}
              onSendInvite={(toPeerId, roomCode) => {
                engineRef.current?.sendExpInvite({toPeerId, roomCode, module: 'beat'});
              }}
              onAcceptInvite={(invite) => {
                setExpInvite(null);
                engineRef.current?.joinExpRoom({roomCode: invite.roomCode, module: 'beat', role: 'all'});
                notify(`Joined Beat Lab ${invite.roomCode}.`);
              }}
              onDismissInvite={() => setExpInvite(null)}
              onBack={() => navigate('experiencehub')}
              onToast={notify}
            />
          )}

          {activeNav === 'focusarena' && (
            <FocusArenaView
              userId={activeAccount.uid}
              myPeerId={selfId}
              myName={activeAccount.fullName || selfName}
              peers={peers}
              session={expSessions.focus || null}
              incomingInvite={expInvite}
              presetMinutes={focusPreset.minutes}
              presetMode={focusPreset.mode}
              onJoinRoom={(roomCode, state) =>
                Boolean(engineRef.current?.joinExpRoom({roomCode, module: 'focus', state}))
              }
              onLeaveRoom={(roomCode) => {
                engineRef.current?.leaveExpRoom(roomCode);
                setExpSessions((prev) => ({...prev, focus: undefined}));
              }}
              onUpdateState={(roomCode, state) => {
                engineRef.current?.updateExpRoom({roomCode, state});
              }}
              onSendInvite={(toPeerId, roomCode) => {
                engineRef.current?.sendExpInvite({toPeerId, roomCode, module: 'focus'});
              }}
              onAcceptInvite={(invite) => {
                setExpInvite(null);
                engineRef.current?.joinExpRoom({roomCode: invite.roomCode, module: 'focus'});
                notify(`Joined Focus Arena ${invite.roomCode}.`);
              }}
              onDismissInvite={() => setExpInvite(null)}
              onBack={() => navigate('experiencehub')}
              onToast={notify}
            />
          )}

          {activeNav === 'commandchains' && (
            <CommandChainsView
              userId={activeAccount.uid}
              isOnline={isOnline}
              battery={battery}
              peersCount={peers.length}
              files={files}
              onNavigate={navigate}
              onStartFocus={(minutes, mode) => {
                setFocusPreset({minutes, mode});
                navigate('focusarena');
              }}
              onCreateFolder={(name) => void handleCreateFolder(name)}
              onChangeThemePreset={(preset) => setPrefs((prev) => ({...prev, themePreset: preset}))}
              onBack={() => navigate('experiencehub')}
              onToast={notify}
            />
          )}

          {activeNav === 'dashboard' && (
            <DashboardView
              selfName={selfName}
              roomId={roomId}
              peers={peers}
              transfers={transfers}
              history={history}
              battery={battery}
              storage={storage}
              signalingState={signalingState}
              isOnline={isOnline}
              onNavigate={navigate}
              onQuickSendFiles={() => navigate('transfers')}
              onQuickSendVideos={() => navigate('videos')}
              onConnectPeer={(peerId) => engineRef.current?.requestConnection(peerId, 'direct')}
              onRefreshPeers={() => engineRef.current?.refreshPeers()}
            />
          )}

          {activeNav === 'databank' && (
            <DataBankView
              files={files}
              folders={allFolders}
              storage={storage}
              onImportFiles={handleSaveFilesToVault}
              onCreateFolder={handleCreateFolder}
              onDeleteFolder={handleDeleteFolder}
              onMoveFile={handleMoveFile}
              onRenameFile={handleRenameFile}
              onToggleFavorite={handleToggleFavorite}
              onPreviewFile={(file) => void handlePreviewFile(file)}
              onDownloadFile={(file) => void handleDownloadFile(file)}
              onDeleteFile={(id) => void handleDeleteFile(id)}
            />
          )}

          {activeNav === 'offline' && (
            <OfflineFilesView
              files={files}
              isOnline={isOnline}
              onPreviewFile={(file) => void handlePreviewFile(file)}
              onDownloadFile={(file) => void handleDownloadFile(file)}
              onDeleteFile={(id) => void handleDeleteFile(id)}
              onGoToDataBank={() => navigate('databank')}
            />
          )}

          {activeNav === 'nearby' && (
            <NearbyView
              selfName={selfName}
              roomId={roomId}
              lanAddresses={lanAddresses}
              peers={peers}
              signalingState={signalingState}
              onUpdateIdentity={handleUpdateIdentity}
              onConnectPeer={(peerId, mode) => engineRef.current?.requestConnection(peerId, mode)}
              onDisconnectPeer={(peerId) => engineRef.current?.disconnectPeer(peerId)}
              onRefreshPeers={() => engineRef.current?.refreshPeers()}
              onOpenTransfers={() => navigate('transfers')}
              onNotify={notify}
            />
          )}

          {activeNav === 'universe' && (
            <UniverseView
              selfPeer={null}
              deviceName={selfName}
              deviceType={detectDeviceType()}
              roomId={roomId}
              peers={peers}
              transfers={transfers}
              signalingState={signalingState}
              onRefreshPeers={() => engineRef.current?.refreshPeers()}
              onConnectPeer={(peerId, mode) => engineRef.current?.requestConnection(peerId, mode)}
              onDisconnectPeer={(peerId) => engineRef.current?.disconnectPeer(peerId)}
            />
          )}

          {activeNav === 'identity' && (
            <IdentityQRView
              profile={profile}
              roomId={roomId}
              peers={peers}
              invites={invites}
              onSaveProfile={handleSaveProfile}
              onCreateInvite={handleCreateInvite}
              onRevokeInvite={handleRevokeInvite}
              onNotify={notify}
            />
          )}

          {activeNav === 'chat' && (
            <ChatView
              selfId={selfId}
              selfName={selfName}
              roomId={roomId}
              peers={peers}
              groups={chatGroups}
              messages={chatMessages}
              signalingState={signalingState}
              onSendMessage={handleSendChatMessage}
              onReactMessage={(messageId, emoji) => engineRef.current?.sendChatReaction(messageId, emoji)}
              onDeleteMessage={(messageId) => engineRef.current?.deleteChatMessage(messageId)}
              onCreateGroup={handleCreateChatGroup}
              onRetryQueued={handleRetryQueuedChat}
              onNotify={notify}
            />
          )}

          {activeNav === 'relay' && (
            <RelayView
              selfPeerId={selfId}
              peers={peers}
              files={files}
              relayRequests={relayRequests}
              onSendRelayInvite={({fileId, relayPeerId, toPeerId}) => {
                const fileMeta = files.find((f) => f.id === fileId);
                const relayPeer = peers.find((p) => p.peer.id === relayPeerId);
                const destPeer = peers.find((p) => p.peer.id === toPeerId);
                if (!fileMeta || !relayPeer || !destPeer || !engineRef.current) return false;
                const reqId = `rly-${crypto.randomUUID()}`;
                const ok = engineRef.current.sendRelayInvite({
                  id: reqId,
                  relayPeerId,
                  toPeerId,
                  toPeerName: destPeer.peer.name,
                  fileName: fileMeta.name,
                  fileSize: fileMeta.size,
                  sha256: fileMeta.sha256,
                });
                if (ok) {
                  setRelayRequests((prev) => [
                    {
                      id: reqId,
                      fromPeerId: selfId,
                      fromPeerName: selfName,
                      relayPeerId,
                      relayPeerName: relayPeer.peer.name,
                      toPeerId,
                      toPeerName: destPeer.peer.name,
                      fileName: fileMeta.name,
                      fileSize: fileMeta.size,
                      sha256: fileMeta.sha256,
                      status: 'pending',
                      createdAt: Date.now(),
                    },
                    ...prev,
                  ]);
                }
                return ok;
              }}
              onRespondRelayInvite={(id, fromPeerId, accepted) => {
                engineRef.current?.respondRelayInvite(id, fromPeerId, accepted);
                setRelayRequests((prev) =>
                  prev.map((r) => (r.id === id ? {...r, status: accepted ? 'accepted' : 'declined'} : r)),
                );
              }}
              onNotify={notify}
            />
          )}

          {activeNav === 'whiteboard' && (
            <WhiteboardView
              selfPeerId={selfId}
              selfName={selfName}
              actions={whiteboardActions}
              connectedCount={connectedCount}
              onAction={(action) => {
                setWhiteboardActions((prev) => [...prev, action].slice(-400));
                engineRef.current?.sendWhiteboardAction(action);
              }}
              onUndo={(actionId) => {
                setWhiteboardActions((prev) => prev.filter((a) => a.id !== actionId));
                engineRef.current?.sendWhiteboardUndo(actionId);
              }}
              onClear={() => {
                setWhiteboardActions([]);
                engineRef.current?.sendWhiteboardClear();
              }}
              onSaveToDataBank={async (file) => {
                await handleSaveFilesToVault([file], 'images');
              }}
              onNotify={notify}
            />
          )}

          {activeNav === 'party' && (
            <PartyView
              selfPeerId={selfId}
              scores={partyScores}
              onSubmitScore={(game, score) => {
                const entry: PartyScoreEntry = {
                  peerId: selfId,
                  peerName: selfName,
                  score,
                  game,
                  updatedAt: Date.now(),
                };
                setPartyScores((prev) => [entry, ...prev].slice(0, 60));
                engineRef.current?.sendPartyScore(game, score);
              }}
              onNotify={notify}
            />
          )}

          {activeNav === 'watch' && (
            <WatchTogetherView
              files={files}
              watchState={watchState}
              connectedCount={connectedCount}
              onSyncWatch={(state) => {
                engineRef.current?.sendWatchSync(state);
              }}
              onNotify={notify}
            />
          )}

          {activeNav === 'music' && (
            <MusicView
              files={files}
              peers={peers}
              playlists={playlists}
              onCreatePlaylist={(name) => {
                setPlaylists((prev) => [
                  {id: `pl-${crypto.randomUUID().slice(0, 8)}`, name, fileIds: [], createdAt: Date.now()},
                  ...prev,
                ]);
              }}
              onDeletePlaylist={(id) => setPlaylists((prev) => prev.filter((p) => p.id !== id))}
              onToggleTrackInPlaylist={(playlistId, fileId) => {
                setPlaylists((prev) =>
                  prev.map((pl) => {
                    if (pl.id !== playlistId) return pl;
                    const exists = pl.fileIds.includes(fileId);
                    return {
                      ...pl,
                      fileIds: exists ? pl.fileIds.filter((id) => id !== fileId) : [...pl.fileIds, fileId],
                    };
                  }),
                );
              }}
              onImportAudioToDataBank={async (fileList) => {
                await handleSaveFilesToVault(Array.from(fileList), 'audio');
              }}
              onSendAudioToPeers={async (fileId, targetPeerIds) => {
                try {
                  const {meta, blob} = await decryptDataBankFile(fileId);
                  const file = new File([blob], meta.name, {type: meta.mimeType});
                  await engineRef.current?.sendFilesToPeers([file], targetPeerIds);
                  notify(`Sending "${meta.name}" to ${targetPeerIds.length} peer(s).`);
                } catch {
                  notify('Could not prepare audio file for transfer.');
                }
              }}
              onNotify={notify}
            />
          )}

          {activeNav === 'hubs' && (
            <HubsView
              selfPeerId={selfId}
              posts={hubPosts}
              files={files}
              onCreatePost={(post) => {
                const ok = engineRef.current?.sendHubPost(post) || false;
                if (ok) {
                  setHubPosts((prev) => [
                    {...post, authorId: selfId, authorName: selfName, createdAt: Date.now()},
                    ...prev,
                  ]);
                }
                return ok;
              }}
              onDeletePost={(postId) => {
                setHubPosts((prev) => prev.filter((p) => p.id !== postId));
                engineRef.current?.deleteHubPost(postId);
              }}
              onOpenQr={() => navigate('identity')}
              onNotify={notify}
            />
          )}

          {activeNav === 'exchange' && (
            <ExchangeView
              selfPeerId={selfId}
              peers={peers}
              files={files}
              folders={allFolders}
              listings={exchangeListings}
              fileRequests={fileRequests}
              scheduledQueue={scheduledQueue}
              adminOnlyUpload={prefs.roomSafetyAdminOnlyUpload}
              isRoomOnline={signalingState === 'online'}
              onPostListing={(params) =>
                engineRef.current?.postExchangeListing({
                  id: `exc-${crypto.randomUUID().slice(0, 8)}`,
                  ...params,
                }) || false
              }
              onDeleteListing={(id) => {
                engineRef.current?.deleteExchangeListing(id);
                setExchangeListings((prev) => prev.filter((x) => x.id !== id));
              }}
              onSendFileRequest={(toPeerId, description, formatHint) => {
                const id = `frq-${crypto.randomUUID().slice(0, 8)}`;
                const ok =
                  engineRef.current?.sendFileRequest({id, toPeerId, description, formatHint}) ||
                  false;
                if (ok) {
                  const target = peers.find((p) => p.peer.id === toPeerId);
                  setFileRequests((prev) => [
                    {
                      id,
                      fromPeerId: selfId,
                      fromPeerName: selfName,
                      toPeerId,
                      toPeerName: target?.peer.name || 'Peer',
                      description,
                      formatHint,
                      status: 'pending',
                      expiresAt: Date.now() + 15 * 60 * 1000,
                      createdAt: Date.now(),
                    },
                    ...prev,
                  ]);
                }
                return ok;
              }}
              onRespondFileRequest={(req, approved) => {
                engineRef.current?.respondFileRequest(req.id, req.fromPeerId, approved);
                setFileRequests((prev) =>
                  prev.map((r) =>
                    r.id === req.id ? {...r, status: approved ? 'approved' : 'declined'} : r,
                  ),
                );
                if (approved) navigate('transfers');
              }}
              onAddScheduled={(item) => {
                setScheduledQueue((prev) => [
                  {
                    ...item,
                    id: `sch-${crypto.randomUUID().slice(0, 8)}`,
                    status: 'queued',
                    createdAt: Date.now(),
                  },
                  ...prev,
                ]);
              }}
              onRemoveScheduled={(id) =>
                setScheduledQueue((prev) => prev.filter((x) => x.id !== id))
              }
              onSendScheduledNow={async (item) => {
                if (!item.fileId) return;
                try {
                  const {meta, blob} = await decryptDataBankFile(item.fileId);
                  const file = new File([blob], meta.name, {type: meta.mimeType});
                  await engineRef.current?.sendFilesToPeers([file], [item.targetPeerId]);
                  setScheduledQueue((prev) =>
                    prev.map((x) => (x.id === item.id ? {...x, status: 'sent'} : x)),
                  );
                  notify(`Started transfer of "${meta.name}" to ${item.targetPeerName}.`);
                } catch {
                  notify('Unable to load queued file from DataBank.');
                }
              }}
              onReportRoom={(reason) => engineRef.current?.reportRoomContent(reason) || false}
              onToast={(msg) => notify(msg)}
            />
          )}

          {activeNav === 'walkie' && (
            <WalkieView
              peers={peers}
              identity={profile}
              isRoomOnline={signalingState === 'online'}
              voicePackets={voicePackets}
              clipboardItems={clipboardItems}
              contactCards={contactCards}
              onSendWalkieVoice={(audioDataUrl, durationSec) => {
                const id = `ptt-${crypto.randomUUID().slice(0, 8)}`;
                const ok =
                  engineRef.current?.sendWalkieVoice({id, audioDataUrl, durationSec}) || false;
                if (ok) {
                  setVoicePackets((prev) => [
                    {
                      id,
                      fromPeerId: selfId,
                      fromPeerName: `${selfName} (you)`,
                      audioDataUrl,
                      durationSec,
                      createdAt: Date.now(),
                    },
                    ...prev,
                  ]);
                }
                return ok;
              }}
              onSendClipboard={(text, toPeerId, sensitive) =>
                engineRef.current?.sendSharedClipboard({
                  id: `clp-${crypto.randomUUID().slice(0, 8)}`,
                  toPeerId,
                  text,
                  sensitive,
                }) || false
              }
              onUpdateClipboardStatus={(id, status) =>
                setClipboardItems((prev) => prev.map((c) => (c.id === id ? {...c, status} : c)))
              }
              onClearClipboard={() => setClipboardItems([])}
              onShareContact={(card) =>
                engineRef.current?.shareContactCard({
                  id: `cnt-${crypto.randomUUID().slice(0, 8)}`,
                  toPeerId: card.toPeerId,
                  netbankId: profile.netbankId,
                  name: card.name,
                  phone: card.phone,
                  email: card.email,
                }) || false
              }
              onToast={(msg) => notify(msg)}
            />
          )}

          {activeNav === 'studio' && (
            <StudioView
              selfPeerId={selfId}
              isRoomOnline={signalingState === 'online'}
              polls={studioPolls}
              notes={studioNotes}
              tasks={studioTasks}
              onCreatePoll={(question, options) =>
                engineRef.current?.createStudioPoll({
                  id: `poll-${crypto.randomUUID().slice(0, 8)}`,
                  question,
                  options,
                }) || false
              }
              onVotePoll={(pollId, optionId) =>
                engineRef.current?.voteStudioPoll(pollId, optionId)
              }
              onSaveNote={(id, title, body) =>
                engineRef.current?.saveStudioNote({
                  id: id || `note-${crypto.randomUUID().slice(0, 8)}`,
                  title,
                  body,
                }) || false
              }
              onUpsertTask={(task) =>
                engineRef.current?.upsertStudioTask({
                  id: task.id || `tsk-${crypto.randomUUID().slice(0, 8)}`,
                  title: task.title,
                  status: task.status,
                  assignee: task.assignee,
                }) || false
              }
              onDeleteTask={(taskId) => {
                engineRef.current?.deleteStudioTask(taskId);
                setStudioTasks((prev) => prev.filter((t) => t.id !== taskId));
              }}
              onNavigate={navigate}
              onToast={(msg) => notify(msg)}
            />
          )}

          {activeNav === 'arcade' && (
            <ArcadeView
              arcadeState={arcadeState}
              isRoomOnline={signalingState === 'online'}
              onArcadeMove={(board, turn, winner) =>
                engineRef.current?.sendArcadeMove({board, turn, winner})
              }
              onArcadeReset={() => engineRef.current?.resetArcadeGame()}
              onNavigate={navigate}
            />
          )}

          {activeNav === 'creator' && (
            <CreatorView
              onSaveBlobToDataBank={async (file) => {
                await handleSaveFilesToVault([file]);
              }}
              onToast={(msg) => notify(msg)}
            />
          )}

          {activeNav === 'achievements' && (
            <AchievementsView
              connectedCount={connectedCount}
              history={history}
              files={files}
              hubPosts={hubPosts}
              whiteboardCount={whiteboardActions.length}
              studioTaskCount={studioTasks.length}
            />
          )}

          {activeNav === 'assistant' && (
            <AssistantView
              enabled={prefs.assistantEnabled !== false}
              onToggleEnabled={(next) => setPrefs((prev) => ({...prev, assistantEnabled: next}))}
              files={files}
              history={history}
              connectedCount={connectedCount}
              onNavigate={navigate}
              onPreviewFile={(file) => void handlePreviewFile(file)}
            />
          )}

          {activeNav === 'translator' && (
            <TranslatorView
              saved={translations}
              onSaveTranslation={(entry) => {
                setTranslations((prev) => [entry, ...prev.filter((t) => t.id !== entry.id)]);
                notify('Translation saved locally.');
              }}
              onDeleteTranslation={(id) =>
                setTranslations((prev) => prev.filter((t) => t.id !== id))
              }
              onToast={notify}
            />
          )}

          {activeNav === 'pcbridge' && (
            <PCBridgeView
              roomId={roomId}
              lanAddresses={lanAddresses}
              peers={peers}
              onToast={notify}
            />
          )}

          {activeNav === 'doctor' && (
            <NetworkDoctorView
              isOnline={isOnline}
              signalingState={signalingState}
              connectedCount={connectedCount}
              battery={battery}
              storage={storage}
            />
          )}

          {activeNav === 'automation' && (
            <AutomationView
              rules={automationRules}
              logs={automationLogs}
              onAddRule={(rule) => {
                const created: AutomationRule = {
                  ...rule,
                  id: `auto-${crypto.randomUUID().slice(0, 8)}`,
                  runCount: 0,
                };
                setAutomationRules((prev) => [created, ...prev]);
                notify(`Created automation rule "${created.name}".`);
              }}
              onToggleRule={(id) =>
                setAutomationRules((prev) =>
                  prev.map((r) => (r.id === id ? {...r, enabled: !r.enabled} : r)),
                )
              }
              onDeleteRule={(id) =>
                setAutomationRules((prev) => prev.filter((r) => r.id !== id))
              }
              onRunRule={(rule) => {
                setAutomationRules((prev) =>
                  prev.map((r) =>
                    r.id === rule.id
                      ? {...r, runCount: r.runCount + 1, lastRunAt: Date.now()}
                      : r,
                  ),
                );
                setAutomationLogs((prev) => [
                  {
                    id: `alog-${crypto.randomUUID().slice(0, 8)}`,
                    ruleId: rule.id,
                    ruleName: rule.name,
                    status: 'ok',
                    message: `Executed "${rule.action}" for trigger "${rule.trigger}".`,
                    createdAt: Date.now(),
                  },
                  ...prev,
                ]);
                notify(`Ran rule "${rule.name}".`);
              }}
            />
          )}

          {activeNav === 'explorer' && (
            <ExplorerView
              pins={savedPins}
              isOnline={isOnline}
              onAddPin={(pin) => {
                setSavedPins((prev) => [
                  {
                    ...pin,
                    id: `pin-${crypto.randomUUID().slice(0, 8)}`,
                    createdAt: Date.now(),
                  },
                  ...prev,
                ]);
              }}
              onDeletePin={(id) => setSavedPins((prev) => prev.filter((p) => p.id !== id))}
              onToggleFavorite={(id) =>
                setSavedPins((prev) =>
                  prev.map((p) => (p.id === id ? {...p, favorite: !p.favorite} : p)),
                )
              }
              onImportPins={(imported) => {
                setSavedPins((prev) => {
                  const map = new Map(prev.map((p) => [p.id, p]));
                  for (const p of imported) map.set(p.id, p);
                  return Array.from(map.values());
                });
              }}
              onToast={notify}
            />
          )}

          {activeNav === 'permissions' && (
            <PermissionsView
              peers={peers}
              policies={sharePolicies}
              blockedPeerIds={prefs.blockedPeerIds}
              favouritePeerIds={prefs.favouritePeerIds}
              onAddPolicy={(policy) => {
                setSharePolicies((prev) => [
                  {
                    ...policy,
                    id: `pol-${crypto.randomUUID().slice(0, 8)}`,
                    createdAt: Date.now(),
                  },
                  ...prev,
                ]);
                notify(`Added share policy for "${policy.resourceName}".`);
              }}
              onRevokePolicy={(id) => {
                setSharePolicies((prev) => prev.filter((p) => p.id !== id));
                notify('Share policy revoked.');
              }}
              onToggleBlocked={(peerId) =>
                setPrefs((prev) => ({
                  ...prev,
                  blockedPeerIds: prev.blockedPeerIds.includes(peerId)
                    ? prev.blockedPeerIds.filter((id) => id !== peerId)
                    : [...prev.blockedPeerIds, peerId],
                }))
              }
              onToggleFavourite={(peerId) =>
                setPrefs((prev) => ({
                  ...prev,
                  favouritePeerIds: prev.favouritePeerIds.includes(peerId)
                    ? prev.favouritePeerIds.filter((id) => id !== peerId)
                    : [...prev.favouritePeerIds, peerId],
                }))
              }
            />
          )}

          {activeNav === 'widgets' && (
            <WidgetsView
              peers={peers}
              storage={storage}
              transfers={transfers}
              signalingState={signalingState}
              onNavigate={navigate}
            />
          )}

          {activeNav === 'backup' && (
            <BackupView
              files={files}
              rules={automationRules}
              pins={savedPins}
              translations={translations}
              records={backupRecords}
              onRecordBackup={(record) => setBackupRecords((prev) => [record, ...prev])}
              onRestorePayload={(data) => {
                if (data.rules) setAutomationRules(data.rules);
                if (data.pins) setSavedPins(data.pins);
                if (data.translations) setTranslations(data.translations);
              }}
              onToast={notify}
            />
          )}

          {activeNav === 'health' && (
            <DeviceHealthView
              storage={storage}
              battery={battery}
              transfers={transfers}
              errorLogs={errorLogs}
              onClearErrors={() => setErrorLogs([])}
            />
          )}

          {activeNav === 'tracker' && <FeatureTrackerView />}

          {activeNav === 'transfers' && (
            <TransfersView
              peers={peers}
              transfers={transfers}
              onSendFiles={async (selected, targets) => {
                await engineRef.current?.sendFilesToPeers(selected, targets);
              }}
              onSaveToVault={async (selected) => {
                await handleSaveFilesToVault(selected);
              }}
              onPause={(id) => engineRef.current?.pauseTransfer(id)}
              onResume={(id) => engineRef.current?.resumeTransfer(id)}
              onCancel={(id) => engineRef.current?.cancelTransfer(id)}
              onRetry={(id) => engineRef.current?.retryTransfer(id)}
              onRemoveCheckpoint={(id) => void handleRemoveCheckpoint(id)}
            />
          )}

          {activeNav === 'videos' && (
            <VideosView
              peers={peers}
              savedVideos={savedVideos}
              videoTransfers={videoTransfers}
              onSendVideos={async (selected, targets) => {
                await engineRef.current?.sendFilesToPeers(selected, targets);
              }}
              onSaveVideoToVault={async (selected) => {
                await handleSaveFilesToVault(selected, 'videos');
              }}
              onPreviewVideo={(vid) => void handlePreviewFile(vid)}
              onDeleteVideo={(id) => void handleDeleteFile(id)}
              onPause={(id) => engineRef.current?.pauseTransfer(id)}
              onResume={(id) => engineRef.current?.resumeTransfer(id)}
            />
          )}

          {activeNav === 'history' && (
            <HistoryView history={history} onClearHistory={handleClearHistory} />
          )}

          {activeNav === 'storage' && (
            <StorageManagerView
              files={files}
              storage={storage}
              onPreviewFile={(file) => void handlePreviewFile(file)}
              onDeleteFile={(id) => void handleDeleteFile(id)}
            />
          )}

          {activeNav === 'security' && (
            <SecurityView peers={peers} onNotify={notify} />
          )}

          {activeNav === 'settings' && (
            <SettingsView
              theme={theme}
              onToggleTheme={setTheme}
              selfName={selfName}
              roomId={roomId}
              storage={storage}
              onUpdateIdentity={handleUpdateIdentity}
              onOpenSecurity={navigate}
              onClearHistory={handleClearHistory}
              onClearVault={handleClearVault}
              onNotify={notify}
              shakeToConnect={profile.shakeToConnect}
              onToggleShakeToConnect={(next) => {
                setProfile((prev) => ({...prev, shakeToConnect: next}));
                notify(next ? 'Shake to Connect enabled.' : 'Shake to Connect disabled.');
              }}
              prefs={prefs}
              onUpdatePrefs={(patch) => setPrefs((prev) => ({...prev, ...patch}))}
              onReplayOnboarding={() => setPrefs((prev) => ({...prev, onboardingDone: false}))}
            />
          )}
          </React.Suspense>
        </main>
      </div>

      {/* Mobile bottom thumb-zone tab bar (4 core + More sheet for all 10 screens) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 pb-safe backdrop-blur-md lg:hidden dark:border-white/10 dark:bg-[#090A0E]/95"
      >
        {MOBILE_PRIMARY_TABS.map((tabId) => {
          const item = ALL_NAV_ITEMS.find((n) => n.id === tabId);
          if (!item) return null;
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={tabId}
              type="button"
              onClick={() => navigate(tabId)}
              className={`flex min-h-[54px] flex-col items-center justify-center gap-1 transition-colors ${
                active ? 'text-blue-600 dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[10px] font-medium tracking-tight leading-none">{item.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setShowMobileMenu(true)}
          className={`flex min-h-[54px] flex-col items-center justify-center gap-1 transition-colors ${
            !MOBILE_PRIMARY_TABS.includes(activeNav)
              ? 'text-blue-600 dark:text-sky-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Menu className="h-5 w-5" />
          <span className="text-[10px] font-medium tracking-tight leading-none">More</span>
        </button>
      </nav>

      {/* Mobile slide-up menu sheet */}
      {showMobileMenu && (
        <div
          onClick={() => setShowMobileMenu(false)}
          className="fixed inset-0 z-50 flex items-end bg-black/65 backdrop-blur-sm lg:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[80dvh] overflow-y-auto rounded-t-3xl border-t border-slate-200 bg-white p-5 pb-[max(2rem,env(safe-area-inset-bottom))] dark:border-[#2B3345] dark:bg-[#151923]"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-white/10">
              <p className="font-display text-base font-semibold text-slate-900 dark:text-white">All OBSIDIAN X sections</p>
              <button
                type="button"
                onClick={() => setShowMobileMenu(false)}
                aria-label="Close menu"
                className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {ALL_NAV_ITEMS.filter((item) => !MOBILE_PRIMARY_TABS.includes(item.id)).map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`flex min-h-[48px] items-center gap-3 rounded-xl border px-3.5 text-left text-sm font-medium ${
                      active
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-600/20 dark:text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-white/10 dark:bg-[#050609] dark:text-slate-200'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Offline indicator */}
      {!isOnline && (
        <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-4 z-40 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-950/90 px-3.5 py-2 text-xs font-medium text-amber-200 shadow-lg lg:bottom-5">
          <WifiOff className="h-3.5 w-3.5" />
          Offline mode — DataBank remains available
        </div>
      )}

      {/* Non-blocking toast message */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-40 flex max-w-[min(24rem,calc(100vw-2rem))] items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-medium text-slate-900 shadow-2xl dark:border-[#FF174F]/40 dark:bg-[#151923] dark:text-slate-100 lg:bottom-5"
        >
          <span className="flex-1">{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Security consent and preview modals */}
      <ConnectionConsentModal
        request={incomingConn}
        onRespond={(peerId, accepted) => engineRef.current?.respondToConnection(peerId, accepted)}
      />
      <FileConsentModal
        offer={incomingOffer}
        onRespond={(transferId, accepted) => engineRef.current?.respondToFileOffer(transferId, accepted)}
      />
      <FilePreviewModal
        file={previewFile}
        blob={previewBlob}
        onClose={() => {
          setPreviewFile(null);
          setPreviewBlob(null);
        }}
      />
      <CommandSearchModal
        open={showCommandSearch}
        onClose={() => setShowCommandSearch(false)}
        peers={peers}
        files={files}
        messages={chatMessages}
        onNavigate={navigate}
      />
      <OnboardingModal
        open={!showSplash && !prefs.onboardingDone}
        onComplete={() => setPrefs((prev) => ({...prev, onboardingDone: true}))}
      />
      <NovaFloatingOrb
        ctx={novaContext}
        autoGreet={prefs.novaAutoGreet !== false}
        hidden={activeNav === 'nova'}
        onOpenFullNova={() => navigate('nova')}
        onNavigate={navigate}
        onOpenGame={(gameId) => {
          setActiveGameId(gameId);
          navigate('novaarcade');
        }}
        onCreateFolder={(name) => void handleCreateFolder(name)}
        onChangeThemePreset={(preset) => setPrefs((prev) => ({...prev, themePreset: preset}))}
      />
    </div>
  );
}
