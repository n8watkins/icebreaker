// Keeps one talk going: he speaks, she answers, he can cut in.
export const KEY = location.hash.slice(1);
export async function api(path, { body, signal, raw } = {}) {
  const r = await fetch(`/api/${path}`, { method: path === 'state' ? 'GET' : 'POST', body, signal, headers: { 'X-Icebreaker': KEY } });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `Answer ${r.status}`); return raw ? r : r.json();
}
/** Splits the answer into words (1) and sound (2). */
async function* parts(r) {
  let buf = new Uint8Array(0); const rd = r.body.getReader();
  for (;;) { const { value, done } = await rd.read(); if (done) return; const b = new Uint8Array(buf.length + value.length); b.set(buf); b.set(value, buf.length); buf = b;
    while (buf.length >= 5) { const n = new DataView(buf.buffer, buf.byteOffset).getUint32(1, true); if (buf.length < 5 + n) break; yield [buf[0], buf.slice(5, 5 + n)]; buf = buf.slice(5 + n); } }
}
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

export class Talk {
  /** cutAfter: how long he has to talk over her before she stops, so "mm-hm" does not stop her. */
  constructor(speaker, face, { cutAfter = 320 } = {}) {
    this.sp = speaker; this.face = face; this.cutAfter = cutAfter; this.turns = []; this.log = []; this.state = 'off'; this.cues = []; this.cur = null;
    this.ears = new Worker('/ears.js', { type: 'module' }); this.ready = new Promise((ok, no) => { this.ears.onmessage = ({ data: e }) => { if (e.t === 'ready') ok(); else if (e.t === 'error') { no(new Error(e.text)); this.onerror?.(e.text); } else this.heard(e); }; this.ears.onerror = (e) => no(new Error(e.message)); }); this.ears.postMessage({ t: 'open' });
    speaker.onstart = (at) => { const c = this.cur; if (!c) return; if (c.wait === undefined) { c.wait = at - c.stopped; this.set('talking'); } };
    speaker.onstop = () => { this.finish(); };
    this.timer = setInterval(() => this.tick(), 25);
  }
  /** What happened when, without any words he said. Shown in the numbers if a test goes wrong. */
  note(...x) { this.log.push([Math.round(performance.now()), ...x]); if (this.log.length > 400) this.log.shift(); }
  set(s) { if (this.state !== s) this.note(s); if (this.state !== s) { this.state = s; this.onstate?.(s); } }
  frame(f) { this.ears.postMessage({ t: 'frame', f, at: performance.now() }); }
  heard(e) {
    if (this.state === 'off') return; if (e.t !== 'voice') this.note(`ears ${e.t}`, e.why ?? '', Math.round((e.p ?? 0) * 100) / 100, e.voiced ?? 0);
    if (e.t === 'start') { this.over = this.busy; if (!this.busy) { this.set('hearing'); this.face?.glance(0, 0, 0.1); } }
    if (e.t === 'voice' && this.over && e.ms >= this.cutAfter && this.busy) this.cutIn();
    // A short "mm-hm" that was over before she finished is not an answer. A short "yes" after her question is.
    if (e.t === 'end' && this.over && !this.busy && e.voiced < this.cutAfter && e.lastVoice < (this.doneAt ?? 0) + 100) { this.over = false; return; }
    if (e.t === 'end') { if (this.busy) { if (e.voiced < this.cutAfter) return; this.cutIn(); } this.over = false; this.answer(e); }
  }
  get busy() { return !!this.cur; }
  cutIn() { const c = this.cur; if (!c) return; if (!c.started && c.pcm) this.carry = c.pcm; const t0 = performance.now(), played = this.sp.cut(); this.face?.hush(); this.cues = []; c.cut = true; c.stop.abort(); c.heardMs = played; this.cutHeard = c.started ? played : null; this.keep(c); this.cur = null; this.set('hearing'); this.online?.(''); c.cutMs = performance.now() - t0; this.cutting = api(`cut?heard=${Math.round(played)}`).catch(() => {}); }
  async answer(e) {
    // He paused, she was about to answer, and he went on: both parts are one thing he said.
    let pcm = e.pcm; const again = this.carry; this.carry = null;
    if (again) { const gap = 4800; pcm = new Int16Array(again.length + gap + e.pcm.length); pcm.set(again); pcm.set(e.pcm, again.length + gap); }
    const c = this.cur = { pcm, stopped: e.lastVoice, quiet: Math.round(performance.now() - e.lastVoice), why: e.why, stop: new AbortController() }; this.set('thinking'); this.face && (this.face.smileTarget = 0.3); this.face?.glance(6, 4, 0.5);
    try {
      await this.cutting; this.sp.begin(); const r = await api(again ? 'turn?again=1' : 'turn', { body: pcm, signal: c.stop.signal, raw: true });
      for await (const [type, b] of parts(r)) {
        if (this.cur !== c) return;
        if (type === 2) { c.started = true; this.sp.push(new Int16Array(b.buffer, b.byteOffset, b.length >> 1)); continue; }
        const x = JSON.parse(new TextDecoder().decode(b));
        if (x.t === 'heard') { c.said = x.text; this.onheard?.(x.text); } else if (x.t === 'say') { c.gotSay = true; this.cues.push(x); (c.she ??= []).push(x.text); } else if (x.t === 'laugh') this.cues.push(x);
        else if (x.t === 'done') { c.times = x.times; c.leave = x.leave; c.done = true; if (x.empty || !c.started) { this.note('nothing to answer'); this.cur = null; this.set('listening'); if (x.leave) this.onend?.(c); return; } this.sp.end(); } else if (x.t === 'error') throw new Error(x.text);
      }
      if (!c.done && this.cur === c) throw new Error('Her answer broke off.');
    } catch (err) { if (this.cur !== c) return; this.note('trouble', err.message); this.sp.cut(); this.cur = null; this.cues = []; this.set('listening'); this.onerror?.(err.message); }
  }
  tick() { const p = this.sp.played; while (this.cues.length && this.cues[0].at <= p + 40 && this.sp.on) { const x = this.cues.shift(); if (x.t === 'laugh') this.face?.laugh(x.size, x.ms / 1000); else this.online?.(x.text); } }
  keep(c) { if (c.kept) return; c.kept = true; this.turns.push({ wait: c.wait === undefined ? null : Math.round(c.wait), quiet: c.quiet, why: c.why, ...c.times, gaps: this.sp.gaps, cut: !!c.cut }); this.onturn?.(c); }
  finish() { const c = this.cur; if (!c?.done) return; this.doneAt = performance.now(); this.keep(c); this.cur = null; this.cues = []; this.set('listening'); this.face && (this.face.smileTarget = 0.12); this.onend?.(c); }
  start() { this.set('listening'); }
  async stop() { if (this.cur) this.cutIn(); this.carry = null; this.set('off'); this.ears.postMessage({ t: 'reset' }); this.online?.(''); await this.cutting; }
  /** Plays a recorded question into her ears at normal speed, as if the microphone had heard it, and waits for the answer to start. */
  async play(a, { hold = 1500, limit = 60000, silence = 8 } = {}) {
    const t0 = performance.now(); let n = this.turns.length, k = 0, seen; const quiet = new Float32Array(512);
    for (;;) {
      while (k * 32 <= performance.now() - t0) { const f = a.slice(k * 512, k * 512 + 512); if (f.length === 512) this.frame(f); else this.frame(quiet.slice()); k++; }
      while (this.turns.length > n) { const x = this.turns[n++]; if (x.wait !== null) return x; } // a pause in the question may have started an answer too early
      if (this.cur?.wait !== undefined && !seen) seen = performance.now();
      if (seen && performance.now() - seen > hold && this.cur) { this.cutIn(); await this.cutting; this.carry = null; this.set('listening'); return this.turns.at(-1); }
      if (performance.now() - t0 > limit || (this.state === 'listening' && !this.cur && k * 512 > a.length + 16000 * silence)) { if (this.cur) { this.cutIn(); await this.cutting; this.set('listening'); } this.carry = null; return { wait: null, missed: true, gaps: 0 }; } await wait(12);
    }
  }
}
