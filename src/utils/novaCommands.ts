import type {
  BatteryTelemetry,
  ConnectedPeerMeta,
  DataBankFileMeta,
  NavSection,
  StorageEstimateInfo,
  ThemePreset,
} from '../types';
import type {GameStat, NovaGameId} from '../services/authService';
import {formatBytes} from './format';
import {evaluateNovaMath} from './novaCalculator';
import {INITIAL_BUILDINGS} from '../campus/campusData';
import type {CampusActionCommand} from '../campus/campusTypes';

export type NovaIntentKind =
  | 'profile_info'
  | 'math_calc'
  | 'date_time_info'
  | 'assistant_info'
  | 'navigate'
  | 'search_files'
  | 'create_folder'
  | 'storage_info'
  | 'battery_info'
  | 'nearby_info'
  | 'network_status'
  | 'open_game'
  | 'invite_game'
  | 'game_stats'
  | 'chess_rules'
  | 'switch_theme'
  | 'campus_guide'
  | 'unknown';

export type NovaRouteCategory =
  | 'profile'
  | 'math'
  | 'device'
  | 'command'
  | 'app_help'
  | 'online_ai';

export interface NovaCommandPlan {
  intent: NovaIntentKind;
  route: NovaRouteCategory;
  summary: string;
  reply: string;
  needsConfirmation?: boolean;
  confirmLabel?: string;
  payload?: {
    section?: NavSection;
    query?: string;
    folderName?: string;
    gameId?: NovaGameId;
    peerId?: string;
    peerName?: string;
    themePreset?: ThemePreset;
    fileMatches?: DataBankFileMeta[];
    campusAction?: CampusActionCommand;
  };
}

/**
 * Permitted, non-secret user profile fields exposed to NOVA.
 * Never includes passwords, tokens, API keys, or authentication secrets.
 */
export interface NovaExecutionContext {
  userId?: string;
  userName: string;
  username?: string;
  netbankId?: string;
  preferredLang?: 'en-IN' | 'hi-IN';
  themeMode?: 'dark' | 'light';
  themePreset?: ThemePreset;
  autoGreet?: boolean;
  isOnline?: boolean;
  files: DataBankFileMeta[];
  storage: StorageEstimateInfo;
  battery: BatteryTelemetry;
  peers: ConnectedPeerMeta[];
  gameStats: Record<NovaGameId, GameStat>;
  now?: Date;
}

const GAME_NAMES: Record<NovaGameId, string> = {
  chess: 'Chess',
  tictactoe: 'Tic-Tac-Toe',
  armwrestling: 'Arm Wrestling: Strength Arena',
  taprace: 'Arcade Racing',
  shootingduel: 'Shooting Duel: Target Arena',
  whackamole: 'Whack-a-Mole',
};

function detectGameId(text: string): NovaGameId | null {
  if (/\bchess\b/.test(text)) return 'chess';
  if (/\btic[\s-]*tac[\s-]*toe\b|\bttt\b/.test(text)) return 'tictactoe';
  if (/\barm[\s-]*wrestl|\bstrength\b/.test(text)) return 'armwrestling';
  if (/\btap[\s-]*race\b|\bracing\b|\bcar\s*game\b|\btrack\b/.test(text)) return 'taprace';
  if (/\bshoot|\bduel\b|\btarget\b/.test(text)) return 'shootingduel';
  if (/\bwhack|\bmole\b/.test(text)) return 'whackamole';
  return null;
}

function cleanDisplayValue(value: string | undefined): string {
  const trimmed = (value || '').trim();
  return trimmed;
}

function formatLanguageName(lang?: 'en-IN' | 'hi-IN'): string {
  if (lang === 'hi-IN') return 'Hindi (India)';
  if (lang === 'en-IN') return 'English (India)';
  return 'Not set';
}

function isSecretRequest(q: string): boolean {
  return /\b(password|passcode|pin\s*number|my\s*pin|access\s*token|auth\s*token|id\s*token|secret\s*key|api\s*key|refresh\s*token|credential)\b/.test(q);
}

/**
 * Priority-ordered local intelligence router:
 * 1. Personal profile questions (read permitted account data locally)
 * 2. Mathematical questions (safe local calculator engine)
 * 3. Device questions (battery, date/time, storage, connectivity)
 * 4. OBSIDIAN X commands (apps, games, files, folders, themes, invites)
 * 5. Simple application questions (developer, identity, capabilities, game rules)
 * 6. Unknown -> handed off to online AI provider with conversation history
 */
export function planNovaCommand(rawInput: string, ctx: NovaExecutionContext): NovaCommandPlan {
  const input = rawInput.trim();
  const q = input.toLowerCase();

  if (!input) {
    const name = cleanDisplayValue(ctx.userName);
    return {
      intent: 'unknown',
      route: 'app_help',
      summary: 'No command entered',
      reply: name
        ? `Ready, ${name}. Ask me a question, run a calculation, check your device, or launch an OBSIDIAN X tool.`
        : 'Ready. Ask me a question, run a calculation, check your device, or launch an OBSIDIAN X tool.',
    };
  }

  // Hard privacy boundary: never expose passwords, tokens, PINs, or secrets
  if (isSecretRequest(q) && /\b(what|show|tell|give|reveal|read|get)\b/.test(q)) {
    return {
      intent: 'profile_info',
      route: 'profile',
      summary: 'Protected credential request refused',
      reply: 'For your security, I cannot view or share passwords, PINs, access tokens, or secret authentication credentials.',
    };
  }

  // =========================================================================
  // 1. PERSONAL PROFILE QUESTIONS (Local account data only — never hardcoded)
  // =========================================================================
  if (
    /\b(what(?:'s|s|\s+is)\s+my\s+(?:full\s+)?name|who\s+am\s+i|tell\s+me\s+my\s+name|do\s+you\s+know\s+my\s+name|mera\s+naam\s+kya\s+hai|my\s+name\??)\b/.test(
      q,
    )
  ) {
    const name = cleanDisplayValue(ctx.userName);
    if (!name || name === 'OBSIDIAN X User' || name === 'NetBank User') {
      return {
        intent: 'profile_info',
        route: 'profile',
        summary: 'Profile name unavailable',
        reply: 'Your display name is not set in your profile yet. You can update it in Account & Security.',
      };
    }
    return {
      intent: 'profile_info',
      route: 'profile',
      summary: 'Read authenticated display name',
      reply: `Your name is ${name}.`,
    };
  }

  if (
    /\b(what(?:'s|s|\s+is)\s+my\s+user\s*name|tell\s+me\s+my\s+user\s*name|my\s+user\s*name\??|mera\s+username\s+kya\s+hai)\b/.test(
      q,
    )
  ) {
    const username = cleanDisplayValue(ctx.username);
    return {
      intent: 'profile_info',
      route: 'profile',
      summary: username ? 'Read authenticated username' : 'Username unavailable',
      reply: username
        ? `Your username is ${username}.`
        : 'Your username is not available on this profile right now. Sign in or check Account & Security.',
    };
  }

  if (
    /\b(what(?:'s|s|\s+is)\s+my\s+(?:netbank|obsidian(?:\s*x)?)\s*id|my\s+(?:netbank|obsidian(?:\s*x)?)\s*id\??|tell\s+me\s+my\s+id)\b/.test(
      q,
    )
  ) {
    const nbId = cleanDisplayValue(ctx.netbankId);
    return {
      intent: 'profile_info',
      route: 'profile',
      summary: nbId ? 'Read NetBank ID' : 'NetBank ID unavailable',
      reply: nbId
        ? `Your NetBank ID is ${nbId}.`
        : 'Your NetBank ID is not available yet. Please sign in to load your profile.',
    };
  }

  if (/\b(what(?:'s|s|\s+is)\s+my\s+(?:preferred\s+)?language|which\s+language\s+do\s+i\s+prefer|my\s+language)\b/.test(q)) {
    return {
      intent: 'profile_info',
      route: 'profile',
      summary: 'Read preferred language',
      reply: ctx.preferredLang
        ? `Your preferred language is ${formatLanguageName(ctx.preferredLang)}.`
        : 'No preferred language is saved yet. You can set it in Voice Settings.',
    };
  }

  if (/\b(what\s+are\s+my\s+preferences|show\s+my\s+preferences|my\s+settings|my\s+profile)\b/.test(q)) {
    const name = cleanDisplayValue(ctx.userName) || 'Unavailable';
    const username = cleanDisplayValue(ctx.username) || 'Unavailable';
    const nbId = cleanDisplayValue(ctx.netbankId) || 'Unavailable';
    const lang = formatLanguageName(ctx.preferredLang);
    const theme = ctx.themeMode === 'light' ? 'Light' : 'Dark';
    const preset = ctx.themePreset || 'obsidian-red';
    const greet = ctx.autoGreet === false ? 'Off' : 'On';
    return {
      intent: 'profile_info',
      route: 'profile',
      summary: 'Summarized permitted profile & preferences',
      reply: `Profile & Preferences:\n• Name: ${name}\n• Username: ${username}\n• NetBank ID: ${nbId}\n• Language: ${lang}\n• Appearance: ${theme} (${preset})\n• Auto-greeting: ${greet}`,
    };
  }

  // =========================================================================
  // 2. MATHEMATICAL QUESTIONS (Safe zero-eval calculator engine)
  // =========================================================================
  const mathResult = evaluateNovaMath(input);
  if (mathResult.matched) {
    if (mathResult.ok) {
      return {
        intent: 'math_calc',
        route: 'math',
        summary: `Calculated ${mathResult.expression} = ${mathResult.formatted}`,
        reply: `${mathResult.formatted}`,
      };
    }
    return {
      intent: 'math_calc',
      route: 'math',
      summary: `Math error for "${mathResult.expression}"`,
      reply: mathResult.error,
    };
  }

  // =========================================================================
  // 3. DEVICE QUESTIONS (Real battery, date/time, storage, network state)
  // =========================================================================
  if (/\bbattery|charge\s*(?:level|percent|percentage)?|charging|power\s*(?:level|status)\b/.test(q)) {
    const hasLevel = ctx.battery.supported && typeof ctx.battery.level === 'number' && !Number.isNaN(ctx.battery.level);
    if (!hasLevel) {
      return {
        intent: 'battery_info',
        route: 'device',
        summary: 'Battery telemetry unavailable',
        reply:
          'This browser or device does not expose live battery percentage. On the native Android APK, system battery APIs provide exact percentage and charging status.',
      };
    }
    const rawLevel = ctx.battery.level as number;
    const pctNum = Math.max(0, Math.min(100, Math.round(rawLevel)));
    const pct = `${pctNum}%`;
    const state =
      ctx.battery.charging === true
        ? 'charging'
        : ctx.battery.charging === false
          ? 'discharging'
          : 'status unknown';
    return {
      intent: 'battery_info',
      route: 'device',
      summary: `Reported battery (${pct})`,
      reply: `Your battery is currently at ${pct} (${state}).`,
    };
  }

  if (
    /\b(what(?:'s|s|\s+is)\s+(?:today(?:'s)?\s+)?date|today(?:'s)?\s+date|what\s+day\s+is\s+(?:it|today)|current\s+date|aaj\s+ki\s+tareekh|aaj\s+kya\s+date\s+hai)\b/.test(
      q,
    )
  ) {
    const now = ctx.now || new Date();
    const formatted = now.toLocaleDateString(ctx.preferredLang === 'hi-IN' ? 'hi-IN' : 'en-IN', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    return {
      intent: 'date_time_info',
      route: 'device',
      summary: `Reported date (${formatted})`,
      reply: `Today is ${formatted}.`,
    };
  }

  if (/\b(what(?:'s|s|\s+is)\s+the\s+time|current\s+time|what\s+time\s+is\s+it|time\s+now|abhi\s+kitne\s+baje)\b/.test(q)) {
    const now = ctx.now || new Date();
    const formatted = now.toLocaleTimeString(ctx.preferredLang === 'hi-IN' ? 'hi-IN' : 'en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return {
      intent: 'date_time_info',
      route: 'device',
      summary: `Reported time (${formatted})`,
      reply: `The current time is ${formatted}.`,
    };
  }

  if (/\b(am\s+i\s+online|am\s+i\s+offline|internet\s+status|network\s+status|connection\s+status)\b/.test(q)) {
    const online = ctx.isOnline ?? (typeof navigator !== 'undefined' ? navigator.onLine : false);
    return {
      intent: 'network_status',
      route: 'device',
      summary: online ? 'Device is online' : 'Device is offline',
      reply: online
        ? `You are currently online with ${ctx.peers.length} nearby peer(s) discovered in your room.`
        : 'You are currently offline. Local DataBank, calculator, profile questions, and solo arcade games still work.',
    };
  }

  if (/\bstorage|space|quota|disk|memory\b/.test(q)) {
    const pct =
      ctx.storage.quotaBytes > 0
        ? `${Math.round((ctx.storage.usageBytes / ctx.storage.quotaBytes) * 100)}%`
        : 'N/A';
    return {
      intent: 'storage_info',
      route: 'device',
      summary: `Reported storage (${formatBytes(ctx.storage.databankBytes)})`,
      reply: `DataBank holds ${ctx.storage.fileCount} file(s) using ${formatBytes(ctx.storage.databankBytes)}. Browser origin usage is ${formatBytes(ctx.storage.usageBytes)} of ${formatBytes(ctx.storage.quotaBytes)} (${pct}).`,
      payload: {section: 'storage'},
    };
  }

  // =========================================================================
  // 4. APPLICATION HELP & IDENTITY (Simple local info — zero API call needed)
  // =========================================================================
  if (
    /\b(who\s+(?:developed|made|created|built)\s+(?:you|nova|obsidian(?:\s*x)?|this\s+app)|developer\s+of\s+(?:obsidian(?:\s*x)?|nova|this\s+app)|tumhe\s+kisne\s+banaya)\b/.test(
      q,
    )
  ) {
    return {
      intent: 'assistant_info',
      route: 'app_help',
      summary: 'Identified ANSH APPS as developer',
      reply: 'OBSIDIAN X and NOVA were developed by ANSH APPS.',
    };
  }

  if (/\b(what(?:'s|s|\s+is)\s+your\s+name|who\s+are\s+you|introduce\s+yourself|aap\s+kaun\s+ho|tum\s+kaun\s+ho)\b/.test(q)) {
    return {
      intent: 'assistant_info',
      route: 'app_help',
      summary: 'Introduced NOVA',
      reply:
        'I am NOVA, the personal AI assistant inside OBSIDIAN X by ANSH APPS. Beyond connectivity. Beyond limits.',
    };
  }

  if (/\b(what\s+can\s+you\s+do|help\s+me|your\s+features|capabilities)\b/.test(q)) {
    return {
      intent: 'assistant_info',
      route: 'app_help',
      summary: 'Listed NOVA capabilities',
      reply:
        'I can answer profile questions (name, username, ID, preferences), solve math locally (add, subtract, multiply, divide, percentages, parentheses), check battery, date, time, and storage, open OBSIDIAN X sections, find DataBank files, launch all 6 NOVA Arcade games, and stream online AI answers for complex questions.',
    };
  }

  if (/\brules?\b/.test(q) && /\bchess\b/.test(q)) {
    return {
      intent: 'chess_rules',
      route: 'app_help',
      summary: 'Explained Chess rules',
      reply:
        'Chess rules: White moves first. Each player protects their King while capturing the opponent’s pieces. Pawns move forward one square (or two on their first move) and capture diagonally; Knights jump in an L-shape; Bishops move diagonally; Rooks move straight; the Queen moves in any direction; the King moves one square. Castling, en passant, and pawn promotion are enforced in NOVA Arcade Chess. Check means the King is under attack; Checkmate ends the game; Stalemate is a draw.',
    };
  }

  // =========================================================================
  // 5. OBSIDIAN X LOCAL COMMANDS (Games, themes, folders, files, navigation)
  // =========================================================================
  if (/\bgam(e|ing)\b/.test(q) && /\bstat|score|record|win|loss/.test(q)) {
    const entries = (Object.keys(GAME_NAMES) as NovaGameId[]).map((id) => {
      const s = ctx.gameStats[id];
      return `${GAME_NAMES[id]}: ${s.wins}W/${s.losses}L/${s.draws}D (${s.matchesPlayed} played)`;
    });
    const total = (Object.keys(GAME_NAMES) as NovaGameId[]).reduce(
      (sum, id) => sum + ctx.gameStats[id].matchesPlayed,
      0,
    );
    return {
      intent: 'game_stats',
      route: 'command',
      summary: `Reported stats across ${total} matches`,
      reply:
        total === 0
          ? 'No completed NOVA Arcade matches recorded yet. Launch any of the 6 games to start building your stats.'
          : `Here are your real NOVA Arcade statistics:\n${entries.join('\n')}`,
    };
  }

  if (/\btheme|preset|color|palette|obsidian\s*red|cyber\s*cyan|phantom\s*violet\b/.test(q)) {
    if (/\bcyan\b/.test(q)) {
      return {
        intent: 'switch_theme',
        route: 'command',
        summary: 'Switched theme preset to Cyber Cyan',
        reply: 'Theme preset switched to Cyber Cyan.',
        payload: {themePreset: 'cyber-cyan'},
      };
    }
    if (/\bviolet|purple\b/.test(q)) {
      return {
        intent: 'switch_theme',
        route: 'command',
        summary: 'Switched theme preset to Phantom Violet',
        reply: 'Theme preset switched to Phantom Violet.',
        payload: {themePreset: 'phantom-violet'},
      };
    }
    if (/\bobsidian|red|blackout|default\b/.test(q)) {
      return {
        intent: 'switch_theme',
        route: 'command',
        summary: 'Switched theme preset to Obsidian X Blackout',
        reply: 'Theme preset switched to OBSIDIAN X Blackout Edition.',
        payload: {themePreset: 'obsidian-red'},
      };
    }
  }

  const detectedGame = detectGameId(q);
  if (detectedGame && /\binvite|challenge|play with|room\b/.test(q)) {
    const connectedPeers = ctx.peers.filter((p) => p.state === 'connected' || p.channelOpen);
    const target = connectedPeers[0];
    if (!target) {
      return {
        intent: 'open_game',
        route: 'command',
        summary: `No connected peer — opening ${GAME_NAMES[detectedGame]} lobby`,
        reply: `No connected peer is currently online in your room to invite. Opening NOVA Arcade (${GAME_NAMES[detectedGame]}) so you can create a room code or QR invite, or play locally.`,
        payload: {section: 'novaarcade', gameId: detectedGame},
      };
    }
    return {
      intent: 'invite_game',
      route: 'command',
      summary: `Send ${GAME_NAMES[detectedGame]} invite to ${target.peer.name}`,
      reply: `Confirm before sending a live ${GAME_NAMES[detectedGame]} room invitation to ${target.peer.name}?`,
      needsConfirmation: true,
      confirmLabel: `Invite ${target.peer.name}`,
      payload: {
        section: 'novaarcade',
        gameId: detectedGame,
        peerId: target.peer.id,
        peerName: target.peer.name,
      },
    };
  }

  if (detectedGame) {
    return {
      intent: 'open_game',
      route: 'command',
      summary: `Opened ${GAME_NAMES[detectedGame]}`,
      reply: `Launching ${GAME_NAMES[detectedGame]} inside NOVA Arcade.`,
      payload: {section: 'novaarcade', gameId: detectedGame},
    };
  }

  const folderMatch = input.match(
    /(?:create|make|new)\s+folder\s+(?:called\s+|named\s+)?["']?([a-zA-Z0-9 _-]{2,40})["']?/i,
  );
  if (folderMatch) {
    const folderName = folderMatch[1].trim();
    return {
      intent: 'create_folder',
      route: 'command',
      summary: `Create folder "${folderName}"`,
      reply: `Ready to create a new DataBank folder named "${folderName}". Please confirm to proceed.`,
      needsConfirmation: true,
      confirmLabel: `Create "${folderName}"`,
      payload: {folderName, section: 'databank'},
    };
  }

  if (/\bnearby|peer|radar\b/.test(q) && !/\bdisconnect\b/.test(q)) {
    const connected = ctx.peers.filter((p) => p.state === 'connected').length;
    return {
      intent: 'nearby_info',
      route: 'device',
      summary: `Checked nearby peers (${ctx.peers.length} seen)`,
      reply:
        ctx.peers.length === 0
          ? 'Zero nearby peers are currently visible in your room. Opening Nearby Devices so you can share your room ID or QR code.'
          : `${ctx.peers.length} peer(s) discovered in your room (${connected} connected). Opening Nearby Devices.`,
      payload: {section: 'nearby'},
    };
  }

  // =========================================================================
  // 5B. OBSIDIAN CAMPUS 3D (Real NIU walking paths + virtual 3D campus)
  // =========================================================================
  const campusSignal =
    /\b(niu\b|campus|university|library|charles\s*darwin|newton|sohs|health\s*sciences|admission\s*cell|admissions|academic\s*block|niims|hospital|administration|admin\s*block|admin\s*office|main\s*gate|gate\s*\d|registered\s*location|current\s*location|where\s+am\s+i|flyover|gardens?|lawns?|landscape|green\s*spaces?|campus\s+roads?|walking\s+path(?:ways?|s)?|(?:all|hide|clear)\s+routes?|all\s+(?:campus\s+)?buildings?|nearest\s+(?:campus\s+)?(?:entrance|gate))\b/.test(
      q,
    );
  if (campusSignal) {
    if (/\b(where\s+am\s+i|current\s+(?:gps\s+)?location|my\s+location)\b/.test(q)) {
      return {
        intent: 'campus_guide',
        route: 'command',
        summary: 'Located user on NIU campus',
        reply: 'Opening OBSIDIAN CAMPUS 3D to check your live GPS accuracy and nearest campus walking path.',
        payload: {
          section: 'campus3d',
          campusAction: {kind: 'where_am_i'},
        },
      };
    }

    if (/\b(start|begin|play|show)\s+(?:campus\s+|the\s+)?flyover\b|\bflyover\b/.test(q)) {
      return {
        intent: 'campus_guide',
        route: 'command',
        summary: 'Started cinematic campus flyover',
        reply: 'Starting the full virtual flyover of Noida International University across the 75-acre campus.',
        payload: {
          section: 'campus3d',
          campusAction: {kind: 'start_flyover'},
        },
      };
    }

    if (/\bhide\s+(?:all\s+)?routes?\b|\bclear\s+routes?\b/.test(q)) {
      return {
        intent: 'campus_guide',
        route: 'command',
        summary: 'Hid campus route overlay',
        reply: 'Hiding the campus route-network overlay on OBSIDIAN CAMPUS 3D.',
        payload: {
          section: 'campus3d',
          campusAction: {kind: 'hide_all_routes'},
        },
      };
    }

    if (/\b(?:show|display)\s+(?:all\s+)?(?:campus\s+)?(?:walking\s+)?path(?:ways?|s)?\b|\bshow\s+all\s+routes?\b/.test(q)) {
      return {
        intent: 'campus_guide',
        route: 'command',
        summary: 'Displayed all campus walking pathways',
        reply: 'Showing all verified internal roads and walking pathways across the NIU campus.',
        payload: {
          section: 'campus3d',
          campusAction: {kind: 'show_all_routes'},
        },
      };
    }

    if (/\b(?:show|display)\s+(?:all\s+)?(?:campus\s+)?roads?\b/.test(q)) {
      return {
        intent: 'campus_guide',
        route: 'command',
        summary: 'Highlighted all campus roads',
        reply: 'Highlighting all mapped internal campus roads and surrounding Yamuna Expressway perimeter roads.',
        payload: {
          section: 'campus3d',
          campusAction: {kind: 'show_roads'},
        },
      };
    }

    if (/\b(?:show|open|view)\s+(?:the\s+)?(?:gardens?|lawns?|landscape|green\s*spaces?|trees?|parks?)\b/.test(q)) {
      return {
        intent: 'campus_guide',
        route: 'command',
        summary: 'Opened campus landscape mode',
        reply: 'Switching OBSIDIAN CAMPUS 3D to Landscape mode to highlight green spaces, sports courts, and campus surroundings.',
        payload: {
          section: 'campus3d',
          campusAction: {kind: 'landscape_mode'},
        },
      };
    }

    if (/\b(?:show|list|view)\s+(?:all\s+)?(?:campus\s+)?buildings?\b/.test(q)) {
      return {
        intent: 'campus_guide',
        route: 'command',
        summary: 'Opened Building inspection mode',
        reply: 'Switching OBSIDIAN CAMPUS 3D to Building mode so you can inspect each verified campus footprint and block.',
        payload: {
          section: 'campus3d',
          campusAction: {kind: 'building_mode'},
        },
      };
    }

    if (/\bnearest\s+(?:campus\s+)?(?:entrance|gate)\b/.test(q)) {
      return {
        intent: 'campus_guide',
        route: 'command',
        summary: 'Finding nearest campus entrance',
        reply: 'Opening OBSIDIAN CAMPUS 3D to locate the nearest verified NIU campus gate from your position.',
        payload: {
          section: 'campus3d',
          campusAction: {kind: 'nearest_entrance'},
        },
      };
    }

    if (/\b(registered\s+location|my\s+qr\s+location)\b/.test(q)) {
      return {
        intent: 'campus_guide',
        route: 'command',
        summary: 'Checked registered QR location',
        reply: 'Opening OBSIDIAN CAMPUS 3D to show your registered QR campus location.',
        payload: {
          section: 'campus3d',
          campusAction: {kind: 'show_qr_location'},
        },
      };
    }

    if (/\b(entire\s+university|whole\s+campus|full\s+(?:niu\s+)?campus|all\s+buildings|niu\s*3d\s*campus|open\s+campus|show\s+campus)\b/.test(q)) {
      return {
        intent: 'campus_guide',
        route: 'command',
        summary: 'Opened NIU Digital Twin',
        reply: 'Opening OBSIDIAN CAMPUS 3D with the full 75-acre Noida International University digital twin and connected route network.',
        payload: {
          section: 'campus3d',
          campusAction: {kind: 'overview'},
        },
      };
    }

    // Disambiguate ambiguous bare "NIIMS" mention honestly
    if (/\bniims\b/.test(q) && !/\b(academic|hospital|medical\s*college)\b/.test(q)) {
      return {
        intent: 'campus_guide',
        route: 'command',
        summary: 'Clarified NIIMS campus destinations',
        reply:
          'There are two official NIIMS entries on campus: NIIMS Academic Block and NIIMS Hospital. Opening Route Preview so you can choose the exact destination.',
        payload: {
          section: 'campus3d',
          campusAction: {kind: 'focus_building', buildingId: 'landmark-niims-academic'},
        },
      };
    }

    let matchedId: string | undefined;
    let matchedTitle: string | undefined;

    if (/\bcharles\s*darwin|\blibrary\b/.test(q)) {
      matchedId = 'landmark-charles-darwin-library';
      matchedTitle = 'Charles Darwin Central Library';
    } else if (/\bnewton\b/.test(q)) {
      matchedId = 'landmark-newton-block';
      matchedTitle = 'Newton Block';
    } else if (/\bsoahs|sohs|school\s+of\s+(?:allied\s+)?health\s+sciences\b/.test(q)) {
      matchedId = 'landmark-sohs-block';
      matchedTitle = 'SOAHS (School of Allied Health Sciences)';
    } else if (/\bniims\s*academic|medical\s*college\b/.test(q)) {
      matchedId = 'landmark-niims-academic';
      matchedTitle = 'NIIMS Academic Block';
    } else if (/\bniims|hospital|medical\b/.test(q)) {
      matchedId = 'landmark-niims-hospital';
      matchedTitle = 'NIIMS Hospital';
    } else if (/\badmin|administration|registrar\b/.test(q)) {
      matchedId = 'landmark-admin-block';
      matchedTitle = 'Administration Block';
    }

    if (matchedId) {
      const entry = INITIAL_BUILDINGS.find((b) => b.id === matchedId);
      const isPlaced = Boolean(entry?.isPlacedOnMap);
      return {
        intent: 'campus_guide',
        route: 'command',
        summary: `Campus 3D: ${matchedTitle}`,
        reply: isPlaced
          ? `Calculating the real walking route to ${matchedTitle} along the verified NIU pathway network.`
          : `${matchedTitle} is in the NIU directory, awaiting official verification of its exact entrance on the real walking network. Opening Find My Destination — accurate pedestrian route not yet available until pinned.`,
        payload: {
          section: 'campus3d',
          campusAction: {
            kind: isPlaced ? 'route_to' : 'focus_building',
            buildingId: matchedId,
            autoStartNav: isPlaced,
          },
        },
      };
    }

    return {
      intent: 'campus_guide',
      route: 'command',
      summary: 'Opened NIU Walking Navigation',
      reply:
        'Opening OBSIDIAN CAMPUS 3D with the real Noida International University walking path network and virtual 3D buildings.',
      payload: {
        section: 'campus3d',
        campusAction: {kind: 'overview'},
      },
    };
  }

  if (/\bfind|search|locate|show\s+(?:my\s+)?(?:pdf|video|file|image|audio|doc|recent)\b/.test(q)) {
    let matches = ctx.files;
    if (/\bpdf\b/.test(q)) matches = ctx.files.filter((f) => f.isPdf || f.name.toLowerCase().endsWith('.pdf'));
    else if (/\bvideo|mp4|movie|clip\b/.test(q)) matches = ctx.files.filter((f) => f.isVideo);
    else if (/\bimage|photo|pic|png|jpg\b/.test(q)) matches = ctx.files.filter((f) => f.isImage);
    else if (/\baudio|music|mp3|sound\b/.test(q)) matches = ctx.files.filter((f) => f.isAudio);
    else {
      const cleaned = q
        .replace(/\b(find|search|locate|show|my|files|file|in|databank|for|me|please|recent)\b/g, '')
        .trim();
      if (cleaned) {
        matches = ctx.files.filter((f) => f.name.toLowerCase().includes(cleaned));
      } else {
        matches = [...ctx.files].sort((a, b) => b.createdAt - a.createdAt).slice(0, 6);
      }
    }
    const top = matches.slice(0, 5);
    return {
      intent: 'search_files',
      route: 'command',
      summary: `Found ${matches.length} matching file(s)`,
      reply:
        matches.length === 0
          ? 'No matching files were found in your local DataBank.'
          : `Found ${matches.length} matching file(s):\n${top.map((f) => `• ${f.name} (${formatBytes(f.size)})`).join('\n')}`,
      payload: {section: 'databank', fileMatches: top},
    };
  }

  // Experience Hub natural-language shortcuts (Vision, Focus, Command Chains)
  if (
    /\b(what\s+is\s+this\s+object|read\s+this\s+document|explain\s+this\s+diagram|what\s+is\s+written\s+here|explain\s+this\s+machine|nova\s*vision|open\s+camera)\b/.test(
      q,
    )
  ) {
    return {
      intent: 'navigate',
      route: 'command',
      summary: 'Opened NOVA Vision',
      reply: 'Opening NOVA Vision. Tap Activate Camera or pick an image from your gallery so I can analyze it.',
      payload: {section: 'novavision'},
    };
  }

  if (
    /\b(prepare\s+my\s+(?:work|study)\s+mode|organize\s+my\s+(?:downloaded\s+)?pdfs?|prepare\s+my\s+presentation|show\s+my\s+daily\s+activity|start\s+my\s+gaming\s+session|prepare\s+a?\s*video[\s-]*sharing\s+session|command\s*chains?)\b/.test(
      q,
    )
  ) {
    return {
      intent: 'navigate',
      route: 'command',
      summary: 'Opened NOVA Command Chains',
      reply: 'Opening NOVA Command Chains so you can review and run this workflow safely.',
      payload: {section: 'commandchains'},
    };
  }

  if (
    /\b(start\s+my\s+focus\s+session|create\s+a\s+study\s+room|productivity\s+statistics?|invite\s+my\s+friends\s+to\s+study|focus\s*arena)\b/.test(
      q,
    )
  ) {
    return {
      intent: 'navigate',
      route: 'command',
      summary: 'Opened Focus Arena',
      reply: 'Opening Focus Arena so you can start a synchronized timer, manage tasks, or view your productivity statistics.',
      payload: {section: 'focusarena'},
    };
  }

  const navMap: {pattern: RegExp; section: NavSection; label: string}[] = [
    {pattern: /\bexperience\s*hub|obsidian\s*hub\b/, section: 'experiencehub', label: 'OBSIDIAN Experience Hub'},
    {pattern: /\bnova\s*vision|vision\s*assistant|camera\s*assistant\b/, section: 'novavision', label: 'NOVA Vision'},
    {pattern: /\bescape\s*room|puzzle\s*room|mystery\b/, section: 'escaperoom', label: 'OBSIDIAN Escape Room'},
    {pattern: /\bpulse\s*wall|visual\s*wall|event\s*display\b/, section: 'pulsewall', label: 'Pulse Wall'},
    {pattern: /\bbeat\s*lab|music\s*studio|drum\s*machine|synth\b/, section: 'beatlab', label: 'NOVA Beat Lab'},
    {pattern: /\bfocus\s*arena|study\s*room|pomodoro\b/, section: 'focusarena', label: 'Focus Arena'},
    {pattern: /\bcommand\s*chains?|workflow\s*automation\b/, section: 'commandchains', label: 'NOVA Command Chains'},
    {pattern: /\bbusiness\s*card|my\s*card|vcard\b/, section: 'businesscard', label: 'My Business Card'},
    {pattern: /\bcontact|saved\s*cards?\b/, section: 'contacts', label: 'Contacts'},
    {pattern: /\baccount|profile|session|pin\s*lock\b/, section: 'account', label: 'Account & Security'},
    {pattern: /\barcade|games?\b/, section: 'novaarcade', label: 'NOVA Arcade'},
    {pattern: /\bdatabank|vault|files?\b/, section: 'databank', label: 'DataBank'},
    {pattern: /\bchat|messenger|message\b/, section: 'chat', label: 'OBSIDIAN X Messenger'},
    {pattern: /\btranslat|hindi\b/, section: 'translator', label: 'Universal Translator'},
    {pattern: /\bpc\s*bridge|windows|laptop\b/, section: 'pcbridge', label: 'PC Bridge'},
    {pattern: /\bdoctor|diagnostic|troubleshoot\b/, section: 'doctor', label: 'Network Doctor'},
    {pattern: /\bbackup|restore\b/, section: 'backup', label: 'Backup & Restore'},
    {pattern: /\bhealth|crash|log\b/, section: 'health', label: 'Device Health'},
    {pattern: /\bsetting|preference\b/, section: 'settings', label: 'Settings'},
    {pattern: /\bdashboard|home\b/, section: 'dashboard', label: 'Dashboard'},
  ];

  for (const item of navMap) {
    if (/\bopen|go\s*to|show|launch|view\b/.test(q) && item.pattern.test(q)) {
      return {
        intent: 'navigate',
        route: 'command',
        summary: `Opened ${item.label}`,
        reply: `Opening ${item.label}.`,
        payload: {section: item.section},
      };
    }
  }

  // =========================================================================
  // 6. UNKNOWN -> ONLINE AI FALLBACK (with conversation memory)
  // =========================================================================
  return {
    intent: 'unknown',
    route: 'online_ai',
    summary: 'Routing to online AI provider',
    reply:
      'I did not match that to a local command. Try asking your name, username, battery, date, a math calculation (e.g. "25% of 200"), opening a tool, or switch to Online AI for general knowledge.',
  };
}
