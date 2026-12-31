import React, {useState} from 'react';
import {
  AlertTriangle,
  Fingerprint,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  WifiOff,
} from 'lucide-react';
import type {AccountProfile} from '../services/authService';
import {
  hasAccountOfflinePin,
  isWebAuthnAvailable,
  loginWithEmail,
  loginWithGoogle,
  registerWithEmail,
  requestPasswordReset,
  resendVerificationEmail,
  verifyAccountOfflinePin,
} from '../services/authService';
import {auth} from '../lib/firebase';
import {ObsidianXWordmark} from './BrandLogo';
import authBackdrop from '../assets/images/obsidian_auth_bg_1798437039819.jpg';

interface AuthGateProps {
  isOnline: boolean;
  cachedAccount: AccountProfile | null;
  pendingVerificationEmail: string | null;
  onUnlockOffline: (account: AccountProfile) => void;
  onVerifiedRefresh: () => Promise<void>;
  onLogout: () => Promise<void>;
}

type AuthMode = 'login' | 'register' | 'reset';

export const AuthGate: React.FC<AuthGateProps> = ({
  isOnline,
  cachedAccount,
  pendingVerificationEmail,
  onUnlockOffline,
  onVerifiedRefresh,
  onLogout,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const pinConfigured = hasAccountOfflinePin();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        await loginWithEmail(email, password);
      } else if (mode === 'register') {
        if (!fullName.trim() || !username.trim()) {
          throw new Error('Full name and username are required.');
        }
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        await registerWithEmail({email, password, fullName, username});
        setInfo('Verification email sent. Check your inbox before entering OBSIDIAN X.');
      } else {
        await requestPasswordReset(email);
        setInfo('Password reset link sent to your email if the account exists.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      setError(msg.replace(/^Firebase:\s*/i, '').replace(/\(auth\/[^)]+\)\.?/i, '').trim());
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setError(msg.replace(/^Firebase:\s*/i, ''));
    } finally {
      setBusy(false);
    }
  };

  const handleOfflineUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cachedAccount) return;
    setError(null);
    setBusy(true);
    try {
      if (pinConfigured) {
        const ok = await verifyAccountOfflinePin(pinInput.trim());
        if (!ok) {
          setError('Incorrect offline PIN. Please try again.');
          return;
        }
      }
      onUnlockOffline(cachedAccount);
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (auth.currentUser) {
        await auth.currentUser.reload();
        if (auth.currentUser.emailVerified) {
          await onVerifiedRefresh();
        } else {
          setError('Email is not verified yet. Open the verification link in your inbox, then retry.');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refresh verification status.');
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await resendVerificationEmail();
      setInfo('Verification email resent.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend email.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative min-h-[100dvh] w-full overflow-y-auto overflow-x-hidden bg-[#050609] text-[#D3D8E1] flex items-center justify-center px-[max(1rem,env(safe-area-inset-left))] py-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-8">
      {/* Generated Obsidian X backdrop with fallback gradient */}
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-br from-[#050609] via-[#151923] to-[#050609]" />
      <img
        src={authBackdrop}
        alt=""
        className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-45"
      />
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-t from-[#050609] via-[#050609]/60 to-[#050609]/80" />

      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left brand panel */}
        <div className="hidden lg:flex lg:col-span-5 flex-col justify-between rounded-2xl border border-[#FF174F]/25 bg-[#151923]/80 backdrop-blur-xl p-8">
          <div>
            <ObsidianXWordmark
              size="lg"
              subtitle="BY ANSH APPS"
            />

            <h1 className="mt-8 font-display text-3xl font-semibold leading-tight text-white [text-wrap:balance]">
              Your private offline-first ecosystem
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#969EAF]">
              Encrypted DataBank vault, peer-to-peer file exchange, professional digital business cards, NOVA AI operational assistant, and six playable multiplayer games — built by ANSH APPS.
            </p>
          </div>

          <div className="space-y-3 border-t border-white/10 pt-5 text-xs text-[#969EAF]">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-[#32D9FF] shrink-0" />
              <span>Real Firebase Authentication &amp; owner-isolated Firestore rules</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Lock className="h-4 w-4 text-[#FF174F] shrink-0" />
              <span>Trusted-device offline unlock via salted SHA-256 PIN after verification</span>
            </div>
            <div className="flex items-center gap-2.5">
              <WifiOff className="h-4 w-4 text-[#D3D8E1] shrink-0" />
              <span>Core DataBank, Translator &amp; local Arcade work offline</span>
            </div>
          </div>
        </div>

        {/* Right auth card */}
        <div className="lg:col-span-7 rounded-2xl border border-[#FF174F]/30 bg-[#1D2330]/90 backdrop-blur-xl p-6 sm:p-8 shadow-2xl">
          <div className="flex items-center justify-between lg:hidden mb-6">
            <ObsidianXWordmark size="md" />
            <span className="text-[11px] font-medium text-[#969EAF]">ANSH APPS</span>
          </div>

          {/* Pending Email Verification Gate */}
          {pendingVerificationEmail ? (
            <div className="space-y-5">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#FF174F]/15 text-[#FF174F]">
                <Mail className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold text-white">
                  Verify your email address
                </h2>
                <p className="mt-2 text-sm text-[#969EAF] leading-relaxed">
                  We sent a verification link to <strong className="text-white">{pendingVerificationEmail}</strong>. Confirm your email to activate encrypted cloud sync and unlock OBSIDIAN X.
                </p>
              </div>
              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-[#FF174F]/40 bg-[#FF174F]/10 p-3 text-xs text-rose-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#FF174F]" />
                  <span>{error}</span>
                </div>
              )}
              {info && (
                <div className="rounded-xl border border-[#32D9FF]/40 bg-[#32D9FF]/10 p-3 text-xs text-cyan-200">
                  {info}
                </div>
              )}
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCheckVerified()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#FF174F] px-5 text-sm font-semibold text-white hover:bg-[#e12644] disabled:opacity-60"
                >
                  <RefreshCw className="h-4 w-4" />
                  I verified — continue
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleResend()}
                  className="min-h-[44px] rounded-xl border border-white/15 bg-[#151923] px-4 text-sm font-medium text-[#D3D8E1] hover:border-[#32D9FF]/50 disabled:opacity-60"
                >
                  Resend email
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onLogout()}
                  className="min-h-[44px] rounded-xl px-4 text-sm font-medium text-[#969EAF] hover:text-white"
                >
                  Sign out
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-bold text-white">
                    {mode === 'login'
                      ? 'Sign in to OBSIDIAN X'
                      : mode === 'register'
                        ? 'Create your account'
                        : 'Recover your password'}
                  </h2>
                  <p className="mt-1 text-xs text-[#969EAF]">
                    {mode === 'login'
                      ? 'Mandatory account access for ANSH APPS services'
                      : mode === 'register'
                        ? 'Get your unique OBSIDIAN X ID and digital business card'
                        : 'Receive a password reset email from Firebase Auth'}
                  </p>
                </div>

                <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#151923] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                      setInfo(null);
                    }}
                    className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                      mode === 'login' ? 'bg-[#FF174F] text-white' : 'text-[#969EAF] hover:text-white'
                    }`}
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError(null);
                      setInfo(null);
                    }}
                    className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                      mode === 'register' ? 'bg-[#FF174F] text-white' : 'text-[#969EAF] hover:text-white'
                    }`}
                  >
                    Register
                  </button>
                </div>
              </div>

              {/* Offline Trusted-Device Quick Unlock */}
              {cachedAccount && cachedAccount.emailVerified && !isOnline && (
                <form
                  onSubmit={(e) => void handleOfflineUnlock(e)}
                  className="rounded-xl border border-[#32D9FF]/35 bg-[#151923] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#32D9FF]">
                      <WifiOff className="h-4 w-4" />
                      Offline Trusted Device Detected
                    </div>
                    <span className="text-[11px] font-mono text-[#969EAF]">
                      {cachedAccount.netbankId}
                    </span>
                  </div>
                  <p className="text-xs text-[#D3D8E1]">
                    Continue offline as <strong>{cachedAccount.fullName}</strong> ({cachedAccount.email}).
                  </p>
                  {pinConfigured && (
                    <input
                      type="password"
                      inputMode="numeric"
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      placeholder="Enter your offline unlock PIN"
                      className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#050609] px-3.5 text-sm text-white focus:border-[#32D9FF] focus:outline-none"
                    />
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#32D9FF] text-sm font-semibold text-[#050609] hover:bg-cyan-300"
                  >
                    {isWebAuthnAvailable() && cachedAccount.biometricEnabled ? (
                      <Fingerprint className="h-4 w-4" />
                    ) : (
                      <KeyRound className="h-4 w-4" />
                    )}
                    Unlock Trusted Device Offline
                  </button>
                </form>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-[#FF174F]/45 bg-[#FF174F]/10 p-3 text-xs text-rose-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#FF174F]" />
                  <span>{error}</span>
                </div>
              )}

              {info && (
                <div className="rounded-xl border border-[#32D9FF]/40 bg-[#32D9FF]/10 p-3 text-xs text-cyan-200">
                  {info}
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
                {mode === 'register' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-[#D3D8E1] mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Ansh Sharma"
                        maxLength={80}
                        className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#050609] px-3.5 text-sm text-white focus:border-[#FF174F] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#D3D8E1] mb-1">
                        Username
                      </label>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="ansh_apps"
                        maxLength={32}
                        className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#050609] px-3.5 text-sm text-white focus:border-[#FF174F] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#D3D8E1] mb-1">
                    Email address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#050609] px-3.5 text-sm text-white focus:border-[#FF174F] focus:outline-none"
                  />
                </div>

                {mode !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-[#D3D8E1]">Password</label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('reset');
                            setError(null);
                            setInfo(null);
                          }}
                          className="text-xs text-[#32D9FF] hover:underline"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#050609] px-3.5 text-sm text-white focus:border-[#FF174F] focus:outline-none"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy || !isOnline}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#FF174F] text-sm font-semibold text-white transition-colors hover:bg-[#e12644] disabled:opacity-50"
                >
                  <UserCheck className="h-4 w-4" />
                  {busy
                    ? 'Please wait...'
                    : mode === 'login'
                      ? 'Sign In'
                      : mode === 'register'
                        ? 'Create Account & Verify'
                        : 'Send Reset Link'}
                </button>
              </form>

              {mode !== 'reset' && (
                <>
                  <div className="flex items-center gap-3 text-[11px] text-[#969EAF]">
                    <span className="h-px flex-1 bg-white/10" />
                    <span>OR</span>
                    <span className="h-px flex-1 bg-white/10" />
                  </div>
                  <button
                    type="button"
                    disabled={busy || !isOnline}
                    onClick={() => void handleGoogle()}
                    className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#151923] px-4 text-sm font-semibold text-white hover:border-[#32D9FF]/60 disabled:opacity-50"
                  >
                    Continue with Google
                  </button>
                </>
              )}

              {mode === 'reset' && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                    setInfo(null);
                  }}
                  className="text-xs font-medium text-[#32D9FF] hover:underline"
                >
                  Back to sign in
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
