import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpFromLine,
  Check,
  CheckCircle,
  Copy,
  Gamepad2,
  Lock,
  Phone,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Sliders,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../i18n/translations';
import type {
  OperatorMetrics,
  RoomTheme,
  SeatCapacity,
  TransactionRecord,
} from '../shared/gameCatalog';

interface OperatorPanelModalProps {
  operatorToken: string | null;
  onTokenAcquired: (token: string | null) => void;
  onClose: () => void;
  onOpenSuperAdmin: () => void;
}

export function OperatorPanelModal({
  operatorToken,
  onTokenAcquired,
  onClose,
  onOpenSuperAdmin,
}: OperatorPanelModalProps) {
  const { t } = useLanguage();
  const [needsClaim, setNeedsClaim] = useState(false);
  const [envConfigured, setEnvConfigured] = useState(false);
  const [username, setUsername] = useState('');
  const [passcode, setPasscode] = useState('');
  const [activeTab, setActiveTab] = useState<'controls' | 'deposits' | 'withdrawals'>('controls');

  const [metrics, setMetrics] = useState<OperatorMetrics | null>(null);
  const [deposits, setDeposits] = useState<TransactionRecord[]>([]);
  const [withdrawals, setWithdrawals] = useState<TransactionRecord[]>([]);
  const [copiedPhoneTxId, setCopiedPhoneTxId] = useState<string | null>(null);
  const [zoomScreenshot, setZoomScreenshot] = useState<string | null>(null);

  const [holdSlider, setHoldSlider] = useState<number>(35);
  const [seatCap, setSeatCap] = useState<SeatCapacity>(6);
  const [theme, setTheme] = useState<RoomTheme>('golden_treasure');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const controlsInitializedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const checkStatus = async () => {
      try {
        const res = await fetch('/api/operator/status');
        if (res.ok && !cancelled) {
          const data = (await res.json().catch(() => ({}))) as {
            envConfigured?: boolean;
            needsClaim?: boolean;
          };
          setEnvConfigured(Boolean(data.envConfigured));
          setNeedsClaim(Boolean(data.needsClaim));
        }
      } catch {
        // Ignore transient status fetch failure
      }
    };
    void checkStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadOperatorData = async (tok: string, syncControls = false) => {
    try {
      const [mRes, dRes, wRes] = await Promise.all([
        fetch('/api/operator/metrics', { headers: { Authorization: `Bearer ${tok}` } }),
        fetch('/api/operator/deposits', { headers: { Authorization: `Bearer ${tok}` } }),
        fetch('/api/operator/withdrawals', { headers: { Authorization: `Bearer ${tok}` } }),
      ]);
      if (mRes.status === 401 || dRes.status === 401 || wRes.status === 401) {
        controlsInitializedRef.current = false;
        onTokenAcquired(null);
        setError(t.errOperatorExpired);
        return;
      }
      if (mRes.ok) {
        const mData = (await mRes.json().catch(() => ({}))) as { metrics?: OperatorMetrics };
        if (mData.metrics) {
          setMetrics(mData.metrics);
          if (syncControls || !controlsInitializedRef.current) {
            controlsInitializedRef.current = true;
            setHoldSlider(mData.metrics.holdPercentage);
            setSeatCap(mData.metrics.seatCapacity);
            setTheme(mData.metrics.theme);
          }
        }
      }
      if (dRes.ok) {
        const dData = (await dRes.json().catch(() => ({}))) as {
          deposits?: TransactionRecord[];
        };
        setDeposits(dData.deposits ?? []);
      }
      if (wRes.ok) {
        const wData = (await wRes.json().catch(() => ({}))) as {
          withdrawals?: TransactionRecord[];
        };
        setWithdrawals(wData.withdrawals ?? []);
      }
    } catch {
      setError(t.errOpService);
    }
  };

  useEffect(() => {
    if (!operatorToken) {
      controlsInitializedRef.current = false;
      return;
    }
    void loadOperatorData(operatorToken, !controlsInitializedRef.current);
    const timer = setInterval(() => {
      void loadOperatorData(operatorToken, false);
    }, 5000);
    return () => clearInterval(timer);
  }, [operatorToken]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const endpoint = needsClaim ? '/api/operator/claim' : '/api/operator/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim() || passcode, passcode }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        metrics?: OperatorMetrics;
        error?: string;
      };
      if (!res.ok || !data.token) {
        setError(data.error ?? t.errAuthFailed);
        return;
      }
      onTokenAcquired(data.token);
      if (data.metrics) {
        controlsInitializedRef.current = true;
        setMetrics(data.metrics);
        setHoldSlider(data.metrics.holdPercentage);
        setSeatCap(data.metrics.seatCapacity);
        setTheme(data.metrics.theme);
      }
      setPasscode('');
      setUsername('');
    } catch {
      setError(t.errOpService);
    } finally {
      setSaving(false);
    }
  };

  const applyConfig = async (
    nextHold = holdSlider,
    nextCap = seatCap,
    nextTheme = theme
  ) => {
    if (!operatorToken) return;
    setSaving(true);
    setError(null);
    setSavedToast(null);
    try {
      const res = await fetch('/api/operator/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${operatorToken}`,
        },
        body: JSON.stringify({
          holdPercentage: nextHold,
          seatCapacity: nextCap,
          theme: nextTheme,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        metrics?: OperatorMetrics;
        error?: string;
      };
      if (res.status === 401) {
        onTokenAcquired(null);
        setError(t.errOperatorExpired);
        return;
      }
      if (!res.ok || !data.metrics) {
        setError(data.error ?? t.errUpdateSettings);
        return;
      }
      setMetrics(data.metrics);
      setHoldSlider(data.metrics.holdPercentage);
      setSeatCap(data.metrics.seatCapacity);
      setTheme(data.metrics.theme);
      setSavedToast(t.toastConfigUpdated);
    } catch {
      setError(t.errNetworkSave);
    } finally {
      setSaving(false);
    }
  };

  const handleReviewDeposit = async (txId: string, approve: boolean) => {
    if (!operatorToken) return;
    setSaving(true);
    setError(null);
    setSavedToast(null);
    try {
      const res = await fetch(`/api/operator/deposits/${encodeURIComponent(txId)}/review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${operatorToken}`,
        },
        body: JSON.stringify({ approve }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        metrics?: OperatorMetrics;
        deposits?: TransactionRecord[];
        error?: string;
      };
      if (res.status === 401) {
        onTokenAcquired(null);
        setError(t.errOperatorExpired);
        return;
      }
      if (!res.ok) {
        setError(data.error ?? t.errReviewDeposit);
        return;
      }
      if (data.metrics) setMetrics(data.metrics);
      if (data.deposits) setDeposits(data.deposits);
      setSavedToast(approve ? t.toastApproved : t.toastRejected);
    } catch {
      setError(t.errNetworkReview);
    } finally {
      setSaving(false);
    }
  };

  const handleReviewWithdrawal = async (txId: string, approve: boolean) => {
    if (!operatorToken) return;
    setSaving(true);
    setError(null);
    setSavedToast(null);
    try {
      const res = await fetch(`/api/operator/withdrawals/${encodeURIComponent(txId)}/review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${operatorToken}`,
        },
        body: JSON.stringify({ approve }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        metrics?: OperatorMetrics;
        withdrawals?: TransactionRecord[];
        error?: string;
      };
      if (res.status === 401) {
        onTokenAcquired(null);
        setError(t.errOperatorExpired);
        return;
      }
      if (!res.ok) {
        setError(data.error ?? t.errReviewWithdraw);
        return;
      }
      if (data.metrics) setMetrics(data.metrics);
      if (data.withdrawals) setWithdrawals(data.withdrawals);
      setSavedToast(approve ? t.toastWithdrawPaid : t.toastWithdrawRejected);
    } catch {
      setError(t.errNetworkWithdrawReview);
    } finally {
      setSaving(false);
    }
  };

  const handleCopyPhone = async (txId: string, phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhoneTxId(txId);
      setTimeout(() => setCopiedPhoneTxId(null), 1800);
    } catch {
      // Clipboard may be blocked
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 p-2.5 sm:p-4">
      <div className="w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden rounded-xl border border-amber-500/30 bg-[#091426] shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-3 sm:px-6 sm:py-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sliders className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
                {t.operatorModalTitle}
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {t.operatorModalSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeOperatorAria}
            className="rounded-lg min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:bg-slate-800 hover:text-white transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {operatorToken && (
          <div className="grid grid-cols-3 gap-1 bg-slate-900/70 p-1.5 sm:p-2 border-b border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('controls')}
              className={`flex items-center justify-center gap-1 sm:gap-2 rounded-lg py-2 px-1.5 sm:px-3 min-h-[44px] text-[11px] sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'controls'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="sm:hidden">{t.tabHoldSeatsShort}</span>
              <span className="hidden sm:inline">{t.tabHoldSeatsLong}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('deposits');
                void loadOperatorData(operatorToken);
              }}
              className={`flex items-center justify-center gap-1 sm:gap-2 rounded-lg py-2 px-1.5 sm:px-3 min-h-[44px] text-[11px] sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'deposits'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Receipt className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="sm:hidden">
                {t.tabDepositsShort(metrics?.pendingDepositsCount ?? 0)}
              </span>
              <span className="hidden sm:inline">
                {t.tabDepositsLong(metrics?.pendingDepositsCount ?? 0)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('withdrawals');
                void loadOperatorData(operatorToken);
              }}
              className={`flex items-center justify-center gap-1 sm:gap-2 rounded-lg py-2 px-1.5 sm:px-3 min-h-[44px] text-[11px] sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'withdrawals'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <ArrowUpFromLine className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="sm:hidden">
                {t.tabWithdrawalsShort(metrics?.pendingWithdrawalsCount ?? 0)}
              </span>
              <span className="hidden sm:inline">
                {t.tabWithdrawalsLong(metrics?.pendingWithdrawalsCount ?? 0)}
              </span>
            </button>
          </div>
        )}

        <div className="p-4 sm:p-6 flex-1 overflow-y-auto">
          {!operatorToken ? (
            <form onSubmit={handleAuth} className="space-y-4 max-w-md mx-auto py-4">
              <div className="flex items-center gap-3 rounded-lg border border-amber-500/25 bg-amber-500/10 p-3.5 text-sm text-amber-100">
                <Lock className="w-5 h-5 text-amber-400 shrink-0" />
                <div>
                  {needsClaim
                    ? t.claimPasscodePrompt
                    : envConfigured
                      ? t.envPasscodePrompt
                      : t.enterPasscodePrompt}
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Operator Username (Optional)
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. cashier1"
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="operator-pass" className="block text-xs font-medium text-slate-300 mb-1.5">
                    {needsClaim ? t.claimNewPasscodeLabel : t.operatorPasscodeLabel}
                  </label>
                  <input
                    id="operator-pass"
                    type="password"
                    required
                    minLength={6}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder={t.passcodePlaceholder}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-base sm:text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3.5 py-2 text-sm text-rose-200">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {saving
                    ? t.verifying
                    : needsClaim
                      ? t.claimPasscodeBtn
                      : t.unlockOperatorBtn}
                </span>
              </button>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSuperAdmin();
                  }}
                  className="text-xs text-rose-400 hover:text-rose-300 font-semibold underline"
                >
                  Super Admin Master Control Portal &rarr;
                </button>
              </div>
            </form>
          ) : activeTab === 'controls' ? (
            <div className="space-y-5">
              {/* Live Player Activity & Financial Telemetry */}
              {metrics && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="grid grid-cols-2 gap-3 flex-1">
                      <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/20 p-3.5">
                        <div className="flex items-center justify-between gap-2 text-xs font-medium text-cyan-200">
                          <span>{t.playingNow}</span>
                          <Gamepad2 className="w-4 h-4 text-cyan-400 shrink-0" />
                        </div>
                        <div className="mt-1.5 font-mono-tabular text-2xl font-extrabold text-white">
                          {metrics.activePlayers.toLocaleString()}
                        </div>
                        <div className="mt-0.5 text-[11px] font-mono-tabular text-cyan-300/80">
                          {t.playingNowSub(
                            metrics.onlinePlayers ?? metrics.activePlayers,
                            metrics.seatCapacity
                          )}
                        </div>
                      </div>

                      <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-3.5">
                        <div className="flex items-center justify-between gap-2 text-xs font-medium text-amber-200">
                          <span>{t.registeredPlayers}</span>
                          <UserCheck className="w-4 h-4 text-amber-400 shrink-0" />
                        </div>
                        <div className="mt-1.5 font-mono-tabular text-2xl font-extrabold text-white">
                          {metrics.totalRegisteredPlayers.toLocaleString()}
                        </div>
                        <div className="mt-0.5 text-[11px] text-amber-300/80">
                          {t.registeredPlayersSub}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => operatorToken && void loadOperatorData(operatorToken, false)}
                      aria-label={t.refreshBtn}
                      title={t.refreshBtn}
                      className="self-start inline-flex items-center justify-center rounded-lg border border-slate-700 bg-slate-900 min-w-[40px] min-h-[40px] text-slate-300 hover:border-amber-400 hover:text-white shrink-0"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                      <div className="text-xs text-slate-400">{t.totalWagered}</div>
                      <div className="mt-1 font-mono-tabular text-lg font-bold text-white">
                        {metrics.totalWagered.toLocaleString()} {t.birrUnit}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                      <div className="text-xs text-slate-400">{t.totalPaidOut}</div>
                      <div className="mt-1 font-mono-tabular text-lg font-bold text-amber-300">
                        {metrics.totalPaidOut.toLocaleString()} {t.birrUnit}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                      <div className="text-xs text-slate-400">{t.netHouseProfit}</div>
                      <div
                        className={`mt-1 font-mono-tabular text-lg font-bold ${
                          metrics.netHouseProfit >= 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {metrics.netHouseProfit >= 0 ? '+' : ''}
                        {metrics.netHouseProfit.toLocaleString()} {t.birrUnit}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                      <div className="text-xs text-slate-400">{t.actualHold}</div>
                      <div className="mt-1 font-mono-tabular text-lg font-bold text-cyan-300">
                        {metrics.actualHoldPercentage}%
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Hold Percentage Control (20% - 100%) */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {t.holdControlTitle}
                    </div>
                    <div className="text-xs text-slate-400">
                      {t.holdControlDesc}
                    </div>
                  </div>
                  <div className="sm:text-right">
                    <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-amber-300">
                      {t.holdPctLabel(holdSlider)}
                    </div>
                    <div className="font-mono-tabular text-xs text-emerald-300">
                      {t.playerRtpLabel(100 - holdSlider)}
                    </div>
                  </div>
                </div>

                <input
                  type="range"
                  min={20}
                  max={100}
                  step={1}
                  value={holdSlider}
                  onChange={(e) => setHoldSlider(Number(e.target.value))}
                  className="w-full accent-amber-500 cursor-pointer"
                />

                <div className="flex flex-wrap gap-2">
                  {([20, 35, 50, 75, 100] as const).map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setHoldSlider(val)}
                      className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        holdSlider === val
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {t.holdPresets[val]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Multiplayer Seat Capacity (4, 6, 8, 10) */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span className="text-sm font-semibold text-white">
                      {t.seatCapacityTitle}
                    </span>
                  </div>
                  <span className="text-xs text-slate-400 font-mono-tabular shrink-0">
                    {t.seatedRatio(metrics?.activePlayers ?? 0, seatCap)}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {([4, 6, 8, 10] as const).map((cap) => (
                    <button
                      key={cap}
                      type="button"
                      onClick={() => setSeatCap(cap)}
                      className={`rounded-lg border min-h-[44px] py-2.5 px-3 text-sm font-bold font-mono-tabular transition-colors ${
                        seatCap === cap
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {t.playersCount(cap)}
                    </button>
                  ))}
                </div>
              </div>

              {/* ALPHA TREASURE Room Edition */}
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="font-display text-sm font-bold text-amber-300">
                    {t.editionCardTitle}
                  </div>
                  <div className="text-xs text-slate-300 mt-0.5">
                    {t.editionCardDesc}
                  </div>
                </div>
                <span className="rounded-md border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-200 shrink-0">
                  {t.activeBadge}
                </span>
              </div>

              {error && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3.5 py-2 text-sm text-rose-200">
                  {error}
                </div>
              )}
              {savedToast && (
                <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3.5 py-2 text-sm text-emerald-200">
                  {savedToast}
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] rounded-lg border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800"
                >
                  {t.closeBtn}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void applyConfig()}
                  className="min-h-[44px] rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition-colors"
                >
                  {saving ? t.applying : t.applySettingsBtn}
                </button>
              </div>
            </div>
          ) : activeTab === 'deposits' ? (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => operatorToken && void loadOperatorData(operatorToken)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-amber-400"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{t.refreshBtn}</span>
                </button>
              </div>
              {error && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3.5 py-2 text-sm text-rose-200">
                  {error}
                </div>
              )}
              {savedToast && (
                <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3.5 py-2 text-sm text-emerald-200">
                  {savedToast}
                </div>
              )}

              {deposits.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  {t.noPendingDeposits}
                </div>
              ) : (
                <div className="space-y-3">
                  {deposits.map((tx) => (
                    <div
                      key={tx.id}
                      className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-bold text-white">
                            {tx.playerName ?? t.playerWord}
                          </span>
                          <span className="text-slate-500">·</span>
                          <span className="font-mono-tabular font-bold text-amber-300">
                            {tx.amountBirr.toLocaleString()} {t.birrUnit}
                          </span>
                          <span className="text-slate-500">·</span>
                          <span className="text-xs font-semibold text-cyan-300">
                            {tx.method} ({tx.accountNumber})
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                          {tx.transactionId && (
                            <span className="font-mono-tabular">
                              {t.txIdPrefix} <strong className="text-white">{tx.transactionId}</strong>
                            </span>
                          )}
                          <span className="text-slate-400">
                            {new Date(tx.createdAt).toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        {tx.screenshotDataUrl && (
                          <button
                            type="button"
                            onClick={() => setZoomScreenshot(tx.screenshotDataUrl!)}
                            className="rounded-lg border border-slate-700 bg-slate-950 p-1 hover:border-amber-400 transition-colors"
                            title={t.viewScreenshotTitle}
                          >
                            <img
                              src={tx.screenshotDataUrl}
                              alt={t.viewScreenshotTitle}
                              className="w-10 h-10 rounded object-cover"
                            />
                          </button>
                        )}

                        {tx.status === 'pending' ? (
                          <>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleReviewDeposit(tx.id, true)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                              <span>{t.approveBtn}</span>
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleReviewDeposit(tx.id, false)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-900/60 disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>{t.rejectBtn}</span>
                            </button>
                          </>
                        ) : (
                          <span
                            className={`text-xs font-bold ${
                              tx.status === 'completed' ? 'text-emerald-300' : 'text-rose-300'
                            }`}
                          >
                            {t.txStatuses[tx.status] ?? tx.status}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => operatorToken && void loadOperatorData(operatorToken)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-emerald-400"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{t.refreshBtn}</span>
                </button>
              </div>
              {error && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3.5 py-2 text-sm text-rose-200">
                  {error}
                </div>
              )}
              {savedToast && (
                <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3.5 py-2 text-sm text-emerald-200">
                  {savedToast}
                </div>
              )}

              {withdrawals.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  {t.noPendingWithdrawals}
                </div>
              ) : (
                <div className="space-y-3">
                  {withdrawals.map((tx) => {
                    const phone = tx.destinationPhone || t.noPhoneRegistered;
                    return (
                      <div
                        key={tx.id}
                        className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 flex flex-col gap-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="font-bold text-white">
                              {tx.playerName ?? t.playerWord}
                            </span>
                            <span className="text-slate-500">·</span>
                            <span className="text-xs font-semibold text-cyan-300">
                              {tx.method}
                            </span>
                          </div>
                          <span className="text-xs text-slate-400">
                            {new Date(tx.createdAt).toLocaleString()}
                          </span>
                        </div>

                        {/* Highlighted Player Phone Number & Payout Amount */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="flex items-center justify-between gap-2 rounded-lg border border-cyan-500/30 bg-[#050c18] px-3 py-2">
                            <div className="min-w-0">
                              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                                <Phone className="w-3 h-3 text-cyan-400 shrink-0" />
                                <span>{t.withdrawPhoneLabel}</span>
                              </div>
                              <div className="font-mono-tabular text-base font-extrabold text-cyan-300 truncate">
                                {phone}
                              </div>
                            </div>
                            {tx.destinationPhone && (
                              <button
                                type="button"
                                onClick={() => void handleCopyPhone(tx.id, tx.destinationPhone!)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-cyan-400 shrink-0"
                              >
                                {copiedPhoneTxId === tx.id ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-400" />
                                    <span className="text-emerald-300">{t.copied}</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>{t.copyPhone}</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>

                          <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-[#050c18] px-3 py-2">
                            <span className="text-xs text-slate-400">{t.withdrawAmountLabel}</span>
                            <span className="font-mono-tabular text-lg font-extrabold text-emerald-300">
                              {tx.amountBirr.toLocaleString()} {t.birrUnit}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="text-xs text-slate-400 truncate">
                            {tx.reviewNote ?? ''}
                          </div>

                          {tx.status === 'pending' ? (
                            <div className="flex items-center gap-2.5 ml-auto">
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleReviewWithdrawal(tx.id, true)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 min-h-[40px] text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                              >
                                <CheckCircle className="w-3.5 h-3.5" />
                                <span>{t.acceptPayBtn}</span>
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleReviewWithdrawal(tx.id, false)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/50 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-rose-200 hover:bg-rose-900/60 disabled:opacity-50"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>{t.rejectRefundBtn}</span>
                              </button>
                            </div>
                          ) : (
                            <span
                              className={`text-xs font-bold ml-auto ${
                                tx.status === 'completed' ? 'text-emerald-300' : 'text-rose-300'
                              }`}
                            >
                              {t.txStatuses[tx.status] ?? tx.status}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Full-size Screenshot Lightbox */}
      {zoomScreenshot && (
        <div
          onClick={() => setZoomScreenshot(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-6 cursor-zoom-out"
        >
          <img
            src={zoomScreenshot}
            alt={t.viewScreenshotTitle}
            className="max-h-[85vh] max-w-full rounded-xl border border-amber-500/40 shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
