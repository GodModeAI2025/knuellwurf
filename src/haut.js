// Hautton der gezeichneten Hand, von hell nach dunkel. Die Farbe selbst kommt immer von hier, denn Lampen und Bildschirm verfärben das Kamerabild.
export const TONES = [[0.93, 0.79, 0.70], [0.87, 0.69, 0.58], [0.80, 0.60, 0.49], [0.68, 0.47, 0.35], [0.52, 0.34, 0.24], [0.37, 0.23, 0.16], [0.24, 0.15, 0.10]];
const bright = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b, clamp = (v, low, high) => Math.min(Math.max(v, low), high);
const LIGHT = TONES.map(bright), WARM = TONES.map(([, g, b]) => g / b);

// Stufe 0 bis 6, auch dazwischen. list steigt oder fällt.
function step(list, v) {
  const s = Math.sign(list.at(-1) - list[0]); let i = 0;
  while (i < list.length - 2 && (list[i + 1] - v) * s < 0) i++; // das Stück, in dem v liegt
  return clamp(i + (v - list[i]) / (list[i + 1] - list[i]), 0, list.length - 1);
}
export function toneAt(at) { const i = Math.min(Math.floor(at), TONES.length - 2); return TONES[i].map((c, k) => c + (TONES[i + 1][k] - c) * (at - i)); }

// skin: Farben auf der Hand, scene: Farben aus dem ganzen Bild, je [r, g, b] von 0 bis 1. Ergebnis ist die Stufe.
// Wie hell die Haut ist, verrät erst der Vergleich mit dem hellsten Teil des Bilds. Das Verhältnis von Grün zu Blau hängt kaum von der Belichtung ab, Rot taugt dafür nicht: Es steigt auch bei heller Haut im Schatten. Beides irrt sich, darum zählt die Mitte.
// SHADE: Eine Hand vor der Kamera liegt meist im eigenen Schatten, gemessen an 22 Aufnahmen.
const SHADE = 1.2;
export function estimate(skin, scene) {
  const lit = [...skin].sort((a, b) => bright(a) - bright(b)), part = lit.slice(Math.floor(lit.length * 0.5), Math.ceil(lit.length * 0.9)); // ohne Schatten und Glanz
  const mean = [0, 1, 2].map((k) => part.reduce((sum, c) => sum + c[k], 0) / part.length), all = scene.map(bright).sort((a, b) => a - b), white = clamp(all[Math.floor(all.length * 0.9)], 0.45, 1);
  const light = step(LIGHT, bright(mean) / white * SHADE), warm = step(WARM, mean[1] / Math.max(mean[2], 0.01));
  return Math.max((light + warm) / 2, light - 1); // Bei sehr dunkler Haut sinkt das Verhältnis wieder und sieht nach heller aus. Darum hellt es höchstens eine Stufe auf.
}

// Aus vielen Messungen wird ein Ton. Von den ersten FIRST zählt die Mitte, danach führt jede weitere langsam nach. Der erste Handrücken (back) fängt neu an.
export const FIRST = 5;
export function blend(before, at, back) {
  const first = before?.back === back ? before.first : [];
  if (first.length === FIRST) return { ...before, at: before.at + (at - before.at) * 0.15 };
  const list = [...first, at];
  return { back, first: list, at: [...list].sort((a, b) => a - b)[list.length >> 1] };
}

// Liest beides aus einem Bild. points: 21 Handpunkte von 0 bis 1.
const ACROSS = [[0, 5], [0, 9], [0, 13], [0, 17], [5, 9], [9, 13], [13, 17], [1, 2], [2, 3], [5, 6], [9, 10], [13, 14]], SIZE = 48;
const pens = [SIZE, 16].map((size) => () => Object.assign(document.createElement('canvas'), { width: size, height: size }).getContext('2d', { willReadFrequently: true })), kept = [];
export function readSkin(image, wide, tall, points) {
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y), x = Math.max(Math.min(...xs), 0), y = Math.max(Math.min(...ys), 0), w = Math.min(Math.max(...xs), 1) - x, h = Math.min(Math.max(...ys), 1) - y;
  if (w * wide < 24 || h * tall < 24) return null;
  const [near, far] = pens.map((make, i) => (kept[i] ??= make())), colors = (pen, size) => { const { data } = pen.getImageData(0, 0, size, size); return Array.from({ length: size * size }, (_, i) => [data[i * 4] / 255, data[i * 4 + 1] / 255, data[i * 4 + 2] / 255]); };
  near.drawImage(image, x * wide, y * tall, w * wide, h * tall, 0, 0, SIZE, SIZE); far.drawImage(image, 0, 0, 16, 16);
  const hand = colors(near, SIZE), at = (px, py) => hand[clamp(Math.floor((py - y) / h * SIZE), 0, SIZE - 1) * SIZE + clamp(Math.floor((px - x) / w * SIZE), 0, SIZE - 1)];
  return estimate(ACROSS.flatMap(([a, b]) => [0.3, 0.5, 0.7].map((t) => at(points[a].x + (points[b].x - points[a].x) * t, points[a].y + (points[b].y - points[a].y) * t))), colors(far, 16));
}
