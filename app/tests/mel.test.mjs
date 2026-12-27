// Compares our sound picture with numbers made by the original (Whisper's feature extractor in Hugging Face transformers).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { mel } from '../web/mel.js';
const want = JSON.parse(readFileSync(new URL('./mel.json', import.meta.url), 'utf8'));
test('same as the original', () => { const a = Float32Array.from({ length: want.samples }, (_, i) => 0.3 * Math.sin(i * 0.05) * Math.sin(i * 0.0007) + 0.1 * Math.sin(i * 0.31)); const m = mel(a); for (const [i, v] of want.points) assert.ok(Math.abs(m[i] - v) < 1e-3, `${i}: ${m[i]} is not ${v}`); });
