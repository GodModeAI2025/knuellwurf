// Wie die gezeichnete Hand der erkannten folgt. Ohne Browser prüfbar. x und y in Bildpunkten der Bühne, z in Metern, m in Bildpunkten je Meter, time in Millisekunden.
const SINK = 2.2; // m/s, so schnell sinkt der Arm aus der Bühne

// goal: letzte erkannte Lage oder null, who darin ist die Hand aus der Erkennung. floor: unterer Rand der Bühne.
export function glide(hand, goal, time, floor) {
  if (!goal) {
    if (!hand || hand.y - 0.2 * hand.m > floor) return null;
    return { ...hand, y: hand.y + SINK * hand.m * time / 1000 };
  }
  if (hand?.who !== goal.who) return { ...goal };
  // Fehlt die Hand im Kamerabild, bewegt sie sich weiter wie zuletzt, statt in der Luft stehen zu bleiben. Unter 0,3 m/s ist es nur Zittern.
  const { way, missed } = goal.who;
  if (missed && Math.hypot(way.x, way.y) > 0.3) { goal.x += way.x * goal.m * time / 1000; goal.y += way.y * goal.m * time / 1000; }
  // Zwischen zwei Kamerabildern gleitet sie: ruhig, wenn sie ruht, ohne Verzug, wenn sie schwingt.
  const off = Math.hypot(goal.x - hand.x, goal.y - hand.y) / goal.m, k = 1 - Math.exp(-time / (14 + 40 * Math.max(0, 1 - off / 0.04))), mix = (a, b) => a + (b - a) * k;
  return { ...hand, x: mix(hand.x, goal.x), y: mix(hand.y, goal.y), z: mix(hand.z, goal.z), m: mix(hand.m, goal.m), right: goal.right, bones: goal.bones.map((b, i) => ({ x: mix(hand.bones[i].x, b.x), y: mix(hand.bones[i].y, b.y), z: mix(hand.bones[i].z, b.z) })) };
}
