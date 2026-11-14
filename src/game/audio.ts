export class SoundEngine {
  private ctx: AudioContext | null = null;
  public sfxMuted = false;
  public bgmMuted = false;
  public bgmVolume = 0.7;

  private bgmMasterGain: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private bgmStarted = false;
  private bgmStepTimer = 0;
  private bgmOscs: OscillatorNode[] = [];
  private bgmStepIndex = 0;

  private getEffectiveBgmGain(): number {
    return this.bgmMuted ? 0 : 0.2 * this.bgmVolume;
  }

  private ensureContext(): AudioContext | null {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Starts a looping low-pass filtered dark ambient combat BGM via Web Audio API.
   */
  public startAmbientBgm(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.bgmStarted) {
      this.bgmStarted = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 540;
      filter.Q.value = 2.8;

      const masterGain = ctx.createGain();
      masterGain.gain.value = this.getEffectiveBgmGain();

      filter.connect(masterGain);
      masterGain.connect(ctx.destination);

      this.bgmFilter = filter;
      this.bgmMasterGain = masterGain;

      // Slow LFO modulating low-pass cutoff for tense, breathing atmosphere
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.14;
      lfoGain.gain.value = 220;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
      this.bgmOscs.push(lfo);

      // Continuous low D-minor / Phrygian combat drone layers
      const droneFreqs = [
        { freq: 73.42, type: 'sawtooth' as OscillatorType, gain: 0.22 }, // D2
        { freq: 73.78, type: 'sawtooth' as OscillatorType, gain: 0.18 }, // Detuned D2
        { freq: 110.0, type: 'triangle' as OscillatorType, gain: 0.2 }, // A2
        { freq: 146.83, type: 'sine' as OscillatorType, gain: 0.16 }, // D3
      ];

      for (const layer of droneFreqs) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = layer.type;
        osc.frequency.value = layer.freq;
        g.gain.value = layer.gain;
        osc.connect(g);
        g.connect(filter);
        osc.start();
        this.bgmOscs.push(osc);
      }

      // Looping high-stakes ambient rhythmic pulse & Phrygian motif
      const motif = [146.83, 155.56, 174.61, 220.0, 174.61, 155.56, 130.81, 146.83];
      this.bgmStepTimer = window.setInterval(() => {
        if (!this.ctx || !this.bgmFilter || this.bgmMuted || this.bgmVolume <= 0 || this.ctx.state !== 'running') {
          return;
        }
        const now = this.ctx.currentTime;
        const step = this.bgmStepIndex % motif.length;
        this.bgmStepIndex++;

        // Filtered bass pulse on every second beat
        if (step % 2 === 0) {
          const bassOsc = this.ctx.createOscillator();
          const bassGain = this.ctx.createGain();
          bassOsc.type = 'triangle';
          bassOsc.frequency.setValueAtTime(73.42, now);
          bassOsc.frequency.exponentialRampToValueAtTime(55.0, now + 0.34);

          bassGain.gain.setValueAtTime(0.32, now);
          bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

          bassOsc.connect(bassGain);
          bassGain.connect(this.bgmFilter);
          bassOsc.start(now);
          bassOsc.stop(now + 0.38);
        }

        // Ethereal filtered motif note
        const noteOsc = this.ctx.createOscillator();
        const noteGain = this.ctx.createGain();
        noteOsc.type = 'sine';
        noteOsc.frequency.setValueAtTime(motif[step], now);
        noteGain.gain.setValueAtTime(0.001, now);
        noteGain.gain.linearRampToValueAtTime(0.16, now + 0.04);
        noteGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

        noteOsc.connect(noteGain);
        noteGain.connect(this.bgmFilter);
        noteOsc.start(now);
        noteOsc.stop(now + 0.44);
      }, 420);
    }
  }

  public setBgmMuted(muted: boolean): void {
    this.bgmMuted = muted;
    if (!muted) {
      this.startAmbientBgm();
    }
    if (this.ctx && this.bgmMasterGain) {
      this.bgmMasterGain.gain.setTargetAtTime(
        this.getEffectiveBgmGain(),
        this.ctx.currentTime,
        0.08,
      );
    }
  }

  public setBgmVolume(volume: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, volume));
    if (this.bgmVolume > 0 && !this.bgmMuted) {
      this.startAmbientBgm();
    }
    if (this.ctx && this.bgmMasterGain) {
      this.bgmMasterGain.gain.setTargetAtTime(
        this.getEffectiveBgmGain(),
        this.ctx.currentTime,
        0.06,
      );
    }
  }

  public setSfxMuted(muted: boolean): void {
    this.sfxMuted = muted;
  }

  public playSwordLaunch(batchSize: number): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = batchSize >= 36 ? 620 : batchSize >= 12 ? 740 : 860;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.14);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playLightningHit(isCrit: boolean): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isCrit ? 'sawtooth' : 'square';
    osc.frequency.setValueAtTime(isCrit ? 1180 : 780, now);
    osc.frequency.exponentialRampToValueAtTime(isCrit ? 190 : 140, now + 0.09);

    gain.gain.setValueAtTime(isCrit ? 0.07 : 0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playTimeLawCast(slowing: boolean): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    if (slowing) {
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.45);
    } else {
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.3);
    }

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  public playPlayerHit(): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.22);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playWaveClear(): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99, 1046.5];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.06, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public dispose(): void {
    clearInterval(this.bgmStepTimer);
    for (const osc of this.bgmOscs) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Ignore already stopped oscillators
      }
    }
    this.bgmOscs.length = 0;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
