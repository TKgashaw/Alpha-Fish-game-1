import React, { useEffect } from 'react';
import { Coins, Crosshair, Music, Play, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { useLanguage } from '../i18n/translations';
import { soundFx, type AudioVolumes } from '../utils/soundFx';

interface AudioSettingsModalProps {
  muted: boolean;
  volumes: AudioVolumes;
  onToggleMute: () => void;
  onChangeVolume: (channel: keyof AudioVolumes, value: number) => void;
  onReset: () => void;
  onClose: () => void;
}

export function AudioSettingsModal({
  muted,
  volumes,
  onToggleMute,
  onChangeVolume,
  onReset,
  onClose,
}: AudioSettingsModalProps) {
  const { t } = useLanguage();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const musicPct = Math.round(volumes.music * 100);
  const weaponPct = Math.round(volumes.weaponFire * 100);
  const coinPct = Math.round(volumes.coinWins * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 p-3 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="audio-settings-title"
    >
      <div
        className="w-full max-w-md rounded-xl border border-amber-500/30 bg-[#091426] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-300">
              {muted ? <VolumeX className="h-4.5 w-4.5" /> : <Volume2 className="h-4.5 w-4.5" />}
            </div>
            <div className="min-w-0">
              <h2
                id="audio-settings-title"
                className="font-display text-sm sm:text-base font-bold text-amber-300 truncate"
              >
                {t.audioSettingsTitle}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400 leading-snug">
                {t.audioSettingsSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeAudioSettingsAria}
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-400 hover:border-slate-500 hover:text-white transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-3 p-4 sm:p-5">
          {/* Master Mute Row */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#050c18] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {muted ? (
                <VolumeX className="h-4 w-4 text-rose-400 shrink-0" />
              ) : (
                <Volume2 className="h-4 w-4 text-emerald-400 shrink-0" />
              )}
              <span className="text-xs sm:text-sm font-semibold text-slate-100 truncate">
                {t.masterAudioLabel}
              </span>
            </div>
            <button
              type="button"
              onClick={onToggleMute}
              aria-pressed={!muted}
              aria-label={muted ? t.unmuteAudio : t.muteAudio}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 min-h-[34px] text-xs font-bold transition-colors whitespace-nowrap ${
                muted
                  ? 'border-rose-500/45 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                  : 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
              }`}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              <span>{muted ? t.audioMutedState : t.audioEnabledState}</span>
            </button>
          </div>

          {muted && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200 leading-snug">
              {t.audioMutedNotice}
            </p>
          )}

          {/* Background Music Slider */}
          <div
            className={`rounded-xl border border-slate-800 bg-[#050c18] p-3.5 transition-opacity ${
              muted ? 'opacity-65' : ''
            }`}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <label
                htmlFor="slider-bg-music"
                className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-100 min-w-0"
              >
                <Music className="h-4 w-4 text-sky-400 shrink-0" />
                <span className="truncate">{t.bgMusicLabel}</span>
              </label>
              <span className="font-mono-tabular text-xs font-bold text-sky-300 shrink-0">
                {musicPct}%
              </span>
            </div>
            <input
              id="slider-bg-music"
              type="range"
              min={0}
              max={100}
              step={1}
              value={musicPct}
              aria-label={t.bgMusicLabel}
              aria-valuetext={`${musicPct}%`}
              onChange={(e) => onChangeVolume('music', Number(e.target.value) / 100)}
              className="h-2 w-full cursor-pointer rounded-lg bg-slate-800 accent-sky-400"
            />
            <p className="mt-1.5 text-[11px] text-slate-400 leading-snug">{t.bgMusicDesc}</p>
          </div>

          {/* Weapon Fire Slider */}
          <div
            className={`rounded-xl border border-slate-800 bg-[#050c18] p-3.5 transition-opacity ${
              muted ? 'opacity-65' : ''
            }`}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <label
                htmlFor="slider-weapon-fire"
                className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-100 min-w-0"
              >
                <Crosshair className="h-4 w-4 text-amber-400 shrink-0" />
                <span className="truncate">{t.weaponFireLabel}</span>
              </label>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={muted || weaponPct === 0}
                  onClick={() => soundFx.previewWeaponFire()}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
                >
                  <Play className="h-2.5 w-2.5 fill-current" />
                  <span>{t.testSoundBtn}</span>
                </button>
                <span className="font-mono-tabular w-9 text-right text-xs font-bold text-amber-300">
                  {weaponPct}%
                </span>
              </div>
            </div>
            <input
              id="slider-weapon-fire"
              type="range"
              min={0}
              max={100}
              step={1}
              value={weaponPct}
              aria-label={t.weaponFireLabel}
              aria-valuetext={`${weaponPct}%`}
              onChange={(e) => onChangeVolume('weaponFire', Number(e.target.value) / 100)}
              className="h-2 w-full cursor-pointer rounded-lg bg-slate-800 accent-amber-400"
            />
            <p className="mt-1.5 text-[11px] text-slate-400 leading-snug">{t.weaponFireDesc}</p>
          </div>

          {/* Coin Wins Slider */}
          <div
            className={`rounded-xl border border-slate-800 bg-[#050c18] p-3.5 transition-opacity ${
              muted ? 'opacity-65' : ''
            }`}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <label
                htmlFor="slider-coin-wins"
                className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-100 min-w-0"
              >
                <Coins className="h-4 w-4 text-emerald-400 shrink-0" />
                <span className="truncate">{t.coinWinsLabel}</span>
              </label>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={muted || coinPct === 0}
                  onClick={() => soundFx.previewCoinWin()}
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
                >
                  <Play className="h-2.5 w-2.5 fill-current" />
                  <span>{t.testSoundBtn}</span>
                </button>
                <span className="font-mono-tabular w-9 text-right text-xs font-bold text-emerald-300">
                  {coinPct}%
                </span>
              </div>
            </div>
            <input
              id="slider-coin-wins"
              type="range"
              min={0}
              max={100}
              step={1}
              value={coinPct}
              aria-label={t.coinWinsLabel}
              aria-valuetext={`${coinPct}%`}
              onChange={(e) => onChangeVolume('coinWins', Number(e.target.value) / 100)}
              className="h-2 w-full cursor-pointer rounded-lg bg-slate-800 accent-emerald-400"
            />
            <p className="mt-1.5 text-[11px] text-slate-400 leading-snug">{t.coinWinsDesc}</p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-800 bg-[#050c18]/70 px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 min-h-[38px] text-xs font-semibold text-slate-300 hover:border-slate-500 hover:text-white transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t.resetAudioDefaultsBtn}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-amber-500 px-5 min-h-[38px] text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors"
          >
            {t.doneBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
