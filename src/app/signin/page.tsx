'use client';

import React, { useState, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  signInWithCustomToken,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
} from 'firebase/auth';
import { auth } from '@/lib/flights/firebase';
import { useAuth } from '@/hooks/UseAuth';
import { signInWithGoogle } from '@/lib/auth/googleSignIn';
import {
  Mail,
  Lock,
  LogIn,
  ArrowRight,
  Shield,
  Eye,
  EyeOff,
  Send,
} from 'lucide-react';

type TelegramAccount = {
  userId: string;
  email?: string;
  displayName?: string;
};

/**
 * 6-box one-time-code input. Each box holds a single digit. Typing advances to
 * the next box, backspace walks back, and pasting "123456" splits the digits
 * across all six boxes automatically.
 */
function OtpInput({
  value,
  onChange,
  disabled = false,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
}) {
  const size = 6;
  const refs = Array.from({ length: size }, () =>
    useRef<HTMLInputElement>(null),
  );

  const setDigit = (index: number, digit: string) => {
    const chars = value.slice(0, size).padEnd(size, '\0').split('');
    chars[index] = digit;
    onChange(chars.join('').replace(/\0/g, ''));
  };

  const focusBox = (index: number) => {
    if (index >= 0 && index < size) {
      refs[index].current?.focus();
    }
  };

  const handleChange = (index: number, raw: string) => {
    if (raw && !/^\d+$/.test(raw)) return; // ignore any non-digit keystroke
    const digit = raw.slice(-1);
    setDigit(index, digit);
    if (digit && index < size - 1) focusBox(index + 1);
  };

  const handleKeyDown = (index: number, event: React.KeyboardEvent) => {
    if (event.key === 'Backspace') {
      event.preventDefault();
      if (value[index]) {
        setDigit(index, '');
      } else if (index > 0) {
        setDigit(index - 1, '');
        focusBox(index - 1);
      }
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      focusBox(index - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      focusBox(index + 1);
    }
  };

  const handlePaste = (event: React.ClipboardEvent) => {
    let pasted = '';
    try {
      pasted =
        event.clipboardData?.getData('text/plain') ||
        event.clipboardData?.getData('text') ||
        '';
    } catch {
      pasted = '';
    }
    const digits = pasted.replace(/[^0-9]/g, '');
    if (digits) {
      event.preventDefault();
      onChange(digits.slice(0, size));
      focusBox(Math.min(digits.length, size) - 1);
    }
  };

  return (
    <div className="flex items-center justify-center gap-2">
      {Array.from({ length: size }, (_, index) => (
        <input
          key={index}
          ref={refs[index]}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          autoCapitalize="none"
          spellCheck={false}
          maxLength={1}
          value={value[index] ?? ''}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={handlePaste}
          disabled={disabled}
          aria-label={`Code digit ${index + 1} of ${size}`}
          className="w-12 h-14 rounded-lg bg-slate-700/50 border border-slate-600 text-center text-2xl text-white focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent transition-all duration-300 disabled:opacity-60"
        />
      ))}
    </div>
  );
}

export default function SignInPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const router = useRouter();
  const { user } = useAuth();

  // ---- Telegram login state ----
  const telegramSigningRef = useRef(false);
  const [telegramUsername, setTelegramUsername] = useState('');
  const [telegramOtpToken, setTelegramOtpToken] = useState('');
  const [telegramOtp, setTelegramOtp] = useState('');
  const [telegramAccounts, setTelegramAccounts] = useState<TelegramAccount[]>([]);
  const [telegramError, setTelegramError] = useState('');
  const [telegramLoading, setTelegramLoading] = useState(false);
  const [telegramStep, setTelegramStep] = useState<
    'idle' | 'otp' | 'choose' | 'signing'
  >('idle');

  // Redirect if already authenticated
  React.useEffect(() => {
    if (user && !telegramSigningRef.current) {
      router.push('/');
    }
  }, [user, router]);

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');

    try {
      await signInWithEmailAndPassword(auth, email, password);
      router.push('/');
    } catch (error: any) {
      setError(error.message || 'Failed to sign in');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError('');
    setMessage('');

    try {
      await signInWithGoogle();
      router.push('/');
    } catch (error: any) {
      setError(error.message || 'Failed to sign in with Google');
    } finally {
      setLoading(false);
    }
  };

  const sendTelegramOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!telegramUsername.trim() || telegramLoading) return;

    setTelegramLoading(true);
    setTelegramError('');

    try {
      const response = await fetch('/api/auth/telegram/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: telegramUsername.trim() }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to send the login code');
      }

      setTelegramOtpToken(data.token);
      setTelegramOtp('');
      setTelegramAccounts([]);
      setTelegramStep('otp');
    } catch (error: any) {
      setTelegramError(error.message || 'Failed to send the login code');
    } finally {
      setTelegramLoading(false);
    }
  };

  const verifyTelegramOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!telegramOtp.trim() || telegramLoading) return;

    setTelegramLoading(true);
    setTelegramError('');

    try {
      const response = await fetch('/api/auth/telegram/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: telegramOtpToken,
          otp: telegramOtp.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Incorrect code');
      }

      const accounts = (data.accounts || []) as TelegramAccount[];
      if (accounts.length === 0) {
        throw new Error('No linked accounts found for this code.');
      }

      if (accounts.length === 1) {
        // Single matching account - continue straight to sign-in.
        await finishTelegramLogin(accounts[0].userId);
      } else {
        // Multiple SkyWatch accounts share this Telegram link - let the user choose.
        setTelegramAccounts(accounts);
        setTelegramStep('choose');
      }
    } catch (error: any) {
      setTelegramError(error.message || 'Verification failed');
      setTelegramStep('otp');
    } finally {
      setTelegramLoading(false);
    }
  };

  const finishTelegramLogin = async (userId: string) => {
    telegramSigningRef.current = true;
    setTelegramLoading(true);
    setTelegramError('');
    setTelegramStep('signing');

    try {
      const response = await fetch('/api/auth/telegram/finalize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: telegramOtpToken, userId }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to sign in');
      }

      // Exchange the custom token on the Firebase client - this restores the
      // normal Firebase session, and UseAuth syncs the skywatch_session cookie.
      await signInWithCustomToken(auth, data.customToken);

      const nextPath =
        new URLSearchParams(window.location.search).get('next') || '/';
      await router.replace(nextPath);
    } catch (error: any) {
      setTelegramError(error.message || 'Sign-in failed');
      setTelegramStep('otp');
    } finally {
      telegramSigningRef.current = false;
      setTelegramLoading(false);
    }
  };

  const togglePasswordVisibility = () => {
    setShowPassword(!showPassword);
  };

  const handleForgotPassword = async () => {
    setError('');
    setMessage('');

    if (!email.trim()) {
      setError('Enter your email address first, then click Forgot password.');
      return;
    }

    setResetLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setMessage('Password reset email sent. Check your inbox.');
    } catch (error: any) {
      setError(error.message || 'Failed to send password reset email');
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8">
      <div className="max-w-md w-full space-y-8 bg-slate-800/50 backdrop-blur-lg rounded-2xl p-8 border border-slate-700/50 shadow-2xl">
        {/* Header */}
        <div className="text-center">
          <div className="flex justify-center mb-4">
            <div className="p-3 bg-cyan-500/10 rounded-full">
              <Shield className="h-8 w-8 text-cyan-400" />
            </div>
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">Welcome Back</h1>
          <p className="text-slate-400">Sign in to your SkyWatch account</p>
        </div>

        {/* Error Message */}
        {error && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4">
            <p className="text-red-400 text-sm">{error}</p>
          </div>
        )}

        {message && (
          <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-4">
            <p className="text-green-400 text-sm">{message}</p>
          </div>
        )}

        {/* Google Sign In */}
        <button
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="w-full flex items-center justify-center space-x-3 px-4 py-3 border border-slate-600 rounded-lg text-slate-300 hover:bg-slate-700/50 hover:border-slate-500 transition-all duration-300 disabled:opacity-50"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24">
            <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
            <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
          </svg>
          <span>Continue with Google</span>
        </button>

        {/* Telegram Sign In */}
        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-600"></div>
          </div>
          <div className="relative flex justify-center text-sm">
            <span className="px-2 bg-slate-800 text-slate-400">Or sign in with Telegram</span>
          </div>
        </div>

        {telegramError && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4">
            <p className="text-red-400 text-sm">{telegramError}</p>
          </div>
        )}

        {telegramStep === 'signing' ? (
          <div className="flex items-center justify-center space-x-3 py-4">
            <div className="animate-spin rounded-full h-5 w-5 border-t-2 border-cyan-500"></div>
            <span className="text-slate-300">Signing you in...</span>
          </div>
        ) : telegramStep === 'choose' ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-400">
              Multiple SkyWatch accounts are linked to{' '}
              <span className="font-semibold text-cyan-400">
                @{telegramUsername.trim().replace(/^@/, '')}
              </span>
              . Choose which account to continue with.
            </p>
            {telegramAccounts.map((account) => (
              <button
                key={account.userId}
                type="button"
                disabled={telegramLoading}
                onClick={() => finishTelegramLogin(account.userId)}
                className="w-full p-4 rounded-lg border border-slate-600 bg-slate-700/40 hover:bg-slate-700/70 text-left transition-all duration-300 disabled:opacity-60"
              >
                <p className="font-medium text-white">
                  {account.displayName || account.email || 'SkyWatch account'}
                </p>
                {account.email && (
                  <p className="text-sm text-slate-400 mt-1">{account.email}</p>
                )}
                <p className="text-xs text-slate-500 mt-1 font-mono">
                  UID: {account.userId.slice(0, 8)}…
                </p>
              </button>
            ))}
            <button
              type="button"
              disabled={telegramLoading}
              onClick={() => {
                setTelegramStep('otp');
                setTelegramAccounts([]);
              }}
              className="text-sm font-medium text-slate-400 hover:text-slate-300 transition-colors duration-200"
            >
              ← Back to code entry
            </button>
          </div>
        ) : (
          <form
            onSubmit={telegramStep === 'otp' ? verifyTelegramOtp : sendTelegramOtp}
            className="space-y-4"
          >
            {telegramStep === 'otp' ? (
              <>
                <p className="text-sm text-slate-400">
                  We sent a login code to{' '}
                  <span className="font-semibold text-cyan-400">
                    @{telegramUsername.trim().replace(/^@/, '')}
                  </span>{' '}
                  on Telegram.
                </p>
                <div className="flex flex-col items-center gap-3">
                  <OtpInput
                    value={telegramOtp}
                    onChange={setTelegramOtp}
                    disabled={telegramLoading}
                  />
                  <p className="text-xs text-slate-500">
                    Paste the code or type each digit - automatically split across the boxes.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={telegramLoading}
                  className="w-full flex items-center justify-center space-x-2 px-4 py-3 bg-cyan-500 hover:bg-cyan-600 text-white rounded-lg font-medium transition-all duration-300 disabled:opacity-50"
                >
                  <Shield className="h-4 w-4" />
                  <span>{telegramLoading ? 'Signing in...' : 'Verify & Sign In'}</span>
                </button>
                <div className="flex justify-between text-sm">
                  <button
                    type="button"
                    disabled={telegramLoading}
                    onClick={sendTelegramOtp}
                    className="text-cyan-400 hover:text-cyan-300 transition-colors duration-200"
                  >
                    Resend code
                  </button>
                  <button
                    type="button"
                    disabled={telegramLoading}
                    onClick={() => {
                      setTelegramStep('idle');
                      setTelegramOtpToken('');
                      setTelegramOtp('');
                    }}
                    className="text-slate-400 hover:text-slate-300 transition-colors duration-200"
                  >
                    Change username
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="relative">
                  <Send className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 h-4 w-4" />
                  <input
                    type="text"
                    value={telegramUsername}
                    onChange={(e) => setTelegramUsername(e.target.value)}
                    required
                    className="w-full pl-10 pr-4 py-3 bg-slate-700/50 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent transition-all duration-300"
                    placeholder="@yourtelegramusername"
                  />
                </div>
                <button
                  type="submit"
                  disabled={telegramLoading}
                  className="w-full flex items-center justify-center space-x-2 px-4 py-3 bg-cyan-500 hover:bg-cyan-600 text-white rounded-lg font-medium transition-all duration-300 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span>{telegramLoading ? 'Sending code...' : 'Send Login Code'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <p className="text-xs text-slate-500">
                  Requires your Telegram to be linked to a SkyWatch account from the Flight
                  Alerts page first.
                </p>
              </>
            )}
          </form>
        )}

        {/* Divider */}
        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-600"></div>
          </div>
          <div className="relative flex justify-center text-sm">
            <span className="px-2 bg-slate-800 text-slate-400">Or continue with email</span>
          </div>
        </div>

        {/* Email Sign In Form */}
        <form onSubmit={handleEmailSignIn} className="space-y-6">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-300 mb-2">
              Email Address
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 h-4 w-4" />
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full pl-10 pr-4 py-3 bg-slate-700/50 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent transition-all duration-300"
                placeholder="Enter your email"
              />
            </div>
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-300 mb-2">
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 h-4 w-4" />
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full pl-10 pr-12 py-3 bg-slate-700/50 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent transition-all duration-300"
                placeholder="Enter your password"
              />
              <button
                type="button"
                onClick={togglePasswordVisibility}
                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-slate-400 hover:text-slate-300 transition-colors duration-200"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <div className="mt-2 text-right">
              <button
                type="button"
                onClick={handleForgotPassword}
                disabled={resetLoading || loading}
                className="text-sm font-medium text-cyan-400 hover:text-cyan-300 disabled:opacity-60"
              >
                {resetLoading ? 'Sending reset email...' : 'Forgot password?'}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center space-x-2 px-4 py-3 bg-cyan-500 hover:bg-cyan-600 text-white rounded-lg font-medium transition-all duration-300 disabled:opacity-50"
          >
            <LogIn className="h-4 w-4" />
            <span>{loading ? 'Signing In...' : 'Sign In'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        {/* Sign Up Link */}
        <div className="text-center">
          <p className="text-slate-400">
            Don't have an account?{' '}
            <Link href="/signup" className="text-cyan-400 hover:text-cyan-300 transition-colors duration-300 font-medium">
              Sign up here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
