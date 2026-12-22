// The worlds: places built from nothing but flat black and white.
//
// Each is a pure function of the moment. What it's told (c):
//   t seconds, w the walk, u how far through the shot (0..1, in strides), b strong beats since it began, m the music now, v this shot's own numbers,
//   e how big the music is here (0..1), n how many strong beats one step of a road takes (2 when they come quickly, so nothing flickers past), T(k) the shot's k-th change, 0 before it and 1 after, landing on a bar, r(k) this shot's dice
// What it gives back: a camera, things to draw, and for places you travel through, how far a strong beat is (L) and how the road bends.
import { TAU, clamp, ease, lerp, road, smooth } from './picture.js';
import { SMALL } from '../gl/renderer.js';

export const quat = (ax, a) => { const l = Math.hypot(...ax) || 1, s = Math.sin(a / 2) / l; return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(a / 2)]; };
export const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const sway = (t, k) => Math.sin(t * .31 + k * 2.1) * .6 + Math.sin(t * .173 + k * 4.7) * .4;
const QUARTER = Math.PI / 2, WHITE = { kind: 'solid', a: .25 }, BLACK = { kind: 'solid', a: -.25 };
const FAR = [1, .55, 6.2];                                                // how a road's points are spread: behind you, near, far
// look down the road, a little ahead of where you are
const ahead = (w, r, L, reach = 1.4) => { const a = road(w, ...r), b = road(w + reach, ...r); return [b[0] - a[0], b[1] - a[1], -reach * L]; };
const plus = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const lifted = y => ({ 23: [0, y, 0, 0] });

export const worlds = {
  // Inside a long pipe that bends away in front. Its wide places are the loud parts of the song, coming; the voice swims under the wall and leaves a furrow
  pipe(c) {
    const { m, v, T } = c, r = [v.bend ?? 1, v.bend2 ?? .8], L = (v.L ?? 3.4) / c.n, N = v.n ?? 24;
    const y = lerp(v.y ?? 0, v.y2 ?? v.y ?? 0, T(0)) + .2 * (m.calm - .5), x = (v.x ?? 0) * Math.sin(c.w * .21) + .12 * sway(c.t, 1);
    return {
      road: r, L, lead: 4.2, rise: .5 * m.on, rims: .8,
      cam: { eye: [x, y, 0], at: ahead(c.w, r, L), roll: (v.roll ?? .25) * sway(c.t, 3) + (v.spin ?? 0) * (c.w - c.w0) + m.turn * .045, fov: 86 - 5 * m.pulse },
      items: [{ form: 'pipe', G: { 0: [...FAR, L], 1: [1.5, .55, lerp(v.square ?? 0, v.square2 ?? v.square ?? 0, T(0)), lerp(v.star ?? 0, v.star2 ?? v.star ?? 0, T(1))], 2: [v.arms ?? 3, v.wring ?? .5, N, (v.per ?? 1.5) / c.n], 3: [.34, .36, .75, 3.6], 4: [(v.ribs ?? 0) + .05 * m.pulse, .07 + .06 * c.e, lerp(v.spiral ?? 0, v.spiral2 ?? v.spiral ?? 0, T(1)) / c.n, c.t * .2] },
        paint: { kind: 'checks', rim: 3, fine: v.divide ? T(0) : 0, ...v.paint, mix: v.paint?.to ? T(1) : 0 } }],
    };
  },

  // Open country. The hills are how loud the song is, seen from far off, and the voice is a body moving under the ground
  land(c) {
    const { m, v, T, u } = c, r = [v.bend ?? .9, 0], L = (v.L ?? 4) / c.n, h = lerp(v.y ?? 1.7, v.y2 ?? v.y ?? 1.7, ease(u)) + .4 * (m.calm - .5);
    return {
      road: r, L,
      cam: { eye: [0, h, 0], at: plus(ahead(c.w, r, L, 1.7), [0, h + (v.look ?? -.9), 0]), roll: (v.roll ?? .12) * sway(c.t, 2) - .1 * (road(c.w + 1, ...r)[0] - road(c.w, ...r)[0]), fov: 78 - 4 * m.pulse },
      items: [
        { form: 'land', G: { 0: [1.5, .9, 6.4, L], 1: [3, 2.3, v.curl ?? .006, v.curlx ?? .003], 2: [(v.hills ?? 3.4) * lerp(.6, 1, T(0)), v.spec ?? 0, .16 + .1 * m.low, v.valley ?? 1.4], 3: [m.cross * 2.6, 7.5, 1.7, (v.body ?? 1.7) * m.on], 4: [-m.cross * 4, 12, 1.6, (v.body ?? 1.7) * m.replyOn], 5: [9, 4, v.contour ?? 2.2, v.contours ? T(0) * v.contours : 0] }, paint: { kind: 'stripes', su: v.lanes ?? .5, sv: .5, rot: .5, rim: 3, px: 13, ...v.paint, mix: v.paint?.to ? T(1) : 0 } },
        { form: 'sky', polar: true, around: v.rays ?? 16, axis: [.0, v.sun ?? .16, -1], paint: { kind: 'stripes', rot: QUARTER, u: 0, v: -c.w * .5, ...v.sky } },
      ],
    };
  },

  // Pillars standing so close that from straight above they're a flat check
  blocks(c) {
    const { m, v, T, u } = c, n = v.n ?? 52, tilt = ease(clamp((v.tilt0 ?? .1) + u * (v.tilt ?? 1.2))), az = (v.az ?? .7) + (v.orbit ?? .9) * u + .05 * m.turn;
    const d = lerp(v.d0 ?? 3, v.d ?? 10, tilt), h = lerp(v.h0 ?? 13, v.h ?? 6.5, tilt) - .5 * m.pulse, gx = (v.go ?? .5) * (c.w - c.w0) / c.n, grow = smooth(0, 2.5, c.b);
    return {
      cam: { eye: [Math.sin(az) * d, h, Math.cos(az) * d], at: [0, v.aim ?? 0, 0], fov: v.fov ?? 58, roll: (v.roll ?? .1) * sway(c.t, 5) },
      items: [
        { form: 'block', count: n * n, use: 1, flip: 1, G: { 0: [n, n, 1, v.gap ?? 1], 1: [(v.wave ?? 2) * lerp(1, v.wave2 ?? 1, T(0)), (v.bass ?? 1.2) * m.slow, v.rough ?? 0, v.k ?? .75], 2: [c.w * TAU * (v.speed ?? .5) / c.n, .16, 0, 0], 3: [v.steps ? 0 : gx, 0, v.rings ? 1 : 0, 0], 4: [(v.spec ?? 0), .05], 5: [m.cross * 4, (m.calm * .65 + m.pitch * .35 - .5) * 5, 2, (v.body ?? 2.6) * m.on], 6: [-m.cross * 4, (.5 - m.reply) * 5, 1.6, 1.8 * m.replyOn], 7: [lerp(v.steps ?? 0, v.steps2 ?? v.steps ?? 0, T(1)), lerp(.25, 1, grow), -(v.drop ?? 3), 1] },
          paint: WHITE, back: { kind: 'stripes', sv: v.floors ?? 2, rim: -.25, ...v.sides } },            // every pillar's sides are the opposite of its top
        { form: 'sky', polar: true, around: 16, axis: [0, 1, 0], paint: { kind: 'stripes', rot: QUARTER } },
      ],
    };
  },

  // A relief of thousands of pins. Straight on it's a picture, in squares, of another world; from the side that world stands out of it, still moving
  pins(c) {
    const { m, v, T, u } = c, nz = 60, nx = Math.ceil(nz * m.aspect / 2) * 2, p = 10 / nz, up = ease(clamp(u * 1.5 - .1)), tilt = lerp(0, v.tilt ?? 1.02, up) + (v.tilt2 ?? -.25) * T(1), az = (v.az ?? 0) + (v.orbit ?? .9) * up * (u - .1) + .05 * m.turn;
    const fov = 60, D = 5 / Math.tan(fov * Math.PI / 360), d = lerp(D, v.d ?? 6.6, up) - .25 * m.pulse, inner = worlds[v.of || 'orbs']({ ...c, v: v.its || {}, u: lerp(.2, .8, u) });
    return {
      cam: { eye: [Math.sin(az) * Math.sin(tilt) * d, Math.cos(tilt) * d, Math.cos(az) * Math.sin(tilt) * d + 1e-4], at: [0, .5 * up, 0], up: [-Math.sin(az) * Math.cos(tilt), Math.sin(tilt), -Math.cos(az) * Math.cos(tilt)], fov, roll: (v.roll ?? .12) * sway(c.t, 5) * up },
      items: [
        { form: 'block', count: nx * nz, use: 1, flip: 1, G: { 0: [nx, nz, p, 1], 1: [0, 0, 0, 1], 2: [0, .16, 0, 0], 3: [0, 0, 0, 0], 4: [0, .05], 5: [m.cross * 4, (m.pitch - .5) * 4, 1.6, 4 * m.on], 6: [0, 0, 1, 0], 7: [0, lerp(.02, 1, smooth(.2, 3.5, c.b)), -6, 1], 8: [v.rise ?? .62, SMALL, v.depth ?? 6.4, 0] }, paint: WHITE, back: { kind: 'stripes', sv: 4, rim: -.25 } },
        { form: 'sky', polar: true, around: 16, axis: [0, 1, 0], paint: { kind: 'stripes', rot: QUARTER } },
      ],
      window: { ...inner, rims: 0 },
    };
  },

  // A hall of columns, one row to every strong beat. A swelling climbs them as the beat lands
  columns(c) {
    const { m, v, T, u } = c, r = [v.bend ?? .7, 0], step = v.L ?? 3.6, L = step / c.n, nx = v.nx ?? 10, nz = 22, up = v.y ?? .2;
    const x = (v.x ?? 0) + (v.slide ?? 0) * Math.sin(c.w * .19 + 1), y = up + .6 * (m.calm - .5), climb = (c.w / c.n % 1);
    return {
      road: r, L,
      cam: { eye: [x, y, 0], at: plus(ahead(c.w, r, L, 1.6), [x + (v.side ?? 0) * 2.5, y + lerp(v.look ?? .3, v.look2 ?? v.look ?? .3, ease(u)), 0]), roll: (v.roll ?? .18) * sway(c.t, 4) + (v.tip ?? 0) * T(1) * QUARTER, fov: 80 - 4 * m.pulse },
      items: [
        { form: 'column', count: nx * nz, G: { 0: [nx, v.wide ?? 2.8, 1, L], 1: [-2.2, 3.6, v.r ?? .55, c.n], 2: [-3 + 8 * climb, 1.1, .2 + .35 * m.low, v.vase ?? .14], 3: [2.2, 0, .9, lerp(v.twist ?? .25, v.twist2 ?? v.twist ?? .25, T(0))] }, paint: { kind: 'stripes', su: v.rungs ?? 1.2, sv: v.arms ?? 2, v: 0, u: -c.w * (v.flow ?? .25), rim: 4, ...v.paint, mix: v.paint?.to ? T(0) : 0 } },
        { form: 'land', G: { 0: [1.5, .9, 6.2, L], 1: [3, 1.5, 0, 0], 2: [0, 0, 0, 1], 3: [m.cross * 1.4, 6, 1.1, 1.3 * m.on], 4: [0, 0, 1, 0], 5: [9, 4, 2, 0], ...lifted(-2.2) }, paint: { kind: 'checks', su: 1 / (v.wide ?? 2.8), sv: 1 / step, ...v.floor } },
        { form: 'land', G: { 0: [1.5, .9, 6.2, L], 1: [3, 1.5, 0, 0], 2: [0, 0, 0, 1], 3: [0, 0, 1, 0], 4: [0, 0, 1, 0], 5: [9, 4, 2, 0], ...lifted(3.6) }, paint: { kind: 'stripes', su: .5, sv: 1 / step, ...v.roof } },
      ],
    };
  },

  // Balls turning against a bigger pattern. The one in front is the voice
  orbs(c) {
    const { m, v, T, u } = c, n = v.count ?? 5, G = {}, az = (v.orbit ?? 1.2) * (u - .5) + .1 * sway(c.t, 1), D = v.d ?? 5.2;
    for (let i = 0; i < n; i++) {
      const a = i * TAU / Math.max(1, n - 1) + c.w * (v.go ?? .22) + m.turn * .08, R = (v.ring ?? 2.7) * lerp(.55, 1, smooth(0, 3, c.b)), beat = i % 2 ? m.pulse : m.low * .6;
      G[i] = i ? [Math.cos(a) * R, Math.sin(a) * R * (v.flat ?? .55), Math.sin(a) * R * .8, (v.small ?? .62) * (1 + .16 * beat)] : [m.cross * .3, (m.calm - .5) * .9, 0, (v.big ?? 1.5) * (1 + .07 * m.pulse + .1 * m.slow)];
      G[8 + i] = mul(quat([.3 + i * .4, 1, .2 - i * .3], (c.w - c.w0) * (.5 + .13 * i) * (i % 2 ? -1 : 1)), quat([1, .3 * i, 0], .6 + i));
    }
    const dolly = lerp(D, v.d2 ?? D, ease(u));
    return {
      cam: { eye: [Math.sin(az) * dolly, (v.y ?? .4) + Math.sin(u * 2.2) * (v.rise ?? .8), Math.cos(az) * dolly], at: [0, 0, 0], roll: (v.roll ?? .3) * sway(c.t, 6), fov: 60 },
      items: [
        { form: 'orb', count: n, G, paint: { kind: 'checks', su: v.n ?? 12, sv: v.n ?? 12, rim: 5, fine: v.divide ? T(0) : 0, ...v.paint, mix: v.paint?.to ? T(0) : 0 } },
        { form: 'sky', polar: true, around: v.rays ?? 12, axis: [Math.sin(az + Math.PI), 0, -Math.cos(az)], paint: { kind: 'stripes', rot: QUARTER, u: 0, v: -c.w * .5, ...v.sky } },
      ],
    };
  },

  // A ring turning through a fourth direction. It swells, for a moment it's a plain with no edge, and then you're inside it, though nothing went past you.
  // (That's only true from close by and near its axis: 2.2 of its own sizes away, tilted less than 20 degrees. Further off its skin sweeps through the camera.)
  torus(c) {
    const { m, v, T } = c, go = (v.a ?? 0) + (c.w - c.w0) * (v.speed ?? .2) * (c.n > 1 ? .75 : 1), a = go + .16 * Math.sin(4 * go),      // slowest as it turns through
      b = .26 * Math.sin(c.t * (v.tumble ?? .23) + (v.b ?? 0)), ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    const axis = [0, .25, -1], around = v.rays ?? 10, sky = { kind: 'stripes', rot: QUARTER, v: -c.w * .5, ...v.sky };
    return {
      cam: { eye: [.12 * sway(c.t, 2), .1 * sway(c.t, 7), -.15 * m.pulse], at: [m.cross * .3, (m.calm - .5) * .7, -3], roll: (v.roll ?? .5) * sway(c.t, 3) + (c.w - c.w0) * (v.spin ?? 0), fov: v.fov ?? 90 },
      items: [
        { form: 'torus', G: { 0: [ca, 0, 0, sa], 1: [0, cb, sb, 0], 2: [0, -sb, cb, 0], 3: [-sa, 0, 0, ca], 4: [v.eta ?? .785, v.size ?? 1.36, v.na ?? 24, v.nb ?? 24], 5: [0, 0, v.z ?? -3] }, paint: { kind: 'checks', u: -c.w * (v.flow ?? .25), rim: 4, fine: v.divide ? T(0) : 0, ...v.paint, mix: v.paint?.to ? T(1) : 0 }, back: sky, axis, around },
        { form: 'sky', polar: true, around, axis, paint: sky },
      ],
    };
  },

  // The sheet comes apart into cards, black on one side and white on the other, and they fly as a flock
  cards(c) {
    const { m, v, T } = c, cols = 80, n = cols * 46, size = .125, legs = v.legs || [0, 1, 2, 5], gone = [ease((c.b - .6) / 2.6), T(0), T(1)], at = gone[0] < 1 ? 0 : gone[1] <= 0 ? 0 : gone[1] < 1 ? 1 : gone[2] <= 0 ? 1 : 2;
    const go = gone[at], turn = (c.w - c.w0) * (v.spin ?? .16), wave = Math.max(0, c.b * .5 - 1.5), off = gone[0];
    const away = lerp(v.near ?? 4.2, v.d ?? 5.4, off);
    return {
      cam: { eye: [0, (v.y ?? 0) * off, away], at: [0, 0, 0], fov: 60, roll: (v.roll ?? .3) * sway(c.t, 2) * off },
      items: [
        { form: 'card', count: n, use: 2, flip: 3, G: { 0: [legs[at], legs[at + 1], go, .55], 1: [n, size * .99, v.way ?? 2.4, 1], 2: [cols, size, v.size ?? 2.1, 0], 3: [wave % 1, Math.cos(v.lean2 ?? .6), Math.sin(v.lean2 ?? .6), Math.floor(wave) % 2], 4: quat([.25, 1, .12], turn * off), 5: [m.cross * .4 * off, (m.pitch - .5) * .9 * m.on * off, 0, 0] }, paint: WHITE, back: BLACK },
        { form: 'sky', polar: true, around: v.rays ?? 8, axis: [0, 0, -1], paint: { kind: 'stripes', rot: v.lean ?? .785, v: -c.w * .5, ...v.sky } },
      ],
    };
  },

  // The voices of the song as ribbons down a tunnel. You ride the tune: it climbs, you climb
  ribbons(c) {
    const { m, v, T } = c, r = [v.bend ?? .8, .6], L = (v.L ?? 3.6) / c.n, k = v.count ?? 5, G = { 0: [...FAR, L] }, H = v.lift ?? 2.4;
    for (let i = 0; i < k; i++) { const q = i * 2.4 + 1; G[2 + i] = i ? [Math.cos(q) * 2, Math.sin(q) * 1.4 + .4, 1.4, q * 3] : [0, -.2, H, 0]; G[10 + i] = i ? [.55, lerp(.2, .5, T(0)), .5, 1 + (i % 2)] : [v.wide ?? .95, 0, 0, 0]; }
    const next = c.later.calm, top = Math.log((Math.exp(m.calm * 9) + Math.exp(c.soon.calm * 9) + Math.exp(next * 9)) / 3) / 9, y = -.2 + (top - .5) * H;   // stay above it however fast it climbs
    return {
      road: r, L, lead: 5,
      cam: { eye: [.25 * sway(c.t, 1), y + (v.y ?? .62), .1], at: plus(ahead(c.w, r, L, 1.5), [0, lerp(y, (next - .5) * H - .2, .7) + .1, 0]), roll: (v.roll ?? .2) * sway(c.t, 3) + .9 * (next - m.calm), fov: 84 - 4 * m.pulse },
      items: [
        { form: 'ribbon', count: k, G, paint: { kind: 'chevrons', su: 1, sv: 2 / L, a: .5, b: 1 / (v.wide ?? .95), ...v.paint, sv: .9 / (L * c.n) } },
        { form: 'pipe', G: { 0: [...FAR, L], 1: [4, .55, 0, 0], 2: [3, .2, v.around ?? 12, 1 / c.n], 3: [0, .3, .4, 3], 4: [.12 * m.pulse, .1, lerp(v.spiral ?? 1, v.spiral2 ?? 2, T(1)) / c.n, 0] }, paint: { kind: 'stripes', rot: QUARTER, ...v.wall } },
      ],
    };
  },

  // Gates standing in the road, each one placed so it passes you as a strong beat lands
  gates(c) {
    const { m, v, T } = c, r = [v.bend ?? 1, .8], L = (v.L ?? 4) / c.n;
    return {
      road: r, L,
      cam: { eye: [.2 * sway(c.t, 1), .3 * (m.calm - .5), 0], at: ahead(c.w, r, L, 1.4), roll: (c.w - c.w0) * (v.spin ?? .06), fov: 84 - 5 * m.pulse },
      items: [
        { form: 'gate', count: 24, flip: 3, G: { 0: [v.ri ?? 1, v.ro ?? 1.75, v.sides ?? 4, L], 1: [c.n, lerp(v.wind ?? 0, v.wind2 ?? .3, T(0)) / c.n, m.turn * .13] }, paint: { kind: 'stripes', su: 0, sv: v.lines ?? 1.5, ...v.paint } },
        { form: 'pipe', G: { 0: [...FAR, L], 1: [v.wall ?? 3.2, .5, 0, 0], 2: [3, .2, v.around ?? 12, 1 / c.n], 3: [0, .3, .4, 3], 4: [0, .06, lerp(v.spiral ?? 0, v.spiral2 ?? 1, T(1)) / c.n, 0] }, paint: { kind: 'stripes', rot: QUARTER, ...v.wallPaint } },
      ],
    };
  },

  // Static with something in it. It's only there while it moves, and it only moves while the tune does
  ghost(c) {
    const { m, v, T } = c, go = c.ghostTurn, shapes = v.shapes || [0, 1];
    return {
      cam: { eye: [0, 0, 0], fov: 60 },
      ghost: { static: c.static ?? 1, picture: c.showing ?? 0, dot: v.dot ?? 9, dots: 55000, shape: shapes[0], to: shapes[1], mix: T(0), size: (v.size ?? 1.35) * (1 + .12 * m.on), at: [m.cross * .7, (m.pitch - .5) * .9, -4], spin: mul(quat([0, 1, .15], go), quat([1, 0, 0], .5 + .2 * go)) },
      items: [{ form: 'sky' }], through: true,
    };
  },

  // Nothing but the flat sheet
  flat() { return { cam: { eye: [0, 0, 0] }, items: [{ form: 'sky' }] }; },
};

// The shots each world knows. e: [quietest, loudest] music it suits. sings: how much it's about the tune rather than the beat (0..1)
export const shots = {
  pipe: [
    { e: [.2, 1], sings: .5, v: { n: 24, square2: 1, spiral2: 2 } },
    { e: [.35, 1], sings: .3, v: { n: 32, square: 1, square2: 0, star2: .2, arms: 5, paint: { kind: 'stripes', to: 'checks' }, roll: .4 } },
    { e: [0, .7], sings: .8, v: { n: 24, y: -.75, y2: .1, L: 3, divide: true, roll: .15 } },
    { e: [.4, 1], sings: .3, v: { n: 16, star: .22, star2: .22, arms: 4, spiral: 2, spiral2: -2, spin: .05 } },
    { e: [.1, .8], sings: .6, v: { n: 24, spiral: 3, spiral2: 0, paint: { kind: 'stripes', rot: QUARTER, to: 'checks' } } },
  ],
  land: [
    { e: [0, .8], sings: .7, v: { y: 1.5, y2: 3.2, hills: 4.2, valley: .9 } },
    { e: [.2, 1], sings: .5, v: { paint: { kind: 'stripes', rot: QUARTER, su: .8, sv: .8 }, hills: 5.2, y: 2.6, y2: 1.7, valley: .7, body: 2.2, sky: { rot: 0 } } },
    { e: [0, .7], sings: .8, v: { paint: { kind: 'checks', rot: 0, su: .5, sv: .5 }, hills: 3.2, valley: 1, y: 2.2, y2: 1.3, body: 2.6, sky: { rot: 0 } } },
    { e: [.4, 1], sings: .3, v: { hills: 5.5, valley: 1.2, y: 1.3, y2: 3.8, look: -.4, curl: .012, rays: 24, paint: { kind: 'stripes', to: 'checks', rot: -.5, su: .5 } } },
  ],
  blocks: [
    { e: [.45, 1], sings: .3, v: { wave: 3, k: .7 } },
    { e: [.3, 1], sings: .4, v: { wave: 2, wave2: 2, sides: BLACK, k: .5 } },
    { e: [.2, .8], sings: .5, v: { wave: 0, body: 0, bass: 0, steps: .8, steps2: -.8, rings: true, floors: 3.75, d: 7, h: 9, orbit: 1.4, go: 0, drop: 1.7 } },
    { e: [.5, 1], sings: .2, v: { drop: 7, wave: .8, rough: 2.6, spec: 1.6, d: 12, h: 8.5, aim: .5, orbit: 1.3, go: 1, floors: 1.5 } },
  ],
  pins: [
    { e: [.3, 1], sings: .5, v: { of: 'orbs', its: { count: 5, big: 1.7, small: .8, ring: 3, d: 5.4 } } },
    { e: [.4, 1], sings: .4, v: { of: 'torus', its: { a: .1, speed: .2 }, depth: 5.2, orbit: -1.1 } },
  ],
  columns: [
    { e: [.4, 1], sings: .4, v: { twist: .25, twist2: -.35 } },
    { e: [.3, 1], sings: .5, v: { paint: { kind: 'checks' }, twist: 0, twist2: .5, look: .7, look2: -.1 } },
    { e: [.3, .9], sings: .5, v: { twist: .4, bend: 1.6, vase: .3, r: .4, look: -.3, look2: .8, floor: { kind: 'stripes' } } },
    { e: [.5, 1], sings: .2, v: { twist: .2, tip: 1, rungs: 1, arms: 3, slide: 1.4 } },
  ],
  orbs: [
    { e: [.1, .8], sings: .8, v: { count: 1, big: 1.9, d: 4.6, d2: 3.2, divide: true, orbit: 1.6 } },
    { e: [.3, 1], sings: .5, v: { count: 6 } },
    { e: [.2, .9], sings: .6, v: { count: 7, paint: { kind: 'stripes', to: 'checks' }, big: 1.2, small: .8, flat: .8, sky: { kind: 'checks' }, rays: 16 } },
  ],
  torus: [
    { e: [.4, 1], sings: .4, v: { a: .1, speed: .2 } },
    { e: [.3, 1], sings: .5, v: { a: -.5, speed: .18, na: 32, nb: 32, paint: { kind: 'stripes', to: 'checks' }, b: 2, spin: .03 } },
    { e: [.5, 1], sings: .3, v: { a: 1.2, speed: -.2, na: 16, nb: 32, tumble: .3, paint: { kind: 'checks', to: 'triangles' }, fov: 96 } },
  ],
  cards: [
    { e: [.35, 1], sings: .4, v: { legs: [0, 1, 2, 4] } },
    { e: [.35, 1], sings: .4, v: { legs: [0, 3, 1, 2], y: 1 } },
    { e: [.2, .8], sings: .6, v: { legs: [0, 4, 2, 3], y: 2.4, d: 5 } },
  ],
  ribbons: [
    { e: [.2, 1], sings: 1, v: {} },
    { e: [.4, 1], sings: .9, v: { count: 4, wall: { kind: 'stripes', rot: 0, sv: 1.5 }, spiral: 0, spiral2: 0, paint: { kind: 'checks', su: 2 }, lift: 2.2 } },
  ],
  gates: [
    { e: [.45, 1], sings: .2, v: { sides: 4 } },
    { e: [.45, 1], sings: .2, v: { sides: 32, ri: 1.15, ro: 1.75, wallPaint: { kind: 'checks', rot: 0 }, around: 16 } },
    { e: [.5, 1], sings: .2, v: { sides: 3, ri: 1.1, ro: 2, wind: .15, wind2: -.3 } },
  ],
};
