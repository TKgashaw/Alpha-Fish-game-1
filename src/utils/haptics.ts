class MobileHapticsEngine {
  public enabled = true;
  private lastShotAt = 0;
  private protectUntil = 0;

  private vibrate(pattern: number | number[]) {
    if (!this.enabled) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore browsers or WebViews that block vibration without prior gesture
    }
  }

  public onCannonFire(betLevel: number, isOverdrive = false) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now < this.protectUntil) return;
    if (now - this.lastShotAt < 85) return;
    this.lastShotAt = now;

    const duration = isOverdrive || betLevel >= 50 ? 28 : betLevel >= 10 ? 20 : 14;
    this.vibrate(duration);
  }

  public onBigFishKill(options: { multiplier: number; isBoss?: boolean; isSpecial?: boolean }) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (options.isBoss || options.multiplier >= 200) {
      this.protectUntil = now + 460;
      this.vibrate([70, 45, 110, 45, 160]);
      return;
    }

    if (options.isSpecial || options.multiplier >= 20) {
      this.protectUntil = now + 200;
      this.vibrate([45, 35, 85]);
    }
  }

  public cancel() {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    try {
      navigator.vibrate(0);
    } catch {
      // ignore
    }
  }
}

export const haptics = new MobileHapticsEngine();
