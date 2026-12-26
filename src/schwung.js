// Vom Schwung zum Wurf: wie fest, in welche Richtung, und was der eigene normale Schwung ist. Winkel in Grad, nach rechts positiv.
import { BIN } from './raum.js';

const DEGREE = Math.PI / 180, turn = (slope) => Math.atan(slope) / DEGREE;
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const within = (value, low, high) => Math.min(Math.max(value, low), high);

export const HAND = 1.2, WIPE = 1.7; // üblicher Schwung bis zum Eimer im Büro: Hand in m/s, Maus und Finger in Bildbreiten je Sekunde
const SLOW = 0.33;                   // m/s, langsamer soll sich niemand einwerfen
export const ROUNDS = 3;             // Probewürfe beim Einwerfen
const WILD = 2.2;                    // So viel schneller als der langsamste darf der schnellste Probewurf sein. Allein durch Zittern sind es fast nie so viel.
const SKEW = 3, TILT = 10;           // Grad: Ab SKEW zieht ein Probewurf zur Seite, höchstens TILT rechnet das Spiel heraus und höchstens so weit dürfen die drei auseinanderliegen

// Eine Kamera misst Tempo nur auf ein Fünftel genau, darum zählt ein kleiner Unterschied halb und ein großer ganz. Mehr bleibt immer mehr, eine Totzone gibt es nicht.
const soft = (off, wide) => off * (1 - 0.5 * Math.exp(-((off / wide) ** 2)));

// Die letzten 90 ms zählen. Auch nach einer Pause vor dem Wisch zählt höchstens das Zeitfenster selbst.
export function swipe(track, end, side) {
  const start = track.findLast((p) => p.t <= end.t - 90) ?? track[0];
  const distance = side * within(end.t - start.t, 16, 110) / 1000;
  const right = (end.x - start.x) / distance, ahead = (start.y - end.y) / distance;
  return { right, ahead, speed: Math.hypot(right, ahead) };
}

// normal: eigener Schwung bis zum Eimer dieses Raums. Kraft 1 reicht ohne Wind genau bis dorthin. Im Easy Mode rückt sie höchstens halb an die nötige Kraft heran.
export function power(speed, normal, need, easy) {
  const force = soft(Math.log(speed / normal), 0.8), goal = Math.log(need);
  return Math.exp(easy ? goal + soft(force - goal, 0.4) : force);
}
// Umkehrung: der Schwung, der diese Kraft ergibt.
export function pace(force, normal) {
  let low = -4, high = 4;
  for (let i = 0; i < 40; i++) { const half = (low + high) / 2; if (soft(half, 0.8) < Math.log(force)) low = half; else high = half; }
  return normal * Math.exp(low);
}
// Die Richtung geht so in den Flug, wie sie war. Im Easy Mode wird die Abweichung vom nötigen Winkel höchstens halbiert.
export const steer = (angle, need, easy) => (easy ? need + soft(angle - need, 6) : angle);

// Aus dem gemessenen Schwung wird der Wurf. own: eigener Schwung und Seitenzug, need: der Wurf, der trifft.
export const shot = ({ right, ahead, speed }, own, room, need, easy) => ({
  slope: Math.tan(steer(turn(right / ahead) - own.side, turn(need.slope), easy) * DEGREE),
  force: power(speed, own.normal * room.swing, need.force, easy),
});
// Für die Rückmeldung: Tempo und Winkel, gemessen und nötig. Wer genau das Nötige wirft, trifft mit und ohne Easy Mode.
export const compare = ({ right, ahead, speed }, own, room, need) => ({ speed, must: pace(need.force, own.normal * room.swing), way: turn(right / ahead) - own.side, goal: turn(need.slope), full: 3 * own.normal });
// Ein Probewurf: Schwung, umgerechnet aufs Büro, und um wie viel Grad er danebenzeigt. Gerade hoch, wie angesagt, ist so richtig wie genau zum Eimer, alles dazwischen auch.
export function attempt({ right, ahead, speed }, room, need) {
  const way = turn(right / ahead), goal = turn(need.slope);
  return { speed: speed / room.swing, off: way - within(way, Math.min(goal, 0), Math.max(goal, 0)) };
}
// Aus den Probewürfen: das eigene Tempo und, wenn alle ähnlich weit zur selben Seite zeigen, der Winkel, um den die Kamera schräg steht. Wer sich von Wurf zu Wurf verbessert, zielt nur besser. Nichts, wenn sie zu verschieden schnell waren.
export function learn(tries) {
  const speeds = tries.map((t) => t.speed), offs = tries.map((t) => t.off), low = Math.min(...offs), high = Math.max(...offs), skewed = high - low <= TILT && (low >= SKEW || high <= -SKEW);
  return Math.max(...speeds) > WILD * Math.min(...speeds) ? null : { normal: within(middle(speeds), SLOW, 6), side: skewed ? within(middle(offs), -TILT, TILT) : 0 };
}
export function restore(saved) {
  const fine = (v, low, high) => typeof v === 'number' && v >= low && v <= high;
  return fine(saved?.normal, SLOW, 6) && fine(saved.side, -TILT, TILT) ? { normal: saved.normal, side: saved.side } : null;
}
// Drei zaghafte Probewürfe sehen aus wie drei gute. Dass das Einwerfen nicht stimmt, zeigt sich erst, wenn danach dreimal hintereinander die Kraft auf dieselbe Weise nicht passt.
export const stuck = (whys) => { const [a, b, c] = whys.slice(-3).map((w) => w.replace('knapp ', '')); return a === b && b === c && /^zu (schwach|fest)$/.test(a); };
// 1.0.0 maß denselben Schwung um die Hälfte schneller. Den Seitenzug nahm es schon bei bloßem Zittern an, der zieht nicht mit um.
export const adopt = (old) => restore({ normal: old?.normal * 0.67, side: 0 });

// Warum es danebenging, abgelesen am Flug: wo das Knäuel auf Höhe des Rands herunterkam oder vorher anstieß.
export function verdict({ path, first }, room) {
  const { x, z } = path.find((p, i) => i === first || p.y <= BIN.height), far = z - room.far;
  return Math.abs(far) > Math.abs(x) ? (far < 0 ? 'zu schwach' : 'zu fest') : x < 0 ? 'zu weit links' : 'zu weit rechts';
}
