import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Gem,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { GenderOption, UserProfile } from '../../types/app';
import { COUNTRIES } from '../../data/countries';
import { useTheme } from '../../context/ThemeContext';
import {
  isAdminBootstrapEmail,
  isSuperAgentBootstrapEmail,
  isUsernameAvailable,
} from '../../lib/firestoreService';
import { BrandLogo } from '../BrandLogo';
import { isEmailDomainValid } from '../../lib/emailValidator';

interface SignInViewProps {
  currentUser: UserProfile | null;
  userEmail?: string | null;
  needsEmailVerification: boolean;
  needsOnboarding: boolean;
  defaultDisplayName?: string;
  onBackToDiscover: () => void;
  onGoogleSignIn: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailRegister: (
    email: string,
    password: string,
    displayName: string
  ) => Promise<void>;
  onSendPasswordReset: (email: string) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<void>;
  onCompleteOnboarding: (payload: {
    username: string;
    displayName: string;
    country: string;
    gender: GenderOption;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
  onOpenAdminPanel: () => void;
  showBackToDiscover?: boolean;
}

function formatAuthError(err: unknown): string {
  const msg = (err instanceof Error ? err.message : String(err)).replace(
    /^Firebase(Error)?:\s*/i,
    ''
  );
  if (msg.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not available right now. Please use Google sign-in or try again later.';
  }
  if (
    msg.includes('auth/invalid-credential') ||
    msg.includes('auth/wrong-password') ||
    msg.includes('auth/user-not-found')
  ) {
    return 'Invalid email or password. If this account has not been created yet, switch to Create Account.';
  }
  if (msg.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Switch to Sign In to access it.';
  }
  if (msg.includes('auth/weak-password')) {
    return 'Password should be at least 6 characters.';
  }
  return msg;
}

export const SignInView: React.FC<SignInViewProps> = ({
  currentUser,
  userEmail,
  needsEmailVerification,
  needsOnboarding,
  defaultDisplayName = '',
  onBackToDiscover,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailRegister,
  onSendPasswordReset,
  onResendVerification,
  onRefreshVerification,
  onCompleteOnboarding,
  onSignOut,
  onOpenAdminPanel,
  showBackToDiscover = true,
}) => {
  const [authTab, setAuthTab] = useState<'signin' | 'register'>('signin');
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const authInput = isLight
    ? 'w-full h-10 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder-text-slate-400 shadow-[inset_0_1px_0_var(--ab-hairline)] focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/50'
    : 'w-full h-10 px-3.5 rounded-xl bg-[#090B12] border border-white/[0.09] text-sm text-white focus:border-sky-500/60 focus:outline-none';
  const authPasswordInput = isLight
    ? 'w-full h-10 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] pl-3.5 pr-10 placeholder-text-slate-400 shadow-[inset_0_1px_0_var(--ab-hairline)] focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/50'
    : 'w-full h-10 pl-3.5 pr-10 rounded-xl bg-[#090B12] border border-white/[0.09] text-sm text-white focus:border-sky-500/60 focus:outline-none';
  const authSelect = isLight
    ? 'w-full h-10 truncate rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[inset_0_1px_0_var(--ab-hairline)] focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/50'
    : 'w-full h-10 px-3 rounded-xl bg-[#090B12] border border-white/[0.09] text-sm text-white focus:border-sky-500/60 focus:outline-none';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [registerName, setRegisterName] = useState('');

  // Onboarding fields
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState(defaultDisplayName);
  const [country, setCountry] = useState('United States');
  const [gender, setGender] = useState<GenderOption>('Prefer not to say');
  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken'
  >('idle');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (defaultDisplayName && !displayName) {
      setDisplayName(defaultDisplayName);
    }
  }, [defaultDisplayName]);

  useEffect(() => {
    if (!needsEmailVerification) return;
    const handleFocus = () => {
      void onRefreshVerification().catch(() => {});
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [needsEmailVerification]);

  useEffect(() => {
    const cleaned = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if ((!needsOnboarding && authTab !== 'register') || cleaned.length < 3) {
      setUsernameStatus('idle');
      return;
    }
    let cancelled = false;
    setUsernameStatus('checking');
    const timer = window.setTimeout(async () => {
      try {
        const available = await isUsernameAvailable(cleaned);
        if (!cancelled) {
          setUsernameStatus(available ? 'available' : 'taken');
        }
      } catch {
        if (!cancelled) setUsernameStatus('idle');
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username, needsOnboarding]);

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    
    // NEW: Check email domain for typos before signup
    const domainCheck = isEmailDomainValid(cleanEmail);
    if (!domainCheck.valid) {
      setError(`Invalid email domain. Did you mean "${domainCheck.suggestion}"?`);
      return;
    }
    
    setBusy(true);
    try {
      if (authTab === 'signin') {
        await onEmailSignIn(cleanEmail, password);
      } else {
        await onEmailRegister(cleanEmail, password, registerName);
        const cleaned = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
        if (cleaned.length < 3) {
          setError('Username must be at least 3 characters (letters, numbers or _).');
          return;
        }
        if (usernameStatus === 'taken') {
          setError(`Username @${cleaned} is already taken. Please choose another.`);
          return;
        }
        await onCompleteOnboarding({
          username: cleaned,
          displayName: registerName.trim() || cleaned,
          country: country.trim() || 'United States',
          gender,
        });
        setInfoMsg('Account created! You are in.');
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async () => {
    setError(null);
    setInfoMsg(null);
    if (!email.trim()) {
      setError('Enter your email address above first to receive a password reset link.');
      return;
    }
    setBusy(true);
    try {
      await onSendPasswordReset(email);
      setInfoMsg(`Password reset email sent to ${email.trim()}.`);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (cleaned.length < 3) {
      setError(
        'Username must be at least 3 characters (lowercase letters, numbers, or underscores).'
      );
      return;
    }
    if (usernameStatus === 'taken') {
      setError(`Username @${cleaned} is already taken. Please choose another.`);
      return;
    }
    setBusy(true);
    try {
      await onCompleteOnboarding({
        username: cleaned,
        displayName: displayName.trim() || cleaned,
        country: country.trim() || 'United States',
        gender,
      });
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto py-4 pb-12 space-y-6">
      {showBackToDiscover && (
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToDiscover}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 hover:text-white bg-[var(--bg-surface)]/0.05 hover:bg-[var(--bg-surface)]/0.1] px-3.5 py-2 rounded-xl transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </button>
        </div>
      )}

      <div className="max-w-6xl mx-auto">
        <div className="mb-4 flex items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-violet-400/25 bg-violet-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.22em] text-violet-200">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-300 shadow-[0_0_10px_rgba(103,232,249,0.9)]" />
            Premium Live Platform
          </span>
        </div>
        {/* Auth Card */}
        <section className={isLight
          ? "relative grid overflow-hidden rounded-[30px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90] shadow-[0_30px_90px_-40px_rgba(15,23,42,0.28)] backdrop-blur-xl lg:grid-cols-[1.05fr_1fr]"
          : "relative rounded-[30px] bg-[linear-gradient(135deg,rgba(30,27,75,0.72),rgba(15,23,42,0.82)_45%,rgba(8,15,30,0.95))] border border-violet-400/20 overflow-hidden shadow-[0_0_0_1px_rgba(167,139,250,0.12),0_40px_120px_-50px_rgba(124,58,237,0.75)] grid lg:grid-cols-[1.05fr_1fr]"}>
          <div className="pointer-events-none absolute -top-24 -right-20 h-72 w-72 rounded-full bg-fuchsia-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-cyan-500/15 blur-3xl" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-violet-300/70 to-transparent" />

          {/* Brand showcase */}
          <aside className="relative hidden lg:flex flex-col justify-between gap-10 p-9 overflow-hidden">
            <div className="pointer-events-none absolute -top-24 -left-16 w-72 h-72 rounded-full bg-violet-600/25 blur-3xl" />
            <div className="pointer-events-none absolute bottom-0 right-0 w-64 h-64 rounded-full bg-sky-500/20 blur-3xl" />

            <div className="relative flex items-center justify-between">
              <BrandLogo />
            </div>

            <div className="relative space-y-5">
              <h2 className="font-display text-3xl xl:text-4xl font-bold leading-[1.12] text-gradient">
                Go live. Connect.
                <br />
                Get rewarded.
              </h2>
              <p className="text-sm text-slate-300/90 leading-relaxed max-w-sm">
                Bangladesh&apos;s creator-first live platform — multi-guest rooms, virtual gifts,
                and a full agency earning system in one place.
              </p>

              <ul className="space-y-3 pt-1">
                {[
                  { icon: Radio, label: 'Video, audio & 8-seat multi-guest rooms' },
                  { icon: Sparkles, label: 'Virtual gifts with coins & diamonds' },
                  { icon: Gem, label: 'Agency, agent & creator reward tiers' },
                ].map(({ icon: Icon, label }) => (
                  <li key={label} className="flex items-center gap-3 text-xs text-slate-200">
                    <span className="w-8 h-8 rounded-xl bg-[var(--bg-surface)]/0.06 border border-white/10 flex items-center justify-center text-sky-300 shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span>{label}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative flex items-center gap-2 text-[11px] text-slate-400">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Verified accounts · Secure sign-in · Privacy first</span>
            </div>
          </aside>

          <div className="relative bg-[#0B0E16]/80 backdrop-blur-sm">
            <div className="px-6 py-5 border-b border-white/[0.08] flex items-center lg:hidden">
              <BrandLogo />
            </div>

          <div className="p-6 sm:p-7 space-y-5">
            {error && (
              <div className="rounded-2xl bg-rose-500/15 border border-rose-500/35 p-4 text-xs text-rose-200 leading-relaxed space-y-3 shadow-lg shadow-rose-950/30">
                <p className="font-medium text-rose-100">{error}</p>
                {authTab === 'signin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('register');
                      setError(null);
                    }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-bold text-xs shadow-md shadow-violet-900/30 transition-all active:scale-[0.98]"
                  >
                    <UserPlus className="w-4 h-4 text-violet-200" />
                    <span>Create account with {email ? email.trim() : 'this email'} now →</span>
                  </button>
                )}
              </div>
            )}
            {infoMsg && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-3 text-xs text-emerald-200 leading-relaxed">
                {infoMsg}
              </div>
            )}

            {currentUser ? (
              <div className="space-y-4">
                <div className="rounded-xl bg-[var(--bg-surface)]/0.04] border border-white/[0.08] p-4 space-y-1.5">
                  <p className="text-xs font-mono text-emerald-400">SIGNED IN</p>
                  <h2 className="font-display text-lg font-bold text-white">
                    {currentUser.displayName} (@{currentUser.username})
                  </h2>
                  <p className="text-xs text-slate-400">
                    {userEmail} · Role:{' '}
                    <span className="font-mono text-sky-300">
                      {currentUser.accountType}
                    </span>{' '}
                    · ID: <span className="font-mono">{currentUser.platformId}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onBackToDiscover}
                    className="h-10 px-4 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-sky-500 hover:from-violet-500 hover:via-indigo-500 hover:to-sky-400 text-xs font-semibold text-white"
                  >
                    Enter Live Feed
                  </button>
                  {(currentUser.accountType === 'SP' ||
                    isAdminBootstrapEmail(userEmail)) && (
                    <button
                      type="button"
                      onClick={onOpenAdminPanel}
                      className="h-10 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white inline-flex items-center gap-1.5"
                    >
                      <ShieldCheck className="w-4 h-4 text-violet-400" />
                      <span>Open Admin & Roles</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      void onSignOut();
                    }}
                    className="h-10 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-medium text-rose-200 inline-flex items-center gap-1.5"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            ) : needsEmailVerification ? (
              <div className="space-y-4">
                <div className="rounded-xl bg-amber-500/12 border border-amber-500/30 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-amber-300 font-semibold text-sm">
                    <Mail className="w-4 h-4" />
                    <span>Verify your email address to continue</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Signed in as <strong className="text-white">{userEmail}</strong>.
                    A verified email is required before creating your{' '}
                    <span className="font-mono text-sky-300">
                      {isAdminBootstrapEmail(userEmail)
                        ? 'Admin'
                        : isSuperAgentBootstrapEmail(userEmail)
                        ? 'BD Agent'
                        : 'USER'}
                    </span>{' '}
                    profile.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setError(null);
                      setInfoMsg(null);
                      setBusy(true);
                      try {
                        await onRefreshVerification();
                      } catch (err) {
                        setError(formatAuthError(err));
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="h-10 px-4 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-sky-500 hover:from-violet-500 hover:via-indigo-500 hover:to-sky-400 disabled:opacity-50 text-xs font-semibold text-white inline-flex items-center gap-2"
                  >
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4" />
                    )}
                    <span>I Verified — Refresh Status</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setError(null);
                      setInfoMsg(null);
                      setBusy(true);
                      try {
                        await onResendVerification();
                        setInfoMsg(`Verification email re-sent to ${userEmail}.`);
                      } catch (err) {
                        setError(formatAuthError(err));
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="h-10 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white"
                  >
                    Resend Email
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void onSignOut();
                    }}
                    className="h-10 px-3.5 rounded-xl text-xs font-medium text-slate-400 hover:text-white"
                  >
                    Sign Out
                  </button>
                </div>
              </div>
            ) : needsOnboarding ? (
              <form onSubmit={handleOnboardingSubmit} className="space-y-4">
                <div>
                  <h1 className="font-display text-lg font-bold text-gradient">
                    Complete your AddaBuzz profile
                  </h1>
                  <p className="text-xs text-slate-400 mt-1">
                    Verified as <span className="text-slate-200">{userEmail}</span>.
                    {isAdminBootstrapEmail(userEmail) && (
                      <span className="text-violet-300 font-medium">
                        {' '}
                        This account will be provisioned as App Admin.
                      </span>
                    )}
                    {isSuperAgentBootstrapEmail(userEmail) && (
                      <span className="text-violet-300 font-medium">
                        {' '}
                        This account will be provisioned as BD Agent.
                      </span>
                    )}
                  </p>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-300">
                    Unique Username (lowercase, numbers, _)
                  </span>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g., faysel_admin"
                    className={authInput}
                  />
                  {usernameStatus === 'checking' && (
                    <span className="text-[11px] text-slate-400">
                      Checking availability...
                    </span>
                  )}
                  {usernameStatus === 'available' && (
                    <span className="text-[11px] text-emerald-400">
                      Username is available
                    </span>
                  )}
                  {usernameStatus === 'taken' && (
                    <span className="text-[11px] text-rose-400">
                      Username is already taken
                    </span>
                  )}
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-300">
                    Display Name
                  </span>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your display name"
                    className={authInput}
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-300">
                      Country
                    </span>
                    <select
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className={authSelect}
                    >
                      {(COUNTRIES.includes(country) ? COUNTRIES : [country, ...COUNTRIES]).map(
                        (c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        )
                      )}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-300">
                      Gender
                    </span>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value as GenderOption)}
                      className={authSelect}
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </select>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-11 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-sky-500 hover:from-violet-500 hover:via-indigo-500 hover:to-sky-400 disabled:opacity-50 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition-all"
                >
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>Create Account & Enter</span>
                </button>
              </form>
            ) : (
              <>
                <div className="space-y-1.5">
                  <h1 className="font-display text-2xl font-bold leading-tight text-gradient">
                    {authTab === 'signin'
                      ? 'Welcome back to AddaBuzz'
                      : 'Create your AddaBuzz account'}
                  </h1>
                  <p className="text-xs text-slate-400">
                    {authTab === 'signin'
                      ? 'Sign in to keep streaming, chatting and earning.'
                      : 'Join the community and start earning today.'}
                  </p>
                </div>

                {/* Mode Tabs */}
                <div className={isLight
                  ? "grid grid-cols-2 gap-1.5 rounded-2xl border border-white/80 bg-slate-100/80 p-1"
                  : "grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#090B12] border border-white/[0.07]"}>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('signin');
                      setError(null);
                      setInfoMsg(null);
                    }}
                    className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
                      authTab === 'signin'
                        ? isLight
                          ? 'rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 font-semibold text-[#FFFFFF] shadow-md shadow-emerald-500/25'
                          : 'bg-gradient-to-r from-violet-600 to-sky-500 text-white shadow-[0_8px_20px_-12px_rgba(99,102,241,0.9)]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('register');
                      setError(null);
                      setInfoMsg(null);
                    }}
                    className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
                      authTab === 'register'
                        ? isLight
                          ? 'rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 font-semibold text-[#FFFFFF] shadow-md shadow-emerald-500/25'
                          : 'bg-gradient-to-r from-violet-600 to-sky-500 text-white shadow-[0_8px_20px_-12px_rgba(99,102,241,0.9)]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                  {authTab === 'register' && (
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-300">
                        Display Name
                      </span>
                      <input
                        type="text"
                        value={registerName}
                        onChange={(e) => setRegisterName(e.target.value)}
                        placeholder="e.g., Faysel SK"
                        className={authInput}
                      />
                    </label>
                  )}
                  {authTab === 'register' && (
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-300">Username</span>
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="e.g., faysel_sk"
                        className={authInput}
                      />
                      {usernameStatus === 'checking' && (
                        <span className="text-[11px] text-slate-400">Checking availability...</span>
                      )}
                      {usernameStatus === 'available' && (
                        <span className="text-[11px] text-emerald-400">Username is available</span>
                      )}
                      {usernameStatus === 'taken' && (
                        <span className="text-[11px] text-rose-400">Username is already taken</span>
                      )}
                    </label>
                  )}

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-300">
                      Email Address
                    </span>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className={authInput}
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-300">
                        Password
                      </span>
                      {authTab === 'signin' && (
                        <button
                          type="button"
                          onClick={handleResetPassword}
                          className="text-[11px] text-sky-400 hover:text-sky-300"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete={
                          authTab === 'signin'
                            ? 'current-password'
                            : 'new-password'
                        }
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter password (min 6 characters)"
                        className={authPasswordInput}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={
                          showPassword ? 'Hide password' : 'Show password'
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </label>

                  {authTab === 'register' && (
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-xs font-medium text-slate-300">Country</span>
                        <select
                          value={country}
                          onChange={(e) => setCountry(e.target.value)}
                          className={authSelect}
                        >
                          {(COUNTRIES.includes(country) ? COUNTRIES : [country, ...COUNTRIES]).map(
                            (c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            )
                          )}
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-medium text-slate-300">Gender</span>
                        <select
                          value={gender}
                          onChange={(e) => setGender(e.target.value as GenderOption)}
                          className={authSelect}
                        >
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Prefer not to say">Prefer not to say</option>
                        </select>
                      </label>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className={
                      isLight
                        ? 'w-full h-11 rounded-2xl bg-gradient-to-b from-emerald-400 to-emerald-600 text-sm font-semibold text-[#FFFFFF] shadow-lg shadow-emerald-500/25 transition inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.99] disabled:opacity-50'
                        : 'w-full h-11 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-sky-500 hover:from-violet-500 hover:via-indigo-500 hover:to-sky-400 disabled:opacity-50 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition-all'
                    }
                  >
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : authTab === 'signin' ? (
                      <KeyRound className="w-4 h-4" />
                    ) : (
                      <UserPlus className="w-4 h-4" />
                    )}
                    <span>
                      {authTab === 'signin'
                        ? 'Sign In with Email'
                        : 'Create Email Account'}
                    </span>
                  </button>
                </form>

                <div className="relative py-1">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-white/[0.08]" />
                  </div>
                  <div className="relative flex justify-center text-[11px] uppercase">
                    <span className={`px-2.5 ${isLight ? 'bg-[rgba(255,255,255,0.9)] text-slate-400' : 'bg-[#0B0E16] text-slate-500'}`}>
                      or continue with
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setError(null);
                    setBusy(true);
                    try {
                      await onGoogleSignIn();
                    } catch (err) {
                      setError(formatAuthError(err));
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className={
                    isLight
                      ? 'w-full h-11 rounded-2xl border border-slate-200/80 bg-[rgba(255,255,255,0.95)] text-sm font-semibold text-[#0F172A] shadow-sm transition hover:bg-white inline-flex items-center justify-center gap-2.5 disabled:opacity-50'
                      : 'w-full h-11 rounded-xl bg-white text-[#08090E] hover:bg-slate-100 disabled:opacity-50 text-sm font-semibold inline-flex items-center justify-center gap-2.5 transition-colors'
                  }
                >
                  <LogIn className="w-4 h-4" />
                  <span>Continue with Google</span>
                </button>

                <p className="flex items-center justify-center gap-1.5 pt-0.5 text-[11px] text-slate-500">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400/80" />
                  <span>Secure sign-in · Your data stays private</span>
                </p>
              </>
            )}
          </div>
          </div>
        </section>
      </div>
    </div>
  );
};
