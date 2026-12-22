// Hears a whole song before the film starts: beats and bars, sections and which of them come back, the tune and what answers it, chords, bass, builds,
// arrivals and stops. In goes stereo at 22050 Hz, out comes plain data. It runs in a worker (audio/worker.js) and in Node (tools/hear.mjs).
export const RATE = 22050;
export const VERSION = 1;

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// ---- small tools ----

// Two real signals for the price of one: re = a, im = b. mags(k) come out separated.
class FFT {
  constructor(n) {
    this.n = n; this.re = new Float32Array(n); this.im = new Float32Array(n); this.rev = new Uint32Array(n);
    const bits = Math.log2(n); for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); this.rev[i] = r; }
    this.c = new Float32Array(n / 2); this.s = new Float32Array(n / 2); for (let i = 0; i < n / 2; i++) { this.c[i] = Math.cos(2 * Math.PI * i / n); this.s[i] = -Math.sin(2 * Math.PI * i / n); }
    this.win = new Float32Array(n); for (let i = 0; i < n; i++) this.win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / n);
  }
  run(a, b, at, A, B) {                // windows centred on `at`; magnitudes of a into A and b into B
    const { n, re, im, rev, c, s, win } = this, start = at - n / 2;
    for (let i = 0; i < n; i++) { const j = start + i, w = win[i], r = rev[i]; if (j >= 0 && j < a.length) { re[r] = a[j] * w; im[r] = b[j] * w; } else { re[r] = 0; im[r] = 0; } }
    for (let size = 2; size <= n; size <<= 1) {
      const h = size >> 1, step = n / size;
      for (let i = 0; i < n; i += size) for (let k = 0, t = 0; k < h; k++, t += step) {
        const p = i + k, q = p + h, xr = re[q] * c[t] - im[q] * s[t], xi = re[q] * s[t] + im[q] * c[t];
        re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
      }
    }
    for (let k = 0; k <= n / 2; k++) {
      const m = (n - k) % n, ar = (re[k] + re[m]) * .5, ai = (im[k] - im[m]) * .5, br = (im[k] + im[m]) * .5, bi = (re[m] - re[k]) * .5;
      A[k] = Math.hypot(ar, ai); B[k] = Math.hypot(br, bi);
    }
  }
}
const median = v => { const a = Float64Array.from(v).sort(); return a.length ? a[a.length >> 1] : 0; };
const quantile = (v, q) => { const a = Float64Array.from(v).sort(); return a.length ? a[Math.min(a.length - 1, Math.floor(q * a.length))] : 0; };
function blur(v, r) {                  // three box passes: near enough a bell curve
  let a = Float32Array.from(v); r = Math.max(0, Math.round(r)); if (!r) return a;
  for (let p = 0; p < 3; p++) { const o = new Float32Array(a.length); let s = 0; const n = a.length, at = i => a[Math.min(n - 1, Math.max(0, i))]; for (let i = -r; i <= r; i++) s += at(i); for (let i = 0; i < n; i++) { o[i] = s / (2 * r + 1); s += at(i + r + 1) - at(i - r); } a = o; }
  return a;
}
const sample = (v, x) => { const i = Math.floor(x), f = x - i, n = v.length - 1; return v[Math.min(n, Math.max(0, i))] * (1 - f) + v[Math.min(n, Math.max(0, i + 1))] * f; };
const meanOver = (v, a, b) => { let s = 0, k = 0; for (let i = Math.max(0, Math.round(a)); i < Math.min(v.length, Math.max(Math.round(b), Math.round(a) + 1)); i++) { s += v[i]; k++; } return k ? s / k : 0; };
const cosine = (a, b) => { let x = 0, y = 0, z = 0; for (let i = 0; i < a.length; i++) { x += a[i] * b[i]; y += a[i] * a[i]; z += b[i] * b[i]; } return x / (Math.sqrt(y * z) + 1e-9); };

// ---- what it hears, moment by moment ----

const FAST = 256, SLOW = 1024, FPS = RATE / FAST, SPS = RATE / SLOW, BANDS = 48;

function spectra(mid, side, say) {
  const N = 1024, fft = new FFT(N), n = Math.floor(mid.length / FAST), A = new Float32Array(N / 2 + 1), B = new Float32Array(N / 2 + 1);
  const edges = []; const mel = f => 1127 * Math.log(1 + f / 700), inv = m => 700 * (Math.exp(m / 1127) - 1);
  for (let b = 0; b <= BANDS + 1; b++) edges.push(inv(mel(35) + (mel(10500) - mel(35)) * b / (BANDS + 1)) * N / RATE);
  const bands = new Float32Array(n * BANDS), loud = new Float32Array(n), low = new Float32Array(n), bright = new Float32Array(n), noise = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    fft.run(mid, side, i * FAST, A, B);
    let e = 0, lo = 0, c = 0, m = 0, lg = 0;
    for (let k = 1; k <= N / 2; k++) { const f = k * RATE / N, p = A[k] * A[k] + B[k] * B[k], w = f < 100 ? .25 : f < 300 ? .6 : f < 6000 ? 1 : .8; e += p * w; if (f < 160) lo += p; const a = Math.sqrt(p); c += a * f; m += a; lg += Math.log(a + 1e-6); }
    loud[i] = 10 * Math.log10(e + 1e-7); low[i] = 10 * Math.log10(lo + 1e-7); bright[i] = c / (m + 1e-3); noise[i] = Math.exp(lg / (N / 2)) / (m / (N / 2) + 1e-6);
    for (let b = 0; b < BANDS; b++) { const a0 = edges[b], a1 = edges[b + 1], a2 = edges[b + 2]; let s = 0, w = 0; for (let k = Math.max(1, Math.floor(a0)); k <= Math.min(N / 2, Math.ceil(a2)); k++) { const u = k < a1 ? (k - a0) / (a1 - a0) : (a2 - k) / (a2 - a1); if (u > 0) { s += u * (A[k] + .7 * B[k]); w += u; } } bands[i * BANDS + b] = Math.log1p(40 * s / (w || 1)); }
    if (i % 4000 === 0) say?.(.05 + .3 * i / n);
  }
  return { n, bands, loud, low, bright, noise };
}

function onsets({ n, bands }) {
  const all = new Float32Array(n), kick = new Float32Array(n), snap = new Float32Array(n), hat = new Float32Array(n);
  for (let i = 3; i < n; i++) for (let b = 0; b < BANDS; b++) {
    const was = Math.max(bands[(i - 3) * BANDS + Math.max(0, b - 1)], bands[(i - 3) * BANDS + b], bands[(i - 3) * BANDS + Math.min(BANDS - 1, b + 1)]), d = Math.max(0, bands[i * BANDS + b] - was);
    all[i] += d; if (b < 4) kick[i] += d; else if (b > 12 && b < 36) snap[i] += d; else if (b >= 36) hat[i] += d;
  }
  const level = v => { const slow = blur(v, FPS * .5), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = Math.max(0, v[i] - slow[i]); const q = quantile(o, .98) || 1; for (let i = 0; i < n; i++) o[i] = Math.min(2, o[i] / q); return o; };
  return { all: level(all), kick: level(kick), snap: level(snap), hat: level(hat) };
}

// ---- time ----

function beatsOf(on, n) {
  const env = new Float32Array(n); for (let i = 0; i < n; i++) env[i] = on.all[i] * .7 + on.kick[i] * .7 + on.snap[i] * .3;
  const e = blur(env, 1);
  // how well the song agrees with itself a period later, at the period, half and twice it
  const L = Math.ceil(FPS * 2.4), ac = new Float32Array(L + 1); let mean = 0; for (const x of e) mean += x / n;
  for (let l = 8; l <= L; l++) { let s = 0; for (let i = l; i < n; i += 1) s += (e[i] - mean) * (e[i - l] - mean); ac[l] = s / (n - l); }
  let best = 0, period = FPS * .5;
  for (let p = FPS * 60 / 190; p <= FPS * 60 / 58; p += .05) {
    let s = 0; for (const [k, w] of [[1, 1], [2, .7], [3, .35], [4, .55]]) if (p * k < L) s += w * sample(ac, p * k);
    const bpm = 60 * FPS / p; s *= Math.exp(-.5 * (Math.log2(bpm / 112) / .75) ** 2);
    if (s > best) { best = s; period = p; }
  }
  // walk through the song picking beats that land on something and keep nearly even
  const run = (P, tight) => {
    const C = new Float32Array(n), back = new Int32Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      let b = -1e9, from = -1; const a = Math.round(i - P * 1.9), z = Math.round(i - P * .55);
      for (let j = Math.max(0, a); j <= z; j++) { const d = Math.log((i - j) / P), s = C[j] - tight * d * d; if (s > b) { b = s; from = j; } }
      C[i] = e[i] + (from >= 0 ? Math.max(0, b) : 0); back[i] = from >= 0 && b > 0 ? from : -1;
    }
    let at = n - 1; for (let i = Math.max(0, n - Math.round(P * 2)); i < n; i++) if (C[i] > C[at]) at = i;
    const list = []; while (at >= 0) { list.push(at); at = back[at]; } return list.reverse();
  };
  let list = run(period, 90); const gaps = []; for (let i = 1; i < list.length; i++) gaps.push(list[i] - list[i - 1]);
  const m = median(gaps); if (Math.abs(m / period - 1) > .02 && Math.abs(m / period - 1) < .2) list = run(m, 90);
  // even them out: each beat leans on a straight line through its neighbours
  const t = list.map(x => x / FPS), out = t.map((x, i) => { let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0; for (let k = -6; k <= 6; k++) { const y = t[i + k]; if (y === undefined) continue; const w = 1 - Math.abs(k) / 7; sw += w; sx += w * k; sy += w * y; sxx += w * k * k; sxy += w * k * y; } const d = sw * sxx - sx * sx; return d > 1e-6 ? (sy * sxx - sx * sxy) / d : x; });
  // fill to both ends of the song
  const p = median(out.slice(1).map((x, i) => x - out[i])) || .5; while (out[0] > p * .6) out.unshift(out[0] - p); const end = n / FPS; while (out[out.length - 1] < end - p * .4) out.push(out[out.length - 1] + p);
  return { beats: out, period: p };
}

function tonal(mid, side, say) {
  const N = 4096, fft = new FFT(N), n = Math.floor(mid.length / SLOW), H = N / 2 + 1, A = new Float32Array(H), B = new Float32Array(H);
  // sound that holds: the middle of three moments, which drums don't survive
  const top = Math.ceil(5200 * N / RATE), M = new Float32Array(n * top), Sd = new Float32Array(n * top);
  for (let i = 0; i < n; i++) { fft.run(mid, side, i * SLOW, A, B); for (let k = 0; k < top; k++) { M[i * top + k] = A[k]; Sd[i * top + k] = B[k]; } if (i % 1000 === 0) say?.(.38 + .3 * i / n); }
  const hold = X => { const o = new Float32Array(X.length); for (let i = 0; i < n; i++) for (let k = 0; k < top; k++) { const a = X[Math.max(0, i - 2) * top + k], b = X[i * top + k], c = X[Math.min(n - 1, i + 2) * top + k]; o[i * top + k] = a > b ? (b > c ? b : a < c ? a : c) : (a > c ? a : b < c ? b : c); } return o; };
  const Mh = hold(M), Sh = hold(Sd);
  // pitches: 36 steps to an octave from 55 Hz
  const STEPS = 36, LO = 55, P = STEPS * 4 + 13, sal = new Float32Array(n * P), sal2 = new Float32Array(n * P), chroma = new Float32Array(n * 12), bass = new Float32Array(n), bassOn = new Float32Array(n);
  const at = (X, i, f) => { const x = f * N / RATE, k = Math.floor(x); if (k + 1 >= top) return 0; const u = x - k, r = i * top; return X[r + k] * (1 - u) + X[r + k + 1] * u; };
  const F = Float32Array.from({ length: P }, (_, p) => LO * 2 ** (p / STEPS)), HARM = [1, .8, .64, .5, .4, .32, .25];
  for (let i = 0; i < n; i++) {
    let sum = 0; for (let k = 4; k < top; k++) sum += Mh[i * top + k];
    const floor = sum / top;
    for (let p = 0; p < P; p++) {
      let s = 0, s2 = 0; const f = F[p];
      for (let h = 0; h < HARM.length; h++) { const m = at(Mh, i, f * (h + 1)), d = at(Sh, i, f * (h + 1)), w = HARM[h] * (f * (h + 1) > 220 ? 1 : .5); s += w * Math.sqrt(Math.max(0, m - .6 * d - floor)); s2 += w * Math.sqrt(Math.max(0, d - floor * .5)); }
      s -= .9 * Math.sqrt(Math.max(0, at(Mh, i, f * .5) - floor)) * .5; s2 -= .4 * Math.sqrt(Math.max(0, at(Sh, i, f * .5)));
      const reg = Math.exp(-.5 * (Math.log2(f / 330) / .95) ** 2); sal[i * P + p] = Math.max(0, s) * reg; sal2[i * P + p] = Math.max(0, s2) * Math.exp(-.5 * (Math.log2(f / 440) / 1.1) ** 2);
    }
    for (let k = Math.ceil(90 * N / RATE); k < Math.min(top, Math.floor(2200 * N / RATE)); k++) { const f = k * RATE / N, v = Mh[i * top + k] + Sh[i * top + k]; if (v <= floor * 1.5) continue; const c = 12 * Math.log2(f / 440) + 9 + 1200, r = Math.round(c); if (Math.abs(c - r) < .35) chroma[i * 12 + ((r % 12) + 12) % 12] += Math.sqrt(v) * (1 - Math.abs(c - r)); }
    let bp = 0, bv = 0; for (let p = -12; p < 24; p++) { const f = LO * 2 ** (p / 12), v = at(Mh, i, f) + .6 * at(Mh, i, f * 2); if (v > bv) { bv = v; bp = p; } } bass[i] = bp; bassOn[i] = bv;
  }
  const follow = (S, stay) => {                                           // the smoothest strong line through it
    const cost = new Float32Array(n * P), from = new Int16Array(n * P), J = 14;
    for (let i = 0; i < n; i++) { let mx = 1e-6; for (let p = 0; p < P; p++) mx = Math.max(mx, S[i * P + p]); for (let p = 0; p < P; p++) { let b = -1e9, f = p; if (i) for (let q = Math.max(0, p - J); q <= Math.min(P - 1, p + J); q++) { const c = cost[(i - 1) * P + q] - stay * Math.abs(p - q); if (c > b) { b = c; f = q; } } else b = 0; cost[i * P + p] = b + S[i * P + p]; from[i * P + p] = f; } 
      if (i % 64 === 0) { let m = 1e9; for (let p = 0; p < P; p++) m = Math.min(m, cost[i * P + p]); for (let p = 0; p < P; p++) cost[i * P + p] -= m; } }
    const line = new Float32Array(n), power = new Float32Array(n); let p = 0; for (let q = 1; q < P; q++) if (cost[(n - 1) * P + q] > cost[(n - 1) * P + p]) p = q;
    for (let i = n - 1; i >= 0; i--) { line[i] = p / 3; power[i] = S[i * P + p]; p = from[i * P + p]; } return { line, power };
  };
  const q = quantile(sal, .995) || 1; for (let i = 0; i < sal.length; i++) sal[i] /= q; const q2 = quantile(sal2, .995) || 1; for (let i = 0; i < sal2.length; i++) sal2[i] /= q2;
  return { n, chroma, bass, bassOn, lead: follow(sal, .035), other: follow(sal2, .05), sideLevel: q2 / q };
}

// ---- bars ----

function barsOf({ beats, period }, on, chroma12, spec) {
  const nb = beats.length, hit = (v, t, r = .05) => { let m = 0; for (let i = Math.round((t - r) * FPS); i <= Math.round((t + r) * FPS); i++) m = Math.max(m, v[i] || 0); return m; };
  const kick = beats.map(t => hit(on.kick, t)), snap = beats.map(t => hit(on.snap, t)), all = beats.map(t => hit(on.all, t));
  const between = i => { const o = new Float32Array(12), a = beats[i] * SPS, b = (beats[i + 1] ?? beats[i] + period) * SPS; for (let f = Math.floor(a); f < Math.max(Math.floor(a) + 1, b); f++) for (let c = 0; c < 12; c++) o[c] += chroma12[f * 12 + c] || 0; return o; };
  const ch = beats.map((_, i) => between(i)), turn = ch.map((c, i) => { if (i < 2) return 0; const was = new Float32Array(12), is = new Float32Array(12); for (let k = 0; k < 12; k++) { was[k] = ch[i - 1][k] + ch[i - 2][k]; is[k] = c[k] + (ch[i + 1] || c)[k]; } return 1 - cosine(was, is); });
  const z = v => { const m = v.reduce((a, b) => a + b, 0) / v.length, s = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) || 1; return v.map(x => clamp((x - m) / s, -2, 3)); };
  const zk = z(kick), zt = z(turn), zs = z(snap), za = z(all), accent = beats.map((_, i) => zk[i] * .8 + zt[i] * 1.2 - zs[i] * .45 + za[i] * .25);
  // three or four to the bar? whichever the accents line up with better
  const line = (v, m) => { const s = Array(m).fill(0), k = Array(m).fill(0); v.forEach((x, i) => { s[i % m] += x; k[i % m]++; }); return s.map((x, i) => x / k[i]); };
  const spread = m => { const l = line(accent, m); const top = Math.max(...l), rest = (l.reduce((a, b) => a + b, 0) - top) / (m - 1); return (top - rest) * Math.sqrt((m - 1) / m); };
  const again = lag => { let s = 0, k = 0; for (let i = lag; i < nb; i++) { s += zk[i] * zk[i - lag] + zs[i] * zs[i - lag] + zt[i] * zt[i - lag]; k++; } return s / k; };
  const score3 = spread(3) + .5 * spread(6) + .45 * (again(3) + again(6) + again(12)) / 3, score4 = spread(4) + .5 * spread(2) + .45 * (again(4) + again(8) + again(12)) / 3 + .06;
  const meter = score3 > score4 ? 3 : 4;
  // which beat is the one: let it move if the song drops a beat, but only for good reason
  const D = Array.from({ length: meter }, () => new Float32Array(nb)), Fm = Array.from({ length: meter }, () => new Int8Array(nb)); const prior = line(accent, meter);
  for (let i = 0; i < nb; i++) for (let p = 0; p < meter; p++) { let b = -1e9, f = 0; for (let q = 0; q < meter; q++) { const c = (i ? D[q][i - 1] : 0) - (q === p ? 0 : 14); if (c > b) { b = c; f = q; } } D[p][i] = b + ((i % meter) === p ? accent[i] + .5 * prior[p] : 0); Fm[p][i] = f; }
  let p = 0; for (let q = 1; q < meter; q++) if (D[q][nb - 1] > D[p][nb - 1]) p = q; const phase = new Int8Array(nb); for (let i = nb - 1; i >= 0; i--) { phase[i] = p; p = Fm[p][i]; }
  const ones = []; for (let i = 0; i < nb; i++) if (i % meter === phase[i] && (!ones.length || i - ones[ones.length - 1] >= meter - 1)) ones.push(i);
  return { meter, ones, accent, kick, snap, turn, ch, scores: [score3, score4] };
}

const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
function chordsOf(list) {                                                  // one chord for each stretch of notes
  const T = []; for (let r = 0; r < 12; r++) for (const minor of [0, 1]) { const v = new Float32Array(12); v[r] = 1; v[(r + (minor ? 3 : 4)) % 12] = .8; v[(r + 7) % 12] = .9; T.push({ r, minor, v }); }
  const n = list.length, S = list.map(c => T.map(t => cosine(c, t.v))), C = S.map(() => new Float32Array(24)), F = S.map(() => new Int8Array(24));
  for (let i = 0; i < n; i++) { let top = 0; if (i) for (let q = 1; q < 24; q++) if (C[i - 1][q] > C[i - 1][top]) top = q; for (let k = 0; k < 24; k++) { const stay = i ? C[i - 1][k] : 0, move = i ? C[i - 1][top] - .11 : 0; C[i][k] = S[i][k] + Math.max(stay, move); F[i][k] = stay >= move ? k : top; } }
  const out = []; let k = 0; for (let q = 1; q < 24; q++) if (C[n - 1][q] > C[n - 1][k]) k = q; for (let i = n - 1; i >= 0; i--) { out[i] = k; k = F[i][k]; } return out.map(x => T[x]);
}

// ---- the shape of the song ----

function sectionsOf(bars, feats, loudBar, lowBar) {
  const n = bars.length, sim = (a, b) => cosine(feats[a], feats[b]), S = Array.from({ length: n }, (_, i) => Float32Array.from({ length: n }, (_, j) => sim(i, j)));
  const nov = new Float32Array(n);
  for (const K of [4, 8]) for (let i = 1; i < n; i++) { let s = 0, w = 0; for (let a = -K; a < K; a++) for (let b = -K; b < K; b++) { const x = i + a, y = i + b; if (x < 0 || y < 0 || x >= n || y >= n) continue; const g = Math.exp(-(a * a + b * b) / (K * K * .8)); s += ((a < 0) === (b < 0) ? 1 : -1) * S[x][y] * g; w += g; } nov[i] += s / (w || 1); }
  // a step in how loud or how deep it is pins a change to its exact bar
  const step = (v, i) => .5 * (meanOver(v, i, i + 2) - meanOver(v, i - 2, i)) + .5 * (v[i] - v[i - 1]);
  for (let i = 1; i < n; i++) nov[i] += .55 * Math.abs(step(loudBar, i)) + .5 * Math.abs(step(lowBar, i));
  // songs are built in fours: which bar do the big changes fall on?
  const grid = [0, 0, 0, 0]; for (let i = 1; i < n; i++) { const pk = nov[i] >= (nov[i - 1] || 0) && nov[i] >= (nov[i + 1] || 0); if (pk) grid[i % 4] += nov[i] ** 2; } const off = grid.indexOf(Math.max(...grid));
  const val = i => nov[i] * (i % 4 === off ? 1.25 : (i - off + 400) % 2 === 0 ? 1 : .72);
  // best set of edges, by dynamic programming: strong edges, sensible lengths
  const best = new Float64Array(n + 1).fill(-1e9), from = new Int32Array(n + 1); best[0] = 0; const mid = quantile(nov, .7) || .1;
  for (let j = 1; j <= n; j++) for (let len = 2; len <= Math.min(24, j); len++) { const i = j - len, edge = j === n ? 0 : val(j) / mid - 1.25, fit = len < 4 ? -1.2 : len === 4 ? -.35 : len <= 16 ? 0 : -.12 * (len - 16), c = best[i] + edge + fit; if (c > best[j]) { best[j] = c; from[j] = i; } }
  const cuts = [n]; for (let j = n; j > 0; j = from[j]) cuts.push(from[j]); cuts.reverse();
  const secs = []; for (let i = 0; i + 1 < cuts.length; i++) secs.push({ a: cuts[i], b: cuts[i + 1] });
  // which ones are the same music again
  const mean = secs.map(s => { const o = new Float32Array(feats[0].length); for (let i = s.a; i < s.b; i++) for (let k = 0; k < o.length; k++) o[k] += feats[i][k] / (s.b - s.a); return o; });
  const same = []; for (let i = 0; i < secs.length; i++) for (let j = 0; j < i; j++) same.push(cosine(mean[i], mean[j])); const cut = Math.max(.86, quantile(same, .72));
  const labels = []; let next = 0;
  secs.forEach((s, i) => { let b = -1, v = cut; for (let j = 0; j < i; j++) { const c = cosine(mean[i], mean[j]) - .12 * Math.abs(meanOver(loudBar, s.a, s.b) - meanOver(loudBar, secs[j].a, secs[j].b)); if (c > v) { v = c; b = j; } } s.label = b >= 0 ? secs[b].label : next++; labels.push(s.label); s.times = labels.filter(x => x === s.label).length; });
  return { secs, nov, off };
}

// ---- everything ----

export function listen(left, right, say = () => {}) {
  const N = left.length, mid = new Float32Array(N), side = new Float32Array(N); for (let i = 0; i < N; i++) { mid[i] = (left[i] + right[i]) * .5; side[i] = (left[i] - right[i]) * .5; }
  const duration = N / RATE, spec = spectra(mid, side, say), on = onsets(spec); say(.37);
  const ton = tonal(mid, side, say); say(.8);
  const time = beatsOf(on, spec.n), bar = barsOf(time, on, ton.chroma, spec); say(.86);
  const { beats } = time, ones = bar.ones, barT = ones.map(i => beats[i]);
  // levels, each against the song's own range
  const range = (v, lo = .06, hi = .97) => { const a = quantile(v, lo), b = quantile(v, hi); return Float32Array.from(v, x => clamp((x - a) / (b - a || 1), 0, 1.15)); };
  const start = spec.loud.findIndex(x => x > quantile(spec.loud, .5) - 34) / FPS;
  const loudFast = range(blur(spec.loud, 3)), loudSlow = range(blur(spec.loud, FPS * .9)), low = range(blur(spec.low, 4), .1, .95), bright = range(blur(spec.bright, FPS * .35));
  // chords by the half bar, the key, and how far each is from home
  const halves = []; for (let i = 0; i < ones.length; i++) { const a = ones[i], b = ones[i + 1] ?? Math.min(beats.length, a + bar.meter); const cut = bar.meter === 4 ? [a, a + 2] : [a]; cut.forEach((c, k) => { if (c < b) halves.push({ a: c, b: cut[k + 1] ?? b }); }); }
  const chs = halves.map(h => { const o = new Float32Array(12); for (let i = h.a; i < h.b; i++) for (let k = 0; k < 12; k++) o[k] += bar.ch[i]?.[k] || 0; return o; }), chords = chordsOf(chs);
  const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17], tot = new Float32Array(12); chs.forEach(c => c.forEach((x, k) => { tot[k] += x; }));
  let key = { v: -1 }; const mt = tot.reduce((a, b) => a + b, 0) / 12; for (let r = 0; r < 12; r++) for (const [minor, prof] of [[0, MAJ], [1, MIN]]) { const pm = prof.reduce((a, b) => a + b, 0) / 12, v = cosine(tot.map((_, k) => tot[(k + r) % 12] - mt), prof.map(x => x - pm)); if (v > key.v) key = { v, r, minor }; }
  const fifths = r => { let k = ((r - key.r) * 7 % 12 + 12) % 12; return k > 6 ? 12 - k : k; };
  const harmony = halves.map((h, i) => ({ t: beats[h.a], name: NAMES[chords[i].r] + (chords[i].minor ? 'm' : ''), root: chords[i].r, minor: chords[i].minor, far: fifths(chords[i].r) / 6 })).filter((h, i, a) => !i || h.name !== a[i - 1].name);
  // one row of numbers for every bar: what it's made of
  const feats = [], loudBar = [], lowBar = [], brightBar = [], denseBar = [];
  for (let i = 0; i < ones.length; i++) {
    const a = barT[i], b = barT[i + 1] ?? a + time.period * bar.meter, f = new Float32Array(12 + 12 + 6), c = new Float32Array(12), m = new Float32Array(BANDS); let k = 0;
    for (let x = Math.floor(a * FPS); x < Math.min(spec.n, b * FPS); x++) { for (let q = 0; q < BANDS; q++) m[q] += spec.bands[x * BANDS + q]; k++; } for (let q = 0; q < BANDS; q++) m[q] /= k || 1;
    for (let x = Math.floor(a * SPS); x < Math.min(ton.n, b * SPS); x++) for (let q = 0; q < 12; q++) c[q] += ton.chroma[x * 12 + q];
    for (let d = 0; d < 12; d++) for (let q = 0; q < BANDS; q++) f[d] += m[q] * Math.cos(Math.PI * (d + .0) * (q + .5) / BANDS) / BANDS * (d ? 2.2 : .8);
    const cn = Math.hypot(...c) || 1; for (let q = 0; q < 12; q++) f[12 + q] = c[q] / cn * .55;
    loudBar.push(meanOver(loudFast, a * FPS, b * FPS)); lowBar.push(meanOver(low, a * FPS, b * FPS)); brightBar.push(meanOver(bright, a * FPS, b * FPS)); denseBar.push(meanOver(on.all, a * FPS, b * FPS));
    f[24] = loudBar[i] * .8; f[25] = lowBar[i] * .6; f[26] = meanOver(on.kick, a * FPS, b * FPS) * 1.5; f[27] = meanOver(on.snap, a * FPS, b * FPS) * 1.5; f[28] = meanOver(on.hat, a * FPS, b * FPS) * 1.2; feats.push(f);
  }
  const avg = new Float32Array(feats[0].length); feats.forEach(f => f.forEach((x, k) => { avg[k] += x / feats.length; })); const centred = feats.map(f => f.map((x, k) => (k < 12 || k > 23) ? x - avg[k] : x * .8));
  const shape = sectionsOf(barT, centred, loudBar, lowBar); say(.92);
  const at = (v, a, b) => meanOver(v, a, b);
  const sections = shape.secs.map((s, i) => {
    const up = i ? .5 * Math.max(0, loudBar[s.a] + lowBar[s.a] - loudBar[s.a - 1] - lowBar[s.a - 1]) + (at(loudBar, s.a, s.a + 2) - at(loudBar, s.a - 2, s.a)) + .6 * (at(lowBar, s.a, s.a + 2) - at(lowBar, s.a - 2, s.a)) + .3 * (at(denseBar, s.a, s.a + 2) - at(denseBar, s.a - 2, s.a)) : 0;
    return { t0: i ? barT[s.a] : 0, t1: s.b < barT.length ? barT[s.b] : duration, bars: s.b - s.a, bar: s.a, label: s.label, times: s.times, loud: at(loudBar, s.a, s.b), low: at(lowBar, s.a, s.b), bright: at(brightBar, s.a, s.b), dense: at(denseBar, s.a, s.b), jump: up };
  });
  // the tune: pitch where it's heard, held where it isn't
  const { lead, other } = ton, lv = quantile(lead.power, .9) || 1, ov = quantile(other.power, .9) || 1;
  const leadNear = blur(lead.power, SPS * 3).map(x => x * 1.25);                    // a tune is what stands out from the seconds around it
  const presence = blur(lead.power.map((x, i) => clamp((x / (lv * .35 + leadNear[i] * .65) - .5) * 2.2) * clamp(.35 + loudSlow[Math.min(spec.n - 1, Math.round(i * 4))] * 1.2)), 2), answer = blur(other.power.map(x => clamp((x / ov - .45) * 2.2)), 3);
  const held = (line, on_) => { const o = new Float32Array(line.length); let v = line.find((_, i) => on_[i] > .3) ?? 24; for (let i = 0; i < line.length; i++) { if (on_[i] > .25) v = line[i]; o[i] = v; } return blur(o, 1); };
  const tune = held(lead.line, presence), reply = held(other.line, answer);
  const barLen0 = median(barT.slice(1).map((t, i) => t - barT[i])) || 2;
  // phrases: stretches the tune sounds for without a real breath
  const phrases = []; let ph = null; for (let i = 0; i < ton.n; i++) { if (presence[i] > .28) { if (!ph) ph = { a: i }; ph.b = i; } else if (ph && i - ph.b > SPS * .55) { if (ph.b - ph.a > SPS * .7) phrases.push(ph); ph = null; } } if (ph) phrases.push(ph);
  // nobody sings for a minute without a breath: a long stretch is cut where it's thinnest
  for (let i = 0; i < phrases.length; i++) { const p = phrases[i], max = SPS * Math.min(9, barLen0 * 4.2), keep = SPS * Math.min(2.2, barLen0); if (p.b - p.a < max) continue; let k = -1, v = 9; for (let x = Math.round(p.a + keep); x < p.b - keep; x++) { const c = presence[x] + .15 * Math.abs((x - p.a) / (p.b - p.a) - .5); if (c < v) { v = c; k = x; } } if (k > 0) { phrases.splice(i, 1, { a: p.a, b: k - 2 }, { a: k + 2, b: p.b }); i--; } }
  const lines = phrases.map(p => { let hi = 0, lo = 99, s = 0; for (let i = p.a; i <= p.b; i++) { hi = Math.max(hi, tune[i]); lo = Math.min(lo, tune[i]); s += presence[i]; } return { t0: p.a / SPS, t1: p.b / SPS, high: hi, low: lo, strength: s / (p.b - p.a + 1) }; });
  // notes: where the tune moves to somewhere new
  const notes = []; for (let i = 3; i < ton.n; i++) { if (presence[i] < .3) continue; const d = Math.abs(tune[i] - tune[i - 3]), last = notes[notes.length - 1]; if ((d > .8 || presence[i - 3] < .2) && (!last || i / SPS - last.t > .16)) notes.push({ t: i / SPS, p: tune[Math.min(ton.n - 1, i + 2)], v: presence[i] }); }
  // stops: the band drops out and comes back
  const rests = []; { const med = quantile(spec.loud, .6), sm = blur(spec.loud, 2); let r = null; for (let i = Math.round((start + 4) * FPS); i < spec.n - FPS * 6; i++) { const around = Math.max(sm[Math.max(0, i - Math.round(FPS))], sm[Math.min(spec.n - 1, i + Math.round(FPS * 1.2))]); const q = sm[i] < Math.min(med - 7, around - 11); if (q) { r ||= { a: i }; r.b = i; } else if (r && i - r.b > FPS * .1) { const len = (r.b - r.a) / FPS; if (len > .16 && len < 5) rests.push({ t0: r.a / FPS, t1: r.b / FPS }); r = null; } } }
  // builds: the bars before a big arrival, as far back as things kept rising or the bottom was missing
  const arrivals = sections.filter((s, i) => i && s.jump > .16).map(s => ({ t: s.t0, bar: s.bar, size: s.jump })); { const mx = Math.max(.01, ...arrivals.map(a => a.size)); arrivals.forEach(a => { a.size = clamp(a.size / Math.max(mx, .5)); }); }
  const builds = arrivals.map(a => { let k = 0; const rise = i => brightBar[i] + denseBar[i] * .5 - lowBar[i] * .5; while (k < 8 && a.bar - k - 1 > 0 && (rise(a.bar - k - 1) > rise(Math.max(0, a.bar - k - 3)) - .04 || lowBar[a.bar - k - 1] < lowBar[Math.min(lowBar.length - 1, a.bar)] - .25)) k++; k = clamp(k, 1, 8); return { t0: barT[a.bar - k], t1: a.t, bars: k, size: a.size }; });
  // strong beats: the one and the three in four, the one in three; on the one alone when that would be too quick
  const strong = []; const beatsPerBar = bar.meter; const barLen = median(barT.slice(1).map((t, i) => t - barT[i]));
  ones.forEach((o, i) => { const next = ones[i + 1] ?? o + beatsPerBar; if (barLen < 1.15 && i % 2) return; strong.push({ t: beats[o], one: true, v: bar.kick[o] || 0 }); if (beatsPerBar === 4 && barLen >= 1.5 && o + 2 < next && o + 2 < beats.length) strong.push({ t: beats[o + 2], one: false, v: bar.kick[o + 2] || 0 }); else if (beatsPerBar === 3 && barLen > 2.6) { /* a slow three keeps to the one */ } });
  { const s0 = strong[0].t, p = median(strong.slice(1).map((s, i) => s.t - strong[i].t)); while (strong[0].t > p * .5) strong.unshift({ t: strong[0].t - p, one: false, v: 0 }); while (strong[strong.length - 1].t < duration + p) strong.push({ t: strong[strong.length - 1].t + p, one: false, v: 0 }); }
  // how much this song is drums, and how much it's a tune
  const drums = clamp(quantile(on.kick, .97) * .5 + meanOver(on.all, 0, spec.n) * 1.6);
  say(1);
  const thin = (v, every) => Float32Array.from({ length: Math.ceil(v.length / every) }, (_, i) => v[Math.min(v.length - 1, i * every)]);
  const pack = (v, d = 3) => Array.from(v, x => +x.toFixed(d));
  return {
    version: VERSION, duration, start, bpm: 60 / time.period, meter: bar.meter, barLen, key: NAMES[key.r] + (key.minor ? ' minor' : ' major'), keyRoot: key.r, minor: key.minor, drums, meterScores: bar.scores,
    beats: pack(beats), bars: pack(barT), strong, sections, arrivals, builds, rests, harmony, lines, notes,
    fps: FPS / 4, sps: SPS,
    curve: { loud: thin(loudFast, 4), slow: thin(loudSlow, 4), low: thin(low, 4), bright: thin(bright, 4), hit: thin(blur(on.all, 2), 4), kick: thin(blur(on.kick, 2), 4) },
    line: { tune, on: Float32Array.from(presence), reply, replyOn: Float32Array.from(answer), bass: blur(ton.bass, 1) },
    spec: { bands: BANDS, fps: FPS / 4, data: (() => { const n = Math.ceil(spec.n / 4), o = new Uint8Array(n * BANDS), top = quantile(spec.bands.filter((_, i) => i % 7 === 0), .995); for (let i = 0; i < n; i++) for (let b = 0; b < BANDS; b++) { let s = 0; for (let k = 0; k < 4; k++) s += spec.bands[Math.min(spec.n - 1, i * 4 + k) * BANDS + b]; o[i * BANDS + b] = 255 * clamp(s / 4 / top); } return o; })() },
  };
}
