// The sound picture Smart Turn expects: Whisper's 80 mel bands over the last 8 seconds. Checked against the original in tests/.
const N = 400, HOP = 160, BANDS = 80, FRAMES = 800, LEN = 128000, BINS = N / 2 + 1;
const hann = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
const cos = Float64Array.from({ length: N }, (_, i) => Math.cos((2 * Math.PI * i) / N)), sin = Float64Array.from({ length: N }, (_, i) => -Math.sin((2 * Math.PI * i) / N));
const FACT = [4, 4, 5, 5];
/** Plain mixed-size Fourier transform of a real signal of 400. */
function fft(x, off, step, n, d, re, im, o) {
  if (n === 1) { re[o] = x[off]; im[o] = 0; return; }
  const p = FACT[d], m = n / p; for (let r = 0; r < p; r++) fft(x, off + r * step, step * p, m, d + 1, re, im, o + r * m);
  const tr = new Float64Array(p), ti = new Float64Array(p), u = N / n;
  for (let k = 0; k < m; k++) {
    for (let r = 0; r < p; r++) { const a = re[o + r * m + k], b = im[o + r * m + k], w = (r * k * u) % N; tr[r] = a * cos[w] - b * sin[w]; ti[r] = a * sin[w] + b * cos[w]; }
    for (let q = 0; q < p; q++) { let a = 0, b = 0; for (let r = 0; r < p; r++) { const w = (r * q * (N / p)) % N; a += tr[r] * cos[w] - ti[r] * sin[w]; b += tr[r] * sin[w] + ti[r] * cos[w]; } re[o + q * m + k] = a; im[o + q * m + k] = b; }
  }
}
const toMel = (f) => (f < 1000 ? (3 * f) / 200 : 15 + Math.log(f / 1000) * (27 / Math.log(6.4))), toHz = (m) => (m < 15 ? (200 * m) / 3 : 1000 * Math.exp((Math.log(6.4) / 27) * (m - 15)));
const BANK = (() => { const top = toMel(8000), e = Array.from({ length: BANDS + 2 }, (_, i) => toHz((top * i) / (BANDS + 1))); return Array.from({ length: BANDS }, (_, b) => { const w = []; for (let k = 0; k < BINS; k++) { const f = (k * 8000) / (BINS - 1), v = Math.max(0, Math.min((f - e[b]) / (e[b + 1] - e[b]), (e[b + 2] - f) / (e[b + 2] - e[b + 1]))) * (2 / (e[b + 2] - e[b])); if (v > 0) w.push([k, v]); } return w; }); })();

export function mel(audio) {
  const x = new Float64Array(LEN + N), a = audio.length > LEN ? audio.subarray(audio.length - LEN) : audio, half = N / 2, s = half + LEN - a.length;
  let mean = 0; for (const v of a) mean += v; mean /= LEN; let sq = 0; for (const v of a) sq += (v - mean) ** 2; sq += (LEN - a.length) * mean * mean; const sd = Math.sqrt(sq / LEN + 1e-7);
  x.fill(-mean / sd); for (let i = 0; i < a.length; i++) x[s + i] = (a[i] - mean) / sd;
  for (let i = 0; i < half; i++) { x[half - 1 - i] = x[half + 1 + i]; x[half + LEN + i] = x[half + LEN - 2 - i]; }
  const out = new Float32Array(BANDS * FRAMES), f = new Float64Array(N), re = new Float64Array(N), im = new Float64Array(N), pw = new Float64Array(BINS); let max = -Infinity;
  for (let t = 0; t < FRAMES; t++) {
    for (let i = 0; i < N; i++) f[i] = x[t * HOP + i] * hann[i]; fft(f, 0, 1, N, 0, re, im, 0); for (let k = 0; k < BINS; k++) pw[k] = re[k] * re[k] + im[k] * im[k];
    for (let b = 0; b < BANDS; b++) { let v = 0; for (const [k, w] of BANK[b]) v += pw[k] * w; v = Math.log10(Math.max(v, 1e-10)); if (v > max) max = v; out[b * FRAMES + t] = v; }
  }
  for (let i = 0; i < out.length; i++) out[i] = (Math.max(out[i], max - 8) + 4) / 4; return out;
}
