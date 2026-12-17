import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  CheckCircle2,
  Copy,
  History,
  ImagePlus,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { useLanguage } from '../i18n/translations';
import {
  ETHIOPIAN_PAYMENT_PROVIDERS,
  type EthiopianPaymentId,
  type PlayerPublicProfile,
  type TransactionRecord,
} from '../shared/gameCatalog';
import { soundFx } from '../utils/soundFx';

interface CashierModalProps {
  token: string;
  user: PlayerPublicProfile;
  initialTab?: 'deposit' | 'withdraw' | 'history';
  onUserUpdated: (user: PlayerPublicProfile) => void;
  onSessionExpired?: () => void;
  onClose: () => void;
}

export function CashierModal({
  token,
  user,
  initialTab = 'deposit',
  onUserUpdated,
  onSessionExpired,
  onClose,
}: CashierModalProps) {
  const { t } = useLanguage();
  const [tab, setTab] = useState<'deposit' | 'withdraw' | 'history'>(initialTab);

  // Ethiopian Birr Deposit state
  const [depositBirr, setDepositBirr] = useState<number>(100);
  const [depositProvider, setDepositProvider] = useState<EthiopianPaymentId>('telebirr');
  const [transactionId, setTransactionId] = useState('');
  const [screenshotDataUrl, setScreenshotDataUrl] = useState('');
  const [screenshotName, setScreenshotName] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Ethiopian Birr Withdraw state
  const [withdrawBirr, setWithdrawBirr] = useState<number>(Math.min(user.balanceBirr, 200));
  const [withdrawProvider, setWithdrawProvider] = useState<EthiopianPaymentId>('telebirr');

  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [loadingTx, setLoadingTx] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeProvider =
    ETHIOPIAN_PAYMENT_PROVIDERS.find((p) => p.id === depositProvider) ??
    ETHIOPIAN_PAYMENT_PROVIDERS[0];
  const activeProviderText = t.providers[activeProvider.id];

  const loadTransactions = async () => {
    setLoadingTx(true);
    try {
      const [txRes, meRes] = await Promise.all([
        fetch('/api/cashier/transactions', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      if (txRes.status === 401 || meRes.status === 401) {
        onSessionExpired?.();
        return;
      }
      if (txRes.ok) {
        const data = (await txRes.json().catch(() => ({}))) as {
          transactions?: TransactionRecord[];
        };
        setTransactions(data.transactions ?? []);
      }
      if (meRes.ok) {
        const meData = (await meRes.json().catch(() => ({}))) as {
          user?: PlayerPublicProfile;
        };
        if (meData.user) {
          onUserUpdated(meData.user);
        }
      }
    } catch {
      // Ignore transient network errors loading ledger
    } finally {
      setLoadingTx(false);
    }
  };

  useEffect(() => {
    setWithdrawBirr((prev) => {
      if (user.balanceBirr < 50) return user.balanceBirr;
      if (prev > user.balanceBirr) return Math.floor(user.balanceBirr);
      if (prev < 50) return Math.min(Math.floor(user.balanceBirr), 100);
      return prev;
    });
  }, [user.balanceBirr]);

  useEffect(() => {
    void loadTransactions();
  }, [token]);

  useEffect(() => {
    const timer = setInterval(() => {
      void loadTransactions();
    }, 6000);
    return () => clearInterval(timer);
  }, [token]);

  const handleCopyAccount = async (providerId: string, accountNumber: string) => {
    try {
      await navigator.clipboard.writeText(accountNumber);
      setCopiedId(providerId);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard API may be blocked in some contexts
    }
  };

  const handleScreenshotSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
      setNotice({ kind: 'err', text: t.errInvalidImage });
      return;
    }
    if (file.size > 1_500_000) {
      setNotice({ kind: 'err', text: t.errImageSize });
      return;
    }
    setNotice(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setScreenshotDataUrl(reader.result);
        setScreenshotName(file.name);
      }
    };
    reader.onerror = () => {
      setNotice({ kind: 'err', text: t.errInvalidImage });
    };
    reader.readAsDataURL(file);
  };

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!Number.isFinite(depositBirr) || depositBirr < 10 || depositBirr > 100000) {
      setNotice({ kind: 'err', text: t.errDepositAmount });
      return;
    }
    if (!transactionId.trim() && !screenshotDataUrl) {
      setNotice({
        kind: 'err',
        text: t.errProofRequired,
      });
      return;
    }

    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/cashier/deposit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          amountBirr: depositBirr,
          providerId: depositProvider,
          transactionId: transactionId.trim(),
          screenshotDataUrl,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: PlayerPublicProfile;
        transaction?: TransactionRecord;
        error?: string;
      };
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      if (!res.ok || !data.user) {
        setNotice({ kind: 'err', text: data.error ?? t.errDepositFailed });
        return;
      }
      soundFx.playCoinBurst(false);
      onUserUpdated(data.user);
      if (data.transaction) {
        setTransactions((prev) => [
          {
            ...data.transaction!,
            screenshotDataUrl: data.transaction!.screenshotDataUrl ? 'attached' : undefined,
          },
          ...prev,
        ]);
      }
      setTransactionId('');
      setScreenshotDataUrl('');
      setScreenshotName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setNotice({
        kind: 'ok',
        text: t.okDepositSubmitted(
          depositBirr.toLocaleString(),
          activeProviderText.name
        ),
      });
    } catch {
      setNotice({ kind: 'err', text: t.errDepositNetwork });
    } finally {
      setBusy(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/cashier/withdraw', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          amountBirr: withdrawBirr,
          providerId: withdrawProvider,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: PlayerPublicProfile;
        transaction?: TransactionRecord;
        error?: string;
      };
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      if (!res.ok || !data.user) {
        setNotice({ kind: 'err', text: data.error ?? t.errWithdrawFailed });
        return;
      }
      soundFx.playCoinBurst(false);
      onUserUpdated(data.user);
      if (data.transaction) {
        setTransactions((prev) => [data.transaction!, ...prev]);
      }
      const providerName = t.providers[withdrawProvider]?.name ?? withdrawProvider;
      setNotice({
        kind: 'ok',
        text: t.okWithdrawDone(
          withdrawBirr.toLocaleString(),
          providerName,
          user.phoneNumber
        ),
      });
    } catch {
      setNotice({ kind: 'err', text: t.errWithdrawNetwork });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 p-2.5 sm:p-4">
      <div className="w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden rounded-xl border border-amber-500/30 bg-[#091426] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-3 sm:px-6 sm:py-4 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-xl font-bold text-amber-300 truncate">
              {t.cashierTitle}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              {user.displayName} · {t.balanceWord}:{' '}
              <span className="font-mono-tabular font-semibold text-emerald-300">
                {user.balanceBirr.toLocaleString()} {t.birrUnit}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeCashierAria}
            className="rounded-lg min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:bg-slate-800 hover:text-white transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 gap-1 bg-slate-900/70 p-1.5 sm:p-2 border-b border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => {
              setTab('deposit');
              setNotice(null);
            }}
            className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 rounded-lg py-2 px-1 sm:px-3 text-[11px] sm:text-sm font-semibold transition-colors whitespace-nowrap min-h-[44px] ${
              tab === 'deposit' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <ArrowDownToLine className="w-4 h-4 shrink-0" />
            <span>{t.tabDeposit}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('withdraw');
              setNotice(null);
            }}
            className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 rounded-lg py-2 px-1 sm:px-3 text-[11px] sm:text-sm font-semibold transition-colors whitespace-nowrap min-h-[44px] ${
              tab === 'withdraw' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <ArrowUpFromLine className="w-4 h-4 shrink-0" />
            <span>{t.tabWithdraw}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('history');
              setNotice(null);
              void loadTransactions();
            }}
            className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 rounded-lg py-2 px-1 sm:px-3 text-[11px] sm:text-sm font-semibold transition-colors whitespace-nowrap min-h-[44px] ${
              tab === 'history' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <History className="w-4 h-4 shrink-0" />
            <span>{t.tabLedger}</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 flex-1 overflow-y-auto space-y-5">
          {notice && (
            <div
              role="status"
              className={`flex items-center gap-2.5 rounded-lg border px-4 py-3 text-sm ${
                notice.kind === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
                  : 'border-rose-500/40 bg-rose-950/50 text-rose-200'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice.text}</span>
            </div>
          )}

          {tab === 'deposit' && (
            <form onSubmit={handleDeposit} className="space-y-5">
              {/* Step 1: Select Ethiopian Mobile Money Provider */}
              <div>
                <div className="text-xs font-medium text-slate-300 mb-2">
                  {t.stepSelectMethod}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {ETHIOPIAN_PAYMENT_PROVIDERS.map((provider) => {
                    const active = depositProvider === provider.id;
                    const pText = t.providers[provider.id];
                    return (
                      <button
                        key={provider.id}
                        type="button"
                        onClick={() => setDepositProvider(provider.id)}
                        className={`rounded-xl border p-3.5 text-left transition-colors ${
                          active
                            ? 'border-amber-400 bg-amber-500/15'
                            : 'border-slate-700 bg-slate-900/70 hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-white">{pText.name}</span>
                          <Smartphone
                            className={`w-4 h-4 ${active ? 'text-amber-300' : 'text-slate-400'}`}
                          />
                        </div>
                        <div className="mt-1.5 font-mono-tabular text-base font-bold text-amber-300">
                          {provider.accountNumber}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">{pText.note}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selected Account Transfer Callout */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-[#050c18] px-4 py-3">
                <div>
                  <div className="text-xs text-slate-400">
                    {t.transferInstruction(depositBirr.toLocaleString(), activeProviderText.name)}
                  </div>
                  <div className="font-mono-tabular text-xl font-extrabold text-amber-300 mt-0.5">
                    {activeProvider.accountNumber}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyAccount(activeProvider.id, activeProvider.accountNumber)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-amber-400 transition-colors"
                >
                  {copiedId === activeProvider.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-300">{t.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>{t.copyNumber}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Step 2: Amount in Birr */}
              <div className="space-y-3">
                <div className="text-xs font-medium text-slate-300">
                  {t.stepDepositAmount}
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {[50, 100, 250, 500, 1000].map((birr) => (
                    <button
                      key={birr}
                      type="button"
                      onClick={() => setDepositBirr(birr)}
                      className={`rounded-lg border py-2 px-2.5 text-center transition-colors ${
                        depositBirr === birr
                          ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <div className="font-mono-tabular text-sm font-bold">
                        {birr} {t.birrUnit}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                  <div>
                    <label htmlFor="deposit-birr" className="block text-xs font-medium text-slate-300 mb-1.5">
                      {t.customAmountLabel}
                    </label>
                    <input
                      id="deposit-birr"
                      type="number"
                      min={10}
                      max={100000}
                      step={1}
                      value={depositBirr > 0 && Number.isFinite(depositBirr) ? depositBirr : ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setDepositBirr(raw === '' ? 0 : Math.floor(Number(raw)));
                      }}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 font-mono-tabular text-base sm:text-sm text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-4 py-2.5 flex items-center justify-between">
                    <span className="text-xs text-slate-400">{t.fundsToAdd}</span>
                    <span className="font-mono-tabular text-base font-bold text-emerald-300">
                      +{(Number.isFinite(depositBirr) ? Math.max(0, Math.round(depositBirr)) : 0).toLocaleString()} {t.birrUnit}
                    </span>
                  </div>
                </div>
              </div>

              {/* Step 3: Mandatory Transaction ID or Screenshot Proof */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-4 space-y-4">
                <div>
                  <div className="text-xs font-semibold text-white">
                    {t.stepTransferProof}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {t.transferProofDesc}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="deposit-tx-id" className="block text-xs font-medium text-slate-300 mb-1.5">
                      {t.transactionIdLabel}
                    </label>
                    <input
                      id="deposit-tx-id"
                      type="text"
                      value={transactionId}
                      onChange={(e) => setTransactionId(e.target.value)}
                      placeholder={t.transactionIdPlaceholder}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 font-mono-tabular text-base sm:text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="deposit-screenshot" className="block text-xs font-medium text-slate-300 mb-1.5">
                      {t.screenshotLabel}
                    </label>
                    <input
                      ref={fileInputRef}
                      id="deposit-screenshot"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleScreenshotSelected}
                      className="hidden"
                    />
                    {!screenshotDataUrl ? (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-600 bg-slate-900/80 px-3.5 py-2.5 text-xs font-semibold text-slate-200 hover:border-amber-400 hover:text-amber-200 transition-colors"
                      >
                        <ImagePlus className="w-4 h-4" />
                        <span>{t.uploadScreenshotBtn}</span>
                      </button>
                    ) : (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-3 py-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={screenshotDataUrl}
                            alt={t.screenshotAttached}
                            className="w-8 h-8 rounded object-cover shrink-0 border border-slate-700"
                          />
                          <span className="text-xs text-emerald-200 truncate">
                            {screenshotName || t.screenshotAttached}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setScreenshotDataUrl('');
                            setScreenshotName('');
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                          aria-label={t.removeScreenshotAria}
                          className="p-1 text-slate-400 hover:text-rose-300"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy || !Number.isFinite(depositBirr) || depositBirr < 10 || depositBirr > 100000}
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition-colors"
              >
                <ArrowDownToLine className="w-4 h-4" />
                <span>
                  {busy
                    ? t.submittingProof
                    : t.submitDepositBtn(
                        (Number.isFinite(depositBirr) ? Math.max(0, Math.round(depositBirr)) : 0).toLocaleString(),
                        activeProviderText.name
                      )}
                </span>
              </button>
            </form>
          )}

          {tab === 'withdraw' && (
            <form onSubmit={handleWithdraw} className="space-y-5">
              <div>
                <div className="text-xs font-medium text-slate-300 mb-2">
                  {t.selectPayoutMethod}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {ETHIOPIAN_PAYMENT_PROVIDERS.map((provider) => (
                    <button
                      key={provider.id}
                      type="button"
                      onClick={() => setWithdrawProvider(provider.id)}
                      className={`rounded-lg border py-2.5 px-2 text-xs sm:text-sm font-bold transition-colors ${
                        withdrawProvider === provider.id
                          ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {t.providers[provider.id].name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="withdraw-birr" className="block text-xs font-medium text-slate-300 mb-1.5">
                    {t.withdrawBirrLabel}
                  </label>
                  <input
                    id="withdraw-birr"
                    type="number"
                    min={50}
                    max={Math.max(50, Math.floor(user.balanceBirr))}
                    step={1}
                    value={Number.isFinite(withdrawBirr) ? withdrawBirr : ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setWithdrawBirr(raw === '' ? 0 : Number(raw));
                    }}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 font-mono-tabular text-base sm:text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                  <div className="mt-2 flex flex-wrap gap-2">
                    {[50, 100, 250, Math.floor(user.balanceBirr)].map((preset, idx) => (
                      <button
                        key={idx}
                        type="button"
                        disabled={preset < 50 || preset > user.balanceBirr}
                        onClick={() => setWithdrawBirr(preset)}
                        className="rounded border border-slate-700 bg-slate-900 px-3 py-1.5 min-h-[36px] text-xs font-mono-tabular text-slate-300 hover:border-amber-400 disabled:opacity-40"
                      >
                        {idx === 3 ? t.maxBtn : `${preset.toLocaleString()} ${t.birrUnit}`}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="block text-xs font-medium text-slate-300 mb-1.5">
                    {t.registeredPhoneLabel}
                  </div>
                  <div className="rounded-lg border border-emerald-500/35 bg-slate-900 px-3.5 py-2.5 flex items-center justify-between">
                    <span className="font-mono-tabular text-sm font-bold text-emerald-300">
                      {user.phoneNumber || t.noPhoneRegistered}
                    </span>
                    <span className="text-[11px] text-slate-400">{t.accountVerified}</span>
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    {t.withdrawPhoneNote}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 px-4 py-3 text-sm">
                <span className="text-slate-300">{t.payoutAmountBirr}</span>
                <span className="font-mono-tabular text-lg font-bold text-emerald-300">
                  {Math.max(0, Math.floor(withdrawBirr)).toLocaleString()} {t.birrUnit}
                </span>
              </div>

              <button
                type="submit"
                disabled={
                  busy ||
                  user.balanceBirr < 50 ||
                  !Number.isFinite(withdrawBirr) ||
                  withdrawBirr < 50 ||
                  withdrawBirr > user.balanceBirr
                }
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 transition-colors"
              >
                <ArrowUpFromLine className="w-4 h-4" />
                <span>
                  {user.balanceBirr < 50
                    ? t.minWithdrawRequired
                    : !Number.isFinite(withdrawBirr) ||
                        withdrawBirr < 50 ||
                        withdrawBirr > user.balanceBirr
                      ? t.enterRangeBirr(Math.floor(user.balanceBirr).toLocaleString())
                      : busy
                        ? t.submittingPayout
                        : t.withdrawBirrBtn(Math.floor(withdrawBirr).toLocaleString())}
                </span>
              </button>
            </form>
          )}

          {tab === 'history' && (
            <div>
              {loadingTx ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  {t.loadingLedger}
                </div>
              ) : transactions.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  {t.noTransactions}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-800 text-xs text-slate-400">
                      <tr>
                        <th className="py-2 pr-3 font-medium">{t.colType}</th>
                        <th className="py-2 pr-3 font-medium">{t.colProviderRef}</th>
                        <th className="py-2 pr-3 font-medium text-right">{t.colAmount}</th>
                        <th className="py-2 font-medium text-right">{t.colStatus}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {transactions.map((tx) => (
                        <tr key={tx.id} className="text-slate-200">
                          <td className="py-2.5 pr-3">
                            {(t.txTypes as Record<string, string>)[tx.type] ??
                              String(tx.type).replace(/_/g, ' ')}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-300">
                            <div>{tx.method}</div>
                            {tx.transactionId && (
                              <div className="text-[11px] font-mono-tabular text-slate-400">
                                {t.txIdPrefix} {tx.transactionId}
                              </div>
                            )}
                            {tx.destinationPhone && (
                              <div className="text-[11px] font-mono-tabular text-slate-400">
                                {t.txToPrefix} {tx.destinationPhone}
                              </div>
                            )}
                            {tx.reviewNote && (
                              <div className="text-[11px] text-slate-400">
                                {tx.reviewNote}
                              </div>
                            )}
                          </td>
                          <td
                            className={`py-2.5 pr-3 text-right font-mono-tabular font-semibold ${
                              tx.status === 'rejected'
                                ? 'text-slate-500 line-through'
                                : tx.balanceDeltaBirr >= 0
                                  ? 'text-emerald-300'
                                  : 'text-rose-300'
                            }`}
                          >
                            {tx.balanceDeltaBirr >= 0 ? '+' : ''}
                            {tx.balanceDeltaBirr.toLocaleString()} {t.birrUnit}
                          </td>
                          <td className="py-2.5 text-right text-xs font-semibold">
                            <span
                              className={
                                tx.status === 'completed'
                                  ? 'text-emerald-300'
                                  : tx.status === 'pending'
                                    ? 'text-amber-300'
                                    : 'text-rose-300'
                              }
                            >
                              {t.txStatuses[tx.status] ?? tx.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
