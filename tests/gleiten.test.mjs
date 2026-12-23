import assert from 'node:assert/strict';
import test from 'node:test';
import { glide } from '../src/gleiten.js';

const who = (way = { x: 0, y: 0 }, missed = false) => ({ way, missed }), at = (x, y, of) => ({ x, y, z: 0.7, m: 1000, bones: [{ x: 0, y: 0, z: 0 }], right: true, who: of });
const play = (hand, goal, ms) => { const seen = []; for (let t = 0; t < ms && hand; t += 16) { hand = glide(hand, goal, 16, 700); seen.push(hand); } return seen; };

test('eine neue Hand steht sofort da, bei derselben gleitet das Bild hinterher und bringt die Haltung mit', () => {
  const one = who(), first = glide(null, at(100, 100, one), 16, 700); assert.equal(first.x, 100);
  const all = play({ ...first, pose: 'Faust' }, at(140, 100, one), 200); assert.ok(all[0].x > 100 && all[0].x < 140 && Math.abs(all.at(-1).x - 140) < 0.5); assert.equal(all.at(-1).pose, 'Faust');
  assert.equal(glide(first, at(500, 100, who()), 16, 700).x, 500);
});
test('fehlt sie im Schwung, bewegt sie sich weiter und bleibt nicht in der Luft stehen, eine ruhige bleibt', () => {
  const down = who({ x: 0.2, y: 1.5 }, true), still = who({ x: 0.1, y: 0.1 }, true);
  const last = play(at(100, 400, down), at(100, 400, down), 300).at(-1); assert.ok(last.y > 780 && last.x > 130, `${last.x} ${last.y}`);
  assert.equal(play(at(100, 400, still), at(100, 400, still), 300).at(-1).y, 400);
});
test('ist sie weg, sinkt der Arm aus dem Bild und verschwindet nicht auf einen Schlag', () => {
  const seen = play(at(100, 400, who()), null, 2000); assert.ok(seen.length > 8 && seen.length < 40, `${seen.length} Bilder`); assert.equal(seen.at(-1), null);
  seen.slice(1, -1).forEach((h, i) => assert.ok(h.y > seen[i].y && h.y - seen[i].y < 60)); assert.equal(glide(null, null, 16, 700), null);
});
