// Starts and stops the three helper programs. Each one listens only on this computer, on a port picked at random.
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import net from 'node:net';
import path from 'node:path';

const win = process.platform === 'win32', exe = (n) => (win ? `${n}.exe` : n);
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
export const freePort = () => new Promise((ok, no) => { const s = net.createServer(); s.on('error', no); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

function find(dir, name) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) { const hit = find(f, name); if (hit) return hit; } else if (e.name === name) return f;
  }
  return null;
}

class Program {
  constructor(name) { this.name = name; }
  async start(home, dir, bin, args, { env = {}, probe, wait = 60000 }) {
    await this.stop();
    const file = existsSync(dir) && find(dir, exe(bin)); if (!file) { rmSync(dir, { recursive: true, force: true }); throw new Error(`${exe(bin)} is gone. Your antivirus may have removed it. "Try again" fetches it once more.`); }
    mkdirSync(path.join(home, 'logs'), { recursive: true });
    const log = createWriteStream(path.join(home, 'logs', `${this.name}.log`)); let tail = '';
    const c = spawn(file, args, { cwd: path.dirname(file), env: { ...cleanEnv(), ...env }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    this.child = c; this.gone = false; this.base = `http://127.0.0.1:${this.port}`;
    for (const s of [c.stdout, c.stderr]) s.on('data', (d) => { tail = (tail + d).slice(-4000); log.write(d); });
    this.ended = new Promise((ok) => { c.on('error', (e) => { this.gone = true; tail += e.message; ok(); }); c.on('close', () => { this.gone = true; log.end(); ok(); }); c.on('exit', (code) => { this.code = code; }); });
    const t0 = Date.now();
    for (;;) {
      if (this.child !== c) throw new Error(`${this.name} was stopped while starting.`);
      if (this.gone) throw new Error(`${this.name} stopped while starting. Its last words: ${tail.trim().split('\n').slice(-3).join(' ').slice(-400) || `none (code ${this.code})`}`);
      try { if ((await fetch(this.base + probe, { signal: AbortSignal.timeout(1500), headers: this.headers ?? {} })).status === 200) return Date.now() - t0; } catch { /* not up yet */ }
      if (Date.now() - t0 > wait) { await this.stop(); throw new Error(`${this.name} took too long to start.`); }
      await sleep(150);
    }
  }
  get running() { return !!this.child && !this.gone; }
  get pid() { return this.child?.pid; }
  async stop() { const c = this.child; if (!c) return; if (!this.gone) { c.kill(); if (!(await Promise.race([this.ended.then(() => true), sleep(4000)]))) c.kill('SIGKILL'); await Promise.race([this.ended, sleep(4000)]); } if (this.child === c) this.child = null; }
}

/** No login keys or cloud settings are handed to the helpers. */
function cleanEnv() { const e = { ...process.env }; for (const k of Object.keys(e)) if (/token|secret|password|api_?key|^HF_|^HUGGING|^LLAMA_/i.test(k)) delete e[k]; return e; }

export class Brain extends Program {
  constructor() { super('her AI'); this.key = randomBytes(16).toString('hex'); this.headers = { Authorization: `Bearer ${this.key}` }; }
  async open(home, which) {
    this.port = await freePort(); this.which = which; const cpu = process.env.ICEBREAKER_CPU === '1';
    const args = ['-m', path.join(home, 'models', `${which}.gguf`), '--host', '127.0.0.1', '--port', String(this.port), '-c', which === 'tiny' ? '4096' : '8192', '-np', '1', '--cache-ram', '0', '--ctx-checkpoints', '2', '--load-mode', 'none', '--fit', 'off', '--jinja', '--reasoning', 'off', '--no-webui'];
    args.push(...(cpu ? ['-ngl', '0'] : ['-ngl', 'all']));
    return this.start(home, path.join(home, 'llama'), 'llama-server', args, { env: { LLAMA_API_KEY: this.key }, probe: '/health', wait: 240000 });
  }
}

export class Ears extends Program {
  constructor() { super('listening'); }
  async open(home) {
    this.port = await freePort();
    return this.start(home, path.join(home, 'whisper'), 'whisper-server', ['-m', path.join(home, 'models', 'ears.bin'), '--host', '127.0.0.1', '--port', String(this.port), '-t', '4', '-nt', '-ng', '-sns', '-l', 'en'], { probe: '/', wait: 60000 });
  }
  /** wav: 16 kHz mono. Reading only as much as was said is much quicker than the full 30 seconds. */
  async hear(wav, seconds, signal) {
    const f = new FormData(); f.append('file', new Blob([wav]), 'a.wav'); f.append('response_format', 'json'); f.append('temperature', '0');
    f.append('temperature_inc', '0'); f.append('audio_ctx', String(seconds > 22 ? 0 : Math.max(512, Math.ceil((seconds * 1.15 + 3) * 50 / 64) * 64))); // too little room makes it stutter for seconds
    const r = await fetch(`${this.base}/inference`, { method: 'POST', body: f, signal }); if (!r.ok) throw new Error(`Listening failed (${r.status}).`);
    return ((await r.json()).text ?? '').replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, ' ').replace(/\s+/g, ' ').trim();
  }
}

export class Voice extends Program {
  constructor() { super('her voice'); }
  async open(home, file) {
    if (statSync(file).size < 1000) throw new Error('That voice file is empty.');
    this.port = await freePort(); this.file = file; const q = (f) => JSON.stringify(path.join(home, 'models', f).replaceAll('\\', '/'));
    const yaml = readFileSync(new URL('../data/voice.yaml', import.meta.url), 'utf8').replaceAll('@MODEL@', q('voice.safetensors')).replaceAll('@WORDS@', q('voice-tokenizer.json'));
    const cfg = path.join(home, 'models', 'voice.yaml'); writeFileSync(cfg, yaml);
    return this.start(home, path.join(home, 'pocket'), 'pocket-tts', ['serve', '--host', '127.0.0.1', '--port', String(this.port), '--config', cfg, '--quantize', '--default-voice', file], { env: { HF_HUB_OFFLINE: '1', HF_HOME: path.join(home, 'hf'), RAYON_NUM_THREADS: '4' }, probe: '/health', wait: 60000 });
  }
  /** Yields 24 kHz 16-bit sound as it is made. */
  async *say(text, signal) {
    const f = new FormData(); f.append('text', text);
    const r = await fetch(`${this.base}/tts`, { method: 'POST', body: f, signal }); if (!r.ok) throw new Error(`Her voice failed (${r.status}).`);
    let skip = 44, odd = null;
    for await (let c of r.body) {
      c = Buffer.from(c); if (skip) { const n = Math.min(skip, c.length); c = c.subarray(n); skip -= n; }
      if (odd) { c = Buffer.concat([odd, c]); odd = null; } if (c.length % 2) { odd = c.subarray(c.length - 1); c = c.subarray(0, c.length - 1); }
      if (c.length) yield c;
    }
  }
}
