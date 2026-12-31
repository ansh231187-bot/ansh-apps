import React, {useEffect, useState} from 'react';
import {
  CheckCircle2,
  Fingerprint,
  KeyRound,
  LogOut,
  Palette,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
} from 'lucide-react';
import type {
  AccountProfile,
  TrustedDeviceSession,
} from '../services/authService';
import {
  clearAccountOfflinePin,
  deleteCurrentAccount,
  hasAccountOfflinePin,
  isWebAuthnAvailable,
  listUserSessions,
  removeUserSession,
  requestPasswordReset,
  setAccountOfflinePin,
  updateAccountProfileFields,
} from '../services/authService';
import type {ThemePreset} from '../types';
import {formatRelativeTime} from '../utils/format';

interface AccountViewProps {
  account: AccountProfile;
  themePreset: ThemePreset;
  onChangeThemePreset: (preset: ThemePreset) => void;
  onUpdateAccount: (next: AccountProfile) => void;
  onLogout: () => Promise<void>;
  onToast: (msg: string) => void;
}

export const AccountView: React.FC<AccountViewProps> = ({
  account,
  themePreset,
  onChangeThemePreset,
  onUpdateAccount,
  onLogout,
  onToast,
}) => {
  const [fullName, setFullName] = useState(account.fullName);
  const [username, setUsername] = useState(account.username);
  const [pinDraft, setPinDraft] = useState('');
  const [pinActive, setPinActive] = useState(hasAccountOfflinePin());
  const [sessions, setSessions] = useState<TrustedDeviceSession[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFullName(account.fullName);
    setUsername(account.username);
  }, [account]);

  useEffect(() => {
    void listUserSessions(account.uid)
      .then(setSessions)
      .catch(() => setSessions([]));
  }, [account.uid]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanName = fullName.trim().slice(0, 80) || account.fullName;
      const cleanUser =
        username.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 32) || account.username;
      await updateAccountProfileFields(account.uid, {
        fullName: cleanName,
        username: cleanUser,
      });
      onUpdateAccount({...account, fullName: cleanName, username: cleanUser});
      onToast('Account profile updated.');
    } catch {
      onToast('Could not save profile to cloud right now. Saved locally.');
    } finally {
      setSaving(false);
    }
  };

  const handleSetPin = async () => {
    if (pinDraft.trim().length < 4) {
      onToast('Enter at least 4 digits for the offline unlock PIN.');
      return;
    }
    await setAccountOfflinePin(pinDraft.trim());
    setPinActive(true);
    setPinDraft('');
    await updateAccountProfileFields(account.uid, {pinEnabled: true}).catch(() => {});
    onUpdateAccount({...account, pinEnabled: true});
    onToast('Offline trusted-device PIN enabled.');
  };

  const handleClearPin = async () => {
    clearAccountOfflinePin();
    setPinActive(false);
    await updateAccountProfileFields(account.uid, {pinEnabled: false}).catch(() => {});
    onUpdateAccount({...account, pinEnabled: false});
    onToast('Offline unlock PIN removed.');
  };

  const handleDeleteAccount = async () => {
    try {
      await deleteCurrentAccount();
      onToast('Account deleted.');
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : 'Recent login required to delete account. Sign out and back in first.',
      );
    }
  };

  const webAuthnReady = isWebAuthnAvailable();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Account &amp; Security
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-[#969EAF]">
            Manage your OBSIDIAN X identity, trusted devices, offline unlock PIN, and theme presets.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onLogout()}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#FF174F]/40 bg-[#FF174F]/10 px-4 text-xs font-semibold text-[#FF174F] hover:bg-[#FF174F] hover:text-white transition-colors"
        >
          <LogOut className="h-4 w-4" />
          Log out
        </button>
      </div>

      {/* Identity Overview */}
      <form
        onSubmit={(e) => void handleSaveProfile(e)}
        className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:border-[#FF174F]/25 dark:bg-[#1D2330]"
      >
        <div className="flex items-center gap-3">
          {account.photoUrl ? (
            <img
              src={account.photoUrl}
              alt={account.fullName}
              referrerPolicy="no-referrer"
              className="h-14 w-14 rounded-2xl object-cover border border-[#FF174F]/40"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FF174F]/15 text-[#FF174F]">
              <User className="h-7 w-7" />
            </div>
          )}
          <div className="min-w-0">
            <p className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
              {account.fullName}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#969EAF]">
              <span className="font-mono text-[#32D9FF]">{account.netbankId}</span>
              <span>·</span>
              <span>{account.email}</span>
              {account.emailVerified && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 text-emerald-500 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-[#D3D8E1] mb-1">
              Full Name
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              maxLength={80}
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-[#D3D8E1] mb-1">
              Username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              maxLength={32}
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[40px] rounded-xl bg-[#FF174F] px-5 text-xs font-semibold text-white hover:bg-[#e12644] disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save profile'}
          </button>
          <button
            type="button"
            onClick={() => {
              void requestPasswordReset(account.email)
                .then(() => onToast('Password reset email sent.'))
                .catch(() => onToast('Unable to send reset email while offline.'));
            }}
            className="min-h-[40px] rounded-xl border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:border-[#32D9FF]/60 dark:border-white/15 dark:text-[#D3D8E1]"
          >
            Send password reset email
          </button>
        </div>
      </form>

      {/* Theme Presets */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#1D2330]">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <Palette className="h-4 w-4 text-[#FF174F]" />
          Visual Theme Preset
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              {id: 'obsidian-red', name: 'Obsidian Red', note: 'Default Blackout Edition', swatch: '#FF174F'},
              {id: 'cyber-cyan', name: 'Cyber Cyan', note: 'High-contrast cyan accent', swatch: '#32D9FF'},
              {id: 'phantom-violet', name: 'Phantom Violet', note: 'Violet & crimson reactor', swatch: '#A855F7'},
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeThemePreset(t.id)}
              className={`rounded-xl border p-3.5 text-left transition-colors ${
                themePreset === t.id
                  ? 'border-[#FF174F] bg-[#FF174F]/10'
                  : 'border-slate-200 hover:border-slate-400 dark:border-white/10 dark:bg-[#151923]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">{t.name}</span>
                <span className="h-3.5 w-3.5 rounded-full" style={{backgroundColor: t.swatch}} />
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-[#969EAF]">{t.note}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Offline PIN & Biometric Lock */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#1D2330]">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <KeyRound className="h-4 w-4 text-[#32D9FF]" />
            Offline Trusted-Device PIN
          </div>
          <p className="text-xs text-slate-500 dark:text-[#969EAF]">
            {pinActive
              ? 'PIN lock is active for unlocking your cached account when offline.'
              : 'Set a 4+ digit PIN to protect offline access on this device.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              type="password"
              inputMode="numeric"
              value={pinDraft}
              onChange={(e) => setPinDraft(e.target.value)}
              placeholder={pinActive ? 'New PIN...' : 'Create 4+ digit PIN...'}
              className="min-h-[40px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
            />
            <button
              type="button"
              onClick={() => void handleSetPin()}
              className="min-h-[40px] rounded-xl bg-[#32D9FF] px-4 text-xs font-semibold text-[#050609]"
            >
              {pinActive ? 'Update' : 'Enable'}
            </button>
            {pinActive && (
              <button
                type="button"
                onClick={() => void handleClearPin()}
                className="min-h-[40px] rounded-xl border border-white/15 px-3 text-xs text-[#969EAF]"
              >
                Remove
              </button>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#1D2330]">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Fingerprint className="h-4 w-4 text-[#FF174F]" />
            Biometric &amp; Privacy
          </div>
          <p className="text-xs text-slate-500 dark:text-[#969EAF]">
            {webAuthnReady
              ? 'WebAuthn API detected. OS BiometricPrompt requires the native Android APK for hardware fingerprint gating.'
              : 'Biometric hardware API is unavailable in this browser.'}
          </p>
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-[#D3D8E1] cursor-pointer">
            <input
              type="checkbox"
              checked={account.privacyDiscoverable}
              onChange={(e) => {
                const next = e.target.checked;
                onUpdateAccount({...account, privacyDiscoverable: next});
                void updateAccountProfileFields(account.uid, {privacyDiscoverable: next}).catch(() => {});
              }}
              className="h-4 w-4 accent-[#FF174F]"
            />
            Allow nearby discovery by OBSIDIAN X ID
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-[#D3D8E1] cursor-pointer">
            <input
              type="checkbox"
              checked={account.biometricEnabled}
              onChange={(e) => {
                const next = e.target.checked;
                onUpdateAccount({...account, biometricEnabled: next});
                void updateAccountProfileFields(account.uid, {biometricEnabled: next}).catch(() => {});
              }}
              className="h-4 w-4 accent-[#32D9FF]"
            />
            Prefer biometric unlock when supported (APK)
          </label>
        </div>
      </div>

      {/* Trusted Sessions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#1D2330]">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <Smartphone className="h-4 w-4 text-[#32D9FF]" />
          Trusted Devices &amp; Active Sessions
        </div>
        {sessions.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-[#969EAF]">
            Current session is cached locally. Connect online with verified email to list all cloud sessions.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-white/10">
            {sessions.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">{s.deviceName}</p>
                  <p className="text-slate-500 dark:text-[#969EAF]">
                    {s.platform} · Last active {formatRelativeTime(Date.parse(s.lastActiveAt))}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void removeUserSession(account.uid, s.id)
                      .then(() => {
                        setSessions((prev) => prev.filter((x) => x.id !== s.id));
                        onToast('Session revoked.');
                      })
                      .catch(() => onToast('Could not revoke session.'));
                  }}
                  className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[#FF174F] hover:bg-[#FF174F]/10"
                >
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Danger Zone: Account Deletion */}
      <div className="rounded-2xl border border-[#FF174F]/35 bg-[#FF174F]/5 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#FF174F]" />
            Delete Account
          </p>
          <p className="text-xs text-slate-600 dark:text-[#969EAF]">
            Permanently deletes your Firebase account and cloud profile.
          </p>
        </div>
        {confirmDelete ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="min-h-[38px] rounded-xl border border-white/20 px-3 text-xs font-medium text-[#D3D8E1]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleDeleteAccount()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#FF174F] px-4 text-xs font-semibold text-white"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Confirm delete
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="min-h-[38px] rounded-xl border border-[#FF174F]/50 px-4 text-xs font-semibold text-[#FF174F]"
          >
            Delete account
          </button>
        )}
      </div>
    </div>
  );
};
