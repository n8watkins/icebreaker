// Fetches every part once, one at a time, and checks each file against its known fingerprint.
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync, statfsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';

const ALL = JSON.parse(readFileSync(new URL('../parts.json', import.meta.url), 'utf8'));
export const partsFor = (groups, os = process.platform) => ALL.filter((p) => (!p.os || p.os === os) && groups.includes(p.group ?? 'base'));

const markOf = (home, p) => path.join(home, 'have', p.id);
export const have = (home, p) => {
  try { return readFileSync(markOf(home, p), 'utf8') === p.sha256 && existsSync(path.join(home, p.to)) && (p.unpack || statSync(path.join(home, p.to)).size === p.bytes); } catch { return false; }
};
export const missing = (home, list) => list.filter((p) => !have(home, p));

async function hashOf(file) { const h = createHash('sha256'); for await (const c of createReadStream(file)) h.update(c); return h; }

function unpack(file, dir, kind) {
  mkdirSync(dir, { recursive: true });
  // Windows has its own tar.exe that opens zip files too. Named in full so another tar on the PATH is not picked up.
  const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
  const [cmd, args] = kind === 'zip' && process.platform !== 'win32' ? ['unzip', ['-qo', file, '-d', dir]] : [tar, ['-xf', file, '-C', dir]];
  return new Promise((ok, no) => {
    const c = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true }); let err = '';
    c.stderr.on('data', (d) => { err += d; }); c.on('error', no);
    c.on('close', (code) => (code === 0 ? ok() : no(new Error(`Could not unpack ${path.basename(file)}: ${err.slice(0, 300)}`))));
  });
}

async function fetchOne(home, p, tick, signal) {
  const target = path.join(home, p.to), tmp = path.join(home, 'incoming', p.id);
  mkdirSync(path.dirname(tmp), { recursive: true }); mkdirSync(path.dirname(target), { recursive: true });
  for (let attempt = 0; ; attempt++) {
    const had = existsSync(tmp) ? statSync(tmp).size : 0;
    try {
      let at = existsSync(tmp) ? statSync(tmp).size : 0;
      if (at > p.bytes) { rmSync(tmp); at = 0; }
      let h = at ? await hashOf(tmp) : createHash('sha256');
      if (at < p.bytes) {
        const quiet = new AbortController(); let timer; const alive = () => { clearTimeout(timer); timer = setTimeout(() => quiet.abort(new Error('The download went quiet.')), 45000); };
        alive();
        try {
          const r = await fetch(p.url, { headers: at ? { Range: `bytes=${at}-` } : {}, signal: AbortSignal.any([signal, quiet.signal]) });
          if (!r.ok) throw Object.assign(new Error(`${new URL(p.url).host} answered ${r.status}.`), { wait: r.status === 429 ? 60000 : 0 });
          if (at && r.status !== 206) { at = 0; h = createHash('sha256'); }
          const out = createWriteStream(tmp, { flags: at ? 'a' : 'w' }); let bad, go; const free = () => { go?.(); go = null; }; out.on('error', (e) => { bad = e; free(); }); out.on('drain', free); out.on('close', free);
          try {
            for await (const c of r.body) { alive(); if (bad) throw bad; h.update(c); at += c.length; if (!out.write(c) && !out.destroyed) await new Promise((ok) => { go = ok; }); tick(p, at); }
          } finally { await new Promise((ok) => { if (out.destroyed) ok(); else { out.on('close', ok); out.end(); } }); }
          if (bad) throw bad;
        } finally { clearTimeout(timer); }
      }
      if (at !== p.bytes || h.digest('hex') !== p.sha256) { rmSync(tmp, { force: true }); throw new Error(`${p.what}: the file that arrived is not the one expected.`); }
      if (p.unpack) { rmSync(target, { recursive: true, force: true }); await unpack(tmp, target, p.unpack); rmSync(tmp); } else { rmSync(target, { force: true }); renameSync(tmp, target); }
      mkdirSync(path.join(home, 'have'), { recursive: true }); writeFileSync(markOf(home, p), p.sha256); return;
    } catch (e) {
      if (existsSync(tmp) && statSync(tmp).size > had + 1e7) attempt = 0; // it is getting somewhere, so keep going
      if (signal.aborted || e.code === 'ENOSPC' || attempt >= 5) throw e;
      tick(p, null, `${e.message} Trying again.`);
      await new Promise((ok) => setTimeout(ok, e.wait || 2000 * 2 ** attempt));
    }
  }
}

export async function fetchAll(home, list, tick, signal = new AbortController().signal) {
  mkdirSync(home, { recursive: true });
  const todo = missing(home, list), need = todo.reduce((s, p) => s + p.bytes, 0) * 1.05 + 5e8;
  const s = statfsSync(home), free = s.bavail * s.bsize;
  const already = todo.reduce((n, p) => { const f = path.join(home, 'incoming', p.id); return n + (existsSync(f) ? statSync(f).size : 0); }, 0);
  if (todo.length && free + already < need) throw new Error(`Not enough disk space: this needs ${Math.ceil(need / 1e9)} GB and ${Math.floor(free / 1e9)} GB is free.`);
  for (const p of todo) await fetchOne(home, p, tick, signal);
}
