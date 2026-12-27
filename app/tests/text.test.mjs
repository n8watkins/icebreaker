import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Splitter } from '../server/text.mjs';
import { heardOf } from '../server/talk.mjs';
const run = (t) => { const s = new Splitter(3), o = []; for (const c of t) o.push(...s.feed(c)); o.push(...s.end()); return o.map((x) => x.say ?? (x.laugh ? '<laugh>' : '<leave>')); };

test('sentences, laughs and leaving', () => {
  assert.deepEqual(run('[laughter] Oh no. That was terrible! [leaves]'), ['<laugh>', 'Oh no.', 'That was terrible!', '<leave>']);
  assert.deepEqual(run('One. Two. Three. Four. [leaves]'), ['One.', 'Two.', 'Three.', '<leave>']);
  assert.deepEqual(run('Mr. Smith walked 3.5 km. Really?'), ['Mr. Smith walked 3.5 km.', 'Really?']);
});
test('nothing that should not be read out loud', () => {
  assert.deepEqual(run('*smiles* Fine (she shrugs) then \u2014 go on \u{1F600}'), ['Fine then, go on']);
  assert.deepEqual(run('No (chuckles) really'), ['No', '<laugh>', 'really']);
  assert.deepEqual(run('Well [lau'), ['Well']);
  assert.deepEqual(run('...'), []);
});
test('she only remembers what she got to say', () => {
  const s = [{ say: 'I like bridges.', from: 0, to: 1000 }, { say: 'They hold me up when I am tired.', from: 1000, to: 3000 }];
  assert.deepEqual(heardOf(s, Infinity), { text: 'I like bridges. They hold me up when I am tired.', cut: false });
  assert.deepEqual(heardOf(s, 2000), { text: 'I like bridges. They hold me up...', cut: true });
  assert.deepEqual(heardOf(s, 0), { text: '', cut: true });
});
