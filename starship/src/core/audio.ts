/**
 * Fully procedural sound (no audio files): every effect is synthesised with the
 * Web Audio API, so there is nothing to license and nothing to download.
 * Muted by default; the context is created only after the visitor opts in.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambience: { stop: () => void; setLevel: (v: number) => void } | null = null;
  private _enabled = false;
  private noiseBuf: AudioBuffer | null = null;
  volume = 0.7;

  get enabled() { return this._enabled; }
  get supported() { return typeof AudioContext !== 'undefined' || typeof (window as any).webkitAudioContext !== 'undefined'; }

  async setEnabled(on: boolean) {
    if (on === this._enabled) return;
    if (on) {
      if (!this.supported) return;
      if (!this.ctx) {
        const AC = window.AudioContext || (window as any).webkitAudioContext;
        this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = 0; this.master.connect(this.ctx.destination);
        const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
      }
      await this.ctx.resume();
      this._enabled = true;
      this.master!.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master!.gain.linearRampToValueAtTime(this.volume, this.ctx.currentTime + 0.4);
      this.startAmbience();
    } else {
      this._enabled = false;
      if (this.ctx && this.master) { this.master.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.25); setTimeout(() => this.ambience?.stop(), 300); this.ambience = null; }
    }
  }

  private noise(loop = true): AudioBufferSourceNode { const s = this.ctx!.createBufferSource(); s.buffer = this.noiseBuf!; s.loop = loop; return s; }
  private ok() { return this._enabled && !!this.ctx; }

  private startAmbience() {
    if (!this.ok() || this.ambience) return;
    const c = this.ctx!, out = c.createGain(); out.gain.value = 0.0; out.connect(this.master!);
    const n = this.noise(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160; const ng = c.createGain(); ng.gain.value = 0.55; n.connect(lp).connect(ng).connect(out);
    const o1 = c.createOscillator(), o2 = c.createOscillator(); o1.frequency.value = 54; o2.frequency.value = 54.6; o1.type = o2.type = 'sine';
    const og = c.createGain(); og.gain.value = 0.16; o1.connect(og); o2.connect(og); og.connect(out);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.08; lg.gain.value = 50; lfo.connect(lg).connect(lp.frequency);
    const hiss = this.noise(), hp = c.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 2400; hp.Q.value = 0.6; const hg = c.createGain(); hg.gain.value = 0.012; hiss.connect(hp).connect(hg).connect(out);
    [n, o1, o2, lfo, hiss].forEach(x => x.start());
    out.gain.linearRampToValueAtTime(0.5, c.currentTime + 2);
    this.ambience = { stop: () => { [n, o1, o2, lfo, hiss].forEach(x => { try { x.stop(); } catch { /* */ } }); out.disconnect(); }, setLevel: v => out.gain.linearRampToValueAtTime(0.5 * v, c.currentTime + 0.6) };
  }
  setAmbienceLevel(v: number) { this.ambience?.setLevel(v); }

  /** Deep engine rumble swell for the opening shot. */
  engineRumble(seconds = 14) {
    if (!this.ok()) return; const c = this.ctx!, t = c.currentTime;
    const n = this.noise(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(70, t); lp.frequency.linearRampToValueAtTime(190, t + seconds * 0.7);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 3); g.gain.linearRampToValueAtTime(0.5, t + seconds); g.gain.linearRampToValueAtTime(0, t + seconds + 2);
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(34, t); o.frequency.linearRampToValueAtTime(46, t + seconds); const og = c.createGain(); og.gain.value = 0.2; const olp = c.createBiquadFilter(); olp.type = 'lowpass'; olp.frequency.value = 120;
    n.connect(lp).connect(g).connect(this.master!); o.connect(olp).connect(og).connect(g); n.start(t); o.start(t); n.stop(t + seconds + 2.2); o.stop(t + seconds + 2.2);
  }
  whoosh(dur = 1.4, f0 = 300, f1 = 2400, gain = 0.5) {
    if (!this.ok()) return; const c = this.ctx!, t = c.currentTime, n = this.noise(), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9; bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.45); g.gain.linearRampToValueAtTime(0, t + dur); n.connect(bp).connect(g).connect(this.master!); n.start(t); n.stop(t + dur + 0.1);
  }
  /** Hydraulic servo + heavy clank for blast doors. `heavy` for the 10 m blast doors. */
  doorMove(heavy: boolean, opening: boolean) {
    if (!this.ok()) return; const c = this.ctx!, t = c.currentTime, d = heavy ? 2.4 : 0.9;
    const n = this.noise(), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3; bp.frequency.setValueAtTime(opening ? 180 : 520, t); bp.frequency.linearRampToValueAtTime(opening ? 520 : 180, t + d);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(heavy ? 0.5 : 0.22, t + 0.15); g.gain.setValueAtTime(heavy ? 0.5 : 0.22, t + d - 0.2); g.gain.linearRampToValueAtTime(0, t + d);
    n.connect(bp).connect(g).connect(this.master!); n.start(t); n.stop(t + d + 0.05);
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(heavy ? 38 : 90, t); o.frequency.linearRampToValueAtTime(heavy ? 52 : 130, t + d); const olp = c.createBiquadFilter(); olp.type = 'lowpass'; olp.frequency.value = 260; const og = c.createGain(); og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(heavy ? 0.3 : 0.1, t + 0.2); og.gain.linearRampToValueAtTime(0, t + d);
    o.connect(olp).connect(og).connect(this.master!); o.start(t); o.stop(t + d + 0.05);
    // end clank
    const at = t + d - 0.05; const k = c.createOscillator(); k.type = 'square'; k.frequency.setValueAtTime(heavy ? 70 : 140, at); k.frequency.exponentialRampToValueAtTime(heavy ? 38 : 70, at + 0.25); const kg = c.createGain(); kg.gain.setValueAtTime(heavy ? 0.5 : 0.18, at); kg.gain.exponentialRampToValueAtTime(0.001, at + 0.4);
    const kn = this.noise(false), kb = c.createBiquadFilter(); kb.type = 'bandpass'; kb.frequency.value = 1700; kb.Q.value = 6; const kng = c.createGain(); kng.gain.setValueAtTime(heavy ? 0.28 : 0.1, at); kng.gain.exponentialRampToValueAtTime(0.001, at + 0.25);
    k.connect(kg).connect(this.master!); k.start(at); k.stop(at + 0.45); kn.connect(kb).connect(kng).connect(this.master!); kn.start(at); kn.stop(at + 0.3);
  }
  /** Rising projector spin-up + shimmer. */
  hologramOn() {
    if (!this.ok()) return; const c = this.ctx!, t = c.currentTime;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.28, t + 1.2); g.gain.linearRampToValueAtTime(0.0, t + 4.2); g.connect(this.master!);
    for (const [f, d] of [[1, 0], [1.005, 3], [1.5, -4]] as number[][]) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(180 * f, t); o.frequency.exponentialRampToValueAtTime(920 * f, t + 3.2); o.detune.value = d; const og = c.createGain(); og.gain.value = 0.3; o.connect(og).connect(g); o.start(t); o.stop(t + 4.3);
    }
    const trem = c.createOscillator(), tg = c.createGain(); trem.frequency.value = 9; tg.gain.value = 0.08; trem.connect(tg).connect(g.gain); trem.start(t); trem.stop(t + 4.3);
    const n = this.noise(), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 5000; const ng = c.createGain(); ng.gain.setValueAtTime(0, t + 1.5); ng.gain.linearRampToValueAtTime(0.05, t + 2.6); ng.gain.linearRampToValueAtTime(0, t + 4); n.connect(hp).connect(ng).connect(this.master!); n.start(t); n.stop(t + 4.2);
  }
  blip(kind: 'hover' | 'select' | 'close' | 'deny' = 'select') {
    if (!this.ok()) return; const c = this.ctx!, t = c.currentTime;
    const f = kind === 'hover' ? [1400] : kind === 'select' ? [900, 1500] : kind === 'close' ? [1200, 700] : [260, 200];
    f.forEach((fr, i) => { const o = c.createOscillator(); o.type = kind === 'deny' ? 'square' : 'sine'; o.frequency.value = fr; const g = c.createGain(); const s = t + i * 0.07; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(kind === 'hover' ? 0.05 : 0.12, s + 0.01); g.gain.exponentialRampToValueAtTime(0.001, s + 0.12); o.connect(g).connect(this.master!); o.start(s); o.stop(s + 0.14); });
  }
  step(sprint = false) {
    if (!this.ok()) return; const c = this.ctx!, t = c.currentTime, n = this.noise(false), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380 + Math.random() * 120; const g = c.createGain();
    g.gain.setValueAtTime(sprint ? 0.2 : 0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.11); n.connect(lp).connect(g).connect(this.master!); n.start(t, Math.random()); n.stop(t + 0.13);
    const o = c.createOscillator(); o.frequency.value = 85 + Math.random() * 15; const og = c.createGain(); og.gain.setValueAtTime(0.1, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.1); o.connect(og).connect(this.master!); o.start(t); o.stop(t + 0.12);
  }
  /** Soft thump when the portal field is crossed. */
  portal() { if (!this.ok()) return; this.whoosh(0.9, 800, 120, 0.4); }
}
