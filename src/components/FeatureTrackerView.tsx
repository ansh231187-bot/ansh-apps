import React, {useMemo, useState} from 'react';
import {ClipboardCheck} from 'lucide-react';
import type {FeatureTrackEntry} from '../types';

const FEATURE_MATRIX: FeatureTrackEntry[] = [
  {
    id: 'm1-profile',
    module: '1. Device Ecosystem',
    name: 'Smart Device Profiles & QR Identity',
    status: 'Completed and tested',
    location: 'src/components/IdentityQRView.tsx',
    permissions: 'Camera (optional QR scan)',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: true,
    limitations: 'Cross-device camera scan depends on browser camera access.',
  },
  {
    id: 'm1-discovery',
    module: '1. Device Ecosystem',
    name: 'Room Peer Discovery & WebRTC Mesh',
    status: 'Completed and tested',
    location: 'src/services/p2pService.ts, server.ts',
    permissions: 'Network',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: true,
    limitations: 'Raw Bluetooth / Wi-Fi Direct / Google Nearby Connections require native Android plugins.',
  },
  {
    id: 'm1-nfc',
    module: '1. Device Ecosystem',
    name: 'NFC Quick Pairing',
    status: 'Partially implemented',
    location: 'src/components/IdentityQRView.tsx',
    permissions: 'NFC hardware (Android)',
    compatibility: 'Android native only (QR fallback active)',
    tested: false,
    limitations: 'Browser sandbox has no unrestricted NFC NDEF tap pairing; QR pairing works everywhere.',
  },
  {
    id: 'm2-xfer',
    module: '2. Next-Gen Transfer',
    name: 'Chunked WebRTC Send/Receive + SHA-256',
    status: 'Completed and tested',
    location: 'src/services/p2pService.ts, TransfersView.tsx',
    permissions: 'Storage',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: true,
    limitations: 'Background transfers when screen locked require Android Foreground Service.',
  },
  {
    id: 'm2-exchange',
    module: '2. Next-Gen Transfer',
    name: 'Nearby Exchange, File Requests & Queue',
    status: 'Implemented but not tested',
    location: 'src/components/ExchangeView.tsx',
    permissions: 'Network, Storage',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: false,
    limitations: 'Scheduled items remain honestly queued until peer reconnects.',
  },
  {
    id: 'm3-databank',
    module: '3. DataBank Intelligence',
    name: 'AES-256-GCM Encrypted DataBank + Tags + Assistant',
    status: 'Completed and tested',
    location: 'src/components/DataBankView.tsx, databankService.ts',
    permissions: 'Local IndexedDB',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: true,
    limitations: 'Storage quota controlled by OS/browser (~percentage of free disk).',
  },
  {
    id: 'm3-vault-pin',
    module: '3. DataBank Intelligence',
    name: 'Private Vault Salted SHA-256 PIN Lock',
    status: 'Implemented but not tested',
    location: 'src/utils/pinCrypto.ts, SettingsView.tsx',
    permissions: 'None (Web Crypto)',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: false,
    limitations: 'OS Fingerprint / BiometricPrompt requires native Android build.',
  },
  {
    id: 'm4-walkie',
    module: '4. Communication',
    name: 'Walkie-Talkie PTT, Clipboard & Contacts',
    status: 'Implemented but not tested',
    location: 'src/components/WalkieView.tsx',
    permissions: 'Microphone (PTT only)',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: false,
    limitations: 'Clips limited to 8s / 130 KB over room relay; never scrapes clipboard.',
  },
  {
    id: 'm5-studio',
    module: '5. Live Studio',
    name: 'Polls, Shared Notes, Task Board & Slides',
    status: 'Implemented but not tested',
    location: 'src/components/StudioView.tsx, WhiteboardView.tsx',
    permissions: 'Network',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: false,
    limitations: 'In-memory room sync resets on server restart.',
  },
  {
    id: 'm6-arcade',
    module: '6. Entertainment',
    name: 'Arcade (Live Tic-Tac-Toe, Memory, Reaction, Sudoku)',
    status: 'Implemented but not tested',
    location: 'src/components/ArcadeView.tsx, PartyView.tsx',
    permissions: 'None',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: false,
    limitations: 'Watch Together requires each viewer to hold their own local video file.',
  },
  {
    id: 'm6-creator',
    module: '6. Entertainment',
    name: 'Creator (Compress, Collage, ZIP via fflate)',
    status: 'Implemented but not tested',
    location: 'src/components/CreatorView.tsx',
    permissions: 'Local File Access',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: false,
    limitations: 'Lossless video cutting uses native FFmpeg command export instead of browser transcode.',
  },
  {
    id: 'm7-personal',
    module: '7. Personalization',
    name: 'Themes, Density, Reduced Motion, Achievements 2.0',
    status: 'Implemented but not tested',
    location: 'src/components/SettingsView.tsx, AchievementsView.tsx',
    permissions: 'localStorage',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: false,
    limitations: 'Badges strictly reflect real on-device activity counts.',
  },
  {
    id: 'm11-apk',
    module: '11. Android APK Delivery',
    name: 'Capacitor + GitHub Actions Debug APK Workflow',
    status: 'Partially implemented',
    location: 'capacitor.config.ts, .github/workflows/android-debug-apk.yml',
    permissions: 'GitHub Actions runner w/ Android SDK',
    compatibility: 'Android 10+',
    tested: false,
    limitations: 'Sandbox container has no Android SDK/Gradle, so binary .apk must be compiled by GitHub Actions or Android Studio.',
  },
  {
    id: 'm12-native-bt',
    module: '1. Device Ecosystem',
    name: 'Direct Bluetooth / Wi-Fi Direct Radio Driver',
    status: 'Not implemented',
    location: 'Requires native Android plugin',
    permissions: 'BLUETOOTH_SCAN/CONNECT, NEARBY_WIFI_DEVICES',
    compatibility: 'Native Android only',
    tested: false,
    limitations: 'Web browsers cannot access raw P2P Wi-Fi Direct or classic Bluetooth SPP sockets.',
  },
  {
    id: 'nx-assistant',
    module: 'X1. NOVA Assistant',
    name: 'Local On-Device Search, Summarizer & Troubleshooting',
    status: 'Implemented but not tested',
    location: 'src/components/AssistantView.tsx, localAssistant.ts',
    permissions: 'None (100% local)',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: false,
    limitations: 'No external LLM uploads; generative open-ended chat requires optional downloadable model pack.',
  },
  {
    id: 'nx-translator',
    module: 'X2. Universal Translator',
    name: 'Offline English ↔ Hindi Dictionary Translator',
    status: 'Partially implemented',
    location: 'src/components/TranslatorView.tsx, offlineTranslator.ts',
    permissions: 'None',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: false,
    limitations: 'Built-in phrase dictionary works offline; full neural sentence translation requires downloadable ML Kit / Opus-MT model.',
  },
  {
    id: 'nx-pcbridge',
    module: 'X3. PC Bridge',
    name: 'QR Pairing + Windows Python Companion Script',
    status: 'Implemented but not tested',
    location: 'src/components/PCBridgeView.tsx, pcBridgeScript.ts',
    permissions: 'Local Wi-Fi, explicit folder selection',
    compatibility: 'Windows 10/11 (Python 3) + Android/Web',
    tested: false,
    limitations: 'Standalone script must be run manually on Windows; native installer EXE is not compiled in this sandbox.',
  },
  {
    id: 'nx-doctor',
    module: 'X4. Network Doctor',
    name: 'Measured RTT Ping, API Checks & Permissions',
    status: 'Implemented but not tested',
    location: 'src/components/NetworkDoctorView.tsx',
    permissions: 'Network',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: false,
    limitations: 'Does not invent signal strength dBm or Bluetooth range values unavailable to web browsers.',
  },
  {
    id: 'nx-automation',
    module: 'X5. Smart Automation',
    name: 'Local Rule Engine with Confirm Guard & History',
    status: 'Implemented but not tested',
    location: 'src/components/AutomationView.tsx',
    permissions: 'localStorage',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: false,
    limitations: 'Runs inside the active app session; OS background scheduling requires Android WorkManager.',
  },
  {
    id: 'nx-explorer',
    module: 'X6. Explorer',
    name: 'Voluntary GPS Share, Saved Offline Pins & Packs',
    status: 'Partially implemented',
    location: 'src/components/ExplorerView.tsx',
    permissions: 'Geolocation (only on click)',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: false,
    limitations: 'Saved pins work offline; raster street map tiles require internet or native MapLibre offline cache.',
  },
  {
    id: 'nx-permissions',
    module: 'X7. Smart Permissions',
    name: 'View/Download/Edit Policies, Expiry & Revoke',
    status: 'Implemented but not tested',
    location: 'src/components/PermissionsView.tsx',
    permissions: 'localStorage',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: false,
    limitations: 'Local policy ledger; OS-enforced DRM requires native platform tooling.',
  },
  {
    id: 'nx-widgets',
    module: 'X8. Home Widgets',
    name: 'Interactive In-App Widgets Preview',
    status: 'Partially implemented',
    location: 'src/components/WidgetsView.tsx',
    permissions: 'None',
    compatibility: 'In-app Web + PWA',
    tested: false,
    limitations: 'Android home-screen pinned widgets require native AppWidgetProvider XML/Kotlin in Android Studio.',
  },
  {
    id: 'nx-backup',
    module: 'X9. Smart Backup',
    name: 'AES-256-GCM Encrypted Backup & Restore + SHA-256',
    status: 'Implemented but not tested',
    location: 'src/components/BackupView.tsx, backupCrypto.ts',
    permissions: 'Web Crypto, Local File Download',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: false,
    limitations: 'Exports metadata, rules, pins, and translations; large raw video blobs should be downloaded separately.',
  },
  {
    id: 'nx-health',
    module: 'X10. Device Health',
    name: 'Real Storage, Battery, Capabilities & Error Log',
    status: 'Implemented but not tested',
    location: 'src/components/DeviceHealthView.tsx',
    permissions: 'Battery API (where exposed)',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: false,
    limitations: 'CPU temp / RAM sensors are not exposed by standard web APIs.',
  },
  {
    id: 'or-auth',
    module: 'OB1. Mandatory Auth & Account',
    name: 'Firebase Auth, Email Verification, Sessions & Offline PIN Unlock',
    status: 'Implemented but not tested',
    location: 'src/components/AuthGate.tsx, AccountView.tsx, authService.ts',
    permissions: 'Firebase Auth/Firestore, Web Crypto',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: false,
    limitations: 'Email/Password sign-in requires enabling the Email/Password provider in Firebase Console; OS BiometricPrompt requires native APK.',
  },
  {
    id: 'or-bcard',
    module: 'OB2. My Business Card & Contacts',
    name: '4 Templates, Selective Privacy, QR, jsPDF, vCard & Peer/Cloud Share',
    status: 'Implemented but not tested',
    location: 'src/components/BusinessCardView.tsx, ContactsView.tsx',
    permissions: 'Firestore (opt-in publish), Local Storage',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: false,
    limitations: 'Cloud lookup by OBSIDIAN X ID requires internet & verified account; peer share and offline QR JSON work locally.',
  },
  {
    id: 'or-nova',
    module: 'OX3. NOVA Intelligence',
    name: 'Local Profile Awareness, Safe Calculator, Router, Memory & Streaming AI',
    status: 'Completed and tested',
    location: 'src/utils/novaCalculator.ts, novaCommands.ts, novaMemory.ts, tests/nova.test.ts, server.ts',
    permissions: 'Microphone (only on click), Network (Online Mode)',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: true,
    limitations: '12/12 automated tests pass locally (profile, username, NetBank ID, arithmetic, percentages, div-by-zero, developer, battery, date/time, privacy guard). Online AI requires internet; voice list depends on device TTS packs.',
  },
  {
    id: 'ox-brand-kit',
    module: 'OX0. Brand Identity & Icons',
    name: '10 Scalable SVG Logo Variations, Android Adaptive Icon XMLs & Rasterized PNG Icons',
    status: 'Completed and tested',
    location: 'src/components/BrandLogo.tsx, public/brand/*.svg, public/brand/android/*.xml',
    permissions: 'None',
    compatibility: 'Web + PWA + Android Capacitor',
    tested: true,
    limitations: 'Old poster/icon JPGs removed. Native Android APK rebuild picks up the new launcher icons during Gradle/GitHub Actions build.',
  },
  {
    id: 'or-arcade-chess',
    module: 'OX4. NOVA Arcade (Unified 6 Games)',
    name: 'Chess (Official chess.js Rules + Timers + Room Sync)',
    status: 'Implemented but not tested',
    location: 'src/components/games/ChessGame.tsx, NovaArcadeView.tsx',
    permissions: 'Network (for multiplayer room sync)',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: false,
    limitations: 'Real-time multiplayer syncs via active signaling server; pass-and-play works offline.',
  },
  {
    id: 'or-arcade-mini',
    module: 'OX4. NOVA Arcade (Unified 6 Games)',
    name: 'Tic-Tac-Toe, Arm Wrestling: Strength Arena, Arcade Racing, Shooting Duel: Target Arena & Whack-a-Mole',
    status: 'Implemented but not tested',
    location: 'src/components/games/ArmWrestlingArena.tsx, ArcadeRacingGame.tsx, ShootingDuelArena.tsx, MiniGames.tsx',
    permissions: 'Network (optional live peer room sync)',
    compatibility: 'Web + Android PWA/Capacitor',
    tested: false,
    limitations: 'Distinct mechanics per game (Canvas 2D racing & target arena, SVG timing arm wrestling, combo moles). Solo AI & same-device 2P run offline; room sync requires active peer (no fake players).',
  },
];

const STATUS_STYLE: Record<FeatureTrackEntry['status'], string> = {
  'Completed and tested':
    'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  'Implemented but not tested':
    'border-cyan-500/30 bg-cyan-500/15 text-cyan-700 dark:text-[#FF174F]',
  'Partially implemented':
    'border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300',
  'Not implemented':
    'border-red-500/30 bg-red-500/15 text-red-700 dark:text-red-300',
};

export const FeatureTrackerView: React.FC = () => {
  const [filter, setFilter] = useState<string>('all');

  const filtered = useMemo(
    () => (filter === 'all' ? FEATURE_MATRIX : FEATURE_MATRIX.filter((f) => f.status === filter)),
    [filter],
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Feature Implementation Tracker
        </h2>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
          Honest engineering audit of every OBSIDIAN X module, required permissions, and real hardware limitations.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          'all',
          'Completed and tested',
          'Implemented but not tested',
          'Partially implemented',
          'Not implemented',
        ].map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setFilter(status)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              filter === status
                ? 'border-cyan-500 bg-cyan-500 text-slate-950'
                : 'border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300'
            }`}
          >
            {status === 'all' ? `All (${FEATURE_MATRIX.length})` : status}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filtered.map((item) => (
          <div
            key={item.id}
            className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-white/[0.03]"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {item.module}
                </p>
                <h3 className="mt-0.5 flex items-center gap-2 font-display text-base font-semibold text-slate-900 dark:text-white">
                  <ClipboardCheck className="h-4 w-4 text-cyan-500" />
                  {item.name}
                </h3>
              </div>
              <span
                className={`inline-flex self-start rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${STATUS_STYLE[item.status]}`}
              >
                {item.status}
              </span>
            </div>
            <div className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-2 dark:text-slate-400">
              <p>
                <span className="font-semibold text-slate-800 dark:text-slate-200">Location:</span>{' '}
                <span className="font-mono">{item.location}</span>
              </p>
              <p>
                <span className="font-semibold text-slate-800 dark:text-slate-200">Permissions:</span>{' '}
                {item.permissions}
              </p>
              <p>
                <span className="font-semibold text-slate-800 dark:text-slate-200">Compatibility:</span>{' '}
                {item.compatibility}
              </p>
              <p>
                <span className="font-semibold text-slate-800 dark:text-slate-200">Tested:</span>{' '}
                {item.tested ? 'Yes' : 'Not yet'}
              </p>
            </div>
            <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-white/[0.03] dark:text-slate-300">
              <span className="font-semibold">Note:</span> {item.limitations}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};
