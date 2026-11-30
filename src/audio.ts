// Procedural soundscape via Web Audio (no audio files): mountain wind (stronger on high, exposed
// ground), the Urubamba river far below (louder near the edges of the ridge), birdsong, settlement
// sounds in the living city, positional llama hums and masons' taps, footsteps that depend on the
// surface (stone / grass) and pace, and a closed, echoing room tone inside the chambers.
// Everything is randomised (no fixed loops). Environment sounds go through their own volume bus,
// separate from Killa's voice, and duck slightly while she speaks.
// Must be started from a user gesture (browser autoplay policy).

export class Ambience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  /** environment bus (wind, river, birds, village) */
  private env: GainNode | null = null;
  private windGain: GainNode | null = null;
  private riverGain: GainNode | null = null;
  private villageGain: GainNode | null = null;
  private roomGain: GainNode | null = null;
  private envLp: BiquadFilterNode | null = null;
  private echo: GainNode | null = null;
  private ambVol = 0.8;
  private ducked = false;
  private lx = 0; private ly = 0; private lz = 0; private lyaw = 0;
  private indoor = false;
  private murmurTimer = 3;
  // Milestone F: richer natural ambience
  private rustleGain: GainNode | null = null;
  private songTimer = 6;
  private insectTimer = 9;
  private raptorTimer = 70;
  private edge = 0;
  private high = 0;
  private noise: AudioBuffer | null = null;
  private birdTimer = 0;
  private fluteTimer = 4;
  private chiselTimer = 2;
  /** 15th-century settlement ambience (flute phrases, masons' chisels) */
  era = false;
  muted = false;

  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(ctx.destination);
    // environment bus -> lowpass (muffled indoors) -> master
    this.env = ctx.createGain();
    this.env.gain.value = this.ambVol;
    this.envLp = ctx.createBiquadFilter();
    this.envLp.type = 'lowpass';
    this.envLp.frequency.value = 18000;
    this.env.connect(this.envLp).connect(this.master);
    // short feedback echo for footsteps and taps inside stone chambers
    const dl = ctx.createDelay(1);
    dl.delayTime.value = 0.11;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const wet = ctx.createGain();
    wet.gain.value = 0;
    dl.connect(fb).connect(dl);
    dl.connect(wet).connect(this.master);
    this.echo = ctx.createGain();
    this.echo.connect(dl);
    this.echoWet = wet;

    // 2 seconds of white noise, looped
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // Wind: band-passed noise with slow gusting
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 380;
    bp.Q.value = 0.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.12;
    const windLevel = ctx.createGain();
    windLevel.gain.value = 1;
    this.windGain = windLevel;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.07;
    lfo.connect(lfoGain).connect(windGain.gain);
    const lfo2 = ctx.createOscillator();
    lfo2.frequency.value = 0.11;
    const lfo2Gain = ctx.createGain();
    lfo2Gain.gain.value = 160;
    lfo2.connect(lfo2Gain).connect(bp.frequency);
    src.connect(bp).connect(windGain).connect(windLevel).connect(this.env);
    src.start();
    lfo.start();
    lfo2.start();

    // River: low rumble + hiss, gently modulated
    const rsrc = ctx.createBufferSource();
    rsrc.buffer = this.noise;
    rsrc.loop = true;
    rsrc.playbackRate.value = 0.73; // detuned from the wind's noise loop
    const rlp = ctx.createBiquadFilter();
    rlp.type = 'lowpass';
    rlp.frequency.value = 700;
    const rhp = ctx.createBiquadFilter();
    rhp.type = 'highpass';
    rhp.frequency.value = 90;
    this.riverGain = ctx.createGain();
    this.riverGain.gain.value = 0.02;
    const rl = ctx.createOscillator();
    rl.frequency.value = 0.13;
    const rlg = ctx.createGain();
    rlg.gain.value = 120;
    rl.connect(rlg).connect(rlp.frequency);
    rsrc.connect(rhp).connect(rlp).connect(this.riverGain).connect(this.env);
    rsrc.start(0, 0.5);
    rl.start();

    // Village bed (only in the living city): warm, faint murmur of activity
    const vsrc = ctx.createBufferSource();
    vsrc.buffer = this.noise;
    vsrc.loop = true;
    vsrc.playbackRate.value = 0.41;
    const vbp = ctx.createBiquadFilter();
    vbp.type = 'bandpass';
    vbp.frequency.value = 520;
    vbp.Q.value = 3;
    this.villageGain = ctx.createGain();
    this.villageGain.gain.value = 0;
    vsrc.connect(vbp).connect(this.villageGain).connect(this.env);
    vsrc.start(0, 1.1);

    // Room tone inside chambers: very low, still air
    const osc = ctx.createOscillator();
    osc.frequency.value = 58;
    this.roomGain = ctx.createGain();
    this.roomGain.gain.value = 0;
    osc.connect(this.roomGain).connect(this.master);
    osc.start();

    // Foliage rustle: high, airy noise that swells with the wind gusts
    const fsrc = ctx.createBufferSource();
    fsrc.buffer = this.noise;
    fsrc.loop = true;
    fsrc.playbackRate.value = 1.13;
    const fhp = ctx.createBiquadFilter();
    fhp.type = 'highpass';
    fhp.frequency.value = 2600;
    const fpk = ctx.createBiquadFilter();
    fpk.type = 'peaking';
    fpk.frequency.value = 5200;
    fpk.gain.value = 4;
    const fGust = ctx.createGain();
    fGust.gain.value = 0.5;
    const glfo = ctx.createOscillator();
    glfo.frequency.value = 0.09;
    const glfoG = ctx.createGain();
    glfoG.gain.value = 0.5;
    glfo.connect(glfoG).connect(fGust.gain);
    this.rustleGain = ctx.createGain();
    this.rustleGain.gain.value = 0.012;
    fsrc.connect(fhp).connect(fpk).connect(fGust).connect(this.rustleGain).connect(this.env);
    fsrc.start(0, 0.3);
    glfo.start();
  }

  private echoWet: GainNode | null = null;

  /** Environment volume (0..1), independent of the dialogue volume. */
  setAmbienceVolume(v: number) {
    this.ambVol = v;
    this.applyEnv();
  }

  /** Lower the environment a little while Killa speaks. */
  duck(on: boolean) {
    this.ducked = on;
    this.applyEnv();
  }

  private applyEnv() {
    if (!this.env || !this.ctx) return;
    this.env.gain.setTargetAtTime(this.ambVol * (this.ducked ? 0.55 : 1), this.ctx.currentTime, 0.25);
  }

  /**
   * Listener position and zone, once per frame or so. `edge` 0..1 = how close to the ridge edge
   * (river audible), `indoor` = inside a closed chamber.
   */
  setListener(x: number, y: number, z: number, yaw: number, edge: number, indoor: boolean) {
    this.lx = x; this.ly = y; this.lz = z; this.lyaw = yaw;
    if (!this.ctx || !this.windGain) return;
    const t = this.ctx.currentTime;
    const high = Math.max(0, Math.min(1, (y - 10) / 40));
    this.windGain.gain.setTargetAtTime(indoor ? 0.15 : 0.7 + high * 0.8, t, 0.8);
    this.riverGain!.gain.setTargetAtTime(indoor ? 0 : 0.015 + edge * 0.09, t, 1);
    this.villageGain!.gain.setTargetAtTime(this.era && !indoor ? 0.025 : 0, t, 1.5);
    this.roomGain!.gain.setTargetAtTime(indoor ? 0.012 : 0, t, 0.6);
    // foliage: most noticeable on the forested slopes around the site, quieter on the high ridge
    this.rustleGain?.gain.setTargetAtTime(indoor ? 0 : 0.008 + edge * 0.018 + (1 - high) * 0.004, t, 1.2);
    this.edge = edge;
    this.high = high;
    this.envLp!.frequency.setTargetAtTime(indoor ? 900 : 18000, t, 0.4);
    this.echoWet!.gain.setTargetAtTime(indoor ? 0.45 : 0, t, 0.3);
    this.indoor = indoor;
  }

  /** Simple positional source: stereo pan from the listener's view + distance attenuation. */
  private spatial(x: number, y: number, z: number, range: number): StereoPannerNode | null {
    const ctx = this.ctx!;
    const dx = x - this.lx, dz = z - this.lz, dy = y - this.ly;
    const d = Math.hypot(dx, dy, dz);
    if (d > range) return null;
    const ang = Math.atan2(dx, dz) - this.lyaw;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.9, Math.min(0.9, Math.sin(ang)));
    const g = ctx.createGain();
    g.gain.value = Math.min(1, 6 / Math.max(6, d)) * (1 - d / range);
    pan.connect(g).connect(this.env!);
    return pan;
  }

  /** A llama or alpaca hum (soft nasal "mmm" with a falling-rising contour). */
  animalCall(x: number, y: number, z: number, llama: boolean) {
    if (!this.ready() || this.indoor) return;
    const dest = this.spatial(x, y, z, 45);
    if (!dest) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.02;
    const base = (llama ? 210 : 260) * (0.9 + Math.random() * 0.2);
    const dur = 0.6 + Math.random() * 0.5;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(base * 1.1, t);
    o.frequency.linearRampToValueAtTime(base * 0.86, t + dur * 0.5);
    o.frequency.linearRampToValueAtTime(base * 1.02, t + dur);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 600;
    f.Q.value = 4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.12);
    g.gain.linearRampToValueAtTime(0.06, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(f).connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** A mason's chisel tap at a position. */
  tap(x: number, y: number, z: number) {
    if (!this.ready()) return;
    const dest = this.spatial(x, y, z, 35);
    if (!dest) return;
    this.tone(1500 + Math.random() * 500, this.ctx!.currentTime, 0.05, 0.05, 'triangle', dest);
  }

  /** Short distant voices calling in the settlement (wordless, pitch contour only). */
  private murmur() {
    const ctx = this.ctx!;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 700 + Math.random() * 500;
    f.Q.value = 2;
    pan.connect(f).connect(this.env!);
    const t = ctx.currentTime;
    const base = 150 + Math.random() * 120;
    const syll = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < syll; i++) {
      const o = this.tone(base * (0.9 + Math.random() * 0.25), t + i * 0.22, 0.18, 0.012, 'sawtooth', pan);
      o.frequency.linearRampToValueAtTime(base * (0.8 + Math.random() * 0.3), t + i * 0.22 + 0.18);
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx && m === false && this.ctx.state === 'suspended') void this.ctx.resume();
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.1);
  }

  update(dt: number) {
    if (!this.ctx || this.muted) return;
    this.birdTimer -= dt;
    if (this.birdTimer <= 0) {
      this.birdTimer = 3 + Math.random() * 8;
      if (!this.indoor) this.chirp();
    }
    if (!this.indoor) {
      this.songTimer -= dt;
      if (this.songTimer <= 0) {
        this.songTimer = 7 + Math.random() * 16;
        const p = Math.random();
        if (p < 0.45) this.sparrowSong();
        else if (p < 0.7 && this.edge > 0.2) this.tinamou();
        else this.swallows();
      }
      this.insectTimer -= dt;
      if (this.insectTimer <= 0) {
        this.insectTimer = 6 + Math.random() * 14;
        if (this.high < 0.5) this.crickets();
      }
      this.raptorTimer -= dt;
      if (this.raptorTimer <= 0) { this.raptorTimer = 80 + Math.random() * 120; this.raptor(); }
    }
    if (this.era) {
      this.fluteTimer -= dt;
      if (this.fluteTimer <= 0) { this.fluteTimer = 14 + Math.random() * 14; this.flute(); }
      this.chiselTimer -= dt;
      if (this.chiselTimer <= 0) { this.chiselTimer = 4 + Math.random() * 7; this.chisel(); }
      if (!this.indoor) {
        this.murmurTimer -= dt;
        if (this.murmurTimer <= 0) { this.murmurTimer = 5 + Math.random() * 12; this.murmur(); }
      }
    }
  }

  private tone(freq: number, t: number, dur: number, vol: number, type: OscillatorType = 'sine', dest?: AudioNode) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0003, t + dur);
    o.connect(g).connect(dest ?? this.master!);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  private ready() {
    return !!this.ctx && !this.muted;
  }

  /** Breathy quena-like pentatonic phrase, distant. */
  private flute() {
    const ctx = this.ctx!;
    const scale = [392, 440, 523.25, 587.33, 659.25, 784];
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.2 - 0.6;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    pan.connect(lp).connect(this.env!);
    let t = ctx.currentTime + 0.05;
    let idx = 2 + Math.floor(Math.random() * 3);
    const n = 5 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const dur = i === n - 1 ? 1.1 : 0.28 + Math.random() * 0.35;
      const o = this.tone(scale[idx], t, dur, 0.028, 'sine', pan);
      const vib = ctx.createOscillator();
      const vg = ctx.createGain();
      vib.frequency.value = 5.5;
      vg.gain.value = 4;
      vib.connect(vg).connect(o.frequency);
      vib.start(t);
      vib.stop(t + dur + 0.05);
      t += dur * 0.92;
      idx = Math.max(0, Math.min(scale.length - 1, idx + (Math.random() < 0.5 ? -1 : 1) * (1 + Math.floor(Math.random() * 2))));
    }
  }

  /** Distant stone-mason taps. */
  private chisel() {
    const ctx = this.ctx!;
    const t0 = ctx.currentTime;
    const k = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < k; i++) this.tone(1500 + Math.random() * 400, t0 + i * 0.42, 0.06, 0.012, 'triangle', this.env!);
  }

  coin() {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime;
    this.tone(1318.5, t, 0.18, 0.06, 'triangle');
    this.tone(1975.5, t + 0.07, 0.35, 0.05, 'triangle');
  }

  click() {
    if (!this.ready() || !this.noise) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    src.connect(bp).connect(g).connect(this.master!);
    src.start(t, Math.random(), 0.14);
    this.tone(180, t, 0.12, 0.05, 'triangle');
  }

  /** Stone grinding + resolving chord. */
  unlock() {
    if (!this.ready() || !this.noise) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.35, t + 0.3);
    g.gain.linearRampToValueAtTime(0.0, t + 2.6);
    src.connect(lp).connect(g).connect(this.master!);
    src.start(t);
    src.stop(t + 2.7);
    [392, 493.88, 587.33, 783.99].forEach((f, i) => this.tone(f, t + 0.2 + i * 0.12, 2.2, 0.035, 'sine'));
  }

  /** Rising shimmer for the transformation. */
  swell(seconds: number) {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    [196, 293.66, 392, 587.33, 783.99].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = i < 2 ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(f * 0.5, t);
      o.frequency.exponentialRampToValueAtTime(f, t + seconds * 0.55);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.03, t + seconds * 0.5);
      g.gain.linearRampToValueAtTime(0.0, t + seconds + 1.2);
      o.connect(g).connect(this.master!);
      o.start(t);
      o.stop(t + seconds + 1.3);
    });
  }

  /** Heavy carved stone turning one quarter. */
  stoneTurn() {
    if (!this.ready() || !this.noise) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, t);
    lp.frequency.linearRampToValueAtTime(220, t + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.3, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    src.connect(lp).connect(g).connect(this.master!);
    src.start(t, Math.random(), 0.45);
    this.tone(95, t + 0.33, 0.18, 0.08, 'triangle');
  }

  /** Discovery of a treasure: bright arpeggio over a warm chord. */
  treasure() {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, t + i * 0.09, 0.9, 0.04, 'triangle'));
    [261.63, 392].forEach((f) => this.tone(f, t, 2.2, 0.03, 'sine'));
  }

  /** Celebration at the end of the adventure (gentle, not overpowering). */
  fanfare() {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime;
    const seq = [392, 523.25, 659.25, 783.99, 659.25, 783.99, 1046.5];
    seq.forEach((f, i) => this.tone(f, t + i * 0.22, i === seq.length - 1 ? 2.5 : 0.5, 0.045, 'triangle'));
    [196, 261.63, 329.63].forEach((f) => this.tone(f, t + 1.3, 3.5, 0.025, 'sine'));
  }

  chime() {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime;
    [659.25, 987.77].forEach((f, i) => this.tone(f, t + i * 0.09, 0.5, 0.035));
  }

  /** Panned source on the environment bus (helper for one-shot calls). */
  private panned(spread = 1.6, gain = 1): AudioNode {
    const ctx = this.ctx!;
    const pan = ctx.createStereoPanner();
    pan.pan.value = (Math.random() - 0.5) * spread;
    const g = ctx.createGain();
    g.gain.value = gain;
    pan.connect(g).connect(this.env!);
    return pan;
  }

  /** Two or three clear whistles and a short trill (in the style of the rufous-collared sparrow). */
  private sparrowSong() {
    const ctx = this.ctx!;
    const dest = this.panned(1.6, 0.8 + Math.random() * 0.4);
    const t0 = ctx.currentTime + 0.05;
    const f0 = 3400 + Math.random() * 900;
    const notes = 2 + Math.floor(Math.random() * 2);
    let t = t0;
    for (let i = 0; i < notes; i++) {
      const o = this.tone(f0 * (i === 1 ? 0.82 : 1), t, 0.22, 0.018, 'sine', dest);
      o.frequency.linearRampToValueAtTime(f0 * (i === 1 ? 0.76 : 1.04), t + 0.2);
      t += 0.3;
    }
    for (let i = 0; i < 6; i++) this.tone(f0 * 1.15, t + i * 0.045, 0.035, 0.01, 'sine', dest);
  }

  /** Distant, tremulous descending whistle from the forest below (tinamou-like). */
  private tinamou() {
    const ctx = this.ctx!;
    const dest = this.panned(1.8, 0.7);
    const t = ctx.currentTime + 0.05;
    const f = 1150 + Math.random() * 250;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const vib = ctx.createOscillator();
    const vg = ctx.createGain();
    vib.frequency.value = 7;
    vg.gain.value = 18;
    vib.connect(vg).connect(o.frequency);
    o.frequency.setValueAtTime(f, t);
    o.frequency.linearRampToValueAtTime(f * 0.86, t + 1.1);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.014, t + 0.25);
    g.gain.linearRampToValueAtTime(0, t + 1.2);
    o.connect(g).connect(dest);
    o.start(t); vib.start(t);
    o.stop(t + 1.25); vib.stop(t + 1.25);
  }

  /** Swallows twittering overhead: quick, rising chips. */
  private swallows() {
    const ctx = this.ctx!;
    const dest = this.panned(1.8, 0.7);
    const t0 = ctx.currentTime + 0.05;
    const n = 4 + Math.floor(Math.random() * 6);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * (0.08 + Math.random() * 0.12);
      const f = 4200 + Math.random() * 1600;
      const o = this.tone(f, t, 0.05, 0.008, 'triangle', dest);
      o.frequency.exponentialRampToValueAtTime(f * 1.25, t + 0.045);
    }
  }

  /** Soft cricket pulses in warm grass. */
  private crickets() {
    const ctx = this.ctx!;
    const dest = this.panned(1.2, 0.5);
    const t0 = ctx.currentTime + 0.05;
    const f = 4300 + Math.random() * 500;
    const bursts = 3 + Math.floor(Math.random() * 5);
    for (let b = 0; b < bursts; b++) for (let i = 0; i < 4; i++) this.tone(f, t0 + b * 0.42 + i * 0.03, 0.018, 0.004, 'sine', dest);
  }

  /** Rare, distant raptor call from high above (a falling "kee-ah"). */
  private raptor() {
    const ctx = this.ctx!;
    const dest = this.panned(1.4, 0.55);
    const t = ctx.currentTime + 0.05;
    for (let i = 0; i < 2; i++) {
      const o = this.tone(2600, t + i * 0.55, 0.42, 0.012, 'sawtooth', dest);
      o.frequency.setValueAtTime(2700, t + i * 0.55);
      o.frequency.exponentialRampToValueAtTime(1700, t + i * 0.55 + 0.4);
    }
  }

  private chirp() {
    const ctx = this.ctx!;
    const t0 = ctx.currentTime;
    const notes = 2 + Math.floor(Math.random() * 4);
    const base = 2200 + Math.random() * 1800;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    pan.connect(this.env!);
    for (let i = 0; i < notes; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const t = t0 + i * (0.09 + Math.random() * 0.06);
      o.type = 'sine';
      o.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.3), t);
      o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.4), t + 0.07);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.025, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.09);
      o.connect(g).connect(pan);
      o.start(t);
      o.stop(t + 0.1);
    }
  }

  /** Footstep: stone (crisp, higher), grass/earth (soft, low); running steps are heavier. */
  footstep(speed: number, stone = false) {
    if (!this.ctx || !this.noise || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const run = Math.min(1, Math.max(0, (speed - 3) / 3));
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = stone ? 'bandpass' : 'lowpass';
    f.frequency.value = stone ? 1400 + Math.random() * 600 : 380 + Math.random() * 250 + run * 120;
    f.Q.value = stone ? 1.4 : 0.7;
    const g = ctx.createGain();
    const vol = (stone ? 0.07 : 0.06) + Math.min(1, speed / 6) * 0.05 + run * 0.03;
    const len = stone ? 0.07 : 0.12 + run * 0.03;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    src.connect(f).connect(g).connect(this.master!);
    if (this.indoor && this.echo) g.connect(this.echo);
    src.start(t, Math.random() * 1.5, len + 0.02);
    if (stone) this.tone(160 + Math.random() * 40, t, 0.05, 0.02 + run * 0.015, 'triangle');
  }
}
