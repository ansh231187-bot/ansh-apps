import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Hash,
  Info,
  Link2,
  MapPin,
  MessageSquare,
  Mic,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Square,
  Trash2,
  User,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  ChatChannelType,
  ChatGeoPoint,
  ChatGroup,
  ChatMessage,
  ChatPriority,
  ConnectedPeerMeta,
} from '../types';
import {formatRelativeTime} from '../utils/format';

interface ChatViewProps {
  selfId: string;
  selfName: string;
  roomId: string;
  peers: ConnectedPeerMeta[];
  groups: ChatGroup[];
  messages: ChatMessage[];
  signalingState: 'connecting' | 'online' | 'offline';
  onSendMessage: (params: {
    channelId: string;
    channelType: ChatChannelType;
    targetPeerId?: string;
    text: string;
    priority: ChatPriority;
    coords?: ChatGeoPoint;
    audioDataUrl?: string;
  }) => void;
  onReactMessage?: (messageId: string, emoji: string) => void;
  onDeleteMessage?: (messageId: string) => void;
  onCreateGroup: (name: string, memberIds: string[]) => void;
  onRetryQueued: () => void;
  onNotify?: (msg: string) => void;
}

const REACTION_EMOJIS = ['👍', '❤️', '🔥', '😂', '😮'];

const SOS_PRESETS = [
  'Need urgent assistance at my location.',
  'Medical emergency — please respond.',
  'Low battery — staying reachable here.',
  'Status check: I am safe.',
];

export function makeDirectChannelId(a: string, b: string): string {
  return `dm-${[a, b].sort().join('_')}`;
}

export const ChatView: React.FC<ChatViewProps> = ({
  selfId,
  selfName,
  roomId,
  peers,
  groups,
  messages,
  signalingState,
  onSendMessage,
  onReactMessage,
  onDeleteMessage,
  onCreateGroup,
  onRetryQueued,
  onNotify,
}) => {
  const [activeChannelId, setActiveChannelId] = useState<string>('general');
  const [activeChannelType, setActiveChannelType] = useState<ChatChannelType>('group');
  const [activeTargetPeerId, setActiveTargetPeerId] = useState<string | undefined>(undefined);
  const [draft, setDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [linkCopied, setLinkCopied] = useState(false);
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const handleCopyInviteLink = async () => {
    const inviteUrl = `${window.location.origin}/?room=${encodeURIComponent(roomId)}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setLinkCopied(true);
      onNotify?.(`Copied invite link for room ${roomId}.`);
      window.setTimeout(() => setLinkCopied(false), 1800);
    } catch {
      onNotify?.(`Share this room code: ${roomId}`);
    }
  };

  const [showNewGroup, setShowNewGroup] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);

  const [showSosModal, setShowSosModal] = useState(false);
  const [sosText, setSosText] = useState(SOS_PRESETS[0]);
  const [attachGps, setAttachGps] = useState(true);
  const [gpsPoint, setGpsPoint] = useState<ChatGeoPoint | null>(null);
  const [gpsState, setGpsState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [gpsError, setGpsError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const queuedCount = useMemo(
    () => messages.filter((m) => m.transport === 'queued').length,
    [messages],
  );

  const activePeer = useMemo(
    () => peers.find((p) => p.peer.id === activeTargetPeerId),
    [peers, activeTargetPeerId],
  );

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === activeChannelId),
    [groups, activeChannelId],
  );

  const visibleMessages = useMemo(() => {
    const base =
      activeChannelType === 'emergency'
        ? messages.filter((m) => m.priority === 'emergency' || m.channelType === 'emergency')
        : messages.filter((m) => m.channelId === activeChannelId);
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? base.filter((m) => m.text.toLowerCase().includes(q) || m.senderName.toLowerCase().includes(q))
      : base;
    return filtered.sort((a, b) => a.createdAt - b.createdAt);
  }, [messages, activeChannelId, activeChannelType, searchQuery]);

  const toggleVoiceNote = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onNotify?.('Voice notes are not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, {type: rec.mimeType || 'audio/webm'});
        if (blob.size > 130 * 1024) {
          onNotify?.('Voice note is too long (keep it under ~8 seconds).');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string' && reader.result.startsWith('data:audio/')) {
            onSendMessage({
              channelId: activeChannelId,
              channelType: activeChannelType,
              targetPeerId: activeTargetPeerId,
              text: 'Voice note',
              priority: activeChannelType === 'emergency' ? 'emergency' : 'normal',
              audioDataUrl: reader.result,
            });
          }
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
      onNotify?.('Recording voice note… tap Stop to send.');
      window.setTimeout(() => {
        if (recorderRef.current && recorderRef.current.state === 'recording') {
          recorderRef.current.stop();
          setRecording(false);
        }
      }, 9000);
    } catch {
      onNotify?.('Microphone permission denied.');
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({behavior: 'smooth'});
  }, [visibleMessages.length, activeChannelId]);

  const requestGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsState('error');
      setGpsError('Geolocation is not supported in this browser.');
      return;
    }
    setGpsState('loading');
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsPoint({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lon: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy),
        });
        setGpsState('idle');
      },
      (err) => {
        setGpsState('error');
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. SOS will send without coordinates.'
            : 'Unable to fetch GPS coordinates.',
        );
      },
      {enableHighAccuracy: true, timeout: 10000, maximumAge: 30000},
    );
  };

  useEffect(() => {
    if (showSosModal && attachGps && !gpsPoint && gpsState === 'idle') {
      requestGps();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showSosModal, attachGps]);

  const openChannel = (id: string, type: ChatChannelType, targetPeerId?: string) => {
    setActiveChannelId(id);
    setActiveChannelType(type);
    setActiveTargetPeerId(targetPeerId);
  };

  const handleSendSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onSendMessage({
      channelId: activeChannelId,
      channelType: activeChannelType,
      targetPeerId: activeTargetPeerId,
      text,
      priority: activeChannelType === 'emergency' ? 'emergency' : 'normal',
    });
    setDraft('');
  };

  const handleCreateGroupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = groupName.trim();
    if (!trimmed) return;
    onCreateGroup(trimmed, selectedMembers);
    setGroupName('');
    setSelectedMembers([]);
    setShowNewGroup(false);
  };

  const handleSendSos = () => {
    const text = sosText.trim() || SOS_PRESETS[0];
    onSendMessage({
      channelId: 'emergency',
      channelType: 'emergency',
      text,
      priority: 'emergency',
      coords: attachGps && gpsPoint ? gpsPoint : undefined,
    });
    setShowSosModal(false);
    openChannel('emergency', 'emergency');
  };

  const activeTitle =
    activeChannelType === 'emergency'
      ? 'Emergency SOS Feed'
      : activeChannelType === 'direct'
        ? activePeer?.peer.name || 'Direct Message'
        : activeChannelId === 'general'
          ? 'General Mesh'
          : activeGroup?.name || 'Group Chat';

  const activeSubtitle =
    activeChannelType === 'emergency'
      ? `High-priority alerts broadcast to everyone in room ${roomId}`
      : activeChannelType === 'direct'
        ? activePeer?.channelOpen
          ? 'Direct encrypted WebRTC channel open'
          : signalingState === 'online'
            ? 'Connected via local room mesh relay'
            : 'Offline — messages queue until reconnected'
        : activeChannelId === 'general'
          ? `Open group chat for room ${roomId} (${peers.length + 1} devices)`
          : `${(activeGroup?.memberIds.length || 0) > 0 ? `${activeGroup?.memberIds.length} invited` : 'Open room group'} · Room ${roomId}`;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            OBSIDIAN X Messenger &amp; SOS
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            1-to-1 and group messaging with voice notes, reactions, offline queue, and Emergency SOS alerts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {queuedCount > 0 && signalingState === 'online' && (
            <button
              type="button"
              onClick={onRetryQueued}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-200 whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Send {queuedCount} queued
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopyInviteLink()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-800 hover:border-blue-400 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200 dark:hover:border-blue-500/50 whitespace-nowrap"
          >
            {linkCopied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Link2 className="h-3.5 w-3.5" />}
            {linkCopied ? 'Link copied' : 'Invite link'}
          </button>
          <button
            type="button"
            onClick={() => setShowNewGroup(true)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-800 hover:border-blue-400 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200 dark:hover:border-blue-500/50 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            New group
          </button>
          <button
            type="button"
            onClick={() => setShowSosModal(true)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-rose-500 whitespace-nowrap"
          >
            <ShieldAlert className="h-4 w-4" />
            Emergency SOS
          </button>
        </div>
      </div>

      {/* Accurate online + offline transport info */}
      <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs leading-relaxed text-blue-900 dark:border-blue-500/25 dark:bg-blue-950/25 dark:text-sky-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-sky-400" />
        <p>
          Works <strong>online over the internet</strong> (share the <strong>Invite link</strong> with anyone on mobile data or Wi-Fi) and on local networks via WebRTC P2P &amp; room relay. When disconnected, messages stay <strong>queued offline</strong> and auto-send as soon as you reconnect. Hardware-only Bluetooth and Wi-Fi Direct radio chat requires a native Android APK.
        </p>
      </div>

      {/* Main chat shell */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Channel list */}
        <aside className="rounded-2xl border border-slate-200 bg-white p-3 space-y-4 lg:col-span-4 dark:border-[#2B3345]/40 dark:bg-[#151923]">
          <div className="space-y-1">
            <p className="px-2.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              Channels
            </p>
            <button
              type="button"
              onClick={() => openChannel('emergency', 'emergency')}
              className={`flex min-h-[42px] w-full items-center justify-between rounded-xl px-3 text-sm font-medium transition-colors ${
                activeChannelType === 'emergency'
                  ? 'border border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-200'
                  : 'border border-transparent text-rose-700 hover:bg-rose-50/60 dark:text-rose-300 dark:hover:bg-rose-950/25'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Emergency SOS
              </span>
              <span className="font-mono text-xs tabular-nums">
                {messages.filter((m) => m.priority === 'emergency' || m.channelType === 'emergency').length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => openChannel('general', 'group')}
              className={`flex min-h-[42px] w-full items-center justify-between rounded-xl px-3 text-sm font-medium transition-colors ${
                activeChannelId === 'general' && activeChannelType === 'group'
                  ? 'border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-600/20 dark:text-white'
                  : 'border border-transparent text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/50'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Hash className="h-4 w-4 shrink-0" />
                General Mesh
              </span>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {messages.filter((m) => m.channelId === 'general').length}
              </span>
            </button>
          </div>

          {/* Custom groups */}
          <div className="space-y-1 border-t border-slate-200 pt-3 dark:border-white/10">
            <div className="flex items-center justify-between px-2.5">
              <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                Group chats ({groups.length})
              </p>
              <button
                type="button"
                onClick={() => setShowNewGroup(true)}
                aria-label="Create group chat"
                className="text-blue-600 hover:text-blue-500 dark:text-sky-400"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            {groups.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-slate-500 dark:text-slate-400">
                No custom groups yet. Tap New group to start one.
              </p>
            ) : (
              groups.map((grp) => {
                const active = activeChannelId === grp.id && activeChannelType === 'group';
                return (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => openChannel(grp.id, 'group')}
                    className={`flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 text-sm font-medium transition-colors ${
                      active
                        ? 'border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-600/20 dark:text-white'
                        : 'border border-transparent text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Users className="h-4 w-4 shrink-0" />
                      <span className="truncate">{grp.name}</span>
                    </span>
                    <span className="font-mono text-xs text-slate-400 tabular-nums">
                      {messages.filter((m) => m.channelId === grp.id).length}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {/* Direct messages */}
          <div className="space-y-1 border-t border-slate-200 pt-3 dark:border-white/10">
            <p className="px-2.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              Nearby devices ({peers.length})
            </p>
            {peers.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-slate-500 dark:text-slate-400">
                Open OBSIDIAN X on another device in room {roomId} to chat directly.
              </p>
            ) : (
              peers.map((item) => {
                const dmId = makeDirectChannelId(selfId, item.peer.id);
                const active = activeChannelId === dmId && activeChannelType === 'direct';
                return (
                  <button
                    key={item.peer.id}
                    type="button"
                    onClick={() => openChannel(dmId, 'direct', item.peer.id)}
                    className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl px-3 text-sm font-medium transition-colors ${
                      active
                        ? 'border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-600/20 dark:text-white'
                        : 'border border-transparent text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <User className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.peer.name}</span>
                    </span>
                    <span className="shrink-0 text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                      {item.channelOpen ? 'P2P' : 'Mesh'}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Active conversation thread */}
        <section className="flex min-h-[460px] flex-col rounded-2xl border border-slate-200 bg-white lg:col-span-8 dark:border-[#2B3345]/40 dark:bg-[#151923]">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-white/10">
            <div className="min-w-0">
              <h3 className="truncate font-display text-base font-semibold text-slate-900 dark:text-white">
                {activeTitle}
              </h3>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {activeSubtitle}
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:border-[#2B3345] dark:bg-[#050609] dark:text-slate-300">
              {signalingState === 'online' ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-emerald-500" />
                  Online · Ready
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-amber-500" />
                  Offline · Queued
                </>
              )}
            </span>
          </div>

          {/* Search bar */}
          <div className="px-4 py-2 border-b border-slate-100 dark:border-white/10">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search messages in this channel..."
                className="w-full rounded-lg bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-cyan-500 dark:bg-[#050609] dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3 max-h-[420px]">
            {visibleMessages.length === 0 ? (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center">
                {activeChannelType === 'emergency' ? (
                  <ShieldAlert className="h-9 w-9 text-slate-400 dark:text-slate-600" />
                ) : (
                  <MessageSquare className="h-9 w-9 text-slate-400 dark:text-slate-600" />
                )}
                <p className="mt-3 text-sm font-medium text-slate-800 dark:text-slate-200">
                  {activeChannelType === 'emergency'
                    ? 'No emergency alerts in this room'
                    : 'No messages yet'}
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                  {activeChannelType === 'emergency'
                    ? 'Use the Emergency SOS button to alert everyone in this room with optional live GPS coordinates.'
                    : 'Send a message below. Messages stay saved locally on this device even offline.'}
                </p>
              </div>
            ) : (
              visibleMessages.map((msg) => {
                const isMine = msg.senderId === selfId || msg.senderName === selfName && msg.transport === 'queued';
                const isSos = msg.priority === 'emergency' || msg.channelType === 'emergency';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        isSos
                          ? 'border border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-500/50 dark:bg-rose-950/50 dark:text-rose-100'
                          : isMine
                            ? 'bg-blue-600 text-white'
                            : 'border border-slate-200 bg-slate-50 text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-slate-100'
                      }`}
                    >
                      <div className="mb-1 flex items-center gap-2 text-[11px] opacity-80">
                        {isSos && <AlertTriangle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-300" />}
                        <span className="font-semibold">
                          {isMine ? 'You' : msg.senderName}
                        </span>
                        {isSos && <span className="font-mono uppercase tracking-wide">SOS</span>}
                      </div>
                      <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                      {msg.audioDataUrl && (
                        <audio src={msg.audioDataUrl} controls className="mt-2 h-8 w-52 max-w-full" />
                      )}
                      {msg.coords && (
                        <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-black/10 bg-white/70 px-2.5 py-1 font-mono text-[11px] text-slate-800 dark:border-white/10 dark:bg-black/30 dark:text-sky-200">
                          <MapPin className="h-3 w-3 shrink-0" />
                          {msg.coords.lat.toFixed(5)}, {msg.coords.lon.toFixed(5)} (±{msg.coords.accuracy}m)
                        </div>
                      )}
                    </div>

                    {/* Reaction pills */}
                    {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1 px-1">
                        {Object.entries(msg.reactions).map(([emoji, users]) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => onReactMessage?.(msg.id, emoji)}
                            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] dark:border-[#2B3345] dark:bg-[#1D2330] cursor-pointer"
                          >
                            <span>{emoji}</span>
                            <span className="font-mono text-[10px] text-slate-600 dark:text-slate-300 tabular-nums">
                              {users.length}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="mt-1 flex flex-wrap items-center gap-2 px-1 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>{formatRelativeTime(msg.createdAt)}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        {msg.transport === 'queued' && <Clock className="h-3 w-3 text-amber-500" />}
                        {msg.transport === 'webrtc'
                          ? 'WebRTC P2P'
                          : msg.transport === 'mesh'
                            ? 'Mesh room'
                            : 'Queued offline'}
                      </span>
                      {onReactMessage && (
                        <span className="inline-flex items-center gap-0.5 ml-1">
                          {REACTION_EMOJIS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              aria-label={`React ${emoji}`}
                              onClick={() => onReactMessage(msg.id, emoji)}
                              className="px-1 hover:scale-125 transition-transform cursor-pointer opacity-70 hover:opacity-100"
                            >
                              {emoji}
                            </button>
                          ))}
                        </span>
                      )}
                      {isMine && onDeleteMessage && (
                        <button
                          type="button"
                          aria-label="Delete message"
                          onClick={() => onDeleteMessage(msg.id)}
                          className="text-rose-500 hover:text-rose-400 cursor-pointer ml-1"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          <form
            onSubmit={handleSendSubmit}
            className="flex items-center gap-2 border-t border-slate-200 p-3 dark:border-white/10"
          >
            <button
              type="button"
              onClick={() => void toggleVoiceNote()}
              aria-label={recording ? 'Stop voice note' : 'Record voice note'}
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition-colors cursor-pointer shrink-0 ${
                recording
                  ? 'bg-rose-600 text-white animate-pulse'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-cyan-400 dark:border-[#2B3345] dark:bg-[#050609] dark:text-slate-200'
              }`}
            >
              {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                recording
                  ? 'Recording voice note (max 9s)…'
                  : activeChannelType === 'emergency'
                    ? 'Type an emergency update...'
                    : `Message ${activeTitle}...`
              }
              maxLength={1000}
              className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-[#2B3345] dark:bg-[#050609] dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-medium text-white transition-colors disabled:opacity-45 whitespace-nowrap cursor-pointer ${
                activeChannelType === 'emergency'
                  ? 'bg-rose-600 hover:bg-rose-500'
                  : 'bg-blue-600 hover:bg-blue-500'
              }`}
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </section>
      </div>

      {/* Create Group Modal */}
      {showNewGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCreateGroupSubmit}
            role="dialog"
            aria-modal="true"
            aria-label="Create group chat"
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-blue-500/30 dark:bg-[#151923]"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Create group chat
              </h3>
              <button
                type="button"
                onClick={() => setShowNewGroup(false)}
                aria-label="Close group dialog"
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Group name
                </label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="e.g. Rescue Team, Hostel Wi-Fi, Hackathon"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-[#2B3345] dark:bg-[#050609] dark:text-white"
                />
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Select room members (optional)
                </p>
                {peers.length === 0 ? (
                  <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-500 dark:border-white/10 dark:bg-[#050609] dark:text-slate-400">
                    No other devices are online right now. The group will be visible to everyone who joins room {roomId}.
                  </p>
                ) : (
                  <div className="max-h-40 space-y-1.5 overflow-y-auto">
                    {peers.map((item) => {
                      const checked = selectedMembers.includes(item.peer.id);
                      return (
                        <label
                          key={item.peer.id}
                          className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 dark:border-white/10 dark:bg-[#050609] dark:text-slate-200"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedMembers((prev) =>
                                prev.includes(item.peer.id)
                                  ? prev.filter((id) => id !== item.peer.id)
                                  : [...prev, item.peer.id],
                              )
                            }
                            className="h-4 w-4 rounded border-slate-300 text-blue-600"
                          />
                          <span className="truncate font-medium">{item.peer.name}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowNewGroup(false)}
                className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!groupName.trim()}
                className="min-h-[44px] flex-1 rounded-xl bg-blue-600 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-45"
              >
                Create group
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Emergency SOS Broadcast Modal */}
      {showSosModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Send Emergency SOS Alert"
            className="w-full max-w-md rounded-2xl border border-rose-300 bg-white p-6 shadow-2xl dark:border-rose-500/40 dark:bg-[#151923]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
                  <ShieldAlert className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    Emergency SOS alert
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Broadcasts immediately to room {roomId} & connected peers
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSosModal(false)}
                aria-label="Close SOS dialog"
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {SOS_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSosText(preset)}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                      sosText === preset
                        ? 'border-rose-500 bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
                        : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-[#2B3345] dark:bg-[#050609] dark:text-slate-300'
                    }`}
                  >
                    {preset.split('—')[0].trim()}
                  </button>
                ))}
              </div>

              <textarea
                rows={3}
                maxLength={500}
                value={sosText}
                onChange={(e) => setSosText(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-[#2B3345] dark:bg-[#050609] dark:text-white"
              />

              <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-white/10 dark:bg-[#050609] dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={attachGps}
                  onChange={(e) => setAttachGps(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-rose-600"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">Attach real GPS coordinates</p>
                  {attachGps && (
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-sky-300">
                      {gpsState === 'loading'
                        ? 'Reading device GPS...'
                        : gpsPoint
                          ? `${gpsPoint.lat.toFixed(5)}, ${gpsPoint.lon.toFixed(5)} (±${gpsPoint.accuracy}m)`
                          : gpsError || 'Waiting for location permission.'}
                    </p>
                  )}
                </div>
                {attachGps && gpsState !== 'loading' && (
                  <button
                    type="button"
                    onClick={requestGps}
                    className="shrink-0 text-[11px] font-medium text-blue-600 dark:text-sky-400"
                  >
                    Refresh
                  </button>
                )}
              </label>
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                SOS only notifies devices in your NetBank room. It does not replace official emergency services (112 / 911).
              </p>
            </div>

            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowSosModal(false)}
                className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSendSos}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 text-xs font-semibold text-white hover:bg-rose-500"
              >
                <ShieldAlert className="h-4 w-4" />
                Broadcast SOS
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
