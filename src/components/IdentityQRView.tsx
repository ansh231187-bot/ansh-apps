import React, {useEffect, useMemo, useState} from 'react';
import QRCode from 'qrcode';
import {
  Camera,
  Check,
  Copy,
  HeartPulse,
  Info,
  KeyRound,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
  Vibrate,
} from 'lucide-react';
import type {ConnectedPeerMeta, PairingInvite, UserIdentityProfile} from '../types';

interface IdentityQRViewProps {
  profile: UserIdentityProfile;
  roomId: string;
  peers: ConnectedPeerMeta[];
  invites: PairingInvite[];
  onSaveProfile: (next: UserIdentityProfile) => void;
  onCreateInvite: () => void;
  onRevokeInvite: (code: string) => void;
  onNotify: (msg: string) => void;
}

export const IdentityQRView: React.FC<IdentityQRViewProps> = ({
  profile,
  roomId,
  peers,
  invites,
  onSaveProfile,
  onCreateInvite,
  onRevokeInvite,
  onNotify,
}) => {
  const [draft, setDraft] = useState<UserIdentityProfile>(profile);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  const activeInvite = useMemo(
    () => invites.find((i) => !i.revoked && i.expiresAt > Date.now()),
    [invites],
  );

  const shareUrl = useMemo(() => {
    const base = typeof window !== 'undefined' ? window.location.origin : '';
    const pairParam = activeInvite ? `&pair=${encodeURIComponent(activeInvite.code)}` : '';
    return `${base}/?room=${encodeURIComponent(roomId)}&name=${encodeURIComponent(profile.displayName)}${pairParam}`;
  }, [roomId, profile.displayName, activeInvite]);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(shareUrl, {
      width: 280,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [shareUrl]);

  const copyText = (text: string, key: string) => {
    navigator.clipboard?.writeText(text).then(
      () => {
        setCopiedKey(key);
        onNotify('Copied to clipboard.');
        window.setTimeout(() => setCopiedKey(null), 1800);
      },
      () => onNotify('Could not copy automatically.'),
    );
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('Select an image file for your avatar.');
      return;
    }
    if (file.size > 512 * 1024) {
      onNotify('Avatar image must be under 512 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        const updated = {...draft, avatarDataUrl: reader.result};
        setDraft(updated);
        onSaveProfile(updated);
        onNotify('Avatar updated on your OBSIDIAN X ID.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile({
      ...draft,
      displayName: draft.displayName.trim() || 'OBSIDIAN X User',
      statusMessage: draft.statusMessage.trim().slice(0, 120),
    });
    onNotify('Digital Identity Card saved.');
  };

  const trustedPeers = peers.filter((p) => p.channelOpen || p.verifiedAt);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
          <QrCode className="w-5 h-5 text-cyan-600 dark:text-[#32D9FF]" />
          QR Connect &amp; Digital Identity
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          Share your scannable room invite, manage temporary pairing codes, and customize your OBSIDIAN X identity card.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Digital Identity Card + Real QR */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-3xl p-6 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-950 text-white border border-cyan-500/30 shadow-xl relative overflow-hidden">
            <div className="absolute -top-12 -right-12 w-40 h-40 rounded-full bg-cyan-500/15 blur-2xl pointer-events-none" />
            <div className="relative flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <label className="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center overflow-hidden shrink-0 cursor-pointer ring-2 ring-cyan-400/50">
                  {draft.avatarDataUrl ? (
                    <img src={draft.avatarDataUrl} alt="Profile avatar" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-xl font-black text-white">
                      {draft.displayName.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <span className="sr-only">Upload avatar</span>
                  <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
                  <span className="absolute bottom-0 right-0 p-1 bg-slate-950/80 rounded-tl-lg">
                    <Camera className="w-3 h-3 text-cyan-300" />
                  </span>
                </label>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold tracking-widest uppercase text-cyan-300">
                    ANSH APPS · OBSIDIAN X
                  </p>
                  <h3 className="text-lg font-bold truncate mt-0.5">{draft.displayName}</h3>
                  <p className="text-xs font-mono text-slate-300 mt-0.5">{draft.netbankId}</p>
                </div>
              </div>
              <UserCheck className="w-5 h-5 text-emerald-400 shrink-0" />
            </div>

            {draft.statusMessage && (
              <p className="relative mt-4 text-xs text-cyan-100/90 bg-white/10 rounded-xl px-3 py-2 border border-white/10">
                &ldquo;{draft.statusMessage}&rdquo;
              </p>
            )}

            <div className="relative mt-5 flex flex-col items-center bg-white rounded-2xl p-4 shadow-inner">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="OBSIDIAN X room invite QR code" className="w-48 h-48 object-contain" />
              ) : (
                <div className="w-48 h-48 flex items-center justify-center text-xs text-slate-500">
                  Generating QR code...
                </div>
              )}
              <p className="text-[11px] font-medium text-slate-600 mt-2 text-center">
                Scan with any phone camera to join room <span className="font-mono font-bold text-slate-900">{roomId}</span>
              </p>
            </div>

            <div className="relative mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => copyText(shareUrl, 'url')}
                className="flex-1 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {copiedKey === 'url' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedKey === 'url' ? 'Copied Link' : 'Copy Invite Link'}
              </button>
              <button
                type="button"
                onClick={() => copyText(draft.netbankId, 'id')}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {copiedKey === 'id' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                ID
              </button>
            </div>
          </div>

          {/* Temporary Pairing Codes */}
          <div className="rounded-2xl p-5 bg-white dark:bg-[#151923] border border-slate-200 dark:border-white/10 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-cyan-600 dark:text-[#32D9FF]" />
                Temporary Pairing Codes
              </h3>
              <button
                type="button"
                onClick={onCreateInvite}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Generate
              </button>
            </div>

            {invites.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No active pairing codes. Generate a 10-minute code to embed in your QR invite.
              </p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {invites.map((inv) => {
                  const expired = inv.expiresAt <= Date.now();
                  return (
                    <div
                      key={inv.code}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D2330]/70 border border-slate-200 dark:border-[#2B3345]/70"
                    >
                      <div>
                        <p className={`font-mono text-sm font-bold ${inv.revoked || expired ? 'line-through text-slate-400' : 'text-cyan-700 dark:text-[#FF174F]'}`}>
                          {inv.code}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {inv.revoked
                            ? 'Revoked'
                            : expired
                              ? 'Expired'
                              : `Expires ${new Date(inv.expiresAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}`}
                        </p>
                      </div>
                      {!inv.revoked && !expired && (
                        <button
                          type="button"
                          onClick={() => onRevokeInvite(inv.code)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Revoke
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Profile Form + Emergency Card + Shake + Trusted + About */}
        <div className="lg:col-span-7 space-y-4">
          <form onSubmit={handleSave} className="rounded-2xl p-5 bg-white dark:bg-[#151923] border border-slate-200 dark:border-white/10 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-cyan-600 dark:text-[#32D9FF]" />
              Identity Profile
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={draft.displayName}
                  onChange={(e) => setDraft({...draft, displayName: e.target.value})}
                  maxLength={36}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D2330] border border-slate-200 dark:border-[#2B3345] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Status Message
                </label>
                <input
                  type="text"
                  value={draft.statusMessage}
                  onChange={(e) => setDraft({...draft, statusMessage: e.target.value})}
                  placeholder="Available for offline sharing"
                  maxLength={120}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D2330] border border-slate-200 dark:border-[#2B3345] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#1D2330]/60 border border-slate-200 dark:border-[#2B3345]/60 cursor-pointer">
              <div className="flex items-center gap-2.5">
                <Vibrate className="w-4 h-4 text-cyan-600 dark:text-[#32D9FF]" />
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">Shake to Connect</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Shake your phone to trigger room discovery (always asks before connecting).
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.shakeToConnect}
                onChange={(e) => setDraft({...draft, shakeToConnect: e.target.checked})}
                className="w-5 h-5 accent-cyan-500 rounded cursor-pointer"
              />
            </label>

            <div className="pt-2 border-t border-slate-200 dark:border-white/10 space-y-3">
              <h4 className="text-sm font-bold text-rose-600 dark:text-rose-400 flex items-center gap-2">
                <HeartPulse className="w-4 h-4" />
                Emergency Contact Card (Stored Locally)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Contact Name"
                  value={draft.emergencyContact.name}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      emergencyContact: {...draft.emergencyContact, name: e.target.value},
                    })
                  }
                  className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D2330] border border-slate-200 dark:border-[#2B3345] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
                <input
                  type="tel"
                  placeholder="Phone Number"
                  value={draft.emergencyContact.phone}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      emergencyContact: {...draft.emergencyContact, phone: e.target.value},
                    })
                  }
                  className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D2330] border border-slate-200 dark:border-[#2B3345] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
                <input
                  type="text"
                  placeholder="Relation (e.g. Parent)"
                  value={draft.emergencyContact.relation}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      emergencyContact: {...draft.emergencyContact, relation: e.target.value},
                    })
                  }
                  className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D2330] border border-slate-200 dark:border-[#2B3345] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
                <input
                  type="text"
                  placeholder="Blood Group (e.g. O+)"
                  value={draft.emergencyContact.bloodGroup}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      emergencyContact: {...draft.emergencyContact, bloodGroup: e.target.value},
                    })
                  }
                  className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D2330] border border-slate-200 dark:border-[#2B3345] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <textarea
                rows={2}
                placeholder="Medical notes / allergies (optional, stays on your device)"
                value={draft.emergencyContact.medicalNotes}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    emergencyContact: {...draft.emergencyContact, medicalNotes: e.target.value},
                  })
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D2330] border border-slate-200 dark:border-[#2B3345] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
              <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-lg px-3 py-2">
                NetBank SOS notifies nearby/room devices only. It does not replace official emergency services (112 / 911 / local ambulance).
              </p>
            </div>

            <button
              type="submit"
              className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#FF174F] to-[#C60035] hover:from-[#ff2e63] hover:to-[#FF174F] text-white text-sm font-semibold shadow-md cursor-pointer"
            >
              Save Identity Card
            </button>
          </form>

          {/* Trusted Devices */}
          <div className="rounded-2xl p-5 bg-white dark:bg-[#151923] border border-slate-200 dark:border-white/10">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Trusted Devices ({trustedPeers.length})
            </h3>
            {trustedPeers.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No verified devices in this session yet. Accept a connection invitation to add a device here.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {trustedPeers.map((p) => (
                  <div key={p.peer.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{p.peer.name}</p>
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        Code: {p.verificationCode}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {p.channelOpen ? 'Connected' : 'Verified'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* About Us */}
          <div className="rounded-2xl p-5 bg-white dark:bg-[#151923] border border-slate-200 dark:border-white/10">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-2">
              <Info className="w-4 h-4 text-cyan-600 dark:text-[#32D9FF]" />
              About Us
            </h3>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Developer</dt>
                <dd className="font-bold text-slate-900 dark:text-white mt-0.5">ANSH APPS</dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Application</dt>
                <dd className="font-bold text-slate-900 dark:text-white mt-0.5">OBSIDIAN X</dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Edition</dt>
                <dd className="font-bold text-cyan-700 dark:text-[#FF174F] mt-0.5">BLACKOUT</dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Purpose</dt>
                <dd className="font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                  Offline communication and sharing platform
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
};
