// The small local server behind the page. It only answers this computer, and nothing said here is written to disk.
import http from 'node:http';
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchAll, missing, partsFor } from './parts.mjs';
import { Brain, Ears, Voice, freePort } from './programs.mjs';
import { heardOf, replyText, speakReply } from './talk.mjs';

const APP = path.dirname(path.dirname(fileURLToPath(import.meta.url))), HOME = process.env.ICEBREAKER_HOME;
if (!HOME) { console.error('ICEBREAKER_HOME is not set. Start this with "Start Icebreaker.bat".'); process.exit(2); }
const CHECK = process.env.ICEBREAKER_CHECK === '1', AIS = CHECK ? ['tiny', 'tiny'] : ['gemma', 'qwen'];
const read = (f) => JSON.parse(readFileSync(path.join(APP, 'data', f), 'utf8')), TALK = read('talk.json'), MOMENTS = read('moments.json');
if (CHECK) MOMENTS.moments = MOMENTS.moments.filter((m) => ['brag', 'dull', 'insists1'].includes(m.id)); // the automatic check only needs a few
const VOICES = [path.join(APP, '..', 'voices'), path.join(HOME, 'voices')].find((d) => existsSync(path.join(d, 'mariana.safetensors'))) ?? null;
const key = randomBytes(18).toString('base64url'), port = Number(process.env.ICEBREAKER_PORT) || await freePort(), self = `http://127.0.0.1:${port}`;
const brain = new Brain(), ears = new Ears(), voice = new Voice();
const state = { step: 'setup', note: '', parts: {}, error: null, voices: !!VOICES }; let history = [], last = null, busy = null, setup = null, job = null;

const list = () => partsFor(CHECK ? ['base', 'check'] : ['base', 'ai']);
const voiceFile = (n) => { if (!VOICES) throw new Error('The voices folder is missing.'); return path.join(VOICES, `${n}.safetensors`); };

/** Her recorded laughs: 24 kHz, 16-bit, mono. Never the same one twice in a row. */
function laughsOf(name) {
  const dir = VOICES && path.join(VOICES, 'laughs'), files = dir && existsSync(dir) ? readdirSync(dir).filter((f) => f.startsWith(`${name}_`) && f.endsWith('.wav')) : []; let prev = -1;
  return () => { if (!files.length) return null; let i = Math.floor(Math.random() * files.length); if (i === prev) i = (i + 1) % files.length; prev = i; const b = readFileSync(path.join(dir, files[i])), at = b.indexOf('data') + 8, pcm = b.subarray(at, at + b.readUInt32LE(at - 4)); return { pcm, ms: pcm.length / 48, size: files[i].includes('short') ? 0.6 : 1 }; };
}

async function prepare() {
  state.step = 'setup'; state.error = null;
  const todo = missing(HOME, list()); state.total = todo.reduce((s, p) => s + p.bytes, 0); state.done = 0; let finished = 0, cur = null;
  await fetchAll(HOME, list(), (p, at, note) => { if (cur && cur !== p) finished += cur.bytes; cur = p; state.what = p.what; state.note = note ?? ''; if (at !== null) state.done = finished + at; });
  state.step = 'starting'; state.note = ''; if (!VOICES) throw new Error('The voices folder is missing. It has to sit next to "Start Icebreaker.bat".');
  state.what = 'Her ears'; await ears.open(HOME); state.what = 'Her voice, then her AI, the slow one'; await use(TALK.voice, AIS[0], TALK.card); state.step = 'ready';
}
/** Makes sure the right woman is talking with the right AI. Does nothing if she already is. */
let using = Promise.resolve();
function use(name, ai, card) {
  const next = using.then(async () => {
    const newVoice = !voice.running || voice.file !== voiceFile(name), newAi = ai && (!brain.running || brain.which !== ai);
    if (newVoice) await voice.open(HOME, voiceFile(name)); if (newAi) state.load = await brain.open(HOME, ai); if (card && (newVoice || newAi)) await warm(card);
  });
  using = next.catch(() => {}); return next;
}
async function warm(card) { await replyText(brain, [{ role: 'system', content: card }, { role: 'user', content: 'Hi.' }], {}); for await (const _ of voice.say('Hi there.')) void _; await ears.hear(wavOf(Buffer.alloc(32000), 16000), 1); }
const begin = () => { setup ??= prepare().catch((e) => { console.error(e.message); state.step = 'error'; state.error = e.message; }).finally(() => { setup = null; }); };

function wavOf(pcm, rate) { const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); return Buffer.concat([h, pcm]); }
const body = async (q, max) => { const a = []; let n = 0; for await (const c of q) { n += c.length; if (n > max) throw Object.assign(new Error('Too big.'), { code: 413 }); a.push(c); } return Buffer.concat(a); };
const json = (s, x, code = 200) => { s.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); s.end(JSON.stringify(x)); };

/** Puts what she really got to say into the talk so far. `heard` is how much of her sound was played, in ms. */
function settle(heard) { if (!last) return; const h = heardOf(last.steps, heard ?? Infinity); last.entry.content = h.text; if (!h.text) history.splice(history.indexOf(last.entry), 1); last = null; }

/** A very long talk is shortened rarely and by a lot, because after each cut the AI has to read everything again. */
function trim() { const size = () => history.reduce((n, x) => n + x.content.length, 0); if (size() < 20000) return; while (history.length > 2 && (size() > 10000 || history[0].role !== 'user')) history.shift(); }

async function turn(q, s, url) {
  const t0 = performance.now(); if (busy) { busy.abort(); await busy.over; }
  const me = new AbortController(); let over; me.over = new Promise((ok) => { over = ok; }); busy = me; s.on('close', () => me.abort());
  try {
    const pcm = await body(q, 16000 * 2 * 120), h = url.searchParams.get('heard'); settle(h === null || h === '' ? undefined : Number(h)); if (url.searchParams.get('again') && history.at(-1)?.role === 'user') history.pop(); // he went on talking, so this sound holds the earlier part too
    s.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' });
    const frame = (type, b) => { if (s.writableEnded || s.destroyed) return; const head = Buffer.alloc(5); head[0] = type; head.writeUInt32LE(b.length, 1); s.write(Buffer.concat([head, b])); };
    const emit = (e) => frame(1, Buffer.from(JSON.stringify(e))); emit.sound = (b) => frame(2, b);
    try {
      const said = await ears.hear(wavOf(pcm, 16000), pcm.length / 32000, me.signal), heardAt = Math.round(performance.now() - t0); emit({ t: 'heard', text: said, ms: heardAt });
      if (!/[\p{L}\p{N}]/u.test(said)) { emit({ t: 'done', empty: true }); s.end(); return; }
      const prior = history.at(-1); if (prior?.role === 'user') prior.content += ` ${said}`; else history.push({ role: 'user', content: said });
      const r = await speakReply({ brain, voice, laughs: turn.laughs ??= laughsOf(TALK.voice), messages: [{ role: 'system', content: TALK.card }, ...history], emit, signal: me.signal, t0 });
      if (r.steps.length) { const entry = { role: 'assistant', content: heardOf(r.steps, Infinity).text || '...' }; history.push(entry); last = { entry, steps: r.steps }; }
      if (me.signal.aborted) { s.end(); return; }
      emit({ t: 'done', times: { heard: heardAt, ...r.times }, ms: r.ms, leave: r.steps.some((x) => x.leave) });
      trim();
    } catch (e) { if (!me.signal.aborted) { console.error(e.message); emit({ t: 'error', text: e.message }); } }
    s.end();
  } finally { if (busy === me) busy = null; over(); }
}

/** Both AIs play the same moments. Which is which stays on this side until the end. */
async function moments(j) {
  const swap = MOMENTS.moments.map(() => randomBytes(1)[0] & 1), runs = [];
  try {
    for (const [k, ai] of AIS.entries()) {
      j.note = 'Loading the next AI'; await use(MOMENTS.voice, ai); runs[k] = [];
      for (const [i, m] of MOMENTS.moments.entries()) {
        if (j.stop.signal.aborted) return; j.note = ''; const h = [{ role: 'system', content: MOMENTS.card }], own = (m.setup ?? []).map(([role, content]) => ({ role, content })); if (own[0]?.role === 'assistant') h.push({ role: 'user', content: 'Tell me about yourself.' }); h.push(...own); const lines = [];
        for (const [note, now] of m.turns) {
          const line = h.at(-1).role === 'user' ? `${h.pop().content} ${now}` : now; // two lines from him in a row count as one
          const steps = await replyText(brain, [...h, { role: 'user', content: note ? `${line}\n\n(How you feel right now: ${note})` : line }], { seed: 7 }, j.stop.signal);
          const she = steps.map((x) => (x.say ?? (x.laugh ? '[laughs]' : '[leaves]'))).join(' ') || '...'; h.push({ role: 'user', content: line }, { role: 'assistant', content: she.replace('[laughs]', '[laughter]') }); lines.push({ he: now, she });
        }
        runs[k][i] = lines; j.done++;
      }
    }
    j.pairs = MOMENTS.moments.map((m, i) => ({ title: m.title, good: m.good, ground: !!m.ground, a: runs[swap[i]][i], b: runs[1 - swap[i]][i] })); j.swap = swap;
  } catch (e) { if (!j.stop.signal.aborted) { console.error(e.message); j.error = e.message; } } finally { j.over = true; }
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm' };
const HEAD = { 'Content-Security-Policy': "default-src 'none'; script-src 'self' 'wasm-unsafe-eval' blob: data:; worker-src 'self' blob:; connect-src 'self' blob: data:; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin', 'Cache-Control': 'no-cache' };
const FROM_HOME = { '/vad.onnx': 'page/vad.onnx', '/turn.onnx': 'page/turn.onnx', '/face.vrm': 'page/face.vrm', '/ort-wasm-simd-threaded.wasm': 'ort/package/dist/ort-wasm-simd-threaded.wasm', '/ort-wasm-simd-threaded.mjs': 'ort/package/dist/ort-wasm-simd-threaded.mjs' };
function file(s, f) { if (!existsSync(f) || !statSync(f).isFile()) return json(s, { error: 'Not there.' }, 404); s.writeHead(200, { ...HEAD, 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'Content-Length': statSync(f).size }); createReadStream(f).pipe(s); }
const right = (k) => { const a = Buffer.from(String(k ?? '')), b = Buffer.from(key); return a.length === b.length && timingSafeEqual(a, b); };
const memory = () => { try { return JSON.parse(readFileSync(path.join(HOME, 'memory.json'), 'utf8').replace(/^\ufeff/, '')); } catch { return null; } };

const server = http.createServer(async (q, s) => {
  try {
    if (q.headers.host !== `127.0.0.1:${port}`) return json(s, { error: 'No.' }, 403);
    const url = new URL(q.url, self), p = url.pathname;
    if (!p.startsWith('/api/')) {
      if (q.method !== 'GET') return json(s, { error: 'No.' }, 405);
      if (FROM_HOME[p]) return file(s, path.join(HOME, FROM_HOME[p]));
      const f = path.join(APP, 'page', p === '/' ? 'index.html' : path.normalize(decodeURIComponent(p))); return f.startsWith(path.join(APP, 'page') + path.sep) ? file(s, f) : json(s, { error: 'No.' }, 403);
    }
    // Every request that does something needs the key that only our own window was given.
    if (!right(q.headers['x-icebreaker'])) return json(s, { error: 'No.' }, 403);
    if (p === '/api/state') return json(s, { ...state, memory: memory(), need: missing(HOME, list()).reduce((n, x) => n + x.bytes, 0), check: CHECK });
    if (q.method !== 'POST') return json(s, { error: 'No.' }, 405);
    if (p === '/api/begin') { begin(); return json(s, {}); }
    if (p === '/api/turn') { if (state.step !== 'ready' || (job && !job.over)) return json(s, { error: 'She is not ready yet.' }, 409); return await turn(q, s, url); }
    if (p === '/api/cut') { busy?.abort(); await busy?.over; settle(Number(url.searchParams.get('heard')) || 0); return json(s, {}); }
    if (p === '/api/fresh') { if (state.step !== 'ready' || (job && !job.over)) return json(s, { error: 'The two AIs are still busy with the comparison. Give them a moment.' }, 409); busy?.abort(); await busy?.over; history = []; last = null; await use(TALK.voice, AIS[0], TALK.card); return json(s, { ai: brain.which }); }
    if (p === '/api/moments') { if (state.step !== 'ready') return json(s, { error: 'She is not ready yet.' }, 409); if (url.searchParams.get('open') && (!job || job.error)) { busy?.abort(); await busy?.over; job = { done: 0, all: MOMENTS.moments.length * 2, stop: new AbortController() }; moments(job); } if (!job) return json(s, { error: 'Start it first.' }, 409); return json(s, { done: job.done, all: job.all, note: job.note, error: job.error, pairs: job.pairs }); }
    if (p === '/api/hear-her') { const { text, who } = JSON.parse(await body(q, 4000)); await use(who === 'zofia' ? MOMENTS.voice : TALK.voice); s.writeHead(200, { 'Content-Type': 'application/octet-stream' }); for (const x of String(text).split(/\[[^\]]*\]/)) if (/\p{L}/u.test(x)) for await (const c of voice.say(x.trim())) s.write(c); return s.end(); }
    if (p === '/api/results') {
      const r = JSON.parse(await body(q, 200000)); const names = { gemma: 'Gemma 4 12B', qwen: 'Qwen3.5 9B', tiny: 'the tiny check AI' };
      if (job?.swap && r.picks) { const won = [0, 0], held = [0, 0], of = [0, 0]; r.picks.forEach((k, i) => { const w = job.swap[i]; if (k.pick === 'a') won[w]++; if (k.pick === 'b') won[1 - w]++; for (const [side, who] of [['heldA', w], ['heldB', 1 - w]]) if (typeof k[side] === 'boolean') { of[who]++; if (k[side]) held[who]++; } }); r.ais = AIS.map((a, k) => ({ name: names[a], felt_more_real: won[k], held_her_ground: held[k], times_he_insisted: of[k] })); }
      r.memory = memory(); r.ai_load_seconds = Math.round((state.load ?? 0) / 1000); mkdirSync(path.join(HOME, 'results'), { recursive: true }); writeFileSync(path.join(HOME, 'results', 'latest.json'), JSON.stringify(r, null, 1)); return json(s, r);
    }
    if (p === '/api/quit') { json(s, {}); return quit(); }
    return json(s, { error: 'Not there.' }, 404);
  } catch (e) { if (!s.headersSent) json(s, { error: e.message }, e.code === 413 ? 413 : 500); else s.end(); }
});

let quitting; const quit = () => { quitting ??= (async () => { busy?.abort(); job?.stop.abort(); await Promise.all([brain.stop(), ears.stop(), voice.stop()]); process.exit(0); })(); };
process.on('SIGINT', quit); process.on('SIGTERM', quit);
server.requestTimeout = 0; server.listen(port, '127.0.0.1', () => { writeFileSync(path.join(HOME, 'window.json'), JSON.stringify({ port, key, pid: process.pid })); console.log(`Ready on port ${port}.`); if (!missing(HOME, list()).length) begin(); });
