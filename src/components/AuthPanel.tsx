import React, { useState } from 'react';
import { LogIn, UserPlus, X } from 'lucide-react';
import { LanguageToggle, useLanguage } from '../i18n/translations';
import type { PlayerPublicProfile } from '../shared/gameCatalog';

interface AuthPanelProps {
  onSuccess: (user: PlayerPublicProfile, token: string) => void;
  onClose?: () => void;
  isModal?: boolean;
}

export function AuthPanel({ onSuccess, onClose, isModal = false }: AuthPanelProps) {
  const { t } = useLanguage();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login'
          ? { phoneNumber, password }
          : { phoneNumber, displayName, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: PlayerPublicProfile;
        token?: string;
        error?: string;
      };
      if (!res.ok || !data.user || !data.token) {
        setError(data.error ?? t.authFailed);
        return;
      }
      onSuccess(data.user, data.token);
    } catch {
      setError(t.serverUnreachable);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={
        isModal
          ? 'fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 p-3 sm:p-4 overflow-y-auto'
          : 'w-full max-w-4xl mx-auto'
      }
    >
      <div className="relative w-full max-w-4xl my-auto overflow-hidden rounded-xl border border-amber-500/25 bg-[#091426] shadow-2xl grid grid-cols-1 md:grid-cols-2 items-stretch">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeAuthAria}
            className="absolute right-2.5 top-2.5 sm:right-3 sm:top-3 z-10 rounded-lg min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        {/* Left Artwork Showcase (Desktop) */}
        <div className="relative hidden md:flex flex-col justify-end overflow-hidden bg-slate-900">
          <img
            src="/src/assets/images/boss_golden_dragon_1797359663701.jpg"
            alt={t.brandName}
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="relative z-10 bg-gradient-to-t from-[#050c18] via-[#050c18]/80 to-transparent p-6 pt-16">
            <img
              src="/assets/aistudio/Alpah_fish_game_logo_283e47b3.png"
              alt={t.brandName}
              className="w-16 h-16 rounded-full object-cover border-2 border-amber-400/80 shadow-xl mb-3"
            />
            <h2 className="font-display text-2xl font-bold text-amber-300 text-balance">
              {t.authShowcaseTitle}
            </h2>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              {t.authShowcaseDesc}
            </p>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="p-5 sm:p-8 flex flex-col justify-center">
          {/* Compact Mobile Brand Banner */}
          <div className="md:hidden flex items-center justify-between gap-2 mb-4 pr-10">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/assets/aistudio/Alpah_fish_game_logo_283e47b3.png"
                alt={t.brandName}
                className="w-12 h-12 rounded-full object-cover border border-amber-400/70 shadow-md shrink-0"
              />
              <div className="min-w-0">
                <div className="font-display text-sm font-bold text-amber-300 truncate">
                  {t.brandName}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {t.multiplayerOceanArcade}
                </div>
              </div>
            </div>
            <LanguageToggle compact />
          </div>

          <div className="mb-5 sm:mb-6">
            <h3 className="font-display text-xl sm:text-2xl font-bold text-white">
              {mode === 'login' ? t.playerSignInTitle : t.registerAccountTitle}
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-slate-400">
              {mode === 'login' ? t.signInSubtitle : t.registerSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-900/90 p-1 mb-5 sm:mb-6 border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`min-h-[42px] sm:min-h-0 py-2 px-3 text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t.signInTab}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`min-h-[42px] sm:min-h-0 py-2 px-3 text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t.registerTab}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="auth-phone" className="block text-xs font-medium text-slate-300 mb-1.5">
                {t.phoneLabel}
              </label>
              <input
                id="auth-phone"
                type="tel"
                required
                autoComplete="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder={t.phonePlaceholder}
                className="w-full rounded-lg border border-slate-700 bg-slate-900/80 px-3.5 py-2.5 font-mono-tabular text-base sm:text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>

            {mode === 'register' && (
              <div>
                <label htmlFor="auth-displayname" className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.seatNameLabel}
                </label>
                <input
                  id="auth-displayname"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={t.seatNamePlaceholder}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900/80 px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                {t.passwordLabel}
              </label>
              <input
                id="auth-password"
                type="password"
                required
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.passwordPlaceholder}
                className="w-full rounded-lg border border-slate-700 bg-slate-900/80 px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3.5 py-2.5 text-sm text-rose-200"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition-colors"
            >
              {mode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              <span>
                {submitting
                  ? t.connecting
                  : mode === 'login'
                    ? t.enterTableBtn
                    : t.createAccountBtn}
              </span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
