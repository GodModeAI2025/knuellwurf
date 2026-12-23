import assert from 'node:assert/strict';
import test from 'node:test';
import { HAND, learn, power, restore, steer, verdict } from '../src/schwung.js';

test('rund um den eigenen Schwung reicht die Kraft genau, weit daneben nicht', () => {
  for (const normal of [1, HAND, 4]) {
    for (const f of [0.7, 1, 1.4]) assert.equal(power(normal * f, normal, false), 1);
    for (const f of [0.5, 1, 2]) assert.equal(power(normal * f, normal, true), 1);
    assert.ok(power(normal * 0.4, normal, false) < 0.95 && power(normal * 2.5, normal, false) > 1.05);
  }
  assert.ok(power(0.01, 2, false) >= 0.55 && power(99, 2, false) <= 1.35);
});
test('mehr Tempo heißt nie weniger Kraft', () => { let last = 0; for (let v = 0.1; v < 12; v += 0.05) { const f = power(v, 2, false); assert.ok(f >= last); last = f; } });
test('Easy Mode zieht zur Mitte, ohne die Seite zu wechseln', () => {
  for (const need of [-0.4, 0, 0.3]) for (let off = -1; off <= 1; off += 0.05) { const s = steer(need + off, need, true) - need; assert.ok(Math.abs(s) <= Math.abs(off) + 1e-9 && s * off >= 0); assert.equal(steer(need + off, need, false), need + off); }
});
test('Einwerfen: der mittlere Wurf zählt, ein Ausreißer nicht', () => {
  assert.deepEqual(learn([{ speed: 2, aim: 0.1 }, { speed: 9, aim: -0.9 }, { speed: 2.4, aim: 0.12 }]), { normal: 2.4, bias: 0.1 });
  assert.deepEqual(learn(Array(3).fill({ speed: 0.7, aim: 2 })), { normal: 0.7, bias: 0.45 });
});
test('gespeicherter Schwung: nur sinnvolle Werte', () => {
  assert.deepEqual(restore({ normal: 2, bias: 0.1, x: 1 }), { normal: 2, bias: 0.1 });
  for (const bad of [null, undefined, {}, { normal: '2', bias: 0 }, { normal: NaN, bias: 0 }, { normal: 99, bias: 0 }, { normal: 2, bias: 3 }]) assert.equal(restore(bad), null);
});
test('Urteil nennt zuerst die Kraft, dann die Seite', () => { assert.equal(verdict(0, 0, 0.7), 'zu schwach'); assert.equal(verdict(0, 0, 1.2), 'zu fest'); assert.equal(verdict(-0.4, 0, 1), 'zu weit links'); assert.equal(verdict(0.1, -0.3, 1), 'zu weit rechts'); });
