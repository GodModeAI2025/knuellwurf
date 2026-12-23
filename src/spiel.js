// Serie, Rekord und Wind. Jeder Raum zählt für sich, mit und ohne Easy Mode getrennt.
import { ROOMS } from './raum.js';

const CALM = 0.4;
export function blow(room, random = Math.random) {
  const strength = Math.round((CALM + random() * (room.wind - CALM)) * 10) / 10;
  return random() < 0.5 ? -strength : strength;
}
export const slot = (key, easy) => key + (easy ? '-easy' : '');

// Was im Browser gespeichert ist, kann alt oder verbogen sein.
export function restore(saved, random) {
  const count = (v) => (Number.isInteger(v) && v >= 0 && v < 1e6 ? v : 0), states = {};
  for (const key in ROOMS) for (const easy of [false, true]) {
    const s = saved?.[slot(key, easy)], strong = Math.abs(s?.wind), series = count(s?.series);
    states[slot(key, easy)] = { series, best: Math.max(count(s?.best), series), wind: strong >= CALM && strong <= ROOMS[key].wind ? Number(s.wind) : blow(ROOMS[key], random) };
  }
  return states;
}

export function score(state, hit, room, random) {
  const series = hit ? state.series + 1 : 0;
  return { series, best: Math.max(state.best, series), wind: blow(room, random), record: hit && series > state.best && state.best > 0, lost: hit ? 0 : state.series };
}
