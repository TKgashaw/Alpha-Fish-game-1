export interface AudioVolumes {
  music: number;
  weaponFire: number;
  coinWins: number;
}

export interface AudioSettings {
  muted: boolean;
  volumes: AudioVolumes;
}

export const DEFAULT_AUDIO_VOLUMES: AudioVolumes = {
  music: 0.65,
  weaponFire: 0.8,
  coinWins: 0.85,
};

const AUDIO_SETTINGS_KEY = 'alpha_treasure_audio_settings';
const AMBIENT_MAX_GAIN = 0.075;

function clampVolume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

function loadStoredSettings(): AudioSettings {
  const defaults: AudioSettings = {
    muted: false,
    volumes: { ...DEFAULT_AUDIO_VOLUMES },
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(AUDIO_SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<{
      muted: unknown;
      volumes: Partial<Record<keyof AudioVolumes, unknown>>;
    }>;
    return {
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : defaults.muted,
      volumes: {
        music: clampVolume(parsed.volumes?.music, DEFAULT_AUDIO_VOLUMES.music),
        weaponFire: clampVolume(parsed.volumes?.weaponFire, DEFAULT_AUDIO_VOLUMES.weaponFire),
        coinWins: clampVolume(parsed.volumes?.coinWins, DEFAULT_AUDIO_VOLUMES.coinWins),
      },
    };
  } catch {
    return defaults;
  }
}

class ArcadeSoundEngine {
  private ctx: AudioContext | null = null;
  private _muted = false;
  private volumes: AudioVolumes = { ...DEFAULT_AUDIO_VOLUMES };
  private ambientGain: GainNode | null = null;
  private ambientOscs: (OscillatorNode | GainNode)[] = [];
  private isAmbientRunning = false;
  private wantsAmbient = false;
  private externalMusicActive = true;

  constructor() {
    const stored = loadStoredSettings();
    this._muted = stored.muted;
    this.volumes = stored.volumes;
  }

  public get muted(): boolean {
    return this._muted;
  }

  public set muted(val: boolean) {
    this.setMuted(val);
  }

  private persist() {
    if (typeof window === 'undefined') return;
    try {
      const payload: AudioSettings = {
        muted: this._muted,
        volumes: { ...this.volumes },
      };
      window.localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage failure
    }
  }

  public getSettings(): AudioSettings {
    return {
      muted: this._muted,
      volumes: { ...this.volumes },
    };
  }

  public getVolumes(): AudioVolumes {
    return { ...this.volumes };
  }

  public setExternalMusicActive(active: boolean) {
    this.externalMusicActive = active;
    if (active) {
      if (this.isAmbientRunning) {
        this.stopAmbientNodesOnly();
      }
    } else if (this.wantsAmbient && !this._muted && this.volumes.music > 0) {
      this.startAmbient();
    }
  }

  public setMuted(muted: boolean) {
    this._muted = Boolean(muted);
    this.persist();
    if (this.externalMusicActive) {
      this.updateAmbientGain();
      return;
    }
    if (this._muted) {
      this.updateAmbientGain();
    } else {
      if (this.wantsAmbient && this.volumes.music > 0) {
        if (!this.isAmbientRunning) {
          this.startAmbient();
        } else {
          this.updateAmbientGain();
        }
      } else {
        this.updateAmbientGain();
      }
    }
  }

  public setVolumes(partial: Partial<AudioVolumes>) {
    if (partial.music !== undefined) {
      this.volumes.music = clampVolume(partial.music, this.volumes.music);
    }
    if (partial.weaponFire !== undefined) {
      this.volumes.weaponFire = clampVolume(partial.weaponFire, this.volumes.weaponFire);
    }
    if (partial.coinWins !== undefined) {
      this.volumes.coinWins = clampVolume(partial.coinWins, this.volumes.coinWins);
    }
    this.persist();

    if (partial.music !== undefined) {
      if (this.externalMusicActive) {
        if (this.volumes.music > 0) {
          this.wantsAmbient = true;
        }
        return;
      }
      if (!this._muted && this.volumes.music > 0) {
        this.wantsAmbient = true;
        if (!this.isAmbientRunning) {
          this.startAmbient();
        } else {
          this.updateAmbientGain();
        }
      } else {
        this.updateAmbientGain();
      }
    }
  }

  public resetSettings(): AudioSettings {
    this._muted = false;
    this.volumes = { ...DEFAULT_AUDIO_VOLUMES };
    this.persist();
    if (this.wantsAmbient) {
      if (!this.isAmbientRunning) {
        this.startAmbient();
      } else {
        this.updateAmbientGain();
      }
    } else {
      this.updateAmbientGain();
    }
    return this.getSettings();
  }

  private getTargetAmbientGain(): number {
    if (this._muted || this.volumes.music <= 0) return 0;
    return this.volumes.music * AMBIENT_MAX_GAIN;
  }

  private updateAmbientGain() {
    if (!this.ctx || !this.ambientGain) return;
    try {
      const target = this.getTargetAmbientGain();
      this.ambientGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
      if (this.ctx.state === 'suspended' && target > 0) {
        void this.ctx.resume().catch(() => {});
      }
    } catch {}
  }

  private ensureContext(ignoreMute = false): AudioContext | null {
    if (!ignoreMute && this._muted) return null;
    try {
      if (!this.ctx && typeof window !== 'undefined') {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private getChannelGain(base: number, channel: keyof AudioVolumes): number | null {
    if (this._muted) return null;
    const scale = this.volumes[channel];
    if (scale <= 0) return null;
    return base * scale;
  }

  private getUiGain(base: number): number | null {
    if (this._muted) return null;
    const scale = Math.max(this.volumes.weaponFire, this.volumes.coinWins);
    if (scale <= 0) return null;
    return base * scale;
  }

  public startAmbient() {
    this.wantsAmbient = true;
    if (this.externalMusicActive) {
      if (this.isAmbientRunning) {
        this.stopAmbientNodesOnly();
      }
      return;
    }
    if (this._muted || this.volumes.music <= 0) return;
    if (this.isAmbientRunning) {
      this.updateAmbientGain();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      this.isAmbientRunning = true;
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0, ctx.currentTime);
      masterGain.gain.setTargetAtTime(this.getTargetAmbientGain(), ctx.currentTime, 0.15);
      masterGain.connect(ctx.destination);
      this.ambientGain = masterGain;

      // Soothing deep underwater ambient drone & bubble pads (F2, C3, G3, C4)
      [87.31, 130.81, 196.0, 261.63].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const gain = ctx.createGain();

        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, ctx.currentTime);

        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(0.12 + idx * 0.03, ctx.currentTime);
        lfoGain.gain.setValueAtTime(3.5, ctx.currentTime);
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);

        gain.gain.setValueAtTime(idx === 0 ? 0.28 : 0.18, ctx.currentTime);

        osc.connect(gain);
        gain.connect(masterGain);

        osc.start();
        lfo.start();
        this.ambientOscs.push(osc, lfo, lfoGain, gain);
      });
    } catch {
      this.isAmbientRunning = false;
    }
  }

  private stopAmbientNodesOnly() {
    this.isAmbientRunning = false;
    try {
      for (const node of this.ambientOscs) {
        try {
          if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
            (node as OscillatorNode).stop();
          }
          if ('disconnect' in node) {
            node.disconnect();
          }
        } catch {}
      }
      this.ambientOscs = [];
      if (this.ambientGain) {
        this.ambientGain.disconnect();
        this.ambientGain = null;
      }
    } catch {}
  }

  public stopAmbient() {
    this.wantsAmbient = false;
    this.stopAmbientNodesOnly();
  }

  public previewWeaponFire() {
    this.playShot(20);
  }

  public previewCoinWin() {
    this.playCoinBurst(true);
  }

  public playClick() {
    const level = this.getUiGain(0.06);
    if (level === null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(580, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.04);
      gain.gain.setValueAtTime(level, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    } catch {}
  }

  public playShot(betLevel: number) {
    const level = this.getChannelGain(0.09, 'weaponFire');
    if (level === null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = betLevel >= 100 ? 'sawtooth' : 'triangle';
      const baseFreq = betLevel >= 100 ? 340 : 480;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.09);

      gain.gain.setValueAtTime(level, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.095);
    } catch {}
  }

  public playHit() {
    const level = this.getChannelGain(0.045, 'weaponFire');
    if (level === null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.035);
      gain.gain.setValueAtTime(level, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.045);
    } catch {}
  }

  public playCoinBurst(isBig = false) {
    const level = this.getChannelGain(0.1, 'coinWins');
    if (level === null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const notes = isBig
        ? [587.33, 739.99, 880, 1174.66, 1479.98, 1760]
        : [880, 1174.66, 1318.51, 1760];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t = now + idx * 0.045;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(level, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.17);
      });
    } catch {}
  }

  public playJackpot() {
    const level = this.getChannelGain(0.12, 'coinWins');
    if (level === null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const arpeggio = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0];
      arpeggio.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const t = now + idx * 0.075;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(level, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.38);
      });
    } catch {}
  }

  public playBossAlert() {
    const level = this.getChannelGain(0.06, 'coinWins');
    if (level === null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      [146.83, 220, 293.66, 440].forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(level, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.76);
      });
    } catch {}
  }

  public playWheelTick() {
    const level = this.getChannelGain(0.04, 'coinWins');
    if (level === null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(640, now);
      gain.gain.setValueAtTime(level, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.035);
    } catch {}
  }

  public playUpgrade() {
    const level = this.getChannelGain(0.07, 'weaponFire');
    if (level === null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      [440, 660, 880].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t = now + idx * 0.045;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(level, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.13);
      });
    } catch {}
  }

  public playError() {
    const level = this.getUiGain(0.07);
    if (level === null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.setValueAtTime(110, now + 0.08);
      gain.gain.setValueAtTime(level, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.21);
    } catch {}
  }
}

export const soundFx = new ArcadeSoundEngine();
