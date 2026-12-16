import { WeaponId } from '../types/game';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private volume = 0.65;

  private ensureCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.01);
    }
  }

  public playShoot(weapon: WeaponId, distanceAtten = 1.0) {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const gainScale = Math.max(0.05, Math.min(1, distanceAtten));

    if (
      weapon === 'katana' ||
      weapon === 'karambit' ||
      weapon === 'scythe' ||
      weapon === 'waraxe' ||
      weapon === 'shield' ||
      weapon === 'shuriken'
    ) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(
        weapon === 'karambit' || weapon === 'shuriken'
          ? 2100
          : weapon === 'waraxe' || weapon === 'shield'
          ? 650
          : 1200,
        now
      );
      filter.frequency.exponentialRampToValueAtTime(260, now + 0.14);
      filter.Q.value = 1.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.38 * gainScale, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      noise.connect(filter).connect(g).connect(this.masterGain);
      noise.start(now);
      noise.stop(now + 0.17);
      return;
    }

    if (weapon === 'bow') {
      // Crisp bowstring twang + arrow whoosh
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.16);
      g.gain.setValueAtTime(0.28 * gainScale, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.19);
      return;
    }

    if (weapon === 'paintball') {
      // Pneumatic paintball marker pop
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.06);
      g.gain.setValueAtTime(0.28 * gainScale, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(g).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.08);
      return;
    }

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    const noiseGain = ctx.createGain();

    if (weapon === 'sniper') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.24);
      oscGain.gain.setValueAtTime(0.45 * gainScale, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      filter.type = 'highpass';
      filter.frequency.setValueAtTime(650, now);
      noiseGain.gain.setValueAtTime(0.55 * gainScale, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    } else if (weapon === 'shawty') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(175, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.2);
      oscGain.gain.setValueAtTime(0.5 * gainScale, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, now);
      filter.frequency.exponentialRampToValueAtTime(380, now + 0.22);
      noiseGain.gain.setValueAtTime(0.5 * gainScale, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    } else if (weapon === 'rpg' || weapon === 'gl') {
      osc.type = weapon === 'gl' ? 'sine' : 'sawtooth';
      osc.frequency.setValueAtTime(weapon === 'gl' ? 165 : 140, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.25);
      oscGain.gain.setValueAtTime(0.45 * gainScale, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(weapon === 'gl' ? 620 : 900, now);
      filter.frequency.exponentialRampToValueAtTime(240, now + 0.3);
      noiseGain.gain.setValueAtTime(0.38 * gainScale, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    } else if (weapon === 'smg' || weapon === 'uzi') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(weapon === 'uzi' ? 290 : 240, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.055);
      oscGain.gain.setValueAtTime(0.2 * gainScale, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2250, now);
      noiseGain.gain.setValueAtTime(0.25 * gainScale, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    } else if (weapon === 'minigun') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.05);
      oscGain.gain.setValueAtTime(0.22 * gainScale, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1750, now);
      noiseGain.gain.setValueAtTime(0.28 * gainScale, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    } else if (weapon === 'revolver' || weapon === 'deagle') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(weapon === 'deagle' ? 245 : 265, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
      oscGain.gain.setValueAtTime(0.44 * gainScale, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1650, now);
      noiseGain.gain.setValueAtTime(0.45 * gainScale, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    } else if (weapon === 'pistol') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(310, now);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.085);
      oscGain.gain.setValueAtTime(0.32 * gainScale, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2200, now);
      noiseGain.gain.setValueAtTime(0.34 * gainScale, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    } else if (weapon === 'burst' || weapon === 'lmg' || weapon === 'scar') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(
        weapon === 'lmg' ? 165 : weapon === 'scar' ? 215 : 255,
        now
      );
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.095);
      oscGain.gain.setValueAtTime(0.32 * gainScale, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(
        weapon === 'lmg' ? 1400 : weapon === 'scar' ? 1650 : 1950,
        now
      );
      noiseGain.gain.setValueAtTime(0.35 * gainScale, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    } else {
      // AK-47
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.105);
      oscGain.gain.setValueAtTime(0.36 * gainScale, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1550, now);
      noiseGain.gain.setValueAtTime(0.38 * gainScale, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    }

    osc.connect(oscGain).connect(this.masterGain);
    noise.connect(filter).connect(noiseGain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.36);
    noise.start(now);
    noise.stop(now + 0.36);
  }

  public playShieldBlock() {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1150, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.09);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playBounce() {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.06);
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playHitMarker(headshot: boolean) {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = headshot ? 'sine' : 'triangle';
    if (headshot) {
      osc.frequency.setValueAtTime(1580, now);
      osc.frequency.exponentialRampToValueAtTime(2380, now + 0.065);
      g.gain.setValueAtTime(0.34, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    } else {
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.045);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    }
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playExplosion(distanceAtten = 1.0) {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const s = Math.max(0.08, Math.min(1, distanceAtten));

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(850, now);
    filter.frequency.exponentialRampToValueAtTime(85, now + 0.55);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.65 * s, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

    noise.connect(filter).connect(g).connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.62);
  }

  public playSlide() {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(920, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.28);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    noise.connect(filter).connect(g).connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.32);
  }

  public playReload() {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.setValueAtTime(640, now + 0.08);
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playPickup() {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.setValueAtTime(783.99, now + 0.07);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playCoin() {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(987.77, now);
    osc.frequency.setValueAtTime(1318.51, now + 0.055);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playJumpPad() {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.22);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(filter).connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);

    const chime = ctx.createOscillator();
    const cg = ctx.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(587.33, now + 0.04);
    chime.frequency.exponentialRampToValueAtTime(1174.66, now + 0.2);
    cg.gain.setValueAtTime(0.16, now + 0.04);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    chime.connect(cg).connect(this.masterGain);
    chime.start(now + 0.04);
    chime.stop(now + 0.27);
  }

  public playPurchase() {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);
      g.gain.setValueAtTime(0.2, now + idx * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.22);
      osc.connect(g).connect(this.masterGain!);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.24);
    });
  }

  public playElimination() {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.setValueAtTime(880, now + 0.06);
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playPlayerDeath() {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.22);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playDash() {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(380, now + 0.22);
    filter.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    noise.connect(filter).connect(g).connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.25);

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.16);
    og.gain.setValueAtTime(0.22, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(og).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playSlam() {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.34);
    og.gain.setValueAtTime(0.55, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(og).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playInspect() {
    this.playInspectCue('bolt');
  }

  public playInspectCue(
    cue:
      | 'bolt'
      | 'mag'
      | 'cylinder'
      | 'blade'
      | 'whoosh'
      | 'spin'
      | 'knock'
      | 'string'
      | 'shake'
  ) {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    switch (cue) {
      case 'bolt': {
        // Crisp metallic slide / charging-handle clack
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(760, now);
        osc.frequency.exponentialRampToValueAtTime(1240, now + 0.045);
        g.gain.setValueAtTime(0.13, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        osc.connect(g).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.08);
        break;
      }
      case 'mag': {
        // Tactile polymer/steel magazine tap / selector click
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(210, now + 0.035);
        g.gain.setValueAtTime(0.09, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        osc.connect(g).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.05);
        break;
      }
      case 'cylinder': {
        // Rapid revolver / grenade-drum metallic ratchet ticks
        for (let i = 0; i < 4; i++) {
          const t = now + i * 0.036;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(1450 + i * 110, t);
          osc.frequency.exponentialRampToValueAtTime(880, t + 0.02);
          g.gain.setValueAtTime(0.085, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.026);
          osc.connect(g).connect(this.masterGain);
          osc.start(t);
          osc.stop(t + 0.03);
        }
        break;
      }
      case 'blade': {
        // Shimmering high-frequency steel edge gleam
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(2200, now);
        osc.frequency.exponentialRampToValueAtTime(3450, now + 0.14);
        g.gain.setValueAtTime(0.07, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        osc.connect(g).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.2);
        break;
      }
      case 'whoosh': {
        // Weighted air swoosh for spins & tosses
        const len = Math.floor(ctx.sampleRate * 0.16);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(520, now);
        filter.frequency.exponentialRampToValueAtTime(1350, now + 0.08);
        filter.frequency.exponentialRampToValueAtTime(380, now + 0.16);
        filter.Q.value = 1.6;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.18, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        src.connect(filter).connect(g).connect(this.masterGain);
        src.start(now);
        break;
      }
      case 'spin': {
        // Mechanical rotary barrel / ninja-star whir
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(310, now + 0.18);
        osc.frequency.exponentialRampToValueAtTime(160, now + 0.34);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 640;
        g.gain.setValueAtTime(0.08, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.connect(filter).connect(g).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.36);
        break;
      }
      case 'knock': {
        // Hollow ballistic shield / rocket warhead knock thud
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(210, now);
        osc.frequency.exponentialRampToValueAtTime(86, now + 0.08);
        g.gain.setValueAtTime(0.22, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
        osc.connect(g).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.1);
        break;
      }
      case 'string': {
        // Taut bowstring draw-creak & soft twang
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(185, now);
        osc.frequency.exponentialRampToValueAtTime(295, now + 0.16);
        g.gain.setValueAtTime(0.11, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        osc.connect(g).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.2);
        break;
      }
      case 'shake': {
        // Paintball hopper / smoke canister dry rattle
        for (let i = 0; i < 3; i++) {
          const t = now + i * 0.045;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(920 + (i % 2) * 240, t);
          osc.frequency.exponentialRampToValueAtTime(520, t + 0.024);
          g.gain.setValueAtTime(0.075, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
          osc.connect(g).connect(this.masterGain);
          osc.start(t);
          osc.stop(t + 0.035);
        }
        break;
      }
    }
  }
}

export const soundEngine = new SoundEngine();
