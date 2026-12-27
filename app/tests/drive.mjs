// Clicks through the real window like a person would. Used by the automatic Windows check.
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';
const home = process.env.ICEBREAKER_HOME, out = process.env.OUT ?? home, wait = (ms) => new Promise((ok) => setTimeout(ok, ms)); let b, page;
for (let i = 0; !page; i++) { try { b ??= await chromium.connectOverCDP('http://127.0.0.1:9333'); page = b.contexts()[0].pages().find((p) => p.url().startsWith('http://127.0.0.1')); } catch { b = null; } if (!page) { if (i > 300) throw new Error('The window never opened.'); await wait(1000); } }
const bad = [], shot = (n) => page.screenshot({ path: `${out}/${n}.png` }).catch(() => {}); page.on('pageerror', (e) => bad.push(e.message)); page.on('request', (r) => { if (!/^(http:\/\/127\.0\.0\.1|data:|blob:)/.test(r.url())) bad.push(`The page tried to reach ${r.url()}`); });
const title = () => page.locator('h1').first().innerText(), until = async (f, secs, what) => { const t = Date.now(); for (;;) { const h = await title().catch(() => ''); if (f(h)) return h; if (/did not work|set-up stopped|is gone|missing/.test(h)) { await shot('trouble'); throw new Error(`${what}: ${await page.locator('main').innerText()}`); } if (Date.now() - t > secs * 1000) { await shot('trouble'); throw new Error(`${what} took too long, stuck at "${h}".`); } await wait(500); } };
try {
  const first = await until((h) => /downloads|awake/.test(h), 120, 'Starting'); if (/downloads/.test(first)) await page.getByRole('button', { name: 'Start the download' }).click();
  await until((h) => /awake/.test(h), 500, 'Set-up'); await wait(1500); await shot('awake');
  await page.getByRole('button', { name: 'Measure her speed' }).click(); await until((h) => /awake/.test(h), 280, 'Speed test'); console.log('speed test done');
  await page.getByRole('button', { name: 'Start comparing' }).click(); await until((h) => !/awake|playing/.test(h), 400, 'Ten moments'); await shot('pair');
  for (let i = 0; i < 40 && !/everything I need/.test(await title()); i++) { for (const r of await page.locator('.reply .row').all()) await r.getByRole('button', { name: 'Yes' }).click(); await page.getByRole('button', { name: 'A', exact: true }).click(); await page.getByRole('button', { name: /^(Next|Finish)$/ }).click(); await wait(60); }
  console.log('ten moments done');
  await page.getByRole('button', { name: 'Talk to her' }).click(); await until((h) => /listening|hears|thinking|talking/.test(h), 60, 'Talking'); await wait(4000); await shot('talk'); await page.getByRole('button', { name: 'End the talk' }).click(); await until((h) => /everything I need/.test(h), 30, 'Ending the talk');
  await page.getByRole('button', { name: 'Show the numbers' }).click(); await until((h) => /numbers/.test(h), 30, 'Numbers'); await shot('numbers'); const r = await page.evaluate(() => window.results); writeFileSync(`${out}/numbers.json`, JSON.stringify(r, null, 1)); console.log(JSON.stringify({ ...r, picks: undefined, speed: { ...r.speed, rows: r.speed.rows } }));
  if (r.speed.answers < 3) bad.push('Not every question was answered.');
  if (bad.length) throw new Error(bad.join('\n')); console.log('All good.');
} catch (e) { console.log((await page.evaluate(() => [...(window.talk?.log ?? []).map((x) => x.join(' ')), JSON.stringify(window.talk?.turns)].join('\n')).catch(() => ''))); throw e;
} finally { try { const s = await b.newBrowserCDPSession(); await s.send('Browser.close'); } catch { /* already closing */ } }
process.exit(0);
