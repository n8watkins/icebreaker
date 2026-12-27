// One reply: ask the AI, cut its words into sentences, speak each one while the next is still being written.
import { Splitter } from './text.mjs';

/** Each AI with the settings its own makers advise. */
const TASTE = { qwen: { temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0 }, other: { temperature: 1, top_p: 0.95, top_k: 64 } };

export async function* ask(brain, messages, signal, { seed } = {}) {
  const r = await fetch(`${brain.base}/v1/chat/completions`, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', ...brain.headers },
    body: JSON.stringify({ messages, stream: true, max_tokens: 140, ...(TASTE[brain.which] ?? TASTE.other), seed, cache_prompt: true, chat_template_kwargs: { enable_thinking: false } }) });
  if (!r.ok) throw new Error(`Her AI answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const dec = new TextDecoder(); let buf = '';
  for await (const c of r.body) {
    buf += dec.decode(c, { stream: true }); let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line.startsWith('data:')) continue;
      const d = line.slice(5).trim(); if (d === '[DONE]') return;
      const j = JSON.parse(d); if (j.error) throw new Error(`Her AI failed: ${j.error.message ?? ''}`.slice(0, 200)); const t = j.choices?.[0]?.delta?.content; if (t) yield t;
    }
  }
}

/** Her whole reply as plain steps, for the ten moments, where nothing has to be quick. */
export async function replyText(brain, messages, opts, signal) {
  const inner = new AbortController(), sp = new Splitter(3), out = [];
  for await (const t of ask(brain, messages, AbortSignal.any([inner.signal, ...(signal ? [signal] : [])]), opts)) { out.push(...sp.feed(t)); }
  inner.abort(); out.push(...sp.end()); return out;
}

/** emit(event) for words, emit.sound(buffer) for sound. Returns the steps with how much sound each one was. */
export async function speakReply({ brain, voice, laughs, messages, emit, signal, t0 }) {
  const inner = new AbortController(), sig = AbortSignal.any([signal, inner.signal]), sp = new Splitter(3), queue = [], times = {}, steps = [];
  let wake, done = false, failed; const poke = () => { wake?.(); wake = null; }; const since = () => Math.round(performance.now() - t0);
  const add = (list) => { for (const x of list) { if (x.say) times.firstSentence ??= since(); queue.push(x); } if (list.length) poke(); };
  const writer = (async () => {
    try { for await (const t of ask(brain, messages, sig)) { times.firstWord ??= since(); add(sp.feed(t)); } add(sp.end()); }
    catch (e) { failed = e; } finally { done = true; poke(); }
  })();
  let ms = 0, now = null;
  try {
    for (;;) {
      if (!queue.length) { if (done) break; await new Promise((ok) => { wake = ok; if (queue.length || done) poke(); }); continue; }
      const x = queue.shift(); signal.throwIfAborted();
      if (x.leave) { emit({ t: 'leave' }); steps.push({ ...x, from: ms, to: ms }); continue; }
      if (x.laugh) { const w = laughs(); if (w) { emit({ t: 'laugh', at: ms, ms: w.ms, size: w.size }); times.firstSound ??= since(); emit.sound(w.pcm); steps.push({ ...x, from: ms, to: ms += w.ms }); } continue; }
      emit({ t: 'say', text: x.say, at: ms }); const from = ms; let started = false; now = { ...x, from };
      for await (let c of voice.say(x.say, sig)) {
        if (!started) { c = trimStart(c); if (!c.length) continue; started = true; }
        times.firstSound ??= since(); emit.sound(c); ms += c.length / 48;
      }
      steps.push({ ...x, from, to: ms }); now = null;
    }
    if (failed && !signal.aborted) throw failed;
  } catch (e) {
    if (!signal.aborted) throw e;
    if (now) steps.push({ ...now, to: Math.max(ms, now.from + 330 * now.say.split(' ').length) }); // cut off in the middle of this one
  } finally { inner.abort(); await writer; }
  return { steps, times, ms };
}

/** Drops near-silence at the very start of a sentence. It would only make her slower. */
function trimStart(c) { const n = c.length / 2; let i = 0; while (i < n && Math.abs(c.readInt16LE(i * 2)) < 200) i++; const k = Math.max(0, i - 240); return i >= n ? c.subarray(0, 0) : c.subarray(k * 2); }

/** What she got to say before being cut off, for her own memory of the talk. */
export function heardOf(steps, ms) {
  const out = []; let cut = false;
  for (const s of steps) {
    if (s.leave) continue; if (s.from >= ms) { cut = true; break; }
    if (s.laugh) { out.push('[laughter]'); continue; }
    if (ms >= s.to - 150) out.push(s.say); else { const w = s.say.split(' '), k = Math.max(1, Math.round(w.length * (ms - s.from) / (s.to - s.from))); out.push(w.slice(0, k).join(' ').replace(/[,.!?]$/, '') + '...'); cut = true; break; }
  }
  return { text: out.join(' '), cut };
}
