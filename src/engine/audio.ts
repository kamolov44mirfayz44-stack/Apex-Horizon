class RacingAudioEngine {
  private ctx: AudioContext | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private nitroGain: GainNode | null = null;
  private tireGain: GainNode | null = null;
  private muted = false;
  private running = false;

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(m ? 0 : 0.11, this.ctx.currentTime, 0.05);
    }
    if (m && this.nitroGain && this.ctx) {
      this.nitroGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
    }
    if (m && this.tireGain && this.ctx) {
      this.tireGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public start() {
    if (this.running) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }

      const master = this.ctx.createGain();
      master.gain.value = 0.35;
      master.connect(this.ctx.destination);

      // Engine rumble (dual detuned sawtooth + triangle through lowpass)
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 260;
      this.engineFilter.Q.value = 3.2;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = this.muted ? 0 : 0.11;

      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc1.frequency.value = 55;

      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'triangle';
      this.engineOsc2.frequency.value = 110;

      this.engineOsc1.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(master);

      this.engineOsc1.start();
      this.engineOsc2.start();

      // White noise buffer for Nitro + Tire screech
      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      // Nitro jet layer
      const nitroSrc = this.ctx.createBufferSource();
      nitroSrc.buffer = noiseBuffer;
      nitroSrc.loop = true;
      const nitroFilter = this.ctx.createBiquadFilter();
      nitroFilter.type = 'bandpass';
      nitroFilter.frequency.value = 950;
      nitroFilter.Q.value = 0.8;
      this.nitroGain = this.ctx.createGain();
      this.nitroGain.gain.value = 0;
      nitroSrc.connect(nitroFilter);
      nitroFilter.connect(this.nitroGain);
      this.nitroGain.connect(master);
      nitroSrc.start();

      // Tire screech layer
      const tireSrc = this.ctx.createBufferSource();
      tireSrc.buffer = noiseBuffer;
      tireSrc.loop = true;
      const tireFilter = this.ctx.createBiquadFilter();
      tireFilter.type = 'bandpass';
      tireFilter.frequency.value = 1750;
      tireFilter.Q.value = 6.5;
      this.tireGain = this.ctx.createGain();
      this.tireGain.gain.value = 0;
      tireSrc.connect(tireFilter);
      tireFilter.connect(this.tireGain);
      this.tireGain.connect(master);
      tireSrc.start();

      this.running = true;
    } catch {
      // Ignore audio errors when blocked by browser autoplay policy
    }
  }

  public update(rpmRatio: number, isNitro: boolean, driftIntensity: number) {
    if (!this.running || !this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineFilter) return;
    const now = this.ctx.currentTime;
    if (this.muted) return;

    const clampedRpm = Math.max(0.1, Math.min(1.25, rpmRatio));
    const baseFreq = 46 + clampedRpm * 135 + (isNitro ? 28 : 0);

    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.04);
    this.engineFilter.frequency.setTargetAtTime(220 + clampedRpm * 920 + (isNitro ? 420 : 0), now, 0.05);

    if (this.nitroGain) {
      this.nitroGain.gain.setTargetAtTime(isNitro ? 0.16 : 0, now, 0.05);
    }
    if (this.tireGain) {
      const screech = Math.max(0, Math.min(0.1, driftIntensity * 0.11));
      this.tireGain.gain.setTargetAtTime(screech, now, 0.04);
    }
  }

  public playBeep(high = false) {
    if (this.muted) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') void this.ctx.resume();

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = high ? 880 : 440;
      gain.gain.setValueAtTime(0.16, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + (high ? 0.35 : 0.18));
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + (high ? 0.36 : 0.2));
    } catch {
      // ignore
    }
  }

  public playCrash(intensity = 1) {
    if (this.muted) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') void this.ctx.resume();

      const now = this.ctx.currentTime;
      const vol = Math.min(0.42, 0.18 + intensity * 0.2);

      // Low-end impact thud
      const osc = this.ctx.createOscillator();
      const thudGain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);
      thudGain.gain.setValueAtTime(vol, now);
      thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(thudGain);
      thudGain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.34);

      // Metallic crunch burst
      const len = Math.floor(this.ctx.sampleRate * 0.28);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 680;
      filter.Q.value = 0.9;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(vol * 0.85, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.ctx.destination);
      noise.start(now);
    } catch {
      // ignore
    }
  }

  public playSiren() {
    if (this.muted) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') void this.ctx.resume();

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.linearRampToValueAtTime(980, now + 0.22);
      osc.frequency.linearRampToValueAtTime(660, now + 0.44);
      osc.frequency.linearRampToValueAtTime(980, now + 0.66);
      osc.frequency.linearRampToValueAtTime(660, now + 0.88);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.92);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.95);
    } catch {
      // ignore
    }
  }

  public playCrowdCheer() {
    if (this.muted) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') void this.ctx.resume();

      const now = this.ctx.currentTime;
      const dur = 1.6;
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const src = this.ctx.createBufferSource();
      src.buffer = buf;

      const bandpass = this.ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(520, now);
      bandpass.frequency.linearRampToValueAtTime(860, now + 0.65);
      bandpass.frequency.linearRampToValueAtTime(480, now + dur);
      bandpass.Q.value = 1.4;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.085, now + 0.28);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.95);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(bandpass);
      bandpass.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + dur + 0.05);
    } catch {
      // ignore
    }
  }

  public stop() {
    this.running = false;
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
    } catch {
      // ignore
    }
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.nitroGain = null;
    this.tireGain = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export const racingAudio = new RacingAudioEngine();
