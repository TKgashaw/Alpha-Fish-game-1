import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Award,
  CheckCircle2,
  Crown,
  Loader2,
  LogIn,
  LogOut,
  Trophy,
  X,
} from 'lucide-react';
import {
  fetchCloudLeaderboard,
  fetchPersonalCatches,
  signInWithGoogle,
  signOutFirebase,
  type CloudCatchRecord,
  type CloudLeaderboardEntry,
  type CloudUserProfile,
} from '../firebase';
import { LanguageToggle, useLanguage } from '../i18n/translations';
import type { FishSpeciesId } from '../shared/gameCatalog';

interface CloudTrophiesModalProps {
  firebaseUser: User | null;
  cloudProfile: CloudUserProfile | null;
  onClose: () => void;
}

export function CloudTrophiesModal({
  firebaseUser,
  cloudProfile,
  onClose,
}: CloudTrophiesModalProps) {
  const { t, lang } = useLanguage();
  const [activeTab, setActiveTab] = useState<'catches' | 'leaderboard'>('catches');
  const [signingIn, setSigningIn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [catches, setCatches] = useState<CloudCatchRecord[]>([]);
  const [leaderboard, setLeaderboard] = useState<CloudLeaderboardEntry[]>([]);

  const isVerified = Boolean(firebaseUser && firebaseUser.emailVerified);

  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      setCatches([]);
      setLeaderboard([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);

    Promise.all([
      fetchPersonalCatches(firebaseUser),
      fetchCloudLeaderboard(firebaseUser),
    ])
      .then(([personal, board]) => {
        if (cancelled) return;
        setCatches(personal);
        setLeaderboard(board);
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMsg(t.errCloudLoad);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [firebaseUser, t.errCloudLoad]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
    } catch {
      setErrorMsg(t.errGoogleSignIn);
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    setErrorMsg(null);
    try {
      await signOutFirebase();
    } catch {
      // ignore signout error
    }
  };

  const formatDateTime = (ms: number) => {
    try {
      return new Intl.DateTimeFormat(lang === 'am' ? 'am-ET' : 'en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(ms));
    } catch {
      return '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 p-3">
      <div className="w-full max-w-md max-h-[92dvh] overflow-hidden rounded-2xl border border-amber-500/35 bg-[#091426] shadow-2xl flex flex-col">
        {/* Header */}
        <div className="border-b border-slate-800 px-4 py-3.5 flex items-start justify-between gap-2 shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl border border-amber-400/50 bg-amber-500/15 flex items-center justify-center text-amber-300 shrink-0">
              <Trophy className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-white leading-tight">
                {t.cloudTrophiesTitle}
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                {t.cloudTrophiesSubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <LanguageToggle compact />
            <button
              type="button"
              onClick={onClose}
              aria-label={t.closeCloudTrophiesAria}
              className="rounded-lg min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 flex-1 overflow-y-auto">
          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {!firebaseUser ? (
            <div className="rounded-xl border border-amber-500/30 bg-[#050c18] p-4 space-y-3.5 text-center">
              <div className="mx-auto w-12 h-12 rounded-2xl border border-amber-400/40 bg-amber-500/10 flex items-center justify-center text-amber-300">
                <Award className="w-6 h-6" />
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {t.googleSyncDesc}
              </p>
              <button
                type="button"
                disabled={signingIn}
                onClick={handleGoogleSignIn}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
              >
                {signingIn ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                <span>{signingIn ? t.signingInGoogle : t.signInWithGoogle}</span>
              </button>
            </div>
          ) : !isVerified ? (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3 text-center">
              <p className="text-xs text-amber-200">{t.googleVerifiedRequired}</p>
              <button
                type="button"
                onClick={handleGoogleSignOut}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-4 min-h-[44px] text-xs font-semibold text-slate-200"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t.signOut}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Account Summary Card */}
              <div className="rounded-xl border border-emerald-500/30 bg-[#050c18] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.signedInGoogleLabel}</span>
                    </div>
                    <div className="text-sm font-bold text-white truncate mt-0.5">
                      {cloudProfile?.displayName || firebaseUser.displayName || firebaseUser.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleGoogleSignOut}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 min-h-[38px] text-xs font-semibold text-slate-300 hover:text-white shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{t.signOut}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2">
                    <div className="text-[11px] text-slate-400">{t.personalStatsHighest}</div>
                    <div className="font-mono-tabular text-sm font-bold text-amber-300 mt-0.5">
                      {(cloudProfile?.highestWin ?? 0).toLocaleString()} {t.birrUnit}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2">
                    <div className="text-[11px] text-slate-400">{t.personalStatsTotal}</div>
                    <div className="font-mono-tabular text-sm font-bold text-emerald-300 mt-0.5">
                      {(cloudProfile?.totalBigCatches ?? 0).toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>

              {/* Tabs */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('catches')}
                  className={`min-h-[44px] rounded-xl border text-xs font-bold transition-colors ${
                    activeTab === 'catches'
                      ? 'border-amber-400 bg-amber-500 text-slate-950'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {t.tabPersonalCatches}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('leaderboard')}
                  className={`min-h-[44px] rounded-xl border text-xs font-bold transition-colors ${
                    activeTab === 'leaderboard'
                      ? 'border-amber-400 bg-amber-500 text-slate-950'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {t.tabGlobalLeaderboard}
                </button>
              </div>

              {/* List */}
              {loading ? (
                <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin text-amber-300" />
                  <span>{t.loadingCloudData}</span>
                </div>
              ) : activeTab === 'catches' ? (
                catches.length === 0 ? (
                  <div className="rounded-xl border border-slate-800 bg-[#050c18] p-4 text-center text-xs text-slate-400 leading-relaxed">
                    {t.noCloudCatchesYet}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {catches.map((item) => {
                      const speciesName =
                        t.speciesNames[item.speciesId as FishSpeciesId] ?? item.speciesId;
                      return (
                        <div
                          key={item.id}
                          className="rounded-xl border border-slate-800 bg-[#050c18] px-3.5 py-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {speciesName}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              {formatDateTime(item.createdAtMs)}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono-tabular text-xs font-bold text-emerald-300">
                              +{item.payout.toLocaleString()} {t.birrUnit}
                            </div>
                            <div className="font-mono-tabular text-[11px] font-semibold text-amber-300">
                              {item.multiplier}x
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : leaderboard.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-[#050c18] p-4 text-center text-xs text-slate-400 leading-relaxed">
                  {t.noLeaderboardYet}
                </div>
              ) : (
                <div className="space-y-2">
                  {leaderboard.map((entry, idx) => {
                    const isMe = entry.uid === firebaseUser.uid;
                    return (
                      <div
                        key={entry.uid}
                        className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                          isMe
                            ? 'border-amber-400 bg-amber-500/12'
                            : 'border-slate-800 bg-[#050c18]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-7 h-7 rounded-lg flex items-center justify-center font-mono-tabular text-xs font-bold shrink-0 ${
                              idx === 0
                                ? 'bg-amber-400 text-slate-950'
                                : idx === 1
                                  ? 'bg-slate-300 text-slate-950'
                                  : idx === 2
                                    ? 'bg-amber-700 text-white'
                                    : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {idx === 0 ? <Crown className="w-3.5 h-3.5" /> : idx + 1}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {entry.displayName} {isMe ? t.youTag : ''}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono-tabular">
                              {entry.bestMultiplier}x · {t.catchesCountLabel(entry.totalBigCatches)}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0 font-mono-tabular text-xs font-bold text-emerald-300">
                          {entry.bestPayout.toLocaleString()} {t.birrUnit}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
