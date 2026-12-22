// The flat patterns, and how each one moves. A look is a function of the moment that gives one layer of the flat sheet (film/picture.js).
// c: { t, w walk, m the music now, v this look's own numbers, s seconds since it arrived }
import { TAU } from './picture.js';

const round = (p, q = 0) => ({ around: Math.hypot(p, q), rot: Math.atan2(q, p) });   // p periods round and q along: any two whole numbers join up
const drift = (c, k = 1) => ({ x: .22 * k * c.w + .3 * Math.sin(c.t * .11), y: .13 * k * c.w });
const lean = c => .35 + c.m.turn * .07 + .12 * Math.sin(c.t * .09);
const at = (c, r = .3) => [r * Math.sin(c.t * .23) , r * .6 * Math.cos(c.t * .19)];
const breath = c => 1 - .035 * c.m.pulse;

export const looks = {
  checks: c => ({ ...drift(c), turn: lean(c), zoom: 1.15 * breath(c), paint: { kind: 'checks' } }),
  dart: c => ({ pole: at(c), ...round(24), turn: c.m.turn * .05, zoom: breath(c), paint: { kind: 'checks', v: -c.w * .5 } }),
  whirl: c => ({ pole: at(c), around: round(16, 8).around, turn: 0, zoom: breath(c), paint: { kind: 'checks', rot: round(16, 8).rot, u: c.w * .5 } }),
  rings: c => ({ pole: at(c, .45), ...round(14), zoom: breath(c), paint: { kind: 'stripes', v: -c.w * .5 } }),
  spiral: c => ({ pole: at(c), around: round(9, 3).around, zoom: breath(c), paint: { kind: 'stripes', rot: round(9, 3).rot, v: -c.w * .5 } }),
  rays: c => ({ pole: at(c, .5), around: round(0, 16).around, zoom: 1, paint: { kind: 'stripes', rot: Math.PI / 2, v: c.w * .25 } }),
  corners: c => ({ cx: at(c, .3)[0], cy: at(c, .3)[1], turn: c.m.turn * .09 + c.t * .05, zoom: 2 ** -(c.w * .125 % 1), paint: { kind: 'rings3', a: c.v.sides ?? 4, b: 4 } }),
  triangles: c => ({ ...drift(c), turn: lean(c), zoom: 1.7 * breath(c), paint: { kind: 'triangles', a: 0 } }),
  stars: c => ({ ...drift(c), turn: lean(c), zoom: 1.5 * breath(c), paint: { kind: 'triangles', a: .5 - .5 * Math.cos(c.w * TAU / 8) } }),
  dots: c => ({ ...drift(c), turn: lean(c), zoom: 1.7 * breath(c), paint: { kind: 'dots', a: 0, b: 1, duty: .05 * c.m.pulse } }),
  tiles: c => { const q = c.w * .5, i = Math.floor(q), f = Math.min(1, (q - i) * 1.6); return { ...drift(c), turn: lean(c) * .6, zoom: 1.5, paint: { kind: 'tiles', a: (i + f * f * (3 - 2 * f)) * TAU / 4 } }; },
  cubes: c => ({ ...drift(c), turn: .1 * Math.sin(c.t * .1), zoom: 1.6 * breath(c), paint: { kind: 'cubes' } }),
  weave: c => ({ ...drift(c), turn: lean(c), zoom: 1.25 * breath(c), paint: { kind: 'weave', a: .5 - .5 * Math.cos(c.w * TAU / 16), b: 3 } }),
  chevrons: c => ({ x: .1 * c.w, turn: lean(c), zoom: 1.5, paint: { kind: 'chevrons', a: .5 + .25 * Math.sin(c.w * TAU / 16), b: .75, v: -c.w * .5 } }),
  waves: c => ({ turn: lean(c) * .5, zoom: 1.7, paint: { kind: 'waves', a: .35 + .4 * c.m.slow, b: .28, u: c.w * .25, v: -c.w * .5 } }),
  zebra: c => ({ ...drift(c, .6), turn: lean(c), zoom: 1.6 * breath(c), paint: { kind: 'zebra', a: .55, b: .62, v: -c.w * .25 } }),
  scales: c => ({ ...drift(c), turn: .15 * Math.sin(c.t * .13), zoom: 1.25, paint: { kind: 'scales', a: -c.w * .5 % 1, b: 3 } }),
  pair: c => ({ pole: [-.75, .12 * Math.sin(c.t * .3)], pole2: [.75, -.12 * Math.sin(c.t * .3), -1], around: 16, turn: c.m.turn * .07 + .1 * c.t, zoom: breath(c), paint: { kind: 'checks', v: -c.w * .5 } }),
  garden: c => ({ pole: [-.62, .1 * Math.sin(c.t * .3)], pole2: [.62, -.1 * Math.sin(c.t * .3), 1], around: 8, turn: c.m.turn * .07 + .07 * c.t, zoom: breath(c), paint: { kind: 'stripes', v: -c.w * .5 } }),
  nest: c => ({ x: .5, y: .5, zoom: .69, paint: { kind: 'nest', a: 1, b: 5 } }),
  living: () => ({ paint: { kind: 'living' } }),
};
// How busy each is (0 calm, 1 busy), and what it's made of, so two in a row are never the same sort
export const LOOK = {
  checks: [.4, 'check'], dart: [.6, 'round'], whirl: [.8, 'round'], rings: [.3, 'ring'], spiral: [.4, 'ring'], rays: [.3, 'line'], corners: [.5, 'ring'], triangles: [.6, 'tri'], stars: [.6, 'tri'], dots: [.3, 'dot'], tiles: [.6, 'dot'], cubes: [.7, 'tri'],
  weave: [.6, 'curl'], chevrons: [.5, 'line'], waves: [.3, 'line'], zebra: [.4, 'curl'], scales: [.6, 'curl'], pair: [.8, 'round'], garden: [.5, 'ring'], living: [.5, 'curl'], nest: [.6, 'check'],
};
// Every look has a door: a shape in it that another picture can stand in. Where it is on the sheet, half how wide, whether it's round.
// Patterns made of cells use a white cell near the middle of the screen; patterns round a pole use the pole itself.
export function doorOf(name, l) {
  const cell = (h, round, off = .5) => ({ p: [Math.round((l.x ?? 0) - off) + off, Math.round((l.y ?? 0) - off) + off], h, round });
  if (name === 'checks') return cell(.25, 0);
  if (name === 'dots') return { p: [Math.round((l.x ?? 0) - .5) + .5, Math.round(((l.y ?? 0) - .5) / 2) * 2 + .5], h: .375, round: 1 };
  if (name === 'corners') return { p: [0, 0], h: .5, round: 0 };
  if (l.around && !l.pole2) return { p: l.pole, h: .3, round: 1 };
  return null;
}
export const DOORS = ['checks', 'dots', 'corners', 'dart', 'whirl', 'rings', 'spiral', 'rays'];
