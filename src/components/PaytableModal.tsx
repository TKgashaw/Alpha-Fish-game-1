import React from 'react';
import { X } from 'lucide-react';
import { useLanguage } from '../i18n/translations';
import { FISH_SPECIES } from '../shared/gameCatalog';

interface PaytableModalProps {
  onClose: () => void;
}

export function PaytableModal({ onClose }: PaytableModalProps) {
  const { t } = useLanguage();
  const allSpecies = Object.values(FISH_SPECIES);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 p-2.5 sm:p-4">
      <div className="w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden rounded-xl border border-amber-500/30 bg-[#091426] shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-3 sm:px-6 sm:py-4 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-xl font-bold text-amber-300 truncate">
              {t.paytableTitle}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {t.paytableSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closePaytableAria}
            className="rounded-lg min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:bg-slate-800 hover:text-white transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 flex-1 overflow-y-auto space-y-5 sm:space-y-6">
          {/* Boss Spotlight */}
          <div className="flex items-center gap-4 rounded-xl border border-amber-500/40 bg-slate-900/85 p-4">
            <img
              src="/src/assets/images/boss_golden_dragon_1797359663701.jpg"
              alt={t.bossName}
              referrerPolicy="no-referrer"
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-lg object-cover shrink-0 border border-amber-400/50"
            />
            <div>
              <div className="font-display text-base sm:text-lg font-bold text-amber-300">
                {t.bossName}
              </div>
              <div className="font-mono-tabular text-sm font-bold text-white mt-0.5">
                {t.bossPayoutDesc}
              </div>
              <p className="text-xs text-slate-300 mt-1">
                {t.bossDetailDesc}
              </p>
            </div>
          </div>

          {/* All Species Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {allSpecies
              .filter((s) => s.tier !== 'boss')
              .map((sp) => (
                <div
                  key={sp.id}
                  className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: sp.primaryColor }}
                    />
                    <span className="font-mono-tabular text-sm font-bold text-amber-300">
                      {sp.multiplier}x
                    </span>
                  </div>
                  <div className="mt-2">
                    <div className="text-xs font-semibold text-white truncate">
                      {t.speciesNames[sp.id] ?? sp.name}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {sp.specialFeature === 'bomb'
                        ? t.specialFeatures.bomb
                        : sp.specialFeature === 'lightning'
                          ? t.specialFeatures.lightning
                          : sp.specialFeature === 'chest_bonus'
                            ? t.specialFeatures.chest_bonus
                            : sp.specialFeature === 'wheel_bonus'
                              ? t.specialFeatures.wheel_bonus
                              : t.tiers[sp.tier]}
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
