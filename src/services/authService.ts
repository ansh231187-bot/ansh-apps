import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {auth, db, handleFirestoreError, OperationType} from '../lib/firebase';
import {hashVaultPin, verifyVaultPin} from '../utils/pinCrypto';

export interface AccountProfile {
  uid: string;
  fullName: string;
  username: string;
  email: string;
  emailVerified: boolean;
  netbankId: string;
  photoUrl?: string;
  pinEnabled: boolean;
  biometricEnabled: boolean;
  privacyDiscoverable: boolean;
}

export interface TrustedDeviceSession {
  id: string;
  ownerId: string;
  deviceName: string;
  platform: string;
  trusted: boolean;
  lastActiveAt: string;
}

export type NovaGameId =
  | 'chess'
  | 'tictactoe'
  | 'armwrestling'
  | 'taprace'
  | 'shootingduel'
  | 'whackamole';

export interface GameStat {
  gameId: NovaGameId;
  wins: number;
  losses: number;
  draws: number;
  bestScore: number;
  matchesPlayed: number;
}

const TRUSTED_CACHE_KEY = 'netbank_trusted_account_x';
const LOCAL_PIN_KEY = 'netbank_account_pin_x';
const DEVICE_SESSION_ID_KEY = 'netbank_session_id_x';

export function getOrCreateDeviceSessionId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_SESSION_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]+$/.test(existing)) return existing;
    const created = `dev-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
    localStorage.setItem(DEVICE_SESSION_ID_KEY, created);
    return created;
  } catch {
    return `dev-${Date.now().toString(36)}`;
  }
}

export function generateNetBankId(uid?: string): string {
  const seed = (uid || Math.random().toString(36).slice(2)).replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const a = seed.slice(0, 4).padEnd(4, 'X');
  const b = seed.slice(4, 8).padEnd(4, Math.random().toString(36).slice(2, 6).toUpperCase()).slice(0, 4);
  return `NB-${a}-${b}`;
}

export function saveTrustedAccountCache(profile: AccountProfile): void {
  try {
    localStorage.setItem(TRUSTED_CACHE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}

export function loadTrustedAccountCache(): AccountProfile | null {
  try {
    const raw = localStorage.getItem(TRUSTED_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AccountProfile>;
    if (!parsed || typeof parsed.uid !== 'string' || typeof parsed.email !== 'string') return null;
    return {
      uid: parsed.uid,
      fullName: parsed.fullName || 'OBSIDIAN X User',
      username: parsed.username || 'obsidianx_user',
      email: parsed.email,
      emailVerified: Boolean(parsed.emailVerified),
      netbankId: parsed.netbankId || generateNetBankId(parsed.uid),
      photoUrl: parsed.photoUrl,
      pinEnabled: Boolean(parsed.pinEnabled),
      biometricEnabled: Boolean(parsed.biometricEnabled),
      privacyDiscoverable: parsed.privacyDiscoverable !== false,
    };
  } catch {
    return null;
  }
}

export function clearTrustedAccountCache(): void {
  try {
    localStorage.removeItem(TRUSTED_CACHE_KEY);
  } catch {
    // ignore
  }
}

export async function setAccountOfflinePin(pin: string): Promise<void> {
  const {hash, salt} = await hashVaultPin(pin);
  localStorage.setItem(LOCAL_PIN_KEY, JSON.stringify({hash, salt}));
}

export function hasAccountOfflinePin(): boolean {
  try {
    return Boolean(localStorage.getItem(LOCAL_PIN_KEY));
  } catch {
    return false;
  }
}

export function clearAccountOfflinePin(): void {
  try {
    localStorage.removeItem(LOCAL_PIN_KEY);
  } catch {
    // ignore
  }
}

export async function verifyAccountOfflinePin(pin: string): Promise<boolean> {
  try {
    const raw = localStorage.getItem(LOCAL_PIN_KEY);
    if (!raw) return false;
    const {hash, salt} = JSON.parse(raw) as {hash: string; salt: string};
    return verifyVaultPin(pin, hash, salt);
  } catch {
    return false;
  }
}

export function isWebAuthnAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.PublicKeyCredential !== 'undefined';
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function registerWithEmail(params: {
  email: string;
  password: string;
  fullName: string;
  username: string;
}): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
  const cleanName = params.fullName.trim().slice(0, 80);
  await updateProfile(cred.user, {displayName: cleanName});
  await sendEmailVerification(cred.user);
  const draft: AccountProfile = {
    uid: cred.user.uid,
    fullName: cleanName,
    username: params.username.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 32) || 'user',
    email: cred.user.email || params.email.trim(),
    emailVerified: cred.user.emailVerified,
    netbankId: generateNetBankId(cred.user.uid),
    pinEnabled: false,
    biometricEnabled: false,
    privacyDiscoverable: true,
  };
  saveTrustedAccountCache(draft);
  return cred.user;
}

export async function loginWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function loginWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) throw new Error('No signed-in account found.');
  await sendEmailVerification(auth.currentUser);
}

export async function requestPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function logoutAccount(): Promise<void> {
  await signOut(auth);
  clearTrustedAccountCache();
}

export async function deleteCurrentAccount(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('No signed-in account.');
  if (user.emailVerified) {
    try {
      await deleteDoc(doc(db, 'users', user.uid));
    } catch {
      // continue deletion even if cloud doc not yet created
    }
  }
  await deleteUser(user);
  clearTrustedAccountCache();
  clearAccountOfflinePin();
}

export async function syncVerifiedProfile(user: User, fallbackName?: string): Promise<AccountProfile> {
  const cached = loadTrustedAccountCache();
  const baseProfile: AccountProfile = {
    uid: user.uid,
    fullName: (user.displayName || fallbackName || cached?.fullName || 'OBSIDIAN X User').slice(0, 80),
    username:
      (cached?.uid === user.uid && cached.username
        ? cached.username
        : (user.email || 'user').split('@')[0].replace(/[^a-zA-Z0-9_.-]/g, '').toLowerCase()
      ).slice(0, 32) || 'user',
    email: user.email || cached?.email || '',
    emailVerified: user.emailVerified,
    netbankId: cached?.uid === user.uid ? cached.netbankId : generateNetBankId(user.uid),
    photoUrl: user.photoURL || cached?.photoUrl,
    pinEnabled: hasAccountOfflinePin(),
    biometricEnabled: cached?.uid === user.uid ? cached.biometricEnabled : false,
    privacyDiscoverable: cached?.uid === user.uid ? cached.privacyDiscoverable : true,
  };

  if (!user.emailVerified) {
    saveTrustedAccountCache(baseProfile);
    return baseProfile;
  }

  const userPath = `users/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: baseProfile.uid,
        fullName: baseProfile.fullName,
        username: baseProfile.username,
        email: baseProfile.email,
        netbankId: baseProfile.netbankId,
        pinEnabled: baseProfile.pinEnabled,
        biometricEnabled: baseProfile.biometricEnabled,
        privacyDiscoverable: baseProfile.privacyDiscoverable,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (baseProfile.photoUrl) payload.photoUrl = baseProfile.photoUrl.slice(0, 500);
      await setDoc(doc(db, 'users', user.uid), payload);
    } else {
      const data = snap.data();
      baseProfile.fullName = typeof data.fullName === 'string' ? data.fullName : baseProfile.fullName;
      baseProfile.username = typeof data.username === 'string' ? data.username : baseProfile.username;
      baseProfile.netbankId = typeof data.netbankId === 'string' ? data.netbankId : baseProfile.netbankId;
      baseProfile.photoUrl = typeof data.photoUrl === 'string' ? data.photoUrl : baseProfile.photoUrl;
      baseProfile.biometricEnabled = Boolean(data.biometricEnabled);
      baseProfile.privacyDiscoverable = data.privacyDiscoverable !== false;
    }

    // Record this trusted device session
    const sessionId = getOrCreateDeviceSessionId();
    const sessionRef = doc(db, 'users', user.uid, 'sessions', sessionId);
    const sessionSnap = await getDoc(sessionRef);
    const deviceLabel = (navigator.userAgent.includes('Android') ? 'Android Device' : 'Browser Workstation').slice(0, 80);
    const platform = (navigator.platform || 'Web').slice(0, 40);
    if (!sessionSnap.exists()) {
      await setDoc(sessionRef, {
        id: sessionId,
        ownerId: user.uid,
        deviceName: deviceLabel,
        platform,
        trusted: true,
        lastActiveAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(sessionRef, {
        deviceName: deviceLabel,
        platform,
        trusted: true,
        lastActiveAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  saveTrustedAccountCache(baseProfile);
  return baseProfile;
}

export async function updateAccountProfileFields(
  uid: string,
  patch: Partial<Pick<AccountProfile, 'fullName' | 'username' | 'photoUrl' | 'pinEnabled' | 'biometricEnabled' | 'privacyDiscoverable'>>,
): Promise<void> {
  const cached = loadTrustedAccountCache();
  if (cached && cached.uid === uid) {
    saveTrustedAccountCache({...cached, ...patch});
  }
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const userPath = `users/${uid}`;
  try {
    const clean: Record<string, unknown> = {updatedAt: serverTimestamp()};
    if (patch.fullName !== undefined) clean.fullName = patch.fullName.trim().slice(0, 80);
    if (patch.username !== undefined) {
      clean.username = patch.username.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 32);
    }
    if (patch.photoUrl !== undefined) clean.photoUrl = patch.photoUrl.slice(0, 500);
    if (patch.pinEnabled !== undefined) clean.pinEnabled = patch.pinEnabled;
    if (patch.biometricEnabled !== undefined) clean.biometricEnabled = patch.biometricEnabled;
    if (patch.privacyDiscoverable !== undefined) clean.privacyDiscoverable = patch.privacyDiscoverable;
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function listUserSessions(uid: string): Promise<TrustedDeviceSession[]> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return [];
  const path = `users/${uid}/sessions`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        deviceName: String(data.deviceName || 'Device'),
        platform: String(data.platform || 'Web'),
        trusted: Boolean(data.trusted),
        lastActiveAt: data.lastActiveAt?.toDate ? data.lastActiveAt.toDate().toISOString() : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function removeUserSession(uid: string, sessionId: string): Promise<void> {
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'sessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordGameResult(
  uid: string | null,
  gameId: NovaGameId,
  outcome: 'win' | 'loss' | 'draw',
  score = 0,
): Promise<GameStat> {
  const localKey = 'netbank_arcade_stats_x';
  let map: Record<string, GameStat> = {};
  try {
    const raw = localStorage.getItem(localKey);
    if (raw) map = JSON.parse(raw) as Record<string, GameStat>;
  } catch {
    map = {};
  }
  const prev = map[gameId] || {gameId, wins: 0, losses: 0, draws: 0, bestScore: 0, matchesPlayed: 0};
  const next: GameStat = {
    gameId,
    wins: prev.wins + (outcome === 'win' ? 1 : 0),
    losses: prev.losses + (outcome === 'loss' ? 1 : 0),
    draws: prev.draws + (outcome === 'draw' ? 1 : 0),
    bestScore: Math.max(prev.bestScore, Math.round(Math.max(0, score))),
    matchesPlayed: prev.matchesPlayed + 1,
  };
  map[gameId] = next;
  try {
    localStorage.setItem(localKey, JSON.stringify(map));
  } catch {
    // ignore
  }

  const user = auth.currentUser;
  if (uid && user && user.emailVerified) {
    const path = `users/${uid}/gameStats/${gameId}`;
    try {
      await setDoc(doc(db, 'users', uid, 'gameStats', gameId), {
        gameId,
        ownerId: uid,
        wins: next.wins,
        losses: next.losses,
        draws: next.draws,
        bestScore: next.bestScore,
        matchesPlayed: next.matchesPlayed,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // keep local stat safely even if offline
    }
  }
  return next;
}

export function loadLocalGameStats(): Record<NovaGameId, GameStat> {
  const empty = (gameId: NovaGameId): GameStat => ({
    gameId,
    wins: 0,
    losses: 0,
    draws: 0,
    bestScore: 0,
    matchesPlayed: 0,
  });
  const base: Record<NovaGameId, GameStat> = {
    chess: empty('chess'),
    tictactoe: empty('tictactoe'),
    armwrestling: empty('armwrestling'),
    taprace: empty('taprace'),
    shootingduel: empty('shootingduel'),
    whackamole: empty('whackamole'),
  };
  try {
    const raw = localStorage.getItem('netbank_arcade_stats_x');
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<Record<NovaGameId, GameStat>>;
    for (const k of Object.keys(base) as NovaGameId[]) {
      if (parsed[k]) base[k] = {...base[k], ...parsed[k]};
    }
  } catch {
    // ignore
  }
  return base;
}

export async function publishSharedBusinessCard(
  netbankId: string,
  ownerId: string,
  payload: {
    fullName: string;
    designation?: string;
    company?: string;
    skills?: string;
    email?: string;
    phone?: string;
    portfolioUrl?: string;
    linkedinUrl?: string;
    template: 'obsidian' | 'slate' | 'crimson' | 'emerald';
    accentColor?: string;
  },
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const cardId = netbankId.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 32);
  const path = `businessCards/${cardId}`;
  try {
    await setDoc(doc(db, 'businessCards', cardId), {
      ownerId,
      netbankId: cardId,
      fullName: payload.fullName.slice(0, 80),
      designation: (payload.designation || '').slice(0, 80),
      company: (payload.company || '').slice(0, 80),
      skills: (payload.skills || '').slice(0, 240),
      email: (payload.email || '').slice(0, 160),
      phone: (payload.phone || '').slice(0, 32),
      portfolioUrl: (payload.portfolioUrl || '').slice(0, 240),
      linkedinUrl: (payload.linkedinUrl || '').slice(0, 240),
      template: payload.template,
      accentColor: (payload.accentColor || '#FF174F').slice(0, 16),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchSharedBusinessCard(netbankId: string): Promise<Record<string, unknown> | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  const cardId = netbankId.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 32);
  if (cardId.length < 4) return null;
  const path = `businessCards/${cardId}`;
  try {
    const snap = await getDoc(doc(db, 'businessCards', cardId));
    return snap.exists() ? (snap.data() as Record<string, unknown>) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}
