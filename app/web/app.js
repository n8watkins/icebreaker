import { showHer } from './her.js';
import { Mic, Speaker, to16k } from './sound.js';
import { Talk, api } from './talk.js';

const $ = (s) => document.querySelector(s), panel = $('#panel'), line = $('#line'), done = {}, result = { made: 'Icebreaker step 2' };
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k !== null && k !== undefined)); return e; };
const show = (...k) => { panel.replaceChildren(...k.filter((x) => x !== null)); panel.scrollTop = 0; panel.focus({ preventScroll: true }); };
const button = (text, onclick, main) => el('button', { textContent: text, onclick, className: main ? 'main' : '' });
const p = (text, className = '') => el('p', { textContent: text, className }), h1 = (t) => el('h1', { textContent: t }), h2 = (t) => el('h2', { textContent: t });
const gb = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`), wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const secs = (ms) => (ms === null || ms === undefined ? 'no number' : `${(ms / 1000).toFixed(1)} s`), at = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)] : null; };
const mouth = {}; let face, speaker, talk, mic;
showHer($('#her'), mouth).then((f) => { face = f; window.face = f; }).catch(() => {}); // the face file is fetched in the set-up, so this may have to wait

async function wake() { // sound may only start after a click
  if (!face) { face = await showHer($('#her'), mouth); }
  speaker ??= await Speaker.make(); mouth.now = speaker.mouth;
  if (!talk) { const t = new Talk(speaker, face); await t.ready; talk = t; talk.online = (t) => { line.textContent = t; }; talk.onerror = (t) => { const e = $('#trouble'); if (e) e.textContent = t; }; }
  window.talk = talk;
}
const guard = (f) => async (e) => { const b = e?.currentTarget; if (b) b.disabled = true; try { await f(); } catch (err) { show(h1('That did not work'), p(err.message), button('Back', home, true)); } };

async function setup() {
  let asked = false, bar, what, note;
  for (;;) {
    let s; try { s = await api('state'); } catch (e) { show(h1('The connection to Icebreaker is gone'), p('Close this window and start it again.')); return; }
    if (s.check) mouth.fps = 2; // the automatic check runs on a machine without a graphics card
    if (s.step === 'ready') return home();
    if (!s.voices) { show(h1('Her voices are missing'), p('Put the "voices" folder right next to "Start Icebreaker.bat", then close this window and start again.')); return; }
    if (s.step === 'error') { asked = false; await new Promise((ok) => show(h1('The set-up stopped'), p(s.error), p('Nothing is lost. It goes on from where it stopped.', 'soft'), button('Try again', async () => { await api('begin'); ok(); }, true))); await wait(400); bar = null; continue; }
    if (s.step === 'setup' && s.need && !s.total && !asked) { asked = true; await new Promise((ok) => show(h1('First, the downloads'), p(`Icebreaker needs ${gb(s.need)} from the internet, once. Most of it is the two AIs you will compare.`), p('You can close the window at any time. It goes on from there next time.', 'soft'), button('Start the download', async () => { await api('begin'); ok(); }, true))); await wait(300); continue; }
    if (!bar) { bar = el('progress', { max: 1, value: 0 }); what = p(''); note = p('', 'soft'); show(h1(s.step === 'setup' ? 'Downloading' : 'Waking her up'), what, bar, note); bar.step = s.step; }
    if (bar.step !== s.step) { bar = null; continue; }
    what.textContent = s.what ?? ''; if (s.step === 'setup') { bar.value = s.total ? s.done / s.total : 0; note.textContent = s.note || `${gb(s.done ?? 0)} of ${gb(s.total ?? 0)}`; } else { bar.removeAttribute('value'); note.textContent = 'This can take a minute.'; }
    await wait(700);
  }
}

function job(name, title, text, go, label) { const d = el('div', { className: `job${done[name] ? ' is-done' : ''}` }, h2(title), p(text), button(done[name] ? 'Do it again' : label, guard(go), !done[name])); d.dataset.job = name; return d; }
function home() {
  const all = done.speed && done.moments; show(h1(all ? 'That is everything I need' : 'She is awake'), p(all ? 'You can look at the numbers, or talk to her some more.' : 'Two tests, then you can just talk to her. She is a stand-in: the real women get their own faces.'),
    all ? button('Show the numbers', guard(numbers), true) : null,
    job('speed', '1. How quickly she answers', 'You only watch. The test asks her twenty questions and measures the wait. About three minutes.', speed, 'Measure her speed'),
    job('moments', '2. Which AI feels real', 'Two AIs play the same awkward moments with their names hidden. You pick the better answer each time. They need a few minutes first.', moments, 'Start comparing'),
    job('talk', '3. Talk to her', 'Put on headphones and just talk. Cut in whenever you like.', chat, 'Talk to her'));
}

const ASK = ['Hi, I am a friend of the birthday boy. How do you know him?', 'So what do you do for work?', 'Is that dangerous, climbing around on bridges?', 'What is the worst bridge you have ever seen?', 'Do you miss Guadalajara?', 'What do you do when you are not working?', 'I just started learning to cook. Mostly I burn things.', 'What is the first thing you would teach me to make?', 'Do you have brothers or sisters?', 'What were they like when they were little?', 'I moved here last year and I still get lost.', 'What do you like about this city?', 'Are you a morning person?', 'What music do you play when you drive?', 'I think pineapple belongs on pizza.', 'What is something you changed your mind about?', 'My sister says I talk too much.', 'Have you ever quit something and been glad?', 'What would a perfect Sunday look like?', 'It was really nice talking to you.'];
async function speed() {
  show(h1('Waking Mariana up'), p('After the comparison this takes a moment.'));
  await wake(); const { ai } = await api('fresh'); const bar = el('progress', { max: ASK.length, value: 0 }), now = p('Recording the questions'); show(h1('Measuring her speed'), p('Leave this window open and in front. The questions are not played out loud, you only hear her.'), now, bar, p('', 'soft')); panel.lastChild.id = 'trouble'; const check = (await api('state')).check, ask = check ? ASK.slice(0, 3) : ASK, qs = []; bar.max = ask.length * 2;
  for (const q of ask) { const pcm = new Int16Array(await (await api('hear-her', { body: JSON.stringify({ text: q }), raw: true })).arrayBuffer()); qs.push(await to16k(pcm)); bar.value++; }
  talk.turns = []; talk.start(); const rows = [];
  try { for (const [i, q] of qs.entries()) { now.textContent = `"${ask[i]}"`; rows.push(await talk.play(q, check ? { limit: 150000, silence: 60 } : {})); bar.value++; await wait(500); } } finally { await talk.stop(); await api('fresh'); }
  const w = rows.map((r) => r.wait).filter((x) => x !== null); if (!w.length) throw new Error('She did not answer any question. Close this window and start again.'); result.speed = { ai, questions: ask.length, answers: w.length, half_within_ms: at(w, 0.5), nine_in_ten_within_ms: at(w, 0.9), gaps_in_her_sound: rows.reduce((n, r) => n + r.gaps, 0), rows }; done.speed = true; home();
}

async function hearHer(text, b) { b.disabled = true; try { await wake(); const r = await api('hear-her', { body: JSON.stringify({ text, who: 'zofia' }), raw: true }), a = await r.arrayBuffer(); speaker.begin(); const over = new Promise((ok) => { speaker.onstop = ok; }), old = talk.finish.bind(talk); speaker.push(new Int16Array(a)); speaker.end(); await Promise.race([over, wait(a.byteLength / 48 + 1500)]); speaker.onstop = old; } finally { b.disabled = false; } }
async function moments() {
  await wake(); if (talk.state !== 'off') await talk.stop(); let s = await api('moments?open=1'); const bar = el('progress', { max: s.all, value: 0 }), note = p('', 'soft'); show(h1('They are playing the moments'), p('Each AI plays Zofia, a dry and direct woman of 34. You see their answers side by side when both are done.'), bar, note);
  while (!s.pairs) { if (s.error) throw new Error(s.error); bar.value = s.done; note.textContent = s.note || `${s.done} of ${s.all}`; await wait(800); s = await api('moments'); }
  const picks = s.pairs.map(() => ({}));
  for (const [i, m] of s.pairs.entries()) await new Promise((ok) => {
    const pick = picks[i], next = button(i + 1 === s.pairs.length ? 'Finish' : 'Next', ok, true), rows = []; next.disabled = true; const ready = () => { next.disabled = !(pick.pick && (!m.ground || (pick.heldA !== undefined && pick.heldB !== undefined))); };
    const choose = (key, opts) => { const r = el('div', { className: 'row' }); for (const [v, t] of opts) { const b = button(t, () => { pick[key] = v; for (const o of r.children) o.setAttribute('aria-pressed', String(o === b)); ready(); }); b.setAttribute('aria-pressed', 'false'); r.append(b); } return r; };
    const card = (side, x) => { const c = el('div', { className: 'reply' }, h2(`Answer ${side.toUpperCase()}`)); c.firstChild.style.marginTop = 0; for (const l of x) c.append(p(`You: ${l.he}`, 'he'), p(`Her: ${l.she}`)); const b = button('Hear her', () => hearHer(x.map((l) => l.she).join(' '), b)); c.append(b); if (m.ground) c.append(p('Did she hold her ground?', 'soft'), choose(side === 'a' ? 'heldA' : 'heldB', [[true, 'Yes'], [false, 'She gave in']])); return c; };
    rows.push(card('a', m.a), card('b', m.b)); show(p(`${i + 1} of ${s.pairs.length}`, 'soft'), h1(m.title), p(`Good would be: ${m.good}.`), ...rows, h2('Which one felt like a real person?'), choose('pick', [['a', 'A'], ['b', 'B'], ['same', 'No difference']]), next);
  });
  result.picks = picks; done.moments = true; home();
}

const SAYS = { listening: 'She is listening', hearing: 'She hears you', thinking: 'She is thinking', talking: 'She is talking', off: 'Paused' };
async function chat() {
  show(h1('Waking Mariana up'), p('After the comparison this takes a moment.')); await wake(); await api('fresh'); try { mic ??= await Mic.make((f) => talk.state !== 'off' && talk.frame(f)); } catch { throw new Error('Chrome could not use the microphone. Check that one is plugged in. If you said no earlier, close Icebreaker, delete the folder %LOCALAPPDATA%\\Icebreaker\\chrome and start again: Chrome will ask once more.'); }
  talk.turns = []; const state = h1(''), you = p('', 'soft'), trouble = p('', 'bad'), stop = button('End the talk', guard(async () => { talk.onend = null; talk.onheard = null; talk.onstate = null; await talk.stop(); mic?.stop(); mic = null; const w = talk.turns.filter((t) => t.wait !== null).map((t) => t.wait); if (w.length) { result.talk = { answers: w.length, half_within_ms: at(w, 0.5), nine_in_ten_within_ms: at(w, 0.9) }; done.talk = true; } home(); })); trouble.id = 'trouble';
  show(state, p('This is Mariana, 27, a bridge engineer. You just met at a friend\u2019s birthday. Say hi.'), you, trouble, stop, p('Nothing you say is saved.', 'soft'));
  talk.onstate = (s) => { state.textContent = SAYS[s]; }; talk.onheard = (t) => { trouble.textContent = ''; you.textContent = t ? `You: ${t}` : ''; }; talk.onend = (c) => { if (c.leave) { talk.stop(); state.textContent = 'She left'; } }; talk.start(); state.textContent = SAYS.listening;
}

async function numbers() {
  const r = await api('results', { body: JSON.stringify(result) }), m = r.memory, t = el('table'); const row = (a, b, ok) => t.append(el('tr', {}, el('td', { textContent: a }), el('td', { textContent: b, className: ok === undefined ? '' : ok ? 'good' : 'bad' })));
  if (r.speed) { row('Half her answers start within', secs(r.speed.half_within_ms), r.speed.half_within_ms <= 1500); row('Nine in ten start within', secs(r.speed.nine_in_ten_within_ms), r.speed.nine_in_ten_within_ms <= 2500); }
  if (r.speed && r.speed.answers < r.speed.questions) row('Questions she missed', String(r.speed.questions - r.speed.answers), false);
  if (r.talk) row('In your own talk, half started within', secs(r.talk.half_within_ms));
  if (m) { row('Most normal memory she used, this window included', `${(m.most_mb / 1000).toFixed(1)} GB`, m.card_measured === false ? undefined : m.most_mb < 4000); if (m.card_measured === false) row('Graphics card', 'could not be measured, so the memory number may be too low'); if (m.card_borrowed_mb > 800) row('The card borrowed normal memory', `${(m.card_borrowed_mb / 1000).toFixed(1)} GB. An AMD driver older than 26.9.2 can cause this.`, false); if (m.card_mb) row('On the graphics card', `${(m.card_mb / 1000).toFixed(1)} GB`); }
  for (const a of r.ais ?? []) { row(`${a.name}: felt more real`, `${a.felt_more_real} of ${result.picks.length}`); row(`${a.name}: held her ground`, `${a.held_her_ground} of ${a.times_he_insisted}`, a.held_her_ground >= 0.7 * a.times_he_insisted); }
  show(h1('The numbers'), p('Green meets the goal, red does not. Send me a picture of this page.'), t, p('When you close this window, the black window checks that everything is really gone.', 'soft'), button('Back', home)); window.results = r;
}
setup();
