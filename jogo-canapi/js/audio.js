// Som sintetizado em tempo real (WebAudio): ronco do motor por harmônicos do giro,
// admissão, escapamento modificado, vento, pneus derrapando, chuva, trovão, buzina e notificações.
export class AudioEngine {
  constructor() { this.ctx = null; this.enabled = true; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    this.master = C.createGain(); this.master.gain.value = 0.7; this.master.connect(C.destination);
    // motor: dente-de-serra + quadrada com filtro, modulados pelo giro
    this.engGain = C.createGain(); this.engGain.gain.value = 0;
    this.engFilter = C.createBiquadFilter(); this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 800; this.engFilter.Q.value = 3;
    this.dist = C.createWaveShaper(); this.dist.curve = this._curve(18);
    this.o1 = C.createOscillator(); this.o1.type = 'sawtooth';
    this.o2 = C.createOscillator(); this.o2.type = 'square';
    this.o3 = C.createOscillator(); this.o3.type = 'triangle';
    const g1 = C.createGain(), g2 = C.createGain(), g3 = C.createGain(); g1.gain.value = 0.5; g2.gain.value = 0.25; g3.gain.value = 0.5;
    this.o1.connect(g1); this.o2.connect(g2); this.o3.connect(g3);
    // batida do pistão: modulação de amplitude na frequência de ignição
    this.am = C.createGain(); this.am.gain.value = 0.6;
    this.lfo = C.createOscillator(); this.lfo.type = 'square'; this.lfoG = C.createGain(); this.lfoG.gain.value = 0.4;
    this.lfo.connect(this.lfoG); this.lfoG.connect(this.am.gain);
    g1.connect(this.am); g2.connect(this.am); g3.connect(this.am);
    this.am.connect(this.dist); this.dist.connect(this.engFilter); this.engFilter.connect(this.engGain); this.engGain.connect(this.master);
    [this.o1, this.o2, this.o3, this.lfo].forEach((o) => o.start());
    // ruído branco reutilizável
    const nb = C.createBuffer(1, C.sampleRate * 2, C.sampleRate); const d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    const noise = (type, f, q) => { const s = C.createBufferSource(); s.buffer = nb; s.loop = true; const fl = C.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = C.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(this.master); s.start(); return { g, fl }; };
    this.wind = noise('bandpass', 600, 0.5);
    this.intake = noise('bandpass', 1800, 2);
    this.skid = noise('bandpass', 2600, 6);
    this.rainN = noise('highpass', 3000, 0.3);
    this.gravel = noise('lowpass', 400, 1);
  }
  _curve(k) { const n = 512, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i * 2) / n - 1; c[i] = ((1 + k) * x) / (1 + k * Math.abs(x)); } return c; }
  update(b, inp, env) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime, s = b.spec.sound;
    const rpm = Math.max(0, b.rpm);
    const fire = (rpm / 60) * (s.cyl === 2 ? 1 : 0.5); // frequência de ignição (4 tempos)
    const base = fire * (s.tone || 1);
    this.o1.frequency.setTargetAtTime(base, t, 0.03); this.o2.frequency.setTargetAtTime(base * 2, t, 0.03); this.o3.frequency.setTargetAtTime(base * 0.5, t, 0.03);
    this.lfo.frequency.setTargetAtTime(fire, t, 0.03);
    const loud = env.exhaust || 0;
    const thr = inp.throttle;
    this.engFilter.frequency.setTargetAtTime(300 + thr * 1400 + rpm * 0.12 + loud * 400, t, 0.05);
    const on = b.engineOn && b.fuel > 0 && !b.crashed ? 1 : 0;
    this.engGain.gain.setTargetAtTime(on * (0.12 + thr * 0.2 + loud * 0.07) * (env.fpv ? 1.2 : 1), t, 0.05);
    this.intake.g.gain.setTargetAtTime(on * thr * 0.05 * (rpm / 9000), t, 0.05); this.intake.fl.frequency.setTargetAtTime(800 + rpm * 0.25, t, 0.05);
    const v = Math.abs(b.v);
    this.wind.g.gain.setTargetAtTime(Math.min(0.5, v * v * 0.0006) * (env.fpv ? 1.4 : 1) * (env.helmetQuiet || 1), t, 0.1);
    this.wind.fl.frequency.setTargetAtTime(300 + v * 25, t, 0.1);
    const sk = (b.frontLock > 0.1 || b.rearLock > 0.1 || b.slipLat > 0.1 || b.slipLong > 0.2) && v > 2 && (b.surface === 'asphalt' || b.surface === 'paving_stones') ? 0.25 : 0;
    this.skid.g.gain.setTargetAtTime(sk, t, 0.05);
    this.gravel.g.gain.setTargetAtTime((b.surface === 'dirt' || b.surface === 'offroad' || b.surface === 'gravel') ? Math.min(0.25, v * 0.015) : b.surface === 'paving_stones' ? Math.min(0.12, v * 0.008) : 0, t, 0.1);
    this.rainN.g.gain.setTargetAtTime(env.rain * 0.18, t, 0.3);
  }
  beep(freqs = [880, 1320], dur = 0.12, type = 'sine', vol = 0.25) {
    if (!this.ctx) return; const C = this.ctx; let t = C.currentTime;
    for (const f of freqs) { const o = C.createOscillator(), g = C.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02); t += dur * 0.9; }
  }
  horn(on) {
    if (!this.ctx) return; const C = this.ctx;
    if (on && !this.hornO) {
      const g = C.createGain(); g.gain.value = 0.18; g.connect(this.master);
      this.hornO = [420, 505].map((f) => { const o = C.createOscillator(); o.type = 'square'; o.frequency.value = f; const fl = C.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1800; o.connect(fl); fl.connect(g); o.start(); return o; });
      this.hornG = g;
    } else if (!on && this.hornO) { this.hornO.forEach((o) => o.stop()); this.hornO = null; }
  }
  honk() { this.horn(true); setTimeout(() => this.horn(false), 380); }
  crash() {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime;
    const s = C.createBufferSource(); s.buffer = this.noiseBuf; const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g = C.createGain(); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + 1.3);
    this.beep([90, 60], 0.25, 'sawtooth', 0.4);
  }
  thunder() {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime + 0.6 + Math.random() * 2;
    const s = C.createBufferSource(); s.buffer = this.noiseBuf; const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160;
    const g = C.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1.0, t + 0.15); g.gain.exponentialRampToValueAtTime(0.001, t + 4);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + 4.2);
  }
  cash() { this.beep([1568, 2093, 2637], 0.09, 'triangle', 0.25); }
  notify() { this.beep([988, 1319], 0.1, 'sine', 0.2); }
  shift() { /* corte de ignição audível */ if (this.engGain) { const t = this.ctx.currentTime; this.engGain.gain.cancelScheduledValues(t); this.engGain.gain.setValueAtTime(0.05, t); } }
}
