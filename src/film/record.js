// The record: the whole song wound on a disc, outside in, a ring for every scene with that scene's own pattern on it and the loud parts standing up.
// Its label is the picture you were just looking at. Close enough that the label fills the screen, it is that picture.
import { TAU, clamp, ease, lerp, picture, smooth } from './picture.js';

const OUT = 3.5, IN = 1.09, LABEL = 1, FOV = 44, HALF = Math.PI / 4;
// what each pattern looks like wound round a ring: a paint, how many rows of it, and how wide a cell is for its height
const WOUND = {
  checks: [{ kind: 'checks' }, 1], dart: [{ kind: 'checks' }, 1.5], whirl: [{ kind: 'checks', rot: HALF }, 1.4142, .7071], rings: [{ kind: 'stripes' }, 2], spiral: [{ kind: 'chevrons', a: .25, b: 1 }, 1.5, 4], rays: [{ kind: 'stripes', rot: HALF * 2 }, 1, .5],
  corners: [{ kind: 'chevrons', a: .5, b: 1 }, 1.5], triangles: [{ kind: 'triangles' }, 1.1547], stars: [{ kind: 'triangles', a: .5 }, 1.1547], dots: [{ kind: 'dots', b: 0 }, 1], tiles: [{ kind: 'tiles', a: .4 }, 1], cubes: [{ kind: 'cubes' }, 1.7320508], weave: [{ kind: 'weave', a: 0, b: 3 }, 1],
  chevrons: [{ kind: 'chevrons', a: .6, b: 1 }, 1.5], waves: [{ kind: 'waves', a: .3, b: 1 }, 1.5, 2], zebra: [{ kind: 'waves', a: .5, b: 1 }, 1.5, 1.5], scales: [{ kind: 'scales', a: 0, b: 3 }, 1], pair: [{ kind: 'dots', a: -1, b: 0 }, 1], garden: [{ kind: 'dots', b: 1 }, 2], living: [{ kind: 'weave', a: 1, b: 3 }, 1.5], nest: [{ kind: 'checks', fine: 1 }, 1],
};
const at = (w, last) => lerp(OUT, IN, clamp(w / last));
function bands(film) {
  if (film.wound) return film.wound;
  const { plan } = film, { scenes, track, last } = plan, list = scenes.map(s => ({ w0: s.w0, w1: s.w1, name: s.world === 'endless' ? 'nest' : s.world === 'living' ? 'living' : (track.find(q => q.w + (q.d || 0) * .5 >= s.w0 - .01 && q.w < s.w1) || track[0]).name }));
  film.rings.forEach((q, i) => list.push({ w0: film.edge(i), w1: i === film.rings.length - 1 ? last : film.edge(i + 1), name: q.name })); list[0].w0 = 0;
  return film.wound = list.map((b, i) => {
    const r0 = at(b.w1, last), r1 = at(b.w0, last), gap = Math.min(.012, (r1 - r0) * .15), wide = r1 - r0, [paint, rows, stretch = 1] = WOUND[b.name] || WOUND.checks, times = Math.max(1, Math.round(wide / .3));
    const n = Math.max(6, Math.round(TAU * (r0 + r1) / 2 / Math.max(.17, (wide / times) * stretch) / (rows === 1.4142 ? 1 : 2)) * 2);   // never so fine that it's only noise from up here
    return { r0: r0 + gap, r1: r1 - gap, w0: b.w1, w1: b.w0, paint: { ...paint, su: 1, sv: 1 }, n: rows === 1.4142 ? n * .7071 : n, rows: rows * times, i };
  });
}

// go: 0 the label is the whole picture, 1 the whole record. ridge: the moment that stands up (in strong beats), up: how far. t: any clock that keeps going
export function record(film, { go, t, ridge = 0, up = 0, turned = 0 }, view) {
  const aspect = view.w / view.h, half = LABEL / (aspect * Math.hypot(1, 1 / aspect) * 1.02), tan = Math.tan(FOV * Math.PI / 360), near = half / tan, { last } = film.plan;
  const away = smooth(0, 1, go), lean = ease(clamp(go * 1.25 - .25)), far = OUT * 1.05 / (tan * aspect), d = near * (far / near) ** away;
  const tilt = lean * (.8 + .07 * Math.sin(t * .21)), az = lean * .3 * Math.sin(t * .13), roll = lean * .07 * Math.sin(t * .17 + 1), sa = Math.sin(az), ca = Math.cos(az), st = Math.sin(tilt), ct = Math.cos(tilt);
  const cam = { eye: [sa * st * d, ct * d, ca * st * d], at: [0, 0, lean * .1], up: [-sa * ct, st, -ca * ct], fov: FOV, roll }, tall = .55 * smooth(0, .5, go);
  const G2 = [at(ridge, last), up * .26, .1, 0], disc = (o, more) => ({ form: 'record', count: 1, ...more, G: { 0: [o.r0, o.r1, o.tall ?? tall, turned], 1: [o.w0, o.w1, o.n, o.rows], 2: o.flat ? [0, 0, 1, o.y] : G2 } });
  const items = bands(film).map(b => disc(b, { paint: b.paint }));
  items.push(disc({ r0: .01, r1: OUT + .05, w0: 0, w1: 0, n: 1, rows: 1, tall: 0, flat: true, y: -.03 }, { paint: { kind: 'solid', a: -.25 } }));
  items.push(disc({ r0: 0, r1: LABEL, w0: 0, w1: 0, n: 1, rows: 1, tall: 0, flat: true, y: 0 }, { rimInk: 2, around: half, paint: { kind: 'solid', a: .25 } }));
  items.push({ form: 'sky', polar: true, around: 12, axis: [0, -1, 0], paint: { kind: 'stripes', rot: HALF * 2, u: t * .02 } });
  const now = { t, walk: 0, aspect, h: view.h, px: view.h / 1080, tableW: film.clock.table.length / 16, beats: film.clock.beats, loud: 0 };
  return picture({ cam, items, flat: { k: 0 } }, now);
}

// Which moment of the song is under the pointer (x, y from -1 to 1, up is up), given the picture record() made. null: none, it's on the label or beside the disc
export function under(film, S, x, y) {
  const eye = [S[8], S[9], S[10]], tan = S[11], aspect = S[2], v = i => S[80 + i] * x * aspect * tan + S[84 + i] * y * tan + S[88 + i];
  if (v(1) >= 0) return null; const k = (.05 - eye[1]) / v(1), r = Math.hypot(eye[0] + v(0) * k, eye[2] + v(2) * k);
  return r < IN || r > OUT ? null : film.plan.last * (OUT - r) / (OUT - IN);
}
