// Turns a scene, described in plain numbers, into what the renderer draws.
import { FORM, KIND } from '../gl/renderer.js';

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a || 1e-9)); return t * t * (3 - 2 * t); };
export const ease = t => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
export const TAU = Math.PI * 2;

// Where the road bends, the same sums as road() in gl/shapes.js
export const road = (w, ax, ay) => [ax * (Math.sin(w * .41 + 1) * .8 + Math.sin(w * .173) * 1.5), ay * (Math.sin(w * .31 + 2) * .7 + Math.sin(w * .127 + .5) * 1.1)];

const kindOf = k => (typeof k === 'number' ? k : KIND[k]);
// { kind, to, mix, duty, su, sv, rot, fine, a, b, a2, b2, u, v, rim, px }
export function paint(p = {}, out = new Float32Array(16), at = 0) {
  const s = p.s ?? 1;
  out[at] = kindOf(p.kind ?? 'checks'); out[at + 1] = kindOf(p.to ?? p.kind ?? 'checks'); out[at + 2] = p.mix ?? 0; out[at + 3] = p.duty ?? 0;
  out[at + 4] = p.su ?? s; out[at + 5] = p.sv ?? s; out[at + 6] = p.rot ?? 0; out[at + 7] = p.fine ?? 0;
  out[at + 8] = p.a ?? 0; out[at + 9] = p.b ?? 1; out[at + 10] = p.a2 ?? p.a ?? 0; out[at + 11] = p.b2 ?? p.b ?? 1;
  out[at + 12] = (p.u ?? 0) % 64; out[at + 13] = (p.v ?? 0) % 64; out[at + 14] = p.rim ?? 0; out[at + 15] = p.px ?? 7;
  return out;
}

const GRID = { [FORM.sky]: 'sky', [FORM.pipe]: 'road', [FORM.land]: 'road', [FORM.orb]: 'ball', [FORM.ribbon]: 'strip', [FORM.column]: 'post', [FORM.gate]: 'ring', [FORM.torus]: 'torus', [FORM.block]: 'box', [FORM.card]: 'card', [FORM.record]: 'disc' };
// it: { form, G: [[x, y, z, w], ...] or { index: [..] }, count, paint, back, use, flip, border, rimInk, axis }
export function item(it) {
  const form = FORM[it.form], G = new Float32Array(96), P = new Float32Array(32);
  for (const [i, v] of Object.entries(it.G || {})) for (let k = 0; k < v.length; k++) G[i * 4 + k] = v[k];
  paint(it.paint, P, 0); paint(it.back || it.paint, P, 16);
  const X = form === FORM.sky ? [it.polar ? 1 : 0, it.around ?? 24, it.neg ? -1 : 1, 0] : [it.rimInk ?? 0, it.use ?? 0, it.flip ?? 0, it.border ?? 0];
  return { form, grid: it.grid || GRID[form], count: it.count ?? 1, G, P, X, Y: [...(it.axis || [0, 0, -1]), it.around ?? 0] };
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
export function basis(cam) {
  let f;
  if (cam.at) f = norm(cam.at.map((x, i) => x - cam.eye[i]));
  else { const cy = Math.cos(cam.yaw || 0), sy = Math.sin(cam.yaw || 0), cp = Math.cos(cam.pitch || 0), sp = Math.sin(cam.pitch || 0); f = [sy * cp, sp, -cy * cp]; }
  if (cam.turn) { const cy = Math.cos(cam.turn[0]), sy = Math.sin(cam.turn[0]); f = [f[0] * cy - f[2] * sy, f[1], f[0] * sy + f[2] * cy]; const h = Math.hypot(f[0], f[2]), p = clamp(Math.atan2(f[1], h) + cam.turn[1], -1.5, 1.5), k = Math.cos(p) / (h || 1); f = [f[0] * k, Math.sin(p), f[2] * k]; }
  let r = norm(cross(f, cam.up || (Math.abs(f[1]) > .9995 ? [0, 0, Math.sign(f[1])] : [0, 1, 0]))), u = cross(r, f);
  const c = Math.cos(cam.roll || 0), s = Math.sin(cam.roll || 0);
  return { f, r: r.map((x, i) => x * c + u[i] * s), u: u.map((x, i) => x * c - r[i] * s) };
}
export function viewProjection(eye, b, tan, aspect, out = new Float32Array(16)) {
  const n = .04, { r, u, f } = b, d = v => -(v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2]);
  const V = [r[0] / (tan * aspect), r[1] / (tan * aspect), r[2] / (tan * aspect), d(r) / (tan * aspect), u[0] / tan, u[1] / tan, u[2] / tan, d(u) / tan, f[0], f[1], f[2], d(f)];
  for (let c = 0; c < 4; c++) { out[c * 4] = V[c]; out[c * 4 + 1] = V[4 + c]; out[c * 4 + 2] = V[8 + c] - (c === 3 ? 2 * n : 0); out[c * 4 + 3] = V[8 + c]; }   // far away is infinitely far
  return out;
}

// One pattern lying flat: { paint, x, y, turn, zoom, around (periods round a pole), pole: [x, y], pole2: [x, y, strength] }
function layer(S, o, l) {
  S.set([l.x ?? 0, l.y ?? 0, l.turn ?? 0, l.zoom ?? 1, ...(l.pole || [0, 0]), l.around ?? 0, l.cx ?? 0, ...(l.pole2 || [9, 9, 0]), l.cy ?? 0], o * 4);
  paint(l.paint, S, (o + 4) * 4);
}

// scene: { cam: { eye, at | yaw, pitch, roll, fov, up }, road: [x, y], lead, items, flat: { k, cam (the place it's painted from), ...}, rims }
export function picture(scene, now) {
  const S = new Float32Array(256), cam = scene.cam || { eye: [0, 0, 0] }, tan = Math.tan((cam.fov ?? 75) * Math.PI / 360), aspect = now.aspect;
  const put = (i, ...v) => v.forEach((x, k) => { S[i * 4 + k] = x || 0; });
  const b = basis(cam), vp = viewProjection(cam.eye, b, tan, aspect);
  put(0, now.t, now.walk, aspect, now.h); put(2, ...cam.eye, tan); put(3, ...(scene.road || [0, 0]), 0, 0);
  put(4, 16, now.tableW || 1, now.beats || 1, 0);
  const F = scene.flat || {};
  put(5, F.k ?? 0, scene.rims ?? 1, F.cam ? 1 : 0, now.px || 1);
  const v = now.voice || {};
  put(6, now.loud, v.pitch ?? .5, scene.lead ?? 4, (v.on ?? 0) * (scene.rise ?? .3));
  put(9, ...(F.voice || [0, 0, 1, 0])); put(10, ...(F.answer || [0, 0, 1, 0])); put(12, ...(F.warp || [0, 1, 0]), F.twist ?? 0);
  layer(S, 40, F.a || F); if (F.b) layer(S, 48, F.b);
  put(56, F.b ? F.mix ?? 0 : 0, F.spread ?? .8, ...(F.from || [0, 0]));
  put(20, ...b.r); put(21, ...b.u); put(22, ...b.f);
  const D = F.door; put(18, ...(D?.p ? [...D.p, D.h, 0] : [0, 0, 1, 0])); put(19, D ? (D.nest !== undefined ? 3 : 1) : scene.through ? 2 : 0, D?.round ?? 0, D?.scale ?? 1); put(13, D?.nest ?? -1);
  put(30, ...(scene.grow || [0, 0, 36, 0])); put(31, ...(scene.pull || [0, 0, 0, 0]));
  if (scene.ghost) { const g = scene.ghost; put(32, g.static ?? 1, g.picture ?? 0, (g.dot ?? 8) * (now.px || 1), g.dots ?? 90000); put(33, g.shape ?? 0, g.to ?? g.shape ?? 0, g.mix ?? 0, g.size ?? 1); put(34, ...(g.at || [0, 0, -4])); put(35, ...(g.spin || [0, 0, 0, 1])); }
  const pc = F.cam || cam, pt = Math.tan((pc.fov ?? 75) * Math.PI / 360);
  return { S, vp, projector: viewProjection(pc.eye, basis(pc), pt, aspect), items: (scene.items || []).map(item), ghost: !!scene.ghost };
}
