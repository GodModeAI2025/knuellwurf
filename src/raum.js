// Maße in Metern: x nach rechts, y nach oben, z vom Auge weg. Der Eimer steht bei x = 0.
// Die Bilder in raum/ sind mit genau diesen Zahlen gerechnet. Wer hier etwas ändert, muss sie neu rechnen.
export const EYE = 1.5, BALL = 0.055;
export const BIN = { top: 0.17, bottom: 0.125, height: 0.4 };
// swing: so viel mehr Schwung als im Büro braucht es bis zum Eimer. Mit den Bildern hat das nichts zu tun.
export const ROOMS = {
  buero: { name: 'Büro', far: 2.6, pitch: 17, view: 46, time: 0.95, wind: 3, swing: 1, desk: 0.95 },
  halle: { name: 'Wartehalle', far: 4, pitch: 13, view: 43, time: 1.05, wind: 4.5, swing: 1.3, desk: 1.04 },
  keller: { name: 'Keller', far: 5.6, pitch: 10.5, view: 40, time: 1.15, wind: 6, swing: 1.6, desk: 1.1 },
};
export const ARM = 0.76; // so weit vor den Augen liegt das nächste Knäuel auf dem Tisch (Höhe desk), dort ist auch die Hand, wenn der Arm ruht
export const FAN = { x: 0.62, y: 0.62, back: 0.15, radius: 0.24 }; // Nabe, Abstand vor dem Eimer, Radius des Korbs

// Punkt im Raum → Stelle im quadratischen Bild (0 bis 1) und Bildbreiten je Meter an dieser Stelle.
export function project(room, x, y, z) {
  const a = room.pitch * Math.PI / 180, up = y - EYE, deep = z * Math.cos(a) - up * Math.sin(a), high = up * Math.cos(a) + z * Math.sin(a);
  const scale = 1 / (2 * Math.tan(room.view * Math.PI / 360) * deep);
  return { u: 0.5 + x * scale, v: 0.5 - high * scale, scale };
}
// Umkehrung: Stelle im Bild → Punkt im Raum, in der Tiefe z oder dort, wo der Blick den Boden trifft.
export function locate(room, u, v, z) {
  const a = room.pitch * Math.PI / 180, t = 2 * Math.tan(room.view * Math.PI / 360), q = (0.5 - v) * t, rise = (q * Math.cos(a) - Math.sin(a)) / (Math.cos(a) + q * Math.sin(a));
  const deep = z ?? -EYE / rise, up = deep * rise;
  return { x: (u - 0.5) * t * (deep * Math.cos(a) - up * Math.sin(a)), y: EYE + up, z: deep };
}
