import React from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BookOpen,
  CheckCircle2,
  Crosshair,
  Eye,
  Minus,
  Play,
  Plus,
  ShieldAlert,
  Sliders,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import { LanguageToggle, useLanguage } from '../i18n/translations';
import {
  BET_PRESETS,
  MAX_SHOT_BIRR,
  MIN_SHOT_BIRR,
  SHOT_STEP_BIRR,
  getSeatLayouts,
  normalizeBetLevel,
  type BetLevel,
  type PlayerPublicProfile,
  type RoomPublicState,
} from '../shared/gameCatalog';

interface SeatSelectionWindowProps {
  room: RoomPublicState;
  user: PlayerPublicProfile | null;
  mySeatIndex: number | null;
  selectedBet: BetLevel;
  isModal?: boolean;
  onSelectSeat: (seatIndex: number) => void;
  onSelectBet: (bet: BetLevel) => void;
  onStartPlay: () => void;
  onSpectate: () => void;
  onOpenAuth: () => void;
  onOpenCashier: (tab: 'deposit' | 'withdraw' | 'history') => void;
  onOpenPaytable: () => void;
  onOpenOperator: () => void;
  onOpenSuperAdmin: () => void;
  onOpenCloudTrophies: () => void;
  onClose?: () => void;
}

export function SeatSelectionWindow({
  room,
  user,
  mySeatIndex,
  selectedBet,
  isModal = false,
  onSelectSeat,
  onSelectBet,
  onStartPlay,
  onSpectate,
  onOpenAuth,
  onOpenCashier,
  onOpenPaytable,
  onOpenOperator,
  onOpenSuperAdmin,
  onOpenCloudTrophies,
  onClose,
}: SeatSelectionWindowProps) {
  const { t } = useLanguage();
  const layouts = getSeatLayouts(room.seatCapacity);
  const occupiedCount = room.seats.filter((s) => s.occupied).length;
  const openCount = Math.max(0, room.seatCapacity - occupiedCount);
  const canStartPlay = Boolean(user && mySeatIndex !== null);

  return (
    <div
      className={
        isModal
          ? 'fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 p-2.5'
          : 'flex-1 w-full max-w-md mx-auto px-3 py-3 flex flex-col justify-start'
      }
    >
      <div
        className={`w-full overflow-hidden rounded-2xl border border-amber-500/30 bg-[#091426] shadow-2xl flex flex-col ${
          isModal ? 'max-w-md max-h-[92dvh]' : ''
        }`}
      >
        {/* Window Header */}
        <div className="relative border-b border-slate-800 px-4 py-3.5 flex items-start justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/assets/aistudio/Alpah_fish_game_logo_283e47b3.png"
              alt={t.brandName}
              className="w-12 h-12 rounded-full border border-amber-400/70 shadow-md object-cover shrink-0"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 mb-0.5">
                <span className="font-semibold text-amber-300">
                  {t.brandName} · {t.mobileOnlyBadge}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {openCount}/{room.seatCapacity} {t.openWord}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {t.holdWord} {room.holdPercentage}%
                </span>
              </div>
              <h1 className="font-display text-base sm:text-lg font-bold text-white leading-snug">
                {t.seatHeaderTitle}
              </h1>
              <p className="mt-0.5 text-xs text-slate-400 truncate">
                {t.seatHeaderSteps}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isModal && <LanguageToggle compact />}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label={t.closeSeatWindowAria}
                className="rounded-lg min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:bg-slate-800 hover:text-white transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-3.5 space-y-4 flex-1 overflow-y-auto">
          {/* Player Wallet / Auth Box */}
          <div className="rounded-xl border border-slate-800 bg-[#050c18]/90 p-3.5 flex flex-col gap-3">
            {user ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-400">{t.signedInAs}</div>
                    <div className="text-sm font-bold text-white truncate">
                      {user.displayName}{' '}
                      <span className="font-mono-tabular text-xs font-normal text-slate-400">
                        ({user.phoneNumber})
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-tabular text-sm font-bold text-emerald-300">
                      {user.balanceBirr.toLocaleString()} {t.birrUnit}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenCashier('deposit')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 min-h-[44px] text-xs font-bold text-slate-950 hover:bg-emerald-400 transition-colors"
                  >
                    <ArrowDownToLine className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.tabDeposit}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenCashier('withdraw')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 min-h-[44px] text-xs font-semibold text-slate-200 hover:border-amber-400 transition-colors"
                  >
                    <ArrowUpFromLine className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>{t.tabWithdraw}</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-2.5">
                <div>
                  <div className="text-sm font-bold text-white">{t.playerAccountRequired}</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {t.playerAccountDesc}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 min-h-[44px] text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>{t.signInRegister}</span>
                </button>
              </div>
            )}
          </div>

          {/* Step 1: Seat Selection Grid (Mobile 2-Column Thumb Grid) */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="text-xs font-semibold text-slate-200">
                {t.step1Title}
              </h2>
              <span className="text-xs font-mono-tabular text-amber-300">
                {mySeatIndex !== null ? t.seatReady(mySeatIndex + 1) : t.pickASeat}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {room.seats.map((seat) => {
                const layout = layouts[seat.seatIndex];
                const isMine = seat.seatIndex === mySeatIndex;
                const sideKey = layout ? layout.side : 'table';
                const sideLabel = t.sides[sideKey];
                const turretColor = layout?.color ?? '#fbbf24';

                return (
                  <div
                    key={seat.seatIndex}
                    className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 transition-colors ${
                      isMine
                        ? 'border-amber-400 bg-amber-500/12'
                        : seat.occupied
                          ? 'border-slate-700/90 bg-slate-900/75'
                          : 'border-slate-800 bg-[#061020] hover:border-amber-500/50'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/30"
                            style={{ backgroundColor: turretColor }}
                          />
                          <span className="text-xs font-bold text-white truncate">
                            {t.seatWord} {seat.seatIndex + 1}
                          </span>
                        </div>
                        <span className="text-[10px] font-medium capitalize text-slate-400 shrink-0">
                          {sideLabel}
                        </span>
                      </div>

                      {seat.occupied ? (
                        <div className="mt-2 space-y-1">
                          <div className="text-xs font-bold text-white truncate">
                            {seat.displayName} {isMine ? t.youTag : ''}
                          </div>
                          <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                            <span className="text-emerald-300">
                              {seat.balanceBirr.toLocaleString()} {t.birrUnit}
                            </span>
                            <span className="text-amber-300">{seat.betLevel} {t.birrUnit}</span>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-2">
                          <div className="text-xs font-semibold text-emerald-300">{t.openSeat}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                            {layout?.label ?? 'Turret'}
                          </div>
                        </div>
                      )}
                    </div>

                    {isMine ? (
                      <div className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-400 bg-amber-500/20 px-2.5 py-2 text-xs font-bold text-amber-200">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{t.seatTaken}</span>
                      </div>
                    ) : !seat.occupied ? (
                      <button
                        type="button"
                        onClick={() => onSelectSeat(seat.seatIndex)}
                        className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-500/15 px-2.5 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500 hover:text-slate-950 transition-colors"
                      >
                        <Crosshair className="w-3.5 h-3.5 shrink-0" />
                        <span>{user ? t.takeSeat : t.signInShort}</span>
                      </button>
                    ) : (
                      <div className="min-h-[44px] flex items-center justify-center rounded-lg border border-slate-800 bg-slate-950/60 text-xs font-medium text-slate-500">
                        {t.occupied}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Step 2 & Step 3: Even-Number Shot Price (2 – 100 Birr) + Start Play CTA */}
          <div className="rounded-xl border border-amber-500/35 bg-[#050c18]/95 p-3.5 flex flex-col gap-3.5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold text-slate-200">
                  {t.step2Title}
                </h2>
                <span className="font-mono-tabular text-xs font-bold text-emerald-300">
                  {selectedBet} {t.birrUnit}
                </span>
              </div>

              {/* Direct Even Stepper (-2 / +2 Birr) + Even Slider */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={selectedBet <= MIN_SHOT_BIRR}
                  onClick={() =>
                    onSelectBet(normalizeBetLevel(selectedBet - SHOT_STEP_BIRR))
                  }
                  aria-label={t.decreaseBetAria}
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400 disabled:opacity-40 transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <div className="flex-1 flex flex-col gap-1 px-1">
                  <input
                    type="range"
                    min={MIN_SHOT_BIRR}
                    max={MAX_SHOT_BIRR}
                    step={SHOT_STEP_BIRR}
                    value={normalizeBetLevel(selectedBet)}
                    onChange={(e) => onSelectBet(normalizeBetLevel(e.target.value))}
                    aria-label={t.step2Title}
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                  <div className="text-[10px] text-center text-slate-400">
                    {t.evenNumbersHint}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={selectedBet >= MAX_SHOT_BIRR}
                  onClick={() =>
                    onSelectBet(normalizeBetLevel(selectedBet + SHOT_STEP_BIRR))
                  }
                  aria-label={t.increaseBetAria}
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400 disabled:opacity-40 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {BET_PRESETS.map((bet) => {
                  const active = selectedBet === bet;
                  return (
                    <button
                      key={bet}
                      type="button"
                      onClick={() => onSelectBet(bet)}
                      className={`min-h-[42px] rounded-lg border px-2 py-2 font-mono-tabular text-xs font-bold transition-colors ${
                        active
                          ? 'border-amber-400 bg-amber-500 text-slate-950 shadow-lg'
                          : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400/60'
                      }`}
                    >
                      {bet} {t.birrUnit}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                disabled={!canStartPlay}
                onClick={onStartPlay}
                className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-base font-bold text-slate-950 shadow-xl hover:bg-amber-400 active:scale-[0.98] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>{t.startPlay}</span>
              </button>
              <span className="text-[11px] text-center text-slate-400">
                {canStartPlay
                  ? t.readyOnSeat(mySeatIndex! + 1, selectedBet)
                  : user
                    ? t.takeOpenSeatPrompt
                    : t.signInSeatPrompt}
              </span>
            </div>
          </div>

          {/* Secondary Lobby Footer Actions */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80">
            <button
              type="button"
              onClick={onOpenPaytable}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 min-h-[44px] text-xs font-medium text-slate-200 hover:border-slate-500 transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>{t.fishGuide}</span>
            </button>
            <button
              type="button"
              onClick={onOpenOperator}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 min-h-[44px] text-xs font-medium text-slate-200 hover:border-slate-500 transition-colors"
            >
              <Sliders className="w-3.5 h-3.5 shrink-0" />
              <span>{t.holdControls}</span>
            </button>
            <button
              type="button"
              onClick={onOpenSuperAdmin}
              className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-950/40 px-4 min-h-[44px] text-xs font-bold text-rose-300 hover:bg-rose-900/50 transition-colors"
            >
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>Super Admin Master Portal</span>
            </button>
            <button
              type="button"
              onClick={onOpenCloudTrophies}
              className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/45 bg-amber-500/12 px-4 min-h-[44px] text-xs font-bold text-amber-300 hover:border-amber-400 transition-colors"
            >
              <Trophy className="w-3.5 h-3.5 shrink-0" />
              <span>{t.cloudTrophiesBtn}</span>
            </button>
            <button
              type="button"
              onClick={onSpectate}
              className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-4 min-h-[44px] text-xs font-semibold text-slate-200 hover:border-amber-400 transition-colors"
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>{t.watchWithoutSeat}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
