import { createWLipSyncNode } from 'wlipsync';

const NAMES = { A: 'aa', I: 'ih', U: 'ou', E: 'ee', O: 'oh', S: 'S' };

/** wLipSync: MFCC match against a voice profile, on the audio thread. */
export class WMouth {
  static async make(ctx, src, o = {}) {
    const profile = await (await fetch('/wlipsync-profile.json')).json();
    const m = new WMouth(); m.n = await createWLipSyncNode(ctx, profile);
    if (o.minVolume !== undefined) m.n.minVolume = o.minVolume; if (o.maxVolume !== undefined) m.n.maxVolume = o.maxVolume; if (o.smoothness !== undefined) m.n.smoothness = o.smoothness;
    src.connect(m.n); return m;
  }
  read() { const w = {}; for (const k in this.n.weights) w[NAMES[k]] = this.n.weights[k]; return { w, vol: this.n.volume, at: this.n.lastTimestamp }; }
}

const PROTO = [['aa', [0.74, -0.49, 0.61]], ['ih', [-0.96, 1.05, -0.49]], ['ou', [-0.8, -0.12, -1.09]], ['ee', [0.16, -0.03, -0.18]], ['oh', [0.58, -1.35, 0.17]]];

/** Simple method: loudness for opening, two frequency ratios for the shape. No profile, about 40 lines. */
export class BandMouth {
  static async make(ctx, src, o = {}) {
    const m = new BandMouth(); m.ctx = ctx; m.a = ctx.createAnalyser(); m.a.fftSize = 1024; m.a.smoothingTimeConstant = 0; src.connect(m.a);
    m.t = new Float32Array(m.a.fftSize); m.f = new Float32Array(m.a.frequencyBinCount); m.lo = o.loDb ?? -48; m.hi = o.hiDb ?? -18; m.vol = 0; m.w = { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0, S: 0 }; m.last = 0; return m;
  }
  band(a, b) { const k = this.ctx.sampleRate / this.a.fftSize; let s = 0; for (let i = Math.round(a / k); i <= Math.round(b / k); i++) s += 10 ** (this.f[i] / 10); return s + 1e-12; }
  centroid(a, b) { const k = this.ctx.sampleRate / this.a.fftSize; let s = 0, m = 0; for (let i = Math.round(a / k); i <= Math.round(b / k); i++) { const p = 10 ** (this.f[i] / 20); s += p; m += p * i * k; } return m / (s + 1e-9); }
  read() {
    const now = this.ctx.currentTime; const dt = Math.min(0.1, Math.max(0, now - this.last)); this.last = now;
    this.a.getFloatTimeDomainData(this.t); this.a.getFloatFrequencyData(this.f);
    let e = 0; const n = 480, off = this.t.length - n; for (let i = 0; i < n; i++) e += this.t[off + i] ** 2; // last 20 ms
    const db = 10 * Math.log10(e / n + 1e-9); const target = Math.min(1, Math.max(0, (db - this.lo) / (this.hi - this.lo)));
    this.vol += (target - this.vol) * (1 - Math.exp(-dt / (target > this.vol ? 0.02 : 0.045)));
    // Shape: where the first and second resonances sit (women's voices).
    const f1 = this.centroid(230, 1150), f2 = this.centroid(1150, 3300), tilt = 10 * Math.log10(this.band(1150, 3300) / this.band(230, 1150)); const hiss = this.band(4500, 8000) > 2 * this.band(230, 3300);
    // Nearest of five prototypes, fitted on ONE test voice (cmu slt).
    let k = 'S'; if (!hiss) { const z = [(f1 - 600.8) / 115.7, (f2 - 2136.7) / 397.4, (tilt + 13) / 5.5]; let best = 1e9; for (const [n, m] of PROTO) { const d = (z[0] - m[0]) ** 2 + (z[1] - m[1]) ** 2 + (z[2] - m[2]) ** 2; if (d < best) { best = d; k = n; } } }
    const q = 1 - Math.exp(-dt / 0.035); for (const n of Object.keys(this.w)) this.w[n] += ((n === k ? 1 : 0) - this.w[n]) * q;
    return { w: { ...this.w }, vol: this.vol, at: now, dbg: [f1, f2, tilt] };
  }
}

/** Shape from wLipSync, opening from a quick 20 ms loudness held back so both line up. */
export class MixMouth {
  constructor(w, b, holdMs = 45) { this.w = w; this.b = b; this.h = []; this.hold = holdMs / 1000; }
  read(W = this.w.read(), B = this.b.read()) {
    this.h.push([B.at, B.vol]); while (this.h.length > 2 && this.h[1][0] <= B.at - this.hold) this.h.shift();
    return { w: W.w, vol: this.h[0][1], at: B.at };
  }
}
