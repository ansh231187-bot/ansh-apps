import React, {useEffect, useRef, useState} from 'react';
import {
  Check,
  ClipboardCopy,
  ClipboardPaste,
  Contact2,
  Mic,
  Radio,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ConnectedPeerMeta,
  OfflineContactCard,
  SharedClipboardItem,
  UserIdentityProfile,
  WalkieVoicePacket,
} from '../types';
import {formatRelativeTime} from '../utils/format';

interface WalkieViewProps {
  peers: ConnectedPeerMeta[];
  identity: UserIdentityProfile;
  isRoomOnline: boolean;
  voicePackets: WalkieVoicePacket[];
  clipboardItems: SharedClipboardItem[];
  contactCards: OfflineContactCard[];
  onSendWalkieVoice: (audioDataUrl: string, durationSec: number) => boolean;
  onSendClipboard: (text: string, toPeerId?: string, sensitive?: boolean) => boolean;
  onUpdateClipboardStatus: (id: string, status: 'accepted' | 'rejected') => void;
  onClearClipboard: () => void;
  onShareContact: (card: {
    toPeerId?: string;
    name: string;
    phone?: string;
    email?: string;
  }) => boolean;
  onToast: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

type WalkieTab = 'ptt' | 'clipboard' | 'contacts';

export const WalkieView: React.FC<WalkieViewProps> = ({
  peers,
  identity,
  isRoomOnline,
  voicePackets,
  clipboardItems,
  contactCards,
  onSendWalkieVoice,
  onSendClipboard,
  onUpdateClipboardStatus,
  onClearClipboard,
  onShareContact,
  onToast,
}) => {
  const [tab, setTab] = useState<WalkieTab>('ptt');
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);

  // Shared clipboard form
  const [clipText, setClipText] = useState('');
  const [clipPeer, setClipPeer] = useState('');
  const [clipSensitive, setClipSensitive] = useState(false);

  // Contact card form
  const [contactPeer, setContactPeer] = useState('');
  const [contactName, setContactName] = useState(identity.displayName);
  const [contactPhone, setContactPhone] = useState(identity.emergencyContact?.phone || '');
  const [contactEmail, setContactEmail] = useState('');

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    };
  }, []);

  const stopRecording = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const startRecording = async () => {
    if (!isRoomOnline) {
      onToast('Connect to the local room to broadcast voice clips.', 'error');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onToast('Voice recording is not supported in this browser.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      const rec = new MediaRecorder(stream, {
        audioBitsPerSecond: 24000,
      });
      chunksRef.current = [];
      startedAtRef.current = Date.now();
      setRecSeconds(0);

      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const durationSec = Math.max(0.5, (Date.now() - startedAtRef.current) / 1000);
        const blob = new Blob(chunksRef.current, {type: rec.mimeType || 'audio/webm'});
        if (blob.size > 130_000) {
          onToast('Voice clip exceeded 130 KB limit — keep push-to-talk clips under 8 seconds.', 'error');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          if (dataUrl) {
            const ok = onSendWalkieVoice(dataUrl, Number(durationSec.toFixed(1)));
            onToast(ok ? 'Voice clip broadcast to room.' : 'Room offline.', ok ? 'success' : 'error');
          }
        };
        reader.readAsDataURL(blob);
      };

      recorderRef.current = rec;
      rec.start();
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        const elapsed = (Date.now() - startedAtRef.current) / 1000;
        setRecSeconds(elapsed);
        if (elapsed >= 8) {
          stopRecording();
        }
      }, 200);
    } catch {
      onToast('Microphone permission denied or unavailable.', 'error');
    }
  };

  const handleSendClip = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clipText.trim()) return;
    const ok = onSendClipboard(clipText.trim(), clipPeer || undefined, clipSensitive);
    if (ok) {
      setClipText('');
      onToast('Shared text sent (peer must accept before copying).', 'success');
    } else {
      onToast('Connect to the local room first.', 'error');
    }
  };

  const handleShareCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim()) return;
    const ok = onShareContact({
      toPeerId: contactPeer || undefined,
      name: contactName.trim(),
      phone: contactPhone.trim() || undefined,
      email: contactEmail.trim() || undefined,
    });
    if (ok) {
      onToast('Contact card shared with room.', 'success');
    } else {
      onToast('Connect to the local room first.', 'error');
    }
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast('Copied to your clipboard.', 'success');
    } catch {
      onToast('Clipboard access was blocked by the browser.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Walkie-Talkie, Clipboard & Contacts
        </h2>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
          Short push-to-talk voice clips, voluntary shared clipboard snippets, and permission-based contact cards.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            {id: 'ptt', label: 'Walkie-Talkie', icon: Radio},
            {id: 'clipboard', label: `Shared Clipboard (${clipboardItems.length})`, icon: ClipboardPaste},
            {id: 'contacts', label: `Contact Cards (${contactCards.length})`, icon: Contact2},
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'border-cyan-500 bg-cyan-500 text-slate-950 shadow-sm shadow-cyan-500/30'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* WALKIE-TALKIE TAB */}
      {tab === 'ptt' && (
        <div className="grid gap-5 lg:grid-cols-5">
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-white/10 dark:bg-white/[0.03] lg:col-span-2">
            <button
              type="button"
              onClick={() => (recording ? stopRecording() : void startRecording())}
              className={`flex h-36 w-36 flex-col items-center justify-center rounded-full border-4 transition ${
                recording
                  ? 'animate-pulse border-red-400 bg-red-500 text-white shadow-xl shadow-red-500/40'
                  : 'border-cyan-400/50 bg-cyan-500/15 text-cyan-600 hover:bg-cyan-500/25 dark:text-[#FF174F]'
              }`}
            >
              {recording ? <Square className="h-10 w-10" /> : <Mic className="h-10 w-10" />}
              <span className="mt-2 text-xs font-bold uppercase tracking-wider">
                {recording ? `${recSeconds.toFixed(1)}s / 8s` : 'Tap to Talk'}
              </span>
            </button>
            <p className="mt-5 text-sm font-semibold text-slate-900 dark:text-white">
              {recording ? 'Recording clip — tap to send' : 'Push-to-Talk Room Broadcast'}
            </p>
            <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">
              Records up to 8 seconds (&lt;130 KB) and relays over the active room connection. Direct radio/Bluetooth PTT requires native Android hardware APIs.
            </p>
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.03] lg:col-span-3">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Recent Voice Clips ({voicePackets.length})
            </h3>
            {voicePackets.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
                No voice clips received yet.
              </div>
            ) : (
              <div className="space-y-3">
                {voicePackets.map((pkt) => (
                  <div
                    key={pkt.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-white/10 dark:bg-white/[0.02]"
                  >
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {pkt.fromPeerName}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {pkt.durationSec}s · {formatRelativeTime(pkt.createdAt)}
                      </span>
                    </div>
                    <audio controls src={pkt.audioDataUrl} className="h-9 w-full" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SHARED CLIPBOARD TAB */}
      {tab === 'clipboard' && (
        <div className="grid gap-5 lg:grid-cols-5">
          <form
            onSubmit={handleSendClip}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.03] lg:col-span-2"
          >
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Send Text Snippet
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              NetBank never monitors your clipboard automatically. Only text you explicitly paste and send is shared.
            </p>
            <textarea
              rows={4}
              value={clipText}
              onChange={(e) => setClipText(e.target.value)}
              placeholder="Paste a link, code, or short note to send..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
            />
            <select
              value={clipPeer}
              onChange={(e) => setClipPeer(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
            >
              <option value="">All devices in room</option>
              {peers.map((p) => (
                <option key={p.peer.id} value={p.peer.id}>
                  Only {p.peer.name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={clipSensitive}
                onChange={(e) => setClipSensitive(e.target.checked)}
                className="h-4 w-4 rounded accent-amber-500"
              />
              Mark as sensitive (blur preview until accepted)
            </label>
            <button
              type="submit"
              disabled={!isRoomOnline || !clipText.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              Send Snippet
            </button>
          </form>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.03] lg:col-span-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Received Snippets ({clipboardItems.length})
              </h3>
              {clipboardItems.length > 0 && (
                <button
                  type="button"
                  onClick={onClearClipboard}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.06]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
            </div>
            {clipboardItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
                No incoming clipboard items.
              </div>
            ) : (
              <div className="space-y-2.5">
                {clipboardItems.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-white/10 dark:bg-white/[0.02]"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {item.fromPeerName}
                      </span>
                      <span>
                        {formatRelativeTime(item.createdAt)} · {item.status}
                      </span>
                    </div>
                    <p
                      className={`mt-2 break-words text-sm text-slate-800 dark:text-slate-200 ${
                        item.sensitive && item.status === 'pending' ? 'select-none blur-sm' : ''
                      }`}
                    >
                      {item.text}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {item.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onUpdateClipboardStatus(item.id, 'accepted')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateClipboardStatus(item.id, 'rejected')}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-600 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400"
                          >
                            <X className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </>
                      )}
                      {item.status === 'accepted' && (
                        <button
                          type="button"
                          onClick={() => void handleCopy(item.text)}
                          className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 px-2.5 py-1.5 text-xs font-semibold text-cyan-700 dark:text-[#FF174F]"
                        >
                          <ClipboardCopy className="h-3.5 w-3.5" />
                          Copy Text
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* OFFLINE CONTACT CARDS TAB */}
      {tab === 'contacts' && (
        <div className="grid gap-5 lg:grid-cols-5">
          <form
            onSubmit={handleShareCard}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.03] lg:col-span-2"
          >
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Share Your Contact Card
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ID: <span className="font-mono font-semibold">{identity.netbankId}</span>. Shared only when you press Share.
            </p>
            <input
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Display name"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
            />
            <input
              type="text"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="Phone (optional)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
            />
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="Email (optional)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
            />
            <select
              value={contactPeer}
              onChange={(e) => setContactPeer(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
            >
              <option value="">Share with room</option>
              {peers.map((p) => (
                <option key={p.peer.id} value={p.peer.id}>
                  Only {p.peer.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={!isRoomOnline}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Contact2 className="h-4 w-4" />
              Share Contact Card
            </button>
          </form>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.03] lg:col-span-3">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Received Contact Cards ({contactCards.length})
            </h3>
            {contactCards.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
                No contact cards received yet.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {contactCards.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-white/10 dark:bg-white/[0.02]"
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{c.name}</p>
                    <p className="font-mono text-[11px] text-cyan-600 dark:text-[#32D9FF]">
                      {c.netbankId}
                    </p>
                    {c.phone && (
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Tel: {c.phone}</p>
                    )}
                    {c.email && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">Email: {c.email}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
