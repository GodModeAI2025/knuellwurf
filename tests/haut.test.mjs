import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST, TONES, blend, estimate, toneAt } from '../src/haut.js';

const wall = Array(20).fill([0.8, 0.8, 0.8]), hand = (color, part = 1) => Array(36).fill(color.map((v) => v * part));
test('Jede Stufe ergibt ihren Ton, dazwischen wird gemischt', () => {
  TONES.forEach((tone, i) => toneAt(i).forEach((v, k) => assert.ok(Math.abs(v - tone[k]) < 1e-9)));
  assert.ok(toneAt(1.5)[0] < TONES[1][0] && toneAt(1.5)[0] > TONES[2][0]);
});
test('Dunklere Haut ergibt nie eine hellere Stufe, die Stufe bleibt im Rahmen', () => {
  let last = -1;
  for (let i = 0; i <= 6; i += 0.25) { const at = estimate(hand(toneAt(i), 0.65), wall); assert.ok(at >= last - 0.12 && at >= 0 && at <= 6, `${i}: ${at} nach ${last}`); last = at; }
  assert.ok(estimate(hand(TONES[6], 0.65), wall) - estimate(hand(TONES[0], 0.65), wall) > 3);
});
test('Ein dunkles Kamerabild macht die Hand nicht dunkel', () => {
  const day = estimate(hand(TONES[2], 0.7), wall), dusk = estimate(hand(TONES[2], 0.45), wall.map((c) => c.map((v) => v * 0.65)));
  assert.ok(Math.abs(day - dusk) < 0.3, `${day} ${dusk}`);
});
test('Helle Haut im Schatten, stark gerötet, wird nicht dunkelbraun', () => { assert.ok(estimate(hand([0.37, 0.227, 0.206]), wall) < 3); });
// Die zehn Farben der Monk-Skala (skintone.google), von hell nach dunkel. Anders als TONES sind sie nicht das, woraus die Schätzung gebaut ist.
const MONK = ['f6ede4', 'f3e7db', 'f7ead0', 'eadaba', 'd7bd96', 'a07e56', '825c43', '604134', '3a312a', '292420'].map((hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));
test('Monk-Skala: sehr dunkle Haut wird nicht hell gezeichnet, helle nicht dunkel', () => {
  for (const part of [0.5, 0.65, 0.8]) {
    const seen = MONK.map((color) => estimate(hand(color, part), wall));
    seen.slice(0, 4).forEach((at, i) => assert.ok(at < 1.5, `Monk ${i + 1} bei Licht ${part}: ${at}`)); seen.slice(8).forEach((at, i) => assert.ok(at > 4, `Monk ${i + 9} bei Licht ${part}: ${at}`)); assert.ok(seen[7] > 3, `Monk 8 bei Licht ${part}: ${seen[7]}`);
  }
});
test('Aus den ersten Messungen zählt die Mitte, danach ändert sich der Ton nur langsam, der Handrücken fängt neu an', () => {
  let skin = null; for (const at of [5.4, 3.1, 2.9, 3, 3.2]) skin = blend(skin, at, false); assert.equal(skin.at, 3.1); assert.equal(skin.first.length, FIRST);
  skin = blend(skin, 6, false); assert.ok(skin.at > 3.1 && skin.at < 3.7); skin = blend(skin, 4, true); assert.equal(skin.at, 4); assert.ok(skin.back);
});
