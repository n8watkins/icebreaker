// Runs beside the page: notices when he talks and when he is really done. Nothing leaves the computer.
import * as ort from 'onnxruntime-web/wasm';
import { mel } from './mel.js';
ort.env.wasm.wasmPaths = '/'; ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
const F = 512, MS = 32, ON = 0.5, OFF = 0.35, MAX = 16000 * 60, CHECKS = [192, 480, 800, 1120], GIVE_UP = 1400;
let vad, turn, vs, ctx = new Float32Array(64), sr, buf = new Float32Array(MAX), n = 0, speaking = false, loud = 0, voiced = 0, quiet = 0, checked = 0, lastVoice = 0, pre = [], queue = [], running = false, epoch = 0;

async function open() {
  const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u} is missing.`); return new Uint8Array(await r.arrayBuffer()); }; const o = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  vad = await ort.InferenceSession.create(await get('/vad.onnx'), o); turn = await ort.InferenceSession.create(await get('/turn.onnx'), o); sr = new ort.Tensor('int64', BigInt64Array.from([16000n]), []); reset();
  await done(new Float32Array(16000)); await prob(new Float32Array(F)); reset(); postMessage({ t: 'ready' });
}
function reset() { vs = new ort.Tensor('float32', new Float32Array(256), [2, 1, 128]); ctx.fill(0); n = 0; speaking = false; loud = voiced = quiet = checked = 0; pre = []; }
async function prob(f) { const x = new Float32Array(576); x.set(ctx); x.set(f, 64); ctx = x.slice(512); const r = await vad.run({ input: new ort.Tensor('float32', x, [1, 576]), state: vs, sr }); vs = r.stateN; return r.output.data[0]; }
async function done(a) { const r = await turn.run({ input_features: new ort.Tensor('float32', mel(a), [1, 80, 800]) }); return r[turn.outputNames[0]].data[0]; }

async function frame({ f, at }) {
  const p = await prob(f);
  if (!speaking) {
    pre.push(f); if (pre.length > 12) pre.shift(); loud = p > ON ? loud + 1 : 0;
    if (loud >= 3) { speaking = true; lastVoice = at; voiced = loud; quiet = checked = 0; n = 0; for (const x of pre) { buf.set(x, n); n += F; } pre = []; postMessage({ t: 'start' }); } return;
  }
  if (n + F <= MAX) { buf.set(f, n); n += F; }
  if (p > (quiet ? ON : OFF)) { voiced++; lastVoice = at; quiet = 0; checked = 0; postMessage({ t: 'voice', ms: voiced * MS }); return; }
  quiet += MS;
  if (quiet >= GIVE_UP || n + F > MAX) return finish('waited');
  if (checked < CHECKS.length && quiet >= CHECKS[checked]) { checked++; const t0 = performance.now(), v = await done(buf.subarray(0, n)); postMessage({ t: 'check', p: v, ms: performance.now() - t0 }); if (v > 0.5) return finish('done'); }
}
function finish(why) {
  const keep = Math.min(n, n - Math.max(0, quiet - 160) * 16), pcm = new Int16Array(keep); for (let i = 0; i < keep; i++) pcm[i] = Math.max(-1, Math.min(1, buf[i])) * 32767;
  postMessage({ t: 'end', why, pcm, voiced: voiced * MS, lastVoice }, [pcm.buffer]); speaking = false; loud = voiced = quiet = checked = 0; n = 0;
}
async function drain() { if (running) return; running = true; try { while (queue.length) { const e = epoch, f = queue.shift(); if (e === epoch) await frame(f); } } catch (e) { postMessage({ t: 'error', text: String(e?.message ?? e) }); } running = false; }
let work = Promise.resolve();
onmessage = ({ data }) => {
  if (data.t === 'open') work = open().catch((e) => postMessage({ t: 'error', text: String(e?.message ?? e) }));
  else if (data.t === 'reset') { epoch++; queue = []; work = work.then(reset); } else if (data.t === 'frame') { queue.push(data); work = work.then(drain); }
};
