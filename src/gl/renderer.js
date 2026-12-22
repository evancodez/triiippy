// Draws one picture. Everything it needs is built at the start: one program for every shape, one for the flat picture's last pass, and so on.
// Nothing is compiled, allocated or uploaded for the first time while a film plays.
import { INK, INK_FRAGMENT, KIND } from './ink.js';
import { SHAPES, FORM } from './shapes.js';
import { GROW, LIVING } from './living.js';
import { GHOST_DOTS, GHOST_FRAGMENT, GHOST_VERTEX } from './ghost.js';
import { POST, FULL } from './post.js';

// Two patterns are heavy, and only ever lie flat: the board that holds itself and the one that grows. A program that knows them is slower for everything
// it draws, so there are two, and the one with them (ALL) is only used while they're on screen.
const FRAGMENT = all => /* glsl */`#version 300 es
${all ? '#define ALL' : ''}
precision highp float; precision highp int; precision highp sampler2D;
${INK}
${INK_FRAGMENT}
uniform int uForm; uniform vec4 P[8]; uniform vec4 X; uniform mat4 uProjector; uniform vec4 Y; uniform sampler2D tWindow;
in vec2 vUV; in vec3 vN; in vec3 vW; flat in vec4 vF; in float vH;
out vec4 ink;
// Another world, seen in one cell of the flat sheet
float throughWindow(float c, vec2 q) {
  if (S[19].x < .5) return c;
#ifdef ALL
  if (S[19].x > 2.5) { vec3 n = nestDoor; return n.z < .5 ? c : mix(c, texture(tWindow, vec2(n.x, n.y * ASPECT) * S[19].z * .5 + .5).r, cover(1. - max(abs(n.x), abs(n.y)))); }
#endif
  if (S[19].x > 1.5) return textureLod(tWindow, q / vec2(ASPECT, 1.) * .5 + .5, 0.).r;
  vec2 w = (sheetAt - S[18].xy) / S[18].z;
  float d = 1. - mix(max(abs(w.x), abs(w.y)), length(w), S[19].y); w *= S[19].z;
  return mix(c, texture(tWindow, vec2(w.x, w.y * ASPECT) * .5 + .5).r, cover(d));
}
// How far the flat picture has taken over here. It arrives from far away and lets go from close by
float taken(float near) { float k = S[5].x * 1.7 - .7 * near; return smoothstep(0., 1., clamp(k, 0., 1.)); }
// The sky: seen along a direction, laid flat by a stereographic map so its cells keep their shape
float sky(vec3 v, float around, int o) {
  vec3 ax = normalize(Y.xyz), a1 = normalize(cross(ax, vec3(.013, .02, 1.) + ax.yzx)), a2 = cross(ax, a1);
  vec3 l = vec3(dot(v, a1), dot(v, a2), dot(v, ax));
  vec2 q = l.xy / (1.02 + l.z), uv = q, f = footprint(q);
  if (around > .5) { float n = around / TAU, r = max(length(q), 1e-4); uv = vec2(atan(q.x, q.y), log(r)) * n; f = vec2(max(length(dFdx(q)), length(dFdy(q))) / r * n); }
  return paintAt(uv, f, P[o], P[o + 1], P[o + 2], P[o + 3]);
}
void main() {
  float flat_ = taken(0.);
  if (uForm == 0) {
    float d = 0.;
    if (flat_ < 1.) {
      d = sky(normalize(vW), X.x > .5 ? X.y : 0., 0) * X.z;
    }
    vec2 q = vUV;
    if (flat_ > 0.) { if (S[5].z > .5) { vec4 h = uProjector * vec4(normalize(vW), 0.); q = h.xy / h.w * vec2(ASPECT, 1.); } d = mix(d, flatPaint(q), flat_); }
    float c = cover(d); if (S[5].x >= 1.) c = throughWindow(c, q);
    ink = vec4(c, flat_ * (.25 + .2 * c), 0., 1.); return;                  // flat, white stands a little nearer than black: only the magic eye ever sees that
  }
  if (uForm == 10 && X.x > 1.5) {                                         // the record's label: the last picture there was, just as it was
    vec4 seen = texture(tWindow, vec2(vW.x / ASPECT, -vW.z) / Y.w * .5 + .5); ink = vec4(seen.r, 1. / (1. + length(S[2].xyz - vW) * .12), 0., 1.); return;
  }
  vec2 f = footprint(vUV);
  vec3 W = vW;
  if (uForm == 7) {                                                       // so big and so far that only the pixel itself knows exactly where it is
    vec2 e = (gl_FragCoord.xy / HPX * 2. - vec2(ASPECT, 1.)) * S[2].w; W = S[2].xyz + (S[20].xyz * e.x + S[21].xyz * e.y + S[22].xyz) * min(1. / (gl_FragCoord.w * max(vH, 1e-6)), 1e4);
  }
  float side = X.y < .5 ? 0. : X.y < 1.5 ? vF.x : gl_FrontFacing ? 0. : 1.;
  float d = 0.;
  if (S[5].x < 1.) d = side < .5 ? paintAt(vUV, f, P[0], P[1], P[2], P[3]) : side < 1.5 && uForm == 8 ? P[7].z : paintAt(vUV, f, P[4], P[5], P[6], P[7]);
  if (uForm == 7) {                                                       // what's all but infinitely far away looks like the sky, and becomes itself as it comes
    vec3 v = W - S[2].xyz; float far = smoothstep(7., 34., 1.92 / sqrt(max(vH, 1e-6))); if (far > 0. && S[5].x < 1.) d = mix(d, sky(normalize(v), Y.w, 4), far);
  }
  if (X.z > .5) { float s = X.z < 1.5 ? vF.z : X.z < 2.5 ? step(0., vF.x) : vF.x; if (s > .5) d = -d; }
  if (X.w > 0.) { float m = max(abs(vUV.x), abs(vUV.y)); d = m > 1. - X.w ? (d > 0. ? -(m - 1. + X.w) : (m - 1. + X.w)) : d; }  // a card's border
  float close = 1. / (1. + length(S[2].xyz - W) * .12), k = taken(close);
  vec2 q = vec2(0.);
  if (k > 0.) {
    vec4 h = uProjector * vec4(W, 1.); q = h.xy / h.w * vec2(ASPECT, 1.);
    k *= mix(smoothstep(.1, 1.6, h.w), 1., smoothstep(.75, 1., S[5].x));                        // what's beside or behind the place it's painted from keeps its own pattern
    d = mix(d, flatPaint(q), k);
  }
  float c = cover(d), a = P[3].z * S[5].y * S[5].w * (1. - k);              // a black line round the edge of anything that curves away
  if (a > .02) {
    float nv = abs(dot(normalize(vN), normalize(S[2].xyz - W))), g = length(vec2(dFdx(nv), dFdy(nv))), px = nv / max(2. * g, 1e-5);
    c = mix(mix(X.x, 1. - X.x, clamp(px - a * .5 + .5, 0., 1.)), c, clamp(px - a + .5, 0., 1.));
  }
  if (S[5].x >= 1.) c = throughWindow(c, q);
  ink = vec4(c, mix(close, .25 + .2 * c, k), 0., 1.);
}`;

export const SMALL = 288;                      // the height of a world that's only read by the pins
export const HISTORY = 24;                    // how many past frames colour can see

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('This needs WebGL2.');
    gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear');
    this.parallel = gl.getExtension('KHR_parallel_shader_compile');
    this.programs = {};
    this.queue('mesh', SHAPES, FRAGMENT(false)); this.queue('all', SHAPES, FRAGMENT(true)); this.queue('depth', SHAPES, `#version 300 es\nprecision mediump float; void main() {}`); this.queue('post', FULL, POST); this.queue('grow', FULL, GROW); this.queue('ghost', GHOST_VERTEX, GHOST_FRAGMENT); this.queue('copy', FULL, COPY);
    this.shared = new Float32Array(256);
    this.ubo = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo); gl.bufferData(gl.UNIFORM_BUFFER, this.shared.byteLength, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ubo);
    this.vao = gl.createVertexArray();
    this.grids = {};
    for (const [name, w, h] of [['road', 240, 420], ['ball', 72, 48], ['post', 40, 40], ['ring', 121, 3], ['strip', 9, 420], ['torus', 256, 256], ['disc', 361, 14], ['card', 2, 2]]) this.grids[name] = this.grid(w, h);
    this.grids.box = this.box(); this.grids.sky = { n: 3, w: 2, h: 2 };
    const one = (w, h, f, i, t, data) => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, t, data); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return x; };
    this.newTexture = one;
    this.songTex = one(1, 4, gl.RGBA, gl.RGBA32F, gl.FLOAT, new Float32Array(16)); this.specTex = one(1, 1, gl.RED, gl.R8, gl.UNSIGNED_BYTE, new Uint8Array(1));
    // the growing pattern: two small pictures that take turns
    this.living = [0, 1].map(() => { const t = one(LIVING.w, LIVING.h, gl.RED, gl.R16F, gl.HALF_FLOAT, null); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.REPEAT); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); return { t, f }; });
    this.past = []; this.frameNo = 0;
    this.resize(canvas.width, canvas.height);
  }
  queue(name, vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; };
    const shaders = [mk(gl.VERTEX_SHADER, vs), mk(gl.FRAGMENT_SHADER, fs)]; gl.linkProgram(p);
    this.programs[name] = { p, shaders, name, u: null };
  }
  ready() { return this.readying ||= this.link(); }
  async link() {
    const gl = this.gl;
    for (const g of Object.values(this.programs)) {
      while (this.parallel && !gl.getProgramParameter(g.p, this.parallel.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 8));
      if (!gl.getProgramParameter(g.p, gl.LINK_STATUS)) throw new Error(g.name + ': ' + (g.shaders.map(s => gl.getShaderInfoLog(s)).filter(Boolean).join('\n') || gl.getProgramInfoLog(g.p)));
      const n = gl.getProgramParameter(g.p, gl.ACTIVE_UNIFORMS); g.u = {};
      for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(g.p, i); g.u[a.name.replace('[0]', '')] = gl.getUniformLocation(g.p, a.name); }
      const b = gl.getUniformBlockIndex(g.p, 'Shared'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(g.p, b, 0);
      gl.useProgram(g.p); ['tSong', 'tSpec', 'tLiving', 'tInk', 'tWindow', 'tPast'].forEach((t, i) => { if (g.u[t]) gl.uniform1i(g.u[t], i); });
    }
  }
  grid(w, h) {
    const ix = new Uint32Array((w - 1) * (h - 1) * 6); let k = 0;
    for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const a = y * w + x; ix.set([a, a + 1, a + w, a + 1, a + w + 1, a + w], k); k += 6; }
    return this.indexed(ix, w, h);
  }
  box() { const ix = []; for (let f = 0; f < 5; f++) { const a = f * 4; ix.push(a, a + 1, a + 2, a, a + 2, a + 3); } return this.indexed(new Uint32Array(ix), 4, 5); }
  indexed(ix, w, h) { const gl = this.gl, vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: ix.length, w, h }; }
  resize(w, h) {
    const gl = this.gl; w = Math.max(2, w); h = Math.max(2, h);
    if (this.w === w && this.h === h) return; this.w = w; this.h = h; this.canvas.width = w; this.canvas.height = h;
    for (const x of [this.color, this.depth]) if (x) gl.deleteRenderbuffer(x);
    if (this.inkTex) gl.deleteTexture(this.inkTex);
    const rb = f => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, f, w, h); return r; };
    this.color = rb(gl.RG8); this.depth = rb(gl.DEPTH_COMPONENT24);
    this.ms ||= gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.color); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth);
    this.inkTex = this.newTexture(w, h, gl.RG, gl.RG8, gl.UNSIGNED_BYTE, null);
    this.fb ||= gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.inkTex, 0);
    // the window onto another world: the same size, with smaller copies for when it's far off
    if (this.windowTex) gl.deleteTexture(this.windowTex);
    this.windowTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.windowTex); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RG8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.MIRRORED_REPEAT);
    this.windowFb ||= gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.windowFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.windowTex, 0);
    // and two smaller ones: for a world that's only read a pin at a time, and for one seen through a door that's still far off
    this.small = this.target(this.small, Math.max(2, Math.round(SMALL * w / h)), SMALL); this.half = this.target(this.half, Math.max(2, w >> 1), Math.max(2, h >> 1));
    // the last few frames, for colour
    if (this.pastTex) gl.deleteTexture(this.pastTex);
    this.pastTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pastTex); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.R8, w, h, HISTORY);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.CLAMP_TO_EDGE);
    this.pastFb ||= Array.from({ length: HISTORY }, () => gl.createFramebuffer());
    this.pastFb.forEach((f, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.pastTex, 0, i); });
    this.past = [];
  }
  target(old, w, h) {
    const gl = this.gl, o = old || { ms: gl.createFramebuffer(), fb: gl.createFramebuffer() }; if (old) { gl.deleteRenderbuffer(o.color); gl.deleteRenderbuffer(o.depth); gl.deleteTexture(o.tex); }
    const rb = f => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, f, w, h); return r; };
    o.w = w; o.h = h; o.color = rb(gl.RG8); o.depth = rb(gl.DEPTH_COMPONENT24); gl.bindFramebuffer(gl.FRAMEBUFFER, o.ms);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, o.color); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, o.depth);
    o.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, o.tex); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RG8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.MIRRORED_REPEAT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, o.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.tex, 0); return o;
  }
  setSong(film) {
    const gl = this.gl; this.film = film;
    gl.bindTexture(gl.TEXTURE_2D, this.songTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, film.table.length / 16, 4, 0, gl.RGBA, gl.FLOAT, film.table);
    gl.bindTexture(gl.TEXTURE_2D, this.specTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, film.spec.length / 48, 48, 0, gl.RED, gl.UNSIGNED_BYTE, film.spec);
  }
  bind(unit, tex, kind = this.gl.TEXTURE_2D) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind, tex); }
  share(S) { const gl = this.gl; gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, S); }
  // One picture, resolved into `into`. pic: { S, vp, projector, items: [{ form, grid, count, G, P, X, Y }], ghost }
  world(pic, into, seen = this.windowTex) {
    const gl = this.gl, m = [176, 177, 208, 209].some(i => pic.S[i] === KIND.living || pic.S[i] === KIND.nest) ? this.programs.all : this.programs.mesh, { ms, w, h } = into === this.small.fb ? this.small : into === this.half.fb ? this.half : this;
    this.share(pic.S);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.viewport(0, 0, w, h);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    gl.clearColor(1, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.bind(0, this.songTex); this.bind(1, this.specTex); this.bind(2, this.living[0].t); this.bind(4, into === this.fb ? seen : this.inkTex);
    // first only how far away everything is, so that the patterns are worked out once for each point of the screen and never for what's hidden
    const solid = pic.items.filter(i => i.form !== FORM.sky), shape = (q, it) => { const g = this.grids[it.grid]; gl.uniform1i(q.u.uForm, it.form); gl.uniform2i(q.u.uN, g.w, g.h); gl.uniform4fv(q.u.G, it.G); return g; };
    if (solid.length) {
      const d = this.programs.depth; gl.useProgram(d.p); gl.uniformMatrix4fv(d.u.uVP, false, pic.vp); gl.colorMask(false, false, false, false);
      for (const it of solid) { const g = shape(d, it); gl.bindVertexArray(g.vao); gl.drawElementsInstanced(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0, it.count); }
      gl.colorMask(true, true, true, true); gl.depthMask(false);
    }
    gl.useProgram(m.p); gl.uniformMatrix4fv(m.u.uVP, false, pic.vp); gl.uniformMatrix4fv(m.u.uProjector, false, pic.projector);
    for (const it of pic.items) {
      const g = shape(m, it); gl.uniform4fv(m.u.P, it.P); gl.uniform4fv(m.u.X, it.X); gl.uniform4fv(m.u.Y, it.Y);
      if (it.form === FORM.sky) { gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      else { gl.bindVertexArray(g.vao); gl.drawElementsInstanced(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0, it.count); }
    }
    gl.depthMask(true);
    if (pic.ghost) {
      const g = this.programs.ghost; gl.useProgram(g.p); gl.uniformMatrix4fv(g.u.uVP, false, pic.vp); gl.bindVertexArray(this.vao);
      gl.clear(gl.DEPTH_BUFFER_BIT); gl.drawArrays(gl.POINTS, 0, GHOST_DOTS);
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, into);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    gl.disable(gl.DEPTH_TEST);
  }
  finish() { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }
  // Lets the growing pattern grow. It reads the shared numbers of whichever picture it belongs to
  grow(S, times = 3) {
    const gl = this.gl, g = this.programs.grow; this.share(S); gl.useProgram(g.p); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.viewport(0, 0, LIVING.w, LIVING.h); gl.bindVertexArray(this.vao);
    for (let i = 0; i < times; i++) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.living[1].f); this.bind(2, this.living[0].t); gl.drawArrays(gl.TRIANGLES, 0, 3); this.living.reverse(); }
  }
  // The record, with its label. frame: a film's frame to put there first, or nothing to leave what's there
  drawRecord(pic, frame, look, time, target = null) {
    if (frame) { this.pictures(frame); this.keepWindow(); }
    this.world(pic, this.fb); this.show(look, time, target);
  }
  // frame: { main, window, keep (leave the window as it is), grow: times, look }
  draw(frame, time = 0, target = null) { this.pictures(frame); this.show(frame.look, time, target); }
  pictures(frame) {
    const gl = this.gl;
    if (frame.grow) this.grow((frame.growOf || frame.main).S, frame.grow);
    const to = frame.small ? this.small : frame.half ? this.half : null, fb = to?.fb ?? this.windowFb, seen = to?.tex ?? this.windowTex;
    if (frame.window) { this.world(frame.window, fb); if (!frame.main.ghost) { this.bind(4, seen); gl.generateMipmap(gl.TEXTURE_2D); } }
    this.world(frame.main, this.fb, seen);
  }
  // Takes what's on screen now and puts it in the window, so it can shrink into the next picture
  keepWindow() { const gl = this.gl; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.windowFb); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); this.bind(4, this.windowTex); gl.generateMipmap(gl.TEXTURE_2D); }
  show(look = {}, time = 0, target = null) {
    const gl = this.gl, lag = look.lag || 0; gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.vao); gl.viewport(0, 0, this.w, this.h);
    let a = 0, b = 0;
    if (look.colour) {
      const at = this.frameNo++ % HISTORY, c = this.programs.copy; gl.useProgram(c.p); gl.bindFramebuffer(gl.FRAMEBUFFER, this.pastFb[at]); this.bind(3, this.inkTex); gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.past = this.past.filter(p => p.at !== at && p.time <= time && time - p.time < 1.5); this.past.push({ at, time });
      const find = t => { let best = at, d = 1e9; for (const p of this.past) { const e = Math.abs(p.time - t); if (e < d) { d = e; best = p.at; } } return best; };
      a = find(time - lag); b = find(time - lag * 2); this.nowLayer = at;
    }
    const p = this.programs.post; gl.useProgram(p.p); gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    this.bind(3, this.inkTex); this.bind(5, this.pastTex, gl.TEXTURE_2D_ARRAY);
    gl.uniform4f(p.u.uLook, look.colour ? 1 : 0, a, b, look.eyes || 0); gl.uniform4f(p.u.uMore, time, look.deep ?? 1, 0, 0); if (look.inks) gl.uniform3fv(p.u.uInks, look.inks);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
const COPY = /* glsl */`#version 300 es
precision highp float; uniform sampler2D tInk; out vec4 o; void main() { o = vec4(texelFetch(tInk, ivec2(gl_FragCoord.xy), 0).r, 0., 0., 1.); }`;
export { FORM, KIND };
