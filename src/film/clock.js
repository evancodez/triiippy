// The song as numbers you can ask for at any moment, and the walk: how far the film has travelled.
//
// The walk is counted in strong beats. At strong beat 40 it is exactly 40, always. In between it strides: fastest as the beat lands, slowest half way
// to the next. Everything that moves in the film moves with it, so the whole picture dances without anything being shaken.
import { clamp } from './picture.js';

const HZ = 120, PER = 16;                                                 // steps a second, and columns of the song's table for each strong beat
const look = (v, x) => { const i = Math.floor(x), f = x - i, n = v.length - 1; return i < 0 ? v[0] : i >= n ? v[n] : v[i] * (1 - f) + v[i + 1] * f; };
const soften = (v, up, down) => { const o = new Float32Array(v.length); let x = v[0]; for (let i = 0; i < v.length; i++) { x += (v[i] - x) * (v[i] > x ? up : down); o[i] = x; } return o; };
const box = (v, r) => { let a = v; for (let p = 0; p < 2; p++) { const o = new Float32Array(a.length); let s = 0; const n = a.length, at = i => a[Math.min(n - 1, Math.max(0, i))]; for (let i = -r; i <= r; i++) s += at(i); for (let i = 0; i < n; i++) { o[i] = s / (2 * r + 1); s += at(i + r + 1) - at(i - r); } a = o; } return a; };

export function clockOf(song) {
  const n = Math.ceil((song.duration + 3) * HZ), T = song.strong.map(s => s.t), tr = f => Float32Array.from({ length: n }, (_, i) => f(i / HZ));
  const rest = box(tr(t => song.rests.some(r => t > r.t0 && t < r.t1 - .04) ? 1 : 0), 5);
  const c = song.curve, L = song.line, F = song.fps, P = song.sps;
  const loud = box(tr(t => look(c.loud, t * F)), 8), slow = box(tr(t => look(c.slow, t * F)), 40), low = box(tr(t => look(c.low, t * F)), 8), bright = box(tr(t => look(c.bright, t * F)), 30), hit = tr(t => look(c.hit, t * F));
  // the tune's own range, so its highest note is high on the screen whatever the song's key
  const sorted = [...L.tune].filter((_, i) => L.on[i] > .3).sort((a, b) => a - b), lo = sorted[Math.floor(sorted.length * .04)] ?? 20, hi = Math.max(lo + 7, sorted[Math.floor(sorted.length * .96)] ?? 36);
  const pitch = box(soften(tr(t => clamp((look(L.tune, t * P) - lo) / (hi - lo), -.1, 1.1)), .09, .09), 5), on = soften(box(tr(t => look(L.on, t * P)), 6), .06, .025);
  const reply = box(soften(tr(t => clamp((look(L.reply, t * P) - lo) / (hi - lo), -.1, 1.1)), .07, .07), 6), replyOn = soften(tr(t => look(L.replyOn, t * P) * (1 - .75 * look(L.on, t * P))), .04, .02);

  const wide = box(slow, 120), line = box(pitch, 26), answer = box(reply, 30), calm = box(pitch, 48);                                              // the tune's shape without its flutter: what a camera follows

  // strides: deeper where the drums are
  const walk = new Float32Array(n); { let k = 0;
    const deep = song.strong.map((s, i) => clamp(.16 + .55 * song.drums * clamp(look(c.slow, s.t * F)) + .35 * clamp((song.strong[i].v || 0) * .6), 0, .72)), even = deep.map((_, i) => { let s = 0, w = 0; for (let j = -3; j <= 3; j++) if (deep[i + j] !== undefined) { s += deep[i + j]; w++; } return s / w; });
    let i = 0; while (i < n && i / HZ < T[0]) { walk[i] = Math.max(0, 1 - (T[0] - i / HZ) / (T[1] - T[0])) - 1; i++; }
    for (k = 0; k + 1 < T.length && i < n; k++) {
      const a = i, dt = T[k + 1] - T[k]; let s = 0; const sp = [];
      while (i < n && i / HZ < T[k + 1]) { const x = (i / HZ - T[k]) / dt, d = even[k] * (1 - x) + even[k + 1] * x; s += (1 + d * Math.cos(2 * Math.PI * x)) * (1 - .985 * rest[i]); sp.push(s); i++; }
      for (let j = a; j < i; j++) walk[j] = k + (sp[j - a] - sp[0] * .5) / (s || 1);
    }
    while (i < n) { walk[i] = walk[i - 1]; i++; } }

  // a strong beat's push: gathers just before it, lets go after. Bigger where the song is
  const pulse = new Float32Array(n); song.strong.forEach(s => { const size = clamp(.35 + .5 * (s.v || 0)) * (s.one ? 1 : .72) * (.35 + .65 * look(c.slow, s.t * F)); for (let i = Math.max(0, Math.floor((s.t - .11) * HZ)); i < Math.min(n, (s.t + .7) * HZ); i++) { const x = i / HZ - s.t, v = x < 0 ? .5 + .5 * Math.cos(Math.PI * x / .11) : Math.exp(-x * 5.2) * (1 + x * 5.2); pulse[i] = Math.max(pulse[i], v * size); } });
  const build = new Float32Array(n); song.builds.forEach(b => { for (let i = Math.floor(b.t0 * HZ); i < b.t1 * HZ && i < n; i++) build[i] = Math.max(build[i], ((i / HZ - b.t0) / (b.t1 - b.t0)) * b.size); });
  const after = new Float32Array(n).fill(9); song.arrivals.forEach(a => { for (let i = Math.floor(a.t * HZ); i < n && i < (a.t + 9) * HZ; i++) after[i] = i / HZ - a.t; });
  // chords: how far from home, and a turn that moves a step whenever the chord does
  const far = new Float32Array(n), turn = new Float32Array(n); { const step = song.harmony.map((h, i) => { if (!i) return 0; let k = ((h.root - song.harmony[i - 1].root) * 7 % 12 + 12) % 12; if (k > 6) k -= 12; return clamp(k, -3, 3) || .5; }); let acc = 0; const target = new Float32Array(n); song.harmony.forEach((h, i) => { acc += step[i]; const b = song.harmony[i + 1]?.t ?? 1e9; for (let j = Math.max(0, Math.floor(h.t * HZ)); j < n && j < b * HZ; j++) { far[j] = h.far; target[j] = acc; } }); for (let j = 1; j < n; j++) if (!target[j] && j / HZ < (song.harmony[0]?.t ?? 0)) target[j] = 0; turn.set(box(target, 60)); }
  const farS = box(far, 60);

  // the tune crosses the picture as a line of music does: out with one phrase, back with the next
  const cross = new Float32Array(n); { let side = -1; song.lines.forEach((l, i) => { const a = Math.floor(l.t0 * HZ), b = Math.floor(l.t1 * HZ), z = song.lines[i + 1] ? Math.floor(song.lines[i + 1].t0 * HZ) : n; for (let j = a; j < z && j < n; j++) cross[j] = side * (1 - 2 * clamp((j - a) / (b - a || 1))) * -1; side = -side; }); }
  const crossS = box(cross, 40);

  // seconds of tune so far: something driven by this moves only while the tune does
  const sung = new Float32Array(n); for (let i = 1; i < n; i++) sung[i] = sung[i - 1] + clamp((on[i] - .14) * 1.6) / HZ;

  const timeAt = w => { let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (walk[m] <= w) a = m; else b = m; } const d = walk[b] - walk[a]; return (a + (d > 1e-6 ? clamp((w - walk[a]) / d) : 0)) / HZ; };
  // the song laid out along the walk, for the shaders: what a place ahead will sound like when you reach it
  const beats = Math.ceil(walk[n - 1]) + 2, W = Math.min(16384, beats * PER), table = new Float32Array(W * 16), bands = song.spec.bands, spec = new Uint8Array(W * bands), sN = song.spec.data.length / bands;
  for (let i = 0; i < W; i++) {
    const t = timeAt(i / PER), x = t * HZ, put = (row, ...v) => v.forEach((y, k) => { table[(row * W + i) * 4 + k] = y; });
    put(0, look(wide, x), look(calm, x), look(on, x), look(bright, x)); put(1, look(low, x), look(hit, x), look(replyOn, x), look(answer, x));
    for (let b = 0; b < bands; b++) { let s = 0, k = 0; const f = t * song.spec.fps; for (let j = -2; j <= 2; j++) { const q = Math.round(f + j * 1.2); if (q >= 0 && q < sN) { s += song.spec.data[q * bands + b]; k++; } } spec[b * W + i] = k ? s / k : 0; }
  }
  const at = t => t * HZ;
  return {
    beats, table, spec, timeAt, walk: t => look(walk, at(t)),
    now: t => { const x = at(t); return { t, walk: look(walk, x), loud: look(loud, x), slow: look(slow, x), low: look(low, x), bright: look(bright, x), hit: look(hit, x), pitch: look(pitch, x), on: look(on, x), reply: look(reply, x), replyOn: look(replyOn, x), pulse: look(pulse, x), build: look(build, x), after: look(after, x), far: look(farS, x), turn: look(turn, x), rest: look(rest, x), cross: look(crossS, x), calm: look(calm, x), line: look(line, x), sung: look(sung, x) }; },
  };
}
