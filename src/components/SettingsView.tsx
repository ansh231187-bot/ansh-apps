import React, {useState} from 'react';
import {
  Download,
  Info,
  KeyRound,
  Moon,
  Palette,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Vibrate,
} from 'lucide-react';
import type {
  AccentTheme,
  InterfaceDensity,
  NavSection,
  PersonalizationPrefs,
  StorageEstimateInfo,
} from '../types';
import {formatMBGB} from '../utils/format';
import {hashVaultPin} from '../utils/pinCrypto';
import {BRAND_ASSET_FILES, ObsidianXWordmark} from './BrandLogo';

interface SettingsViewProps {
  theme: 'dark' | 'light';
  onToggleTheme: (next: 'dark' | 'light') => void;
  selfName: string;
  roomId: string;
  storage: StorageEstimateInfo;
  onUpdateIdentity: (name: string, roomId: string) => void;
  onOpenSecurity: (section: NavSection) => void;
  onClearHistory: () => Promise<void>;
  onClearVault: () => Promise<void>;
  onNotify: (msg: string) => void;
  shakeToConnect: boolean;
  onToggleShakeToConnect: (next: boolean) => void;
  prefs?: PersonalizationPrefs;
  onUpdatePrefs?: (patch: Partial<PersonalizationPrefs>) => void;
  onReplayOnboarding?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  theme,
  onToggleTheme,
  selfName,
  roomId,
  storage,
  onUpdateIdentity,
  onOpenSecurity,
  onClearHistory,
  onClearVault,
  onNotify,
  shakeToConnect,
  onToggleShakeToConnect,
  prefs,
  onUpdatePrefs,
  onReplayOnboarding,
}) => {
  const [nameInput, setNameInput] = useState(selfName);
  const [roomInput, setRoomInput] = useState(roomId);
  const [confirmClearVault, setConfirmClearVault] = useState(false);
  const [pinDraft, setPinDraft] = useState('');

  const handleSetPin = async () => {
    if (!onUpdatePrefs) return;
    if (pinDraft.trim().length < 4) {
      onNotify('Enter at least 4 digits for the Vault PIN.');
      return;
    }
    const {hash, salt} = await hashVaultPin(pinDraft.trim());
    onUpdatePrefs({vaultPinHash: hash, vaultPinSalt: salt});
    setPinDraft('');
    onNotify('Private Vault salted SHA-256 PIN saved.');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim() || selfName;
    const cleanRoom = roomInput.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16) || 'LOCAL-MESH';
    setRoomInput(cleanRoom);
    onUpdateIdentity(cleanName, cleanRoom);
    onNotify('Device profile and room saved.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
          Settings
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Customize appearance, device pairing identity, permissions, and local storage controls.
        </p>
      </div>

      {/* Appearance: Dark / Light Mode */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Appearance
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Switch between OBSIDIAN X blackout mode and bright daylight mode.
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-[#2B3345] dark:bg-[#050609] w-fit">
            <button
              type="button"
              onClick={() => onToggleTheme('dark')}
              className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-4 text-xs font-medium transition-colors whitespace-nowrap ${
                theme === 'dark'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark
            </button>
            <button
              type="button"
              onClick={() => onToggleTheme('light')}
              className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-4 text-xs font-medium transition-colors whitespace-nowrap ${
                theme === 'light'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              Light
            </button>
          </div>
        </div>
      </div>

      {/* Device Profile & Pairing Room */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:border-[#2B3345]/40 dark:bg-[#151923]"
      >
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Device identity
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            This name is shown to nearby devices when pairing.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-5">
            <label htmlFor="st-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Device name
            </label>
            <input
              id="st-name"
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              maxLength={40}
              className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-[#2B3345] dark:bg-[#050609] dark:text-white"
            />
          </div>
          <div className="sm:col-span-4">
            <label htmlFor="st-room" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Pairing room code
            </label>
            <input
              id="st-room"
              type="text"
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
              maxLength={16}
              className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-[#2B3345] dark:bg-[#050609] dark:text-white"
            />
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              className="min-h-[42px] w-full rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-500"
            >
              Save changes
            </button>
          </div>
        </div>
      </form>

      {/* Security & Native Android Capability Note */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
          <ShieldCheck className="h-5 w-5 text-blue-600 dark:text-sky-400" />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
            Security & permissions
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Review AES-256-GCM encryption status, ECDH pairing fingerprints, persistent storage protection, and notification alerts.
          </p>
          <button
            type="button"
            onClick={() => onOpenSecurity('security')}
            className="mt-4 min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-4 text-xs font-medium text-slate-800 hover:border-blue-400 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200"
          >
            Open security controls
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
          <Smartphone className="h-5 w-5 text-blue-600 dark:text-sky-400" />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
            Bluetooth & Wi-Fi Direct
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Inside a web browser, OBSIDIAN X transfers files directly over encrypted WebRTC DataChannels. Native Bluetooth, Wi-Fi Direct, and Google Nearby Connections require packaging this project inside an Android Studio / Capacitor APK.
          </p>
        </div>
      </div>

      {/* OBSIDIAN X Personalization & Private Vault PIN */}
      {prefs && onUpdatePrefs && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:border-[#2B3345]/40 dark:bg-[#151923]">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-cyan-500" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Personalization &amp; Room Safety
            </h3>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Accent Theme
              </label>
              <select
                value={prefs.accent}
                onChange={(e) => onUpdatePrefs({accent: e.target.value as AccentTheme})}
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 dark:border-[#2B3345] dark:bg-[#050609] dark:text-white"
              >
                <option value="cyan">Electric Cyan</option>
                <option value="emerald">Emerald Mesh</option>
                <option value="violet">Ultraviolet</option>
                <option value="amber">Solar Amber</option>
                <option value="rose">Crimson Signal</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Layout Density
              </label>
              <select
                value={prefs.density}
                onChange={(e) => onUpdatePrefs({density: e.target.value as InterfaceDensity})}
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 dark:border-[#2B3345] dark:bg-[#050609] dark:text-white"
              >
                <option value="comfortable">Comfortable</option>
                <option value="compact">Compact</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Language
              </label>
              <select
                value={prefs.language}
                onChange={(e) => onUpdatePrefs({language: e.target.value as 'en' | 'hi'})}
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 dark:border-[#2B3345] dark:bg-[#050609] dark:text-white"
              >
                <option value="en">English</option>
                <option value="hi">Hindi (हिन्दी)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-1 text-xs text-slate-700 dark:text-slate-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.reducedAnimations}
                onChange={(e) => onUpdatePrefs({reducedAnimations: e.target.checked})}
                className="h-4 w-4 accent-cyan-500"
              />
              Reduced animations / battery saver
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.visibility === 'invisible'}
                onChange={(e) =>
                  onUpdatePrefs({visibility: e.target.checked ? 'invisible' : 'visible'})
                }
                className="h-4 w-4 accent-cyan-500"
              />
              Invisible mode
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.roomSafetyAdminOnlyUpload}
                onChange={(e) => onUpdatePrefs({roomSafetyAdminOnlyUpload: e.target.checked})}
                className="h-4 w-4 accent-amber-500"
              />
              Restrict exchange uploads (Room Safety)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.assistantEnabled !== false}
                onChange={(e) => onUpdatePrefs({assistantEnabled: e.target.checked})}
                className="h-4 w-4 accent-cyan-500"
              />
              Enable on-device AI Assistant
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.hapticsEnabled !== false}
                onChange={(e) => onUpdatePrefs({hapticsEnabled: e.target.checked})}
                className="h-4 w-4 accent-cyan-500"
              />
              Haptic feedback (supported devices)
            </label>
          </div>

          <div className="border-t border-slate-200 pt-4 dark:border-white/10">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <KeyRound className="h-3.5 w-3.5 text-cyan-500" />
              Private Vault PIN Lock (Salted SHA-256)
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                type="password"
                inputMode="numeric"
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value)}
                placeholder={prefs.vaultPinHash ? 'Set new 4+ digit PIN...' : 'Create 4+ digit PIN...'}
                className="min-h-[38px] w-48 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 dark:border-[#2B3345] dark:bg-[#050609] dark:text-white"
              />
              <button
                type="button"
                onClick={() => void handleSetPin()}
                className="min-h-[38px] rounded-lg bg-cyan-500 px-3.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                {prefs.vaultPinHash ? 'Update PIN' : 'Enable PIN'}
              </button>
              {prefs.vaultPinHash && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdatePrefs({vaultPinHash: undefined, vaultPinSalt: undefined});
                    onNotify('Private Vault PIN removed.');
                  }}
                  className="min-h-[38px] rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600 dark:border-[#2B3345] dark:text-slate-300"
                >
                  Clear PIN
                </button>
              )}
              {onReplayOnboarding && (
                <button
                  type="button"
                  onClick={onReplayOnboarding}
                  className="ml-auto inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-[#2B3345] dark:text-slate-300 dark:hover:bg-white/[0.04]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Replay guide
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Shake to Connect */}
      <label className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 cursor-pointer dark:border-[#2B3345]/40 dark:bg-[#151923]">
        <div className="flex items-center gap-3">
          <Vibrate className="h-5 w-5 text-cyan-600 dark:text-[#32D9FF] shrink-0" />
          <div>
            <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Shake to Connect
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Shake your mobile device to refresh nearby discovery. Always prompts before connecting.
            </p>
          </div>
        </div>
        <input
          type="checkbox"
          checked={shakeToConnect}
          onChange={(e) => onToggleShakeToConnect(e.target.checked)}
          className="h-5 w-5 accent-cyan-500 cursor-pointer shrink-0"
        />
      </label>

      {/* About Us & Official Brand Assets */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5 dark:border-[#2B3345]/40 dark:bg-[#151923]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-slate-900 dark:text-white">
            <Info className="h-4 w-4 text-cyan-600 dark:text-[#32D9FF]" />
            <h3 className="font-display text-base font-semibold">About Us &amp; Brand Identity</h3>
          </div>
          <ObsidianXWordmark size="sm" variant={theme === 'light' ? 'light' : 'color'} subtitle="BY ANSH APPS" />
        </div>
        <dl className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-3">
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Application</dt>
            <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">OBSIDIAN X</dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Developer</dt>
            <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">ANSH APPS</dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">AI Assistant</dt>
            <dd className="mt-0.5 font-semibold text-[#FF174F]">NOVA</dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Theme</dt>
            <dd className="mt-0.5 font-semibold text-slate-800 dark:text-[#D3D8E1]">
              OBSIDIAN X BLACKOUT EDITION
            </dd>
          </div>
          <div className="col-span-2">
            <dt className="text-slate-500 dark:text-slate-400">Tagline</dt>
            <dd className="mt-0.5 font-semibold tracking-wider text-cyan-600 dark:text-[#32D9FF]">
              BEYOND CONNECTIVITY. BEYOND LIMITS.
            </dd>
          </div>
        </dl>

        <div className="border-t border-slate-200 pt-4 dark:border-white/10">
          <p className="text-xs font-semibold text-slate-800 dark:text-[#D3D8E1]">
            Official Scalable SVG Logo Assets (10 Variations)
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            {BRAND_ASSET_FILES.map((asset) => (
              <a
                key={asset.file}
                href={asset.file}
                download
                className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs transition hover:border-[#FF174F]/60 dark:border-white/10 dark:bg-[#090A0E]"
              >
                <div className="flex h-14 items-center justify-center overflow-hidden rounded-lg bg-[#050609] p-1.5">
                  <img
                    src={asset.file}
                    alt={asset.name}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="mt-2 flex items-center justify-between gap-1">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900 dark:text-white">{asset.name}</p>
                    <p className="truncate text-[10px] text-slate-500 dark:text-[#969EAF]">{asset.note}</p>
                  </div>
                  <Download className="h-3.5 w-3.5 shrink-0 text-[#969EAF] group-hover:text-[#FF174F]" />
                </div>
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* Data Cleanup Controls */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:border-[#2B3345]/40 dark:bg-[#151923]">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Local data management
        </h3>

        <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">Clear transfer history</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Removes completed and failed log records without touching stored files.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onClearHistory()}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-4 text-xs font-medium text-slate-700 hover:border-rose-400 hover:text-rose-600 dark:border-[#2B3345] dark:bg-[#151923] dark:text-slate-200 whitespace-nowrap"
          >
            Clear history
          </button>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">Empty encrypted DataBank</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Permanently deletes {storage.fileCount} stored files ({formatMBGB(storage.databankBytes)}) from this device.
            </p>
          </div>
          {confirmClearVault ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearVault(false)}
                className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 dark:border-[#2B3345] dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  void onClearVault();
                  setConfirmClearVault(false);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-xs font-medium text-white hover:bg-rose-500"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Confirm delete
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearVault(true)}
              className="min-h-[40px] rounded-lg border border-rose-300 bg-rose-50 px-4 text-xs font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-950/30 dark:text-rose-300 whitespace-nowrap"
            >
              Clear DataBank
            </button>
          )}
        </div>
      </div>

      <p className="text-center text-xs text-slate-500 dark:text-slate-500">
        OBSIDIAN X · Developed by ANSH APPS
      </p>
    </div>
  );
};
