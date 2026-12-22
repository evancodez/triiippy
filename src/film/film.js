// The film: any moment of it, worked out from scratch. frame(t) says what to draw at t seconds and never remembers anything, so you can go anywhere in it.
import { clockOf } from './clock.js';
import { direct } from './director.js';
import { doorOf, looks } from './looks.js';
import { TAU, clamp, ease, lerp, picture, road, smooth } from './picture.js';
import { worlds } from './worlds.js';
import { SMALL } from '../gl/renderer.js';

const NAMES = Object.keys(looks), FLAT = ['flat', 'hold', 'living', 'ghost'];
const rolling = scene => scene.road && scene.L;
// The palettes. Eight inks for (now, a moment ago, before that): the first is where all three were black, the last where all three were white
const ink = s => s.split(' ').flatMap(h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2));
export const palettes = [
  ink('#000000 #ff2d1a #1d3cff #ff3fb4 #00a86b #ffc400 #19c8ff #ffffff'),
  ink('#000000 #ff4a00 #5b1fe0 #ff2f6e #0061ff #ffd21f #35e0b8 #ffffff'),
  ink('#000000 #00b3a4 #e0218a #7a3cff #ff5a1f #b7f000 #ffb1e0 #ffffff'),
].map(a => new Float32Array(a));

export function filmOf(song, seed = 1, clock = clockOf(song)) {
  const plan = direct(song, clock, seed), { scenes, track } = plan, secs = s => s / plan.beatS, palette = palettes[seed % palettes.length];

  // ---- the flat sheet ----
  const lookAt = (q, w, m) => { const l = looks[q.name]({ t: m.t, w, m, v: q.v, s: w - q.w }); if (l.around && !l.paint.kind) l.paint.kind = 'stripes'; return l; };
  function sheet(m, fw = m.walk) {                                         // fw: where its own flow has got to, if that isn't where the song is
    const w = m.walk;
    let i = 0; while (i + 1 < track.length && w >= track[i + 1].w) i++;
    const q = track[i], before = track[i - 1], mix = before ? ease((w - q.w) / q.d) : 1;
    const f = mix < 1 ? { a: lookAt(before, fw, m), b: lookAt(q, fw, m), mix, spread: q.spread, from: q.from } : { a: lookAt(q, fw, m), mix: 0 }; f.now = q;
    // the voice, and what answers it, as somebody swimming under the sheet
    const x = m.cross * m.aspect * .66, y = (m.pitch - .5) * 1.15; f.voice = [x, y, .55, .62 * m.on]; f.answer = [-x, (m.reply - .5) * 1.15, .45, .5 * m.replyOn];
    // held breath: the lines double and wind up, and all of it lets go as the next thing lands
    const h = held(w); f.twist = .9 * h * (f.now.w % 2 > 1 ? 1 : -1);
    if (h > 0) for (const l of [f.a, f.b]) if (l) { l.paint.fine = 2 * h; if (l.zoom) l.zoom *= 1 - .3 * h; }
    return f;
  }
  const holds = scenes.filter(s => s.world === 'hold'), held = w => { for (const s of holds) if (w > s.w0 && w < s.w1 + secs(1.3)) return w < s.w1 ? ease(clamp((w - s.w0) / (s.w1 - s.w0)) * 1.02) : 1 - ease((w - s.w1) / secs(1.3)); return 0; };
  // ---- places ----
  const u = (s, w) => { const x = clamp((w - s.in) / (s.w1 - s.in)); return lerp(x, 1 - (1 - x) * (1 - x), .45); };
  function place(s, w, t, m) {
    const c = { t, w, w0: s.in, u: u(s, w), b: w - s.in, m, v: s.v || {}, e: s.e, n: plan.beatS < 1.2 ? 2 : 1, T: k => ease((w - s.turns[k]) / s.slow), r: k => s.r[k % 4], later: clock.now(t + .55), soon: clock.now(t + .28), ghostTurn: 0 };
    return worlds[s.world](c);
  }
  // the camera as it stands at beat W, seen from beat w: where a flat picture has to be painted from
  const poses = new Map();
  function pose(s, W, w, m) {
    const key = s.i + ':' + W; let p = poses.get(key); if (!p) { const t = clock.timeAt(W), scene = place(s, W, t, { ...clock.now(t), aspect: m.aspect }); p = { cam: scene.cam, road: rolling(scene) ? scene.road : null, L: scene.L }; poses.set(key, p); }
    if (!p.road) return p.cam;
    const a = road(W, ...p.road), b = road(w, ...p.road), d = [a[0] - b[0], a[1] - b[1], (w - W) * p.L], mv = v => [v[0] + d[0], v[1] + d[1], v[2] + d[2]];
    return { ...p.cam, eye: mv(p.cam.eye), at: p.cam.at && mv(p.cam.at) };
  }
  const base = m => ({ t: m.t, walk: m.walk, aspect: m.aspect, h: m.h, px: m.h / 1080, tableW: clock.table.length / 16, beats: clock.beats, loud: m.loud, voice: { pitch: m.calm, on: m.on } });
  // a whole scene with whatever flatness it has at this moment
  function shoot(s, m, { early = false } = {}) {
    // on the move, the road brings the pattern past already: its own flow all but stops, or the two add up to a flicker
    const w = m.walk, scene = place(s, w, m.t, m), since = w - s.w0, left = s.w1 - w, by = left < s.k1 ? s.w1 : s.w0,
      f = sheet(m, rolling(scene) ? by + (w - by) * .25 : w), next = scenes[s.i + 1];
    let k = 0;
    if (!s.dived && since < s.k0) { const stay = rolling(scene) ? 0 : .12; k = 1 - clamp((since - s.k0 * stay) / (s.k0 * (rolling(scene) ? .8 : 1 - stay))); f.cam = pose(s, s.w0, w, m); }
    if (left < s.k1) { const stay = rolling(scene) ? .08 : .3; k = clamp(1 - (left - s.k1 * stay) / (s.k1 * (1 - stay))); f.cam = pose(s, s.w1, w, m); }
    // looking round: only as far as the place is a place, so a flat picture always sits square
    if (m.look && !early) { const q = (1 - k) * (s.dived ? smooth(0, secs(1), since) : 1); scene.cam = { ...scene.cam, turn: [m.look[0] * q, m.look[1] * q] }; }
    scene.flat = { ...f, k: early ? 0 : k }; return scene;
  }
  // however long it has been turning, it comes to rest the short way round: a pattern that looks the same every `every` needn't unwind it all
  const nearest = (a, every) => a - Math.round(a / every) * every;
  // flying into a door, or backing out of one. go: 0 the pattern as it is, 1 the door fills the picture
  function through(f, go, aspect) {
    const l = { ...f.a }, door = doorOf(f.now.name, l), sc = door.round ? Math.hypot(1, 1 / aspect) * 1.02 : 1.002, z0 = l.zoom ?? 1, z1 = door.h / (aspect * sc), z = z0 * (z1 / z0) ** go, e = (z - z0) / (z1 - z0 || 1e-9);
    const x = l.x ?? 0, y = l.y ?? 0; l.x = lerp(x, door.p[0], e); l.y = lerp(y, door.p[1], e); l.zoom = z; l.turn = nearest(l.turn ?? 0, f.now.name === 'corners' ? TAU / (f.now.v.sides || 4) : l.around ? TAU : TAU / 4) * (1 - ease(go)); l.cx = (l.cx ?? 0) * (1 - go); l.cy = (l.cy ?? 0) * (1 - go);
    return { ...f, a: l, b: undefined, mix: 0, door: { ...door, scale: sc } };
  }
  const flatScene = f => ({ ...worlds.flat(), flat: { ...f, k: 1 } });

  // ---- the way out: everything there was, each standing in a cell of the next ----
  const rings = (() => { const q = plan.passed, n = plan.levels, o = []; const lastLook = [...track].reverse().find(x => x.w <= plan.out); for (let i = 1; i < n; i++) { let c = q[Math.max(0, Math.round((1 - i / n) * (q.length - 1)))]; if (!c || c.name === (o[o.length - 1] || lastLook).name) c = q.find(x => x.name !== (o[o.length - 1] || lastLook).name) || track[0]; o.push(c); } o.push(track[0]); return o; })();
  const edge = i => plan.out + i * plan.level;
  function leaving(m) {
    const w = m.walk, i = Math.min(plan.levels - 1, Math.floor((w - plan.out) / plan.level)), q = rings[i], t0 = clock.timeAt(edge(i)), x = i < plan.levels - 1 ? clamp((w - edge(i)) / plan.level) : clamp((m.t - t0) / (song.duration - t0)), still = { ...clock.now(t0), aspect: m.aspect };
    const f = { a: lookAt(q, 7 + i, { ...still, turn: 0, pulse: 0 }), now: q, mix: 0 }; if (q.name === 'corners') f.a.zoom = 1; if (f.a.around) f.a.zoom = 1.25;
    // steady all the way: every level takes over from the last at the same speed. The last one glides to rest as the song really ends, silence and all
    const go = 1 - (i === plan.levels - 1 ? 1 - (1 - x) ** Math.max(1.6, (song.duration - t0) / (plan.level * plan.beatS)) : x), g = through(f, go, m.aspect); f.voice = undefined;
    return { scene: flatScene(g), keep: i };
  }

  // the next place, seen through a door that takes up so much of the picture. Until that's half of it, half the size is as sharp as it can look
  const seen = (o, scene, now, much) => { o.half = much < .48; o.window = picture(scene, o.half ? { ...now, h: now.h / 2, px: now.px / 2 } : now); };

  function frame(t, view, look = {}) {
    const m = { ...clock.now(clamp(t, 0, song.duration)), t, aspect: view.w / view.h, h: view.h, look: look.turn }, w = m.walk, now = base(m), o = { t, w };
    const s = scenes.find((s, i) => w < s.w1 || i === scenes.length - 1);
    o.scene = s;
    if (w >= plan.out) {
      const l = leaving(m); o.main = picture(l.scene, now); o.keep = l.keep; o.scene = { world: 'out', i: 1000 + l.keep };
    } else if (s.world === 'flat' || s.world === 'hold') {
      let f = sheet(m), scene;
      if (s.dive && w > s.diveAt) {
        const next = scenes[s.i + 1]; f = through(f, ease((w - s.diveAt) / (s.w1 - s.diveAt)) , m.aspect); scene = flatScene(f);
        const inner = shoot(next, m, { early: true }); inner.flat.k = 0; seen(o, inner, now, f.door.h / (m.aspect * f.door.scale) / f.a.zoom);
      }
      o.main = picture(scene || flatScene(f), now);
    } else if (s.world === 'endless') {
      // into the middle square, which holds the board, into its middle square, and so on, until the one that holds the next place
      const next = scenes[s.i + 1], i = track.findIndex(q => q.name === 'nest' && q.w >= s.w0 - .01), d = secs(2), since = w - s.w0, x = clamp((since - d * .5) / (s.w1 - s.w0 - d * .5)), n = Math.max(1, Math.round((s.len - 2) / 4)), sc = 1.002, M = 5, z0 = .245 * M / m.aspect, total = n + Math.log(z0 * m.aspect * sc / .25) / Math.log(M);
      const g = total * (x < .2 ? x * x / .4 : x > .8 ? .8 - (1 - x) * (1 - x) / .4 : x - .1) / .8, level = Math.min(n, Math.floor(g)), f = sheet(m), l = { x: .5, y: .5, turn: .35 * Math.sin(g * 1.3) * smooth(1, .75, x), zoom: z0 * M ** -(g - level), paint: { kind: 'nest', a: smooth(0, .9, since / d), b: M } };
      const mix = ease(since / d), inner = shoot(next, m, { early: true }); inner.flat.k = 0; if (x > .4) seen(o, inner, now, M ** (g - total));
      o.main = picture(flatScene({ ...f, a: mix < 1 ? lookAt(track[i - 1], w, m) : l, b: mix < 1 ? l : undefined, mix, spread: .6, from: [0, 0], door: o.window && mix >= 1 ? { nest: n - level, scale: sc } : undefined, voice: x > .8 ? undefined : f.voice, answer: x > .8 ? undefined : f.answer }), now);
    } else if (s.world === 'living') {
      const f = sheet(m), i = track.findIndex(q => q.name === 'living' && q.w >= s.w0 - .01), A = track[i - 1], B = track[i + 1], since = w - s.w0, left = s.w1 - w, d = secs(2.6), h = (s.w0 + s.w1) / 2;
      const alive = looks.living(), first = w < h, pull = first ? 1 - smooth(.1, 1, since / d) : -smooth(0, .8, 1 - left / d);
      const flat = { ...f, a: first ? lookAt(A, w, m) : alive, b: first ? alive : lookAt(B, w, m), mix: first ? smooth(0, .35, since / d) : smooth(.55, 1, 1 - left / d), spread: 0, from: [0, 0] };
      // zoomed into it never runs out: its lines keep splitting. Its width breathes with the song, and the voice stirs it
      const scene = { ...flatScene(flat), grow: [.0009 + .0012 * m.slow, .0009 * Math.sin(t * .2), lerp(25, 16, m.slow), .2], pull: [pull, .55 * Math.sin(w * .2), 0, .05 * m.on] };
      flat.voice = [...f.voice]; o.main = picture(scene, now); o.living = { key: s.i, S: o.main.S };
    } else if (s.world === 'ghost') {
      const since = w - s.w0, left = s.w1 - w, d = secs(2.8), near = Math.min(since, left) / d;
      const f = sheet(m), c = { t, w, w0: s.w0, u: u(s, w), b: since, m, v: { shapes: [0, 1, 2, 1][Math.floor(s.r[0] * 4)] === 0 ? [0, 1] : s.r[0] > .6 ? [1, 2] : [2, 0], ...s.v }, T: k => ease((w - s.turns[k]) / (s.slow * 1.5)), ghostTurn: m.sung * 1.15, static: smooth(0, .4, near), showing: 1 - smooth(.35, 1, near) };
      o.window = picture(flatScene(f), now); o.main = picture({ ...worlds.ghost(c), flat: { k: 1, a: { paint: { kind: 'solid' } } } }, now);
    } else {
      const scene = shoot(s, m); if (scene.window) { o.window = picture({ ...scene.window, flat: { k: 0 } }, { ...now, h: SMALL, px: 1 }); o.small = true; } o.main = picture(scene, now);
    }
    // colour: how far apart in time the three prints are. At nothing it's plain black and white, so it grows out of the picture and goes back into it
    let lag = 0; if (s?.colour && w < plan.out) lag = .15 * smooth(s.w0 + s.k0 * .5, s.w0 + s.k0 * 1.6, w) * (1 - smooth(s.w1 - s.k1 * 1.3, s.w1 - s.k1 * .3, w));
    const colour = look.colour === 'always' ? .13 : look.colour === 'never' ? 0 : lag; o.look = { colour: colour > .004, lag: colour, inks: palette, eyes: look.eyes || 0, deep: look.deep };
    return o;
  }
  // a place you fly into was already going while you could only see it through its door
  scenes.forEach((s, i) => { const b = scenes[i - 1]; s.i = i; s.dived = !!b?.dive || b?.world === 'endless'; s.in = b?.dive ? b.diveAt : s.dived ? b.w1 - secs(5) : s.w0; });
  const opening = view => { const f = sheet({ ...clock.now(0), t: 0, aspect: view.w / view.h }); return { layer: f.a, voice: f.voice }; };
  return { song, clock, plan, frame, edge, rings, opening, seed };
}

// What's on screen before there's a song: the flat sheet, slowly turning from one pattern into another. When the film is ready it turns into its first picture
export class Idle {
  constructor() { this.list = ['dart', 'rings', 'whirl', 'checks', 'corners', 'spiral']; this.i = 0; this.mix = 1; this.last = 0; this.wait = 0; this.to = null; }
  leave(opening) { this.opening = opening; return new Promise(done => { this.left = done; }); }
  back() { this.to = this.opening = null; this.mix = 1; }
  frame(t, view, busy) {
    const dt = Math.min(.1, Math.max(0, t - this.last)); this.last = t;
    if (this.mix < 1) this.mix = Math.min(1, this.mix + dt / (this.to ? 1.8 : busy ? 2 : 4)); else this.wait += dt;
    if (this.mix >= 1 && this.to) this.left?.(); else if (this.mix >= 1 && this.opening) { this.to = this.opening; this.mix = 0; } else if (this.mix >= 1 && this.wait > 5 && !busy) { this.i++; this.wait = this.mix = 0; }
    const { list, i } = this, m = { t, walk: t * .32, turn: t * .12, pulse: 0, low: .3, slow: .3, aspect: view.w / view.h }, one = k => looks[list[(k + list.length) % list.length]]({ t, w: m.walk, m, v: { sides: 4 }, s: 0 }), mix = ease(this.mix), quiet = this.to ? 1 - mix : 1;
    const now = { t, walk: m.walk, aspect: m.aspect, h: view.h, px: view.h / 1080, loud: 0, voice: { pitch: .5, on: 0 } }, on = one(i);
    const [a, b] = this.to ? [on, this.to.layer] : mix < 1 ? [one(i - 1), on] : [on]; for (const l of [a, b]) if (l?.around && !l.paint.kind) l.paint.kind = 'stripes';
    return { main: picture({ ...worlds.flat(), flat: { k: 1, a, b, mix: b ? mix : 0, spread: 1, from: [.4, -.2], voice: [Math.sin(t * .4) * 1.1, Math.sin(t * .27) * .5, .5, .4 * quiet] } }, now), look: {} };
  }
}
