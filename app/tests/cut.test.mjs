// Cutting her off keeps what she said so far, and stops the AI and the voice at once.
import assert from 'node:assert/strict';
import http from 'node:http';
import { after, test } from 'node:test';
import { heardOf, speakReply } from '../server/talk.mjs';
test('cut off in the middle', async () => {
  let gone = false; const srv = globalThis.srv = http.createServer((q, s) => { s.writeHead(200); let i = 0; const w = 'I like bridges. They hold me up when I am tired. '.split(' '); const t = setInterval(() => s.write(`data: ${JSON.stringify({ choices: [{ delta: { content: `${w[i++ % w.length]} ` } }] })}\n\n`), 3); s.on('close', () => { gone = true; clearInterval(t); }); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const stop = new AbortController(), said = []; const emit = (e) => said.push(e); emit.sound = () => {};
  const voice = { async *say(text, sig) { for (let i = 0; i < 20; i++) { await new Promise((ok) => setTimeout(ok, 5)); sig.throwIfAborted(); yield Buffer.alloc(4800, 0x20); } } };
  setTimeout(() => stop.abort(), 180); const r = await speakReply({ brain: { base: `http://127.0.0.1:${srv.address().port}`, headers: {} }, voice, laughs: () => null, messages: [], emit, signal: stop.signal, t0: performance.now() });
  assert.equal(r.steps[0].say, 'I like bridges.'); assert.equal(heardOf(r.steps, 1e9).text.startsWith('I like bridges.'), true); assert.equal(heardOf(r.steps, 1400).text, 'I like...');
  await new Promise((ok) => setTimeout(ok, 50)); assert.equal(gone, true);
});
after(() => { globalThis.srv?.closeAllConnections(); globalThis.srv?.close(); });
