// Vom Schwung zum Wurf: wie fest, wie weit daneben, und was der eigene normale Schwung ist.
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const within = (value, low, high) => Math.min(Math.max(value, low), high);

export const HAND = 1.2, WIPE = 1.7; // üblicher Schwung: Hand in m/s, Maus und Finger in Bildbreiten je Sekunde
const SLOW = 0.5;                    // m/s, langsamer soll sich niemand einwerfen
export const ROUNDS = 3;             // Probewürfe beim Einwerfen

// Kraft 1 erreicht genau den Eimer. Rund um den eigenen normalen Schwung gibt es viel Spielraum, denn eine Webcam misst Tempo nur grob.
export function power(speed, normal, easy) {
  const off = Math.log(speed / normal), room = easy ? 0.75 : 0.45;
  return 1 + within(Math.sign(off) * Math.max(0, Math.abs(off) - room) * 0.5, -0.45, 0.35);
}
// Im Easy Mode zieht es ein fast richtiges Knäuel zur Mitte.
export function steer(aim, need, easy) {
  const off = aim - need;
  return easy ? need + Math.sign(off) * (Math.min(Math.abs(off), 0.32) * 0.3 + Math.max(0, Math.abs(off) - 0.32)) : aim;
}
// Aus den Probewürfen: das eigene Tempo und die Richtung, in die der Arm von allein zieht.
export const learn = (tries) => ({ normal: within(middle(tries.map((t) => t.speed)), SLOW, 6), bias: within(middle(tries.map((t) => t.aim)), -0.45, 0.45) });
export function restore(saved) {
  const fine = (v, low, high) => typeof v === 'number' && v >= low && v <= high;
  return fine(saved?.normal, SLOW, 6) && fine(saved?.bias, -0.45, 0.45) ? { normal: saved.normal, bias: saved.bias } : null;
}
// Warum es danebenging. Ganz knappe Kraftfehler nennt es nur, wenn die Richtung stimmte.
export function verdict(aim, need, force) {
  const slack = Math.abs(aim - need) < 0.12 ? 0 : 0.02;
  return force < 1 - slack ? 'zu schwach' : force > 1 + slack ? 'zu fest' : aim < need ? 'zu weit links' : 'zu weit rechts';
}
