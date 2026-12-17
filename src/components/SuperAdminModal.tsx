import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpFromLine,
  Check,
  CheckCircle,
  Copy,
  Gamepad2,
  Lock,
  Phone,
  Plus,
  Receipt,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Trash2,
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

interface SuperAdminOperator {
  id: string;
  username: string;
  active: boolean;
  createdAt: string;
}

interface SuperAdminModalProps {
  superAdminToken: string | null;
  onTokenAcquired: (token: string | null) => void;
  onClose: () => void;
  onOpenOperatorPanel?: () => void;
}

export function SuperAdminModal({
  superAdminToken,
  onTokenAcquired,
  onClose,
  onOpenOperatorPanel,
}: SuperAdminModalProps) {
  const { t } = useLanguage();
  const [needsClaim, setNeedsClaim] = useState(false);
  const [envConfigured, setEnvConfigured] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [activeTab, setActiveTab] = useState<'operators' | 'controls' | 'deposits' | 'withdrawals'>('operators');

  const [operators, setOperators] = useState<SuperAdminOperator[]>([]);
  const [newOpUsername, setNewOpUsername] = useState('');
  const [newOpPasscode, setNewOpPasscode] = useState('');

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
        const res = await fetch('/api/superadmin/status');
        if (res.ok && !cancelled) {
          const data = (await res.json().catch(() => ({}))) as {
            envConfigured?: boolean;
            needsClaim?: boolean;
          };
          setEnvConfigured(Boolean(data.envConfigured));
          setNeedsClaim(Boolean(data.needsClaim));
        }
      } catch {
        // Ignore transient status failure
      }
    };
    void checkStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadSuperAdminData = async (tok: string, syncControls = false) => {
    try {
      const [opRes, mRes, dRes, wRes] = await Promise.all([
        fetch('/api/superadmin/operators', { headers: { Authorization: `Bearer ${tok}` } }),
        fetch('/api/operator/metrics', { headers: { Authorization: `Bearer ${tok}` } }),
        fetch('/api/operator/deposits', { headers: { Authorization: `Bearer ${tok}` } }),
        fetch('/api/operator/withdrawals', { headers: { Authorization: `Bearer ${tok}` } }),
      ]);

      if (opRes.status === 401 || mRes.status === 401) {
        controlsInitializedRef.current = false;
        onTokenAcquired(null);
        setError('Super Admin session expired. Please sign in again.');
        return;
      }

      if (opRes.ok) {
        const data = (await opRes.json().catch(() => ({}))) as { operators?: SuperAdminOperator[] };
        if (Array.isArray(data.operators)) {
          setOperators(data.operators);
        }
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
        const dData = (await dRes.json().catch(() => ({}))) as { deposits?: TransactionRecord[] };
        setDeposits(dData.deposits ?? []);
      }

      if (wRes.ok) {
        const wData = (await wRes.json().catch(() => ({}))) as { withdrawals?: TransactionRecord[] };
        setWithdrawals(wData.withdrawals ?? []);
      }
    } catch {
      setError('Failed to reach Super Admin server.');
    }
  };

  useEffect(() => {
    if (!superAdminToken) {
      controlsInitializedRef.current = false;
      return;
    }
    void loadSuperAdminData(superAdminToken, !controlsInitializedRef.current);
    const timer = setInterval(() => {
      void loadSuperAdminData(superAdminToken, false);
    }, 5000);
    return () => clearInterval(timer);
  }, [superAdminToken]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const endpoint = needsClaim ? '/api/superadmin/claim' : '/api/superadmin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        error?: string;
      };
      if (!res.ok || !data.token) {
        setError(data.error ?? 'Authentication failed.');
        return;
      }
      onTokenAcquired(data.token);
      setPasscode('');
    } catch {
      setError('Failed to reach Super Admin service.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddOperator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!superAdminToken) return;
    setError(null);
    setSavedToast(null);
    setSaving(true);
    try {
      const res = await fetch('/api/superadmin/operators', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${superAdminToken}`,
        },
        body: JSON.stringify({ username: newOpUsername, passcode: newOpPasscode }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        operators?: SuperAdminOperator[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? 'Failed to add operator.');
        return;
      }
      if (Array.isArray(data.operators)) {
        setOperators(data.operators);
      }
      setNewOpUsername('');
      setNewOpPasscode('');
      setSavedToast('Operator added successfully.');
    } catch {
      setError('Network error adding operator.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleOperator = async (opId: string) => {
    if (!superAdminToken) return;
    try {
      const res = await fetch(`/api/superadmin/operators/${encodeURIComponent(opId)}/toggle`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${superAdminToken}` },
      });
      const data = (await res.json().catch(() => ({}))) as { operators?: SuperAdminOperator[] };
      if (res.ok && Array.isArray(data.operators)) {
        setOperators(data.operators);
        setSavedToast('Operator status updated.');
      }
    } catch {
      setError('Failed to toggle operator status.');
    }
  };

  const handleRemoveOperator = async (opId: string) => {
    if (!superAdminToken) return;
    if (!window.confirm('Are you sure you want to remove this operator?')) return;
    try {
      const res = await fetch(`/api/superadmin/operators/${encodeURIComponent(opId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${superAdminToken}` },
      });
      const data = (await res.json().catch(() => ({}))) as { operators?: SuperAdminOperator[] };
      if (res.ok && Array.isArray(data.operators)) {
        setOperators(data.operators);
        setSavedToast('Operator removed.');
      }
    } catch {
      setError('Failed to remove operator.');
    }
  };

  const applyConfig = async () => {
    if (!superAdminToken) return;
    setSaving(true);
    setError(null);
    setSavedToast(null);
    try {
      const res = await fetch('/api/operator/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${superAdminToken}`,
        },
        body: JSON.stringify({
          holdPercentage: holdSlider,
          seatCapacity: seatCap,
          theme,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        metrics?: OperatorMetrics;
        error?: string;
      };
      if (!res.ok || !data.metrics) {
        setError(data.error ?? 'Unable to update room settings.');
        return;
      }
      setMetrics(data.metrics);
      setSavedToast('Room configuration & hold updated live.');
    } catch {
      setError('Network error saving configuration.');
    } finally {
      setSaving(false);
    }
  };

  const handleReviewDeposit = async (txId: string, approve: boolean) => {
    if (!superAdminToken) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/operator/deposits/${encodeURIComponent(txId)}/review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${superAdminToken}`,
        },
        body: JSON.stringify({ approve }),
      });
      const data = (await res.json().catch(() => ({}))) as { deposits?: TransactionRecord[] };
      if (res.ok && data.deposits) {
        setDeposits(data.deposits);
        setSavedToast(approve ? 'Deposit approved.' : 'Deposit rejected.');
      }
    } catch {
      setError('Failed to review deposit.');
    } finally {
      setSaving(false);
    }
  };

  const handleReviewWithdrawal = async (txId: string, approve: boolean) => {
    if (!superAdminToken) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/operator/withdrawals/${encodeURIComponent(txId)}/review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${superAdminToken}`,
        },
        body: JSON.stringify({ approve }),
      });
      const data = (await res.json().catch(() => ({}))) as { withdrawals?: TransactionRecord[] };
      if (res.ok && data.withdrawals) {
        setWithdrawals(data.withdrawals);
        setSavedToast(approve ? 'Withdrawal marked as paid.' : 'Withdrawal rejected & refunded.');
      }
    } catch {
      setError('Failed to process withdrawal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 p-2.5 sm:p-4">
      <div className="w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden rounded-xl border border-rose-500/40 bg-[#091426] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-3 sm:px-6 sm:py-4 shrink-0 bg-gradient-to-r from-rose-950/40 to-[#091426]">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldAlert className="w-6 h-6 text-rose-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
                Super Admin Master Control Portal
              </h2>
              <p className="text-xs text-rose-300/80 truncate">
                Manage operator accounts, hold percentage, seat capacity, and all financial transactions
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenOperatorPanel && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenOperatorPanel();
                }}
                className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
              >
                Operator Login
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {superAdminToken && (
          <div className="grid grid-cols-4 gap-1 bg-slate-900/80 p-1.5 sm:p-2 border-b border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('operators')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs sm:text-sm font-semibold transition-colors ${
                activeTab === 'operators'
                  ? 'bg-rose-500 text-slate-950 font-bold'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Operators ({operators.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('controls')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs sm:text-sm font-semibold transition-colors ${
                activeTab === 'controls'
                  ? 'bg-rose-500 text-slate-950 font-bold'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Sliders className="w-4 h-4 shrink-0" />
              <span>Hold & Table</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('deposits')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs sm:text-sm font-semibold transition-colors ${
                activeTab === 'deposits'
                  ? 'bg-rose-500 text-slate-950 font-bold'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Receipt className="w-4 h-4 shrink-0" />
              <span>Deposits ({metrics?.pendingDepositsCount ?? 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('withdrawals')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs sm:text-sm font-semibold transition-colors ${
                activeTab === 'withdrawals'
                  ? 'bg-rose-500 text-slate-950 font-bold'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <ArrowUpFromLine className="w-4 h-4 shrink-0" />
              <span>Payouts ({metrics?.pendingWithdrawalsCount ?? 0})</span>
            </button>
          </div>
        )}

        <div className="p-4 sm:p-6 flex-1 overflow-y-auto">
          {!superAdminToken ? (
            <form onSubmit={handleAuth} className="space-y-4 max-w-md mx-auto py-6">
              <div className="flex items-center gap-3 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3.5 text-sm text-rose-100">
                <Lock className="w-5 h-5 text-rose-400 shrink-0" />
                <div>
                  {needsClaim
                    ? 'First-run setup: Create a secure Super Admin Master Passcode (min 6 characters) to control everything.'
                    : 'Enter the Super Admin Master Passcode to unlock full system control.'}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {needsClaim ? 'Create Super Admin Passcode' : 'Super Admin Master Passcode'}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter master passcode"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white focus:border-rose-400 focus:outline-none"
                />
              </div>

              {error && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3.5 py-2 text-sm text-rose-200">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-rose-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-rose-400 transition-colors"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>{saving ? 'Verifying...' : needsClaim ? 'Claim Super Admin Access' : 'Unlock Super Admin Portal'}</span>
              </button>
            </form>
          ) : activeTab === 'operators' ? (
            <div className="space-y-6">
              {/* Add Operator Form */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-4">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-rose-400" />
                  <span>Create New Operator Account</span>
                </h3>
                <form onSubmit={handleAddOperator} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={newOpUsername}
                    onChange={(e) => setNewOpUsername(e.target.value)}
                    placeholder="Operator Username (e.g. cashier2)"
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-rose-400 focus:outline-none"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newOpPasscode}
                    onChange={(e) => setNewOpPasscode(e.target.value)}
                    placeholder="Password (min 6 chars)"
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-rose-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-rose-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-rose-400 transition-colors"
                  >
                    Add Operator
                  </button>
                </form>
              </div>

              {/* Operators List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-200">Authorized Operators ({operators.length})</h3>
                  <button
                    type="button"
                    onClick={() => superAdminToken && void loadSuperAdminData(superAdminToken)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 hover:text-white"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh</span>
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

                {operators.length === 0 ? (
                  <div className="py-8 text-center text-sm text-slate-400 border border-dashed border-slate-800 rounded-xl">
                    No custom operators created yet. Add one above to give staff access to review deposits and payouts.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {operators.map((op) => (
                      <div
                        key={op.id}
                        className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-3 h-3 rounded-full ${op.active ? 'bg-emerald-400' : 'bg-rose-500'}`} />
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-white truncate">{op.username}</div>
                            <div className="text-xs text-slate-400">Created: {new Date(op.createdAt).toLocaleDateString()}</div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleToggleOperator(op.id)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                              op.active
                                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                            }`}
                          >
                            {op.active ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRemoveOperator(op.id)}
                            className="rounded-lg border border-rose-500/40 bg-rose-950/40 p-2 text-rose-300 hover:bg-rose-900/60"
                            title="Remove operator"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : activeTab === 'controls' ? (
            <div className="space-y-6">
              {metrics && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                    <div className="text-xs text-slate-400">Total Wagered</div>
                    <div className="mt-1 font-mono-tabular text-lg font-bold text-white">
                      {metrics.totalWagered.toLocaleString()} Birr
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                    <div className="text-xs text-slate-400">Total Paid Out</div>
                    <div className="mt-1 font-mono-tabular text-lg font-bold text-amber-300">
                      {metrics.totalPaidOut.toLocaleString()} Birr
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                    <div className="text-xs text-slate-400">Net House Profit</div>
                    <div className={`mt-1 font-mono-tabular text-lg font-bold ${metrics.netHouseProfit >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {metrics.netHouseProfit >= 0 ? '+' : ''}{metrics.netHouseProfit.toLocaleString()} Birr
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                    <div className="text-xs text-slate-400">Actual Hold</div>
                    <div className="mt-1 font-mono-tabular text-lg font-bold text-cyan-300">
                      {metrics.actualHoldPercentage}%
                    </div>
                  </div>
                </div>
              )}

              {/* Hold Percentage Slider */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-white">Hold Percentage Control</div>
                    <div className="text-xs text-slate-400">Target House Hold: 20% (Loose) to 100% (Max Hold)</div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono-tabular text-xl font-bold text-rose-400">{holdSlider}% Hold</div>
                    <div className="font-mono-tabular text-xs text-emerald-300">{100 - holdSlider}% Player RTP</div>
                  </div>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  step={1}
                  value={holdSlider}
                  onChange={(e) => setHoldSlider(Number(e.target.value))}
                  className="w-full accent-rose-500 cursor-pointer"
                />
              </div>

              {/* Seat Capacity */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
                <div className="text-sm font-semibold text-white">Multiplayer Table Seat Capacity</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {([4, 6, 8, 10] as const).map((cap) => (
                    <button
                      key={cap}
                      type="button"
                      onClick={() => setSeatCap(cap)}
                      className={`rounded-lg border py-2.5 text-sm font-bold font-mono-tabular transition-colors ${
                        seatCap === cap
                          ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                          : 'border-slate-700 bg-slate-900 text-slate-300'
                      }`}
                    >
                      {cap} Players
                    </button>
                  ))}
                </div>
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

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void applyConfig()}
                  className="rounded-lg bg-rose-500 px-6 py-2.5 text-sm font-bold text-slate-950 hover:bg-rose-400 transition-colors"
                >
                  {saving ? 'Applying...' : 'Apply Master Settings Live'}
                </button>
              </div>
            </div>
          ) : activeTab === 'deposits' ? (
            <div className="space-y-4">
              {deposits.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400">No pending deposits.</div>
              ) : (
                <div className="space-y-3">
                  {deposits.map((tx) => (
                    <div key={tx.id} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 flex items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="text-sm font-bold text-white">
                          {tx.playerName} · <span className="text-amber-300">{tx.amountBirr} Birr</span> ({tx.method})
                        </div>
                        <div className="text-xs text-slate-400">TX ID: {tx.transactionId ?? 'N/A'} · {new Date(tx.createdAt).toLocaleString()}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        {tx.screenshotDataUrl && (
                          <button
                            type="button"
                            onClick={() => setZoomScreenshot(tx.screenshotDataUrl!)}
                            className="rounded border border-slate-700 p-1"
                          >
                            <img src={tx.screenshotDataUrl} alt="proof" className="w-10 h-10 object-cover rounded" />
                          </button>
                        )}
                        {tx.status === 'pending' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleReviewDeposit(tx.id, true)}
                              className="rounded bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleReviewDeposit(tx.id, false)}
                              className="rounded border border-rose-500 bg-rose-950 px-3 py-1.5 text-xs text-rose-200"
                            >
                              Reject
                            </button>
                          </>
                        ) : (
                          <span className="text-xs font-bold text-emerald-300">{tx.status}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {withdrawals.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400">No pending withdrawals.</div>
              ) : (
                <div className="space-y-3">
                  {withdrawals.map((tx) => (
                    <div key={tx.id} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 flex items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="text-sm font-bold text-white">
                          {tx.playerName} · <span className="text-emerald-300">{tx.amountBirr} Birr</span> ({tx.method})
                        </div>
                        <div className="text-xs text-cyan-300">Phone: {tx.destinationPhone}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        {tx.status === 'pending' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleReviewWithdrawal(tx.id, true)}
                              className="rounded bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950"
                            >
                              Mark Paid
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleReviewWithdrawal(tx.id, false)}
                              className="rounded border border-rose-500 bg-rose-950 px-3 py-1.5 text-xs text-rose-200"
                            >
                              Reject & Refund
                            </button>
                          </>
                        ) : (
                          <span className="text-xs font-bold text-emerald-300">{tx.status}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {zoomScreenshot && (
        <div onClick={() => setZoomScreenshot(null)} className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-6 cursor-zoom-out">
          <img src={zoomScreenshot} alt="screenshot" className="max-h-[85vh] max-w-full rounded-xl border border-rose-500/40 object-contain" />
        </div>
      )}
    </div>
  );
}
