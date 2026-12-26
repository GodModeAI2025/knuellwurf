import assert from 'node:assert/strict';
import test from 'node:test';
import { START, fly, need } from '../src/flug.js';
import { ARM, BIN, ROOMS } from '../src/raum.js';
import { HAND, adopt, attempt, compare, learn, pace, power, restore, shot, steer, swipe, stuck, verdict } from '../src/schwung.js';
import { blow } from '../src/spiel.js';

const DEGREE = Math.PI / 180, rooms = Object.values(ROOMS), CALM = { slope: 0, force: 1 }, OWN = { normal: HAND, side: 0 }, near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what ?? ''} ${a} statt ${b}`);
// Ein Schwung mit so viel mal dem nötigen Tempo und in diese Richtung, geworfen wie im Spiel.
const swung = (room, times, angle, best, easy, own = OWN) => shot({ right: Math.sin(angle * DEGREE), ahead: Math.cos(angle * DEGREE), speed: times * pace(best.force, own.normal * room.swing) }, own, room, best, easy);
const thrown = (room, times, angle, easy, wind = 0, from = START, best = need(room, wind, from)) => fly(room, { ...swung(room, times, angle, best, easy), wind, from });
// So hoch lassen Hand, Maus und Finger auf den üblichen Bühnen los, meist um 1,25 m. Je höher, desto weniger schiebt der Wind.
const HEIGHTS = [1.1, 1.2, 1.3, 1.35, 1.4], USUAL = { ...START, y: 1.25 };
const landing = (f) => f.path[f.seen];

test('mehr Tempo heißt immer mehr Kraft: keine Totzone, keine Obergrenze', () => {
  for (const normal of [0.5, HAND, 4]) for (const goal of [0.9, 1, 1.4]) for (const easy of [false, true]) {
    let last = Math.log(power(normal * 0.05, normal, goal, easy)); const least = easy ? 0.25 : 0.5;
    for (let q = 0.051; q < 14; q *= 1.02) { const now = Math.log(power(normal * q, normal, goal, easy)); assert.ok(now - last >= least * Math.log(1.02) * 0.999, `${easy} ${goal}: ${q.toFixed(2)}-fach`); last = now; }
  }
  assert.equal(power(2, 2, 1, false), 1); assert.ok(power(4, 2, 1, false) > 1.6 && power(1, 2, 1, false) < 0.62);
});
test('Easy Mode rückt Kraft und Winkel höchstens halb heran, nie ganz und nie darüber hinaus', () => {
  for (const goal of [0.9, 1, 1.4]) for (let q = 0.3; q < 4; q *= 1.07) { const plain = Math.log(power(q, 1, goal, false) / goal), help = Math.log(power(q, 1, goal, true) / goal); if (Math.abs(plain) > 1e-9) assert.ok(help / plain >= 0.5 && help / plain <= 1, `${q} ${goal}`); }
  for (const goal of [-12, 0, 9]) { let last = -Infinity; for (let off = -60; off <= 60; off += 0.5) { const s = steer(goal + off, goal, true); assert.ok(s > last); last = s; if (off) assert.ok((s - goal) / off >= 0.5 && (s - goal) / off <= 1, `${off}`); assert.equal(steer(goal + off, goal, false), goal + off); } }
});
test('pace nennt den Schwung, der die nötige Kraft ergibt, auch im Easy Mode', () => { for (const force of [0.6, 0.95, 1, 1.2, 1.7]) for (const easy of [false, true]) near(power(pace(force, 1.3), 1.3, force, easy), force, 1e-6); });
test('Rückmeldung: gemessen ist, was gemessen wurde, und wer das Nötige wirft, trifft', () => {
  const own = { normal: 1.7, side: 6 };
  for (const room of rooms) for (const wind of [0, room.wind / 2, -room.wind]) for (const x of [-0.2, 0, 0.3]) {
    const from = { x, y: 1.15, z: ARM }, best = need(room, wind, from), told = compare({ right: Math.sin(20 * DEGREE), ahead: Math.cos(20 * DEGREE), speed: 1.4 }, own, room, best);
    assert.equal(told.speed, 1.4); near(told.way, 14, 1e-9, 'ohne den gemerkten Seitenzug'); const angle = (told.goal + own.side) * DEGREE;
    for (const easy of [false, true]) assert.ok(fly(room, { ...shot({ right: Math.sin(angle), ahead: Math.cos(angle), speed: told.must }, own, room, best, easy), wind, from }).hit, `${room.name} ${wind} ${x}`);
  }
});
test('die Richtung der Hand geht eins zu eins in den Flug, abzüglich des gemerkten Seitenzugs', () => {
  for (const slope of [-1, -0.2, 0, 0.35]) for (const speed of [0.6, 2]) near(shot({ right: slope * 0.9, ahead: 0.9, speed }, OWN, ROOMS.halle, { slope: -0.1, force: 1.2 }, false).slope, slope, 1e-9);
  near(shot({ right: Math.tan(15 * DEGREE), ahead: 1, speed: 1 }, { normal: 1, side: 6 }, ROOMS.buero, CALM, false).slope, Math.tan(9 * DEGREE), 1e-9);
});
test('weiter entfernte Eimer brauchen mehr Schwung, der aus dem Büro ist dort zu kurz', () => {
  for (const [room, more] of [[ROOMS.halle, 1.3], [ROOMS.keller, 1.6]]) for (const easy of [false, true]) {
    near(shot({ right: 0, ahead: 1, speed: HAND * more }, OWN, room, CALM, easy).force, 1, 1e-9);
    const f = fly(room, shot({ right: 0, ahead: 1, speed: HAND }, OWN, room, CALM, easy)); assert.ok(!f.hit && landing(f).z < room.far - BIN.top, room.name);
  }
});

test('Einwerfen: der mittlere Wurf zählt, umgerechnet aufs Büro, und trifft danach genau', () => {
  assert.deepEqual(learn([{ speed: 2, off: 1 }, { speed: 3.9, off: -9 }, { speed: 2.4, off: 2 }]), { normal: 2.4, side: 0 });
  for (const room of rooms) { const best = need(room, 0, { x: 0.3, y: 1.2, z: 0.8 }), tries = [1.5, 1.9, 2.3].map((speed) => attempt({ right: best.slope, ahead: 1, speed }, room, best)), own = learn(tries); assert.equal(own.side, 0, 'gezielt ist nicht schief'); assert.equal(fly(room, { ...shot({ right: best.slope, ahead: 1, speed: 1.9 }, own, room, best, false), from: { x: 0.3, y: 1.2, z: 0.8 } }).hit, true, room.name); }
  assert.equal(learn(Array(3).fill({ speed: 0.1, off: 0 })).normal, 0.33);
});
test('Einwerfen: sehr verschiedene Würfe taugen nicht als Maß', () => {
  const off = 0; assert.equal(learn([{ speed: 1, off }, { speed: 1.5, off }, { speed: 2.3, off }]), null); assert.equal(learn([{ speed: 2.1, off }, { speed: 1, off }, { speed: 1.5, off }]).normal, 1.5);
});
test('Einwerfen: herausgerechnet wird nur, was alle drei zur selben Seite zieht, und höchstens 10 Grad', () => {
  const side = (...offs) => learn(offs.map((off) => ({ speed: 1, off }))).side;
  assert.equal(side(5, 8, 4), 5); assert.equal(side(-5, -8, -4), -5); assert.equal(side(24, 17, 14), 10); assert.equal(side(-24, -17, -14), -10);
  for (const mixed of [[5, 8, 2.9], [5, 8, -4], [-9, -9, 0], [0, 0, 0], [-22, -18, -10], [20, 12, 5], [30, 25, 14]]) // die letzten drei: Da hat jemand nur immer besser gezielt.
    assert.equal(side(...mixed), 0, mixed.join(' '));
});
test('Einwerfen: Wer neben der Mitte wie angesagt gerade hoch schwingt oder genau trifft, zieht nicht zur Seite', () => {
  for (const room of rooms) for (const x of [-0.3, 0.1, 0.2, 0.3]) {
    const best = need(room, 0, { x, y: 1.25, z: ARM }), side = (angle) => learn(Array(3).fill(attempt({ right: Math.sin(angle * DEGREE), ahead: Math.cos(angle * DEGREE), speed: 1 }, room, best))).side, goal = Math.atan(best.slope) / DEGREE;
    near(side(0), 0, 1e-9); near(side(goal), 0, 1e-9); near(side(goal / 2), 0, 1e-9, `${room.name} ${x} dazwischen`);
    const skewed = goal > 0 ? -7 : 7; near(side(skewed), skewed, 1e-9, 'schief steht nur, wer an beidem vorbeizeigt');
  }
});
test('gespeicherter Schwung: nur sinnvolle Werte, der aus 1.0.0 wird einmal umgerechnet', () => {
  assert.deepEqual(restore({ normal: 2, side: -4, x: 1 }), { normal: 2, side: -4 });
  for (const bad of [null, undefined, 7, {}, { normal: '2', side: 0 }, { normal: NaN, side: 0 }, { normal: 99, side: 0 }, { normal: 2, side: 11 }, { normal: 2, bias: 0 }]) assert.equal(restore(bad), null);
  for (const normal of [0.5, 1.8, 6]) assert.deepEqual(adopt({ normal, bias: 0.3 }), { normal: normal * 0.67, side: 0 });
  for (const bad of [null, undefined, {}, { normal: 'x' }, { normal: 99, bias: 0 }]) assert.equal(adopt(bad), null);
});
test('Urteil: Es nennt den größeren Fehler, den man sieht, und widerspricht der Messung nicht', () => {
  for (const [slope, force, said] of [[0, 0.7, 'zu schwach'], [0, 1.2, 'zu fest'], [0, 4, 'zu fest'], [-0.3, 1, 'zu weit links'], [0.3, 1, 'zu weit rechts'], [0.3, 1.05, 'zu weit rechts'], [0.05, 0.6, 'zu schwach']]) assert.equal(verdict(fly(ROOMS.buero, { slope, force }), ROOMS.buero), said);
  for (const room of rooms) for (const wind of [0, room.wind, -room.wind / 2]) {
    if (wind) assert.equal(verdict(fly(room, { wind }), room), wind > 0 ? 'zu weit rechts' : 'zu weit links', `${room.name}: vom Wind weggetragen`);
    const best = need(room, wind); for (let turn = -20; turn <= 20; turn += 4) for (const times of [0.5, 0.7, 0.85, 1, 1.2, 1.5, 2]) {
      const slope = Math.tan(Math.atan(best.slope) + turn * DEGREE), force = best.force * times, f = fly(room, { slope, force, wind }), said = verdict(f, room); if (f.hit) continue;
      assert.ok({ 'zu schwach': times < 1, 'zu fest': times > 1, 'zu weit links': turn < 0, 'zu weit rechts': turn > 0 }[said], `${room.name} Wind ${wind} ${turn}° ${times}: ${said}`);
    }
  }
});

test('auch der wildeste Schwung ergibt einen Flug, der endet und sich wiederholen lässt', () => {
  for (const room of rooms) for (const ahead of [0.3, 1]) for (const right of [-1, 0, 1]) for (const speed of [0.05, 14]) for (const side of [-10, 10]) for (const easy of [false, true]) {
    const made = () => fly(room, { ...shot({ right, ahead, speed }, { normal: 0.33, side }, room, need(room, room.wind), easy), wind: room.wind }), f = made();
    assert.ok(f.seen > 0 && f.path.length < 1441 && f.path.every((p) => Number.isFinite(p.x + p.y + p.z)), `${room.name} ${right} ${ahead} ${speed}`); assert.deepEqual(made(), f);
  }
});

test('halber Schwung landet mindestens 40 cm vor dem Eimer, 1,8-facher dahinter', () => {
  for (const room of rooms) for (const easy of [false, true]) for (const y of HEIGHTS) {
    const from = { ...START, y }, half = thrown(room, 0.5, 0, easy, 0, from), hard = thrown(room, 1.8, 0, easy, 0, from);
    assert.ok(!half.hit && landing(half).z < room.far - BIN.top - 0.4, `${room.name} ${easy}: ${landing(half).z}`); assert.ok(!hard.hit && landing(hard).z > room.far, `${room.name} ${easy}: ${landing(hard).z}`);
  }
});
test('Tempo trifft ohne Easy Mode höchstens 20 % daneben, mit höchstens 35 %, die Richtung mit höchstens doppelt so weit', () => {
  for (const room of rooms) {
    const wide = [false, true].map((easy) => {
      const list = []; for (let k = 40; k <= 600; k++) if (thrown(room, k / 100, 0, easy).hit) list.push(k); assert.equal(list.at(-1) - list[0] + 1, list.length, `${room.name}: Lücke`);
      const by = easy ? 35 : 20; assert.ok(list[0] >= 100 - by && list[0] < 95 && list.at(-1) <= 100 + by && list.at(-1) > 105, `${room.name} ${easy}: ${list[0]} bis ${list.at(-1)}`);
      let angle = 0; while (angle < 30 && thrown(room, 1, angle + 0.1, easy).hit) angle += 0.1; return angle;
    });
    assert.ok(wide[0] > 1 && wide[1] > wide[0] && wide[1] <= wide[0] * 2, `${room.name}: ${wide}`);
  }
});
test('geradeaus ohne Ausgleich: ab halber Höchststärke nie ein Treffer, mit Easy Mode insgesamt höchstens 40 %', () => {
  // Auch wer genau so fest wirft, wie die Karte es nennt, und nur die Richtung nicht beachtet, soll den Wind sehen. Da hilft der Easy Mode im Büro von weit oben noch bis Wind 1,7 von 3.
  for (const room of rooms) for (const y of [...HEIGHTS, 1.45]) for (let k = Math.ceil(room.wind * 6 - 1e-9); k <= room.wind * 10; k++) for (const wind of [k / 10, -k / 10]) assert.equal(thrown(room, 1, 0, true, wind, { ...START, y }).hit, false, `${room.name} ${y} m, nötiges Tempo, Wind ${wind}`);
  for (const room of rooms) for (const easy of [false, true]) for (const y of HEIGHTS) for (const z of [0.69, ARM]) { // 0.69: die Hand bei ruhendem Arm
    const from = { x: 0, y, z }; let all = 0, lucky = 0;
    for (let k = 4; k <= room.wind * 10; k++) for (const wind of [k / 10, -k / 10]) { const { hit } = fly(room, { ...shot({ right: 0, ahead: 1, speed: HAND * room.swing }, OWN, room, need(room, wind, from), easy), wind, from }); all++; lucky += hit; if (k / 10 >= room.wind / 2) assert.equal(hit, false, `${room.name} ${y} m, Wind ${wind}`); }
    if (y < 1.4) assert.ok(lucky / all <= (easy ? 0.4 : 0.25), `${room.name} ${easy} ${y} m: ${lucky} von ${all}`);
  }
});

// Wer geübt ist, streut um 10 % im Tempo und 4° in der Richtung. Dazu kommt der Messfehler: 19 % und 2,5° aus nachgebildeten Würfen mit dem Zittern, das an echten Händen gemessen ist.
function dice(seed) {
  const next = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, bell: () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()) };
}
test('Simulation: Übung zahlt sich aus, Glück kaum', () => {
  const COUNT = 3000, bounds = { buero: [[17, 30], [40, 60]], halle: [[5, 14], [20, 33]], keller: [[2, 10], [10, 24]] };
  for (const [key, room] of Object.entries(ROOMS)) for (const easy of [false, true]) {
    const { next, bell } = dice(11); let skilled = 0, wild = 0;
    for (let i = 0; i < COUNT; i++) {
      const wind = blow(room, next), best = need(room, wind, USUAL);
      if (thrown(room, Math.exp(0.1 * bell() + 0.19 * bell()), Math.atan(best.slope) / DEGREE + 4 * bell() + 2.5 * bell(), easy, wind, USUAL, best).hit) skilled++;
      const any = { right: 0, ahead: 1, speed: HAND * room.swing * 0.4 * 6.25 ** next() * Math.exp(0.19 * bell()) }; any.right = Math.tan((60 * next() - 30 + 2.5 * bell()) * DEGREE);
      if (fly(room, { ...shot(any, OWN, room, best, easy), wind, from: USUAL }).hit) wild++;
    }
    const [low, high] = bounds[key][Number(easy)], share = 100 * skilled / COUNT, luck = 100 * wild / COUNT; if (process.env.ZAHLEN) console.log(room.name, easy ? 'mit' : 'ohne', 'geübt', share.toFixed(1), 'fuchteln', luck.toFixed(1));
    assert.ok(share >= low && share <= high, `${room.name} ${easy}: geübt ${share.toFixed(1)} %`); assert.ok(luck <= 15 && luck < share / 2, `${room.name} ${easy}: Fuchteln ${luck.toFixed(1)} %`);
  }
});
test('erst drei Fehlwürfe nacheinander mit derselben falschen Kraft sprechen für neues Einwerfen', () => {
  for (const whys of [['zu schwach', 'knapp zu schwach', 'zu schwach'], ['zu weit links', 'zu fest', 'zu fest', 'zu fest']]) assert.equal(stuck(whys), true, whys.join());
  for (const whys of [[], ['zu fest', 'zu fest'], ['zu schwach', 'zu fest', 'zu schwach'], ['zu weit links', 'zu weit links', 'zu weit links']]) assert.equal(stuck(whys), false, whys.join());
});

test('Wischen nach kurzem und langem Zögern, Richtung und Tempo', () => {
  const track = [{ x: 90, y: 170, t: 0 }, { x: 100, y: 120, t: 1200 }];
  const a = swipe(track, { x: 130, y: 80, t: 1300 }, 500);
  assert.deepEqual(a, { right: 0.6, ahead: 0.8, speed: 1 });
  assert.equal(swipe(track, { x: 45, y: 120, t: 8000 }, 500).right, -1);
  assert.equal(swipe(track, track.at(-1), 500).ahead > 0, true);
  assert.equal(swipe([track[0]], track[0], 500).speed, 0);
});
