import React, {useEffect, useState} from 'react';
import {KeyRound, Lock, ShieldCheck} from 'lucide-react';
import type {ConnectedPeerMeta} from '../types';
import {isWebCryptoAvailable} from '../services/cryptoService';

interface SecurityViewProps {
  peers: ConnectedPeerMeta[];
  onNotify: (msg: string) => void;
}

export const SecurityView: React.FC<SecurityViewProps> = ({peers, onNotify}) => {
  const [persistedStorage, setPersistedStorage] = useState<boolean | null>(null);
  const [notifPerm, setNotifPerm] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );
  const cryptoOk = isWebCryptoAvailable();

  useEffect(() => {
    if (navigator.storage?.persisted) {
      navigator.storage
        .persisted()
        .then((val) => setPersistedStorage(val))
        .catch(() => setPersistedStorage(null));
    }
  }, []);

  const requestPersistentVault = async () => {
    if (!navigator.storage?.persist) {
      onNotify('Persistent storage permission is managed automatically by this browser.');
      return;
    }
    const granted = await navigator.storage.persist();
    setPersistedStorage(granted);
    onNotify(
      granted
        ? 'Browser granted persistent storage protection for your DataBank.'
        : 'Storage remains standard; avoid clearing site data to keep vault files.',
    );
  };

  const requestNotifications = async () => {
    if (typeof Notification === 'undefined') {
      onNotify('Notifications are not supported in this browser.');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
    onNotify(`Notification permission: ${perm}.`);
  };

  const connectedPeers = peers.filter((p) => p.channelOpen);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">Security & encryption</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          OBSIDIAN X relies strictly on platform-standard Web Crypto primitives, explicit user consent, and non-extractable keys.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
          <Lock className="h-5 w-5 text-blue-600 dark:text-sky-400" />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">AES-256-GCM vault</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Every file saved to DataBank is encrypted with a unique 96-bit random IV and a non-extractable CryptoKey handle kept locally inside IndexedDB.
          </p>
          <p className="mt-3 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {cryptoOk ? 'Active (Web Crypto API)' : 'Unavailable in this context'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
          <KeyRound className="h-5 w-5 text-blue-600 dark:text-sky-400" />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">ECDH P-256 verification</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Devices generate ephemeral elliptic-curve keypairs per session and display a matching 6-digit security code before pairing over encrypted WebRTC DTLS/SCTP.
          </p>
          <p className="mt-3 text-xs font-medium text-blue-700 dark:text-sky-300 tabular-nums">
            {connectedPeers.length} verified peer link{connectedPeers.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
          <ShieldCheck className="h-5 w-5 text-blue-600 dark:text-sky-400" />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">SHA-256 integrity</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Every file transfer is hashed before sending and verified upon final chunk assembly. Consent is required before accepting any peer or incoming file.
          </p>
          <p className="mt-3 text-xs font-medium text-emerald-700 dark:text-emerald-400">Consent gate enabled</p>
        </div>
      </div>

      {/* Active verified peer codes */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">Connected peer fingerprints</h3>
        {connectedPeers.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            No active peer links right now. Connect to a nearby device to inspect its matching 6-digit security code.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {connectedPeers.map((item) => (
              <div key={item.peer.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{item.peer.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">{item.peer.deviceType} · WebRTC DTLS encrypted</p>
                </div>
                <span className="font-mono text-base font-semibold tracking-[0.14em] text-blue-700 dark:text-sky-300 tabular-nums">
                  {item.verificationCode}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Device permission management */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:border-[#2B3345]/40 dark:bg-[#151923]">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">Device permissions</h3>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-slate-200 dark:border-white/10 pt-4">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">Persistent offline storage</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Prevents the browser from evicting your encrypted DataBank files when disk space is low.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void requestPersistentVault()}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-4 text-xs font-medium text-slate-800 hover:border-blue-400 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200 dark:hover:border-blue-500/50 whitespace-nowrap shrink-0"
          >
            {persistedStorage ? 'Protected' : 'Request protection'}
          </button>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-slate-200 dark:border-white/10 pt-4">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">Transfer alerts & notifications</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Current status: {notifPerm}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void requestNotifications()}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-4 text-xs font-medium text-slate-800 hover:border-blue-400 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200 dark:hover:border-blue-500/50 whitespace-nowrap shrink-0"
          >
            {notifPerm === 'granted' ? 'Enabled' : 'Allow alerts'}
          </button>
        </div>
      </div>
    </div>
  );
};
