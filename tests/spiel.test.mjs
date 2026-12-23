import assert from 'node:assert/strict';
import test from 'node:test';
import { ROOMS } from '../src/raum.js';
import { blow, restore, score, slot } from '../src/spiel.js';

test('Serie zählt hoch, Rekord bleibt, Fehlwurf setzt auf null', () => {
  let s = { series: 0, best: 0, wind: 1 };
  s = score(s, true, ROOMS.buero); assert.deepEqual([s.series, s.best, s.record], [1, 1, false], 'der erste Treffer ist noch kein Rekord');
  s = score(s, true, ROOMS.buero); assert.deepEqual([s.series, s.best, s.record], [2, 2, true]);
  s = score(s, false, ROOMS.buero); assert.deepEqual([s.series, s.best, s.record, s.lost], [0, 2, false, 2]);
  s = score(s, true, ROOMS.buero); assert.deepEqual([s.series, s.best, s.record], [1, 2, false]);
});
test('Wind: nie still, nie stärker als erlaubt, eine Stelle nach dem Komma, beide Richtungen', () => {
  for (const room of Object.values(ROOMS)) {
    const all = Array.from({ length: 3000 }, () => blow(room));
    for (const w of all) assert.ok(Math.abs(w) >= 0.4 && Math.abs(w) <= room.wind && Math.abs(w * 10 - Math.round(w * 10)) < 1e-9);
    const left = all.filter((w) => w > 0).length; assert.ok(left > 1300 && left < 1700);
  }
});
test('gespeicherter Stand: gut bleibt, Verbogenes wird ersetzt', () => {
  const good = { [slot('keller', false)]: { series: 3, best: 9, wind: -5.5 } };
  assert.deepEqual(restore(good)[slot('keller', false)], { series: 3, best: 9, wind: -5.5 });
  for (const bad of [null, 7, 'x', { keller: null }, { keller: { series: -1, best: 'viel', wind: 99 } }, { keller: { series: 1.5, best: 1e99, wind: '<b>' } }]) {
    const s = restore(bad).keller; assert.equal(s.series, 0); assert.equal(s.best, 0); assert.ok(Math.abs(s.wind) >= 0.4 && Math.abs(s.wind) <= ROOMS.keller.wind);
  }
  assert.equal(restore({ buero: { series: 5, best: 2, wind: 1 } }).buero.best, 5, 'Rekord nie kleiner als die Serie');
  assert.equal(Object.keys(restore({})).length, 6);
});
