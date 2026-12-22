// The shapes: one vertex shader that lays a grid of points out as any of the film's places and things.
// Distances ahead of the camera are measured in strong beats: something put at beat 40 reaches you on beat 40.
import { INK } from './ink.js';

export const FORM = { sky: 0, pipe: 1, land: 2, orb: 3, ribbon: 4, column: 5, gate: 6, torus: 7, block: 8, card: 9, record: 10, steps: 11 };

export const SHAPES = /* glsl */`#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
${INK}
uniform int uForm; uniform ivec2 uN; uniform vec4 G[24];
uniform sampler2D tSong, tSpec, tWindow;
uniform mat4 uVP;
invariant gl_Position;
out vec2 vUV; out vec3 vN; out vec3 vW; flat out vec4 vF; out float vH;
#define EYE S[2].xyz

vec4 songAt(float w, float row) { return texture(tSong, vec2((w * S[4].x + .5) / S[4].y, (row + .5) / 4.)); }
float specAt(float w, float band) { return texture(tSpec, vec2((w * S[4].x + .5) / S[4].y, band)).r; }

// Where the road bends. The camera follows the same sums (film/camera.js roadAt)
vec2 road(float w) {
  return S[3].xy * vec2(sin(w * .41 + 1.) * .8 + sin(w * .173) * 1.5, sin(w * .31 + 2.) * .7 + sin(w * .127 + .5) * 1.1);
}
// Patterns repeat, so distances along the road are counted from a milestone close by: small numbers stay exact
float mile(float w) { return w - floor(WALK / 64.) * 64.; }
float bump(float t) { return t < 1. ? sqrt(max(0., 1. - .72 * t * t)) : .529 * exp((1. - t) * 3.); }
float angle(float a) { return a - TAU * floor(a / TAU + .5); }

vec2 uvOut; vec4 flatOut;

vec3 pipe(vec2 ab) {
  float D = -G[0].x + G[0].y * (exp2(ab.y * G[0].z) - 1.), w = WALK + D / G[0].w, th = (ab.x - .5) * TAU;
  vec4 a = songAt(w, 0.), b = songAt(w, 1.);
  float c = cos(th), s = sin(th), sq = G[1].z;
  float e = mix(2., 9., sq), rho = pow(pow(abs(c) + 1e-4, e) + pow(abs(s) + 1e-4, e), -1. / e);
  rho *= 1. + G[1].w * cos(th * G[2].x + (w - WALK) * G[2].y + G[4].w);
  float R = G[1].x * (1. + G[1].y * (a.x - .55));
  // the voice: a body moving under the wall ahead of you, and the furrow it has left on its way
  float lead = S[6].z, at = exp(-pow((D - lead) / G[3].z, 2.));
  float thv = songAt(w, 0.).y * G[3].w - 1.5708;
  float past = smoothstep(lead + .6, lead - .6, D) * a.z;
  float dth = angle(th - thv) * R;
  float rise = G[3].x * past * exp(-dth * dth / (G[3].y * G[3].y));
  float thn = S[6].y * G[3].w - 1.5708, dn = angle(th - thn) * R;
  rise += S[6].w * bump(length(vec2(dn, D - lead)) / G[3].z);
  rise += G[4].x * (.5 + .5 * cos(TAU * w)) + G[4].y * b.x * sin(th * 3. + w * 1.7);
  float r = max(R * rho - rise, R * .06);
  uvOut = vec2(ab.x * G[2].z + (w - WALK) * G[4].z, mile(w) * G[2].w);
  vec2 o = road(w) - road(WALK);
  return vec3(o + vec2(s, -c) * r, -D);
}

vec3 land(vec2 ab) {
  float x01 = ab.x * 2. - 1., D = -G[0].x + G[0].y * (exp2(ab.y * G[0].z) - 1.), w = WALK + D / G[0].w;
  float X = G[1].x + G[1].y * max(D, 0.), x = sign(x01) * pow(abs(x01), 1.35) * X;
  vec2 o = road(w) - road(WALK);
  float wx = x + o.x;
  vec4 a = songAt(w, 0.), b = songAt(w, 1.);
  float side = smoothstep(G[2].w, G[2].w * 3.2 + 1., abs(x));
  float h = side * G[2].x * a.x * a.x * (.75 + .5 * sin(x * .55 + w * .9) * sin(x * .23 - w * .31 + 1.));
  float band = clamp((abs(x) - G[2].w * .5) / G[5].x, 0., 1.);
  if (G[2].y > 0.) { float q = 0.; for (int i = -2; i <= 2; i++) q += specAt(w + float(i) * .12, clamp(band + float(i) * .035, 0., 1.)); h += G[2].y * q * .2 * smoothstep(0., .25, band) * (1. - .55 * band); }
  h += G[2].z * (sin(x * .6 + w * 1.1) + sin(x * .31 - w * .8 + 1.) + .6 * sin(w * 2.1 + x * .2)) * (.35 + b.x);
  for (int i = 0; i < 2; i++) { vec4 B = G[3 + i]; if (B.w != 0.) h += B.w * bump(length(vec2(x - B.x, D - B.y)) / max(B.z, .01)); }
  float up = max(D - G[5].y, 0.);
  h += G[1].z * up * up + G[1].w * x * x;
  uvOut = vec2(x, mile(w) * G[0].w);
  flatOut.y = h;
  return vec3(wx, h + o.y, -D);
}

vec3 ribbon(vec2 ab, vec4 A, vec4 B) {        // A: x, y, how far the tune lifts it, phase   B: width, twist, sway, row of the song it follows
  float D = -G[0].x + G[0].y * (exp2(ab.y * G[0].z) - 1.), w = WALK + D / G[0].w;
  vec4 a = songAt(w, 0.);
  float lift = B.w < .5 ? a.y - .5 : B.w < 1.5 ? songAt(w, 1.).w - .5 : a.x - .5;
  vec2 c = road(w) - road(WALK) + A.xy + vec2(sin(w * .53 + A.w) * B.z, lift * A.z + cos(w * .47 + A.w * 1.7) * B.z * .6);
  float e = .06, l2 = (B.w < .5 ? songAt(w + e, 0.).y : B.w < 1.5 ? songAt(w + e, 1.).w : songAt(w + e, 0.).x) - .5;
  float bank = B.y * (w + A.w) + (l2 - lift) * A.z * 1.4;
  uvOut = vec2((ab.x - .5) * B.x, mile(w) * G[0].w);
  return vec3(c + vec2(cos(bank), sin(bank)) * (ab.x - .5) * B.x, -D);
}

vec3 torus(vec2 ab, out float wOut) {
  float a = ab.x * TAU, b = ab.y * TAU, eta = G[4].x;
  vec4 p = vec4(cos(a) * cos(eta), sin(a) * cos(eta), cos(b) * sin(eta), sin(b) * sin(eta));
  p = mat4(G[0], G[1], G[2], G[3]) * p;
  wOut = max(1. - p.w, .0002);                                             // it passes through infinity as it turns inside out; near enough is far enough
  uvOut = vec2(ab.x * G[4].z, ab.y * G[4].w);
  return p.xyz * G[4].y;
}

// A ring of the record: the song wound round it, loud parts standing up, its own spectrum six times round
vec3 disc(vec2 ab) {
  float th = ab.x * TAU + G[0].w, r = mix(G[0].x, G[0].y, ab.y), w = mix(G[1].x, G[1].y, ab.y), h = G[2].w;
  if (G[0].z > 0.) { float l = songAt(w, 0.).x; h += G[0].z * l * smoothstep(.95, 2.1, r) * (.35 * l + .8 * specAt(w, abs(fract(ab.x * 3.) * 2. - 1.) * .8)); }
  if (G[2].y > 0.) h += G[2].y * bump(abs(r - G[2].x) / G[2].z);
  uvOut = vec2(ab.x * G[1].z, ab.y * G[1].w);
  return vec3(sin(th) * r, h, cos(th) * r);
}

vec3 spin(vec3 v, vec4 q) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }

// Where card i sits in formation k. Also gives which way it faces.
vec3 formation(int k, float i, float n, out vec3 nor, out vec3 up) {
  float t = (i + .5) / n; vec3 P;
  float cols = G[2].x, rows = floor(n / cols), cx = mod(i, cols), cy = floor(i / cols);
  vec2 g = vec2(cx - (cols - 1.) * .5, cy - (rows - 1.) * .5);
  if (k == 0) { nor = vec3(0, 0, 1); up = vec3(0, 1, 0); return vec3(g * G[2].y, 0.); }
  if (k == 1) { float z = 1. - 2. * t, r = sqrt(1. - z * z), a = i * 2.39996323; nor = vec3(cos(a) * r, z, sin(a) * r); up = normalize(cross(nor, vec3(.01, 1, .02))); up = cross(up, nor); return nor * G[2].z; }
  if (k == 2) { float a = (cx / cols) * TAU, b = (cy / rows) * TAU; vec3 c = vec3(cos(a), 0, sin(a)); nor = c * cos(b) + vec3(0, sin(b), 0); up = vec3(-sin(a), 0, cos(a)); return c * G[2].z * 1.15 + nor * G[2].z * .5; }
  if (k == 3) { float a = cx / cols * TAU * 2. + cy / rows * 9., y = (cy / rows - .5) * G[2].z * 3.; float r = G[2].z * (.35 + .5 * pow(abs(cy / rows - .5) * 2., 1.6)); nor = vec3(cos(a), 0, sin(a)); up = vec3(0, 1, 0); return vec3(cos(a) * r, y, sin(a) * r); }
  if (k == 4) { float h = sin(g.x * .16 + TIME * .8) * cos(g.y * .21 - TIME * .6); nor = normalize(vec3(-.5 * cos(g.x * .16 + TIME * .8), 1., .5 * sin(g.y * .21 - TIME * .6))); up = vec3(0, 0, 1); return vec3(g.x * G[2].y, h * G[2].z * .5, g.y * G[2].y); }
  // 5: a tunnel round the way you're looking
  float a = cx / cols * TAU, z = (cy / rows - .5) * G[2].z * 7.; nor = vec3(-cos(a), -sin(a), 0); up = vec3(0, 0, 1); return vec3(cos(a), sin(a), 0) * G[2].z * 1.2 + vec3(0, 0, z);
}

void main() {
  int iu = gl_VertexID % uN.x, iv = gl_VertexID / uN.x;
  vec2 ab = vec2(iu, iv) / vec2(uN - 1), e = 1. / vec2(uN - 1) * .5;
  float I = float(gl_InstanceID);
  vec3 P = vec3(0), N = vec3(0, 0, 1); vF = vec4(0, hash(vec2(I, 3.)), 0, 1); flatOut = vec4(0); uvOut = ab;
  float hw = 1.; vH = 1.;
  if (uForm == 0) {                                                      // the sky, or a flat picture: one triangle over everything
    vec2 q = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
    gl_Position = vec4(q, .999999, 1.); vUV = q * vec2(ASPECT, 1.);
    vN = S[20].xyz * q.x * ASPECT * S[2].w + S[21].xyz * q.y * S[2].w + S[22].xyz; vW = vN; return;
  }
  else if (uForm == 1) { vec2 e2 = e * vec2(1, 1); vec3 a = pipe(ab + vec2(e2.x, 0)) , b = pipe(ab + vec2(0, e2.y)); P = pipe(ab); N = cross(b - P, a - P); }
  else if (uForm == 2) { vec3 a = land(ab + vec2(e.x, 0)), b = land(ab + vec2(0, e.y)); P = land(ab); N = cross(a - P, b - P);
    uvOut = mix(uvOut, vec2(uvOut.x, flatOut.y * G[5].z), G[5].w); }
  else if (uForm == 3) {
    vec4 O = G[gl_InstanceID]; float th = ab.x * TAU, ph = (ab.y - .5) * 3.14159265; vec3 n = vec3(cos(ph) * sin(th), sin(ph), cos(ph) * cos(th));
    float lat = clamp(ph, -1.5, 1.5); uvOut = vec2(ab.x, log(tan(.78539816 + lat * .5)) / TAU);
    N = spin(n, G[8 + gl_InstanceID]); P = O.xyz + N * O.w; vF.x = I;
  }
  else if (uForm == 4) { vec4 A = G[2 + gl_InstanceID], B = G[10 + gl_InstanceID]; vec3 a = ribbon(ab + vec2(e.x, 0), A, B), b = ribbon(ab + vec2(0, e.y), A, B); P = ribbon(ab, A, B); N = cross(a - P, b - P); vF.x = I; }
  else if (uForm == 5) {                                                 // columns: rows of them, one row to a strong beat
    float nx = G[0].x, ix = mod(I, nx), iz = floor(I / nx); float w = (floor(WALK / G[1].w - G[0].z) + iz) * G[1].w, side = ix - (nx - 1.) * .5;
    float D = (w - WALK) * G[0].w; vec2 o = road(w) - road(WALK); side += G[3].y * mod(w / G[1].w, 2.);
    float y = mix(G[1].x, G[1].y, ab.y), th = ab.x * TAU;
    float bul = exp(-pow((y - G[2].x) / G[2].y, 2.)) * G[2].z + G[2].w * sin(y * G[3].x + w * 1.3 + side * 2.);
    float flare = pow(abs(ab.y * 2. - 1.), 8.) * G[3].z;
    float R = G[1].z * (1. + bul + flare);
    P = vec3(side * G[0].y + o.x, y, -D) + vec3(sin(th), 0, cos(th)) * R; N = vec3(sin(th), 0, cos(th));
    float dir = mod(ix + w / G[1].w, 2.) * 2. - 1.; uvOut = vec2(ab.x, y); vF.x = dir; vF.y = hash(vec2(w, ix));
    uvOut = vec2(uvOut.y, (uvOut.x + G[3].w * y) * dir);
  }
  else if (uForm == 6) {                                                 // gates: one to a strong beat, passing you as it lands
    float w = (floor(WALK / G[1].x) + I) * G[1].x; float D = (w - WALK) * G[0].w; vec2 o = road(w) - road(WALK);
    float n = G[0].z, th = ab.x * TAU, r0 = mix(G[0].x, G[0].y, ab.y);
    float seg = TAU / n, m = cos(seg * .5) / cos(mod(th, seg) - seg * .5); r0 *= n > 20. ? 1. : m;
    float tw = th + (w - WALK) * G[1].y + G[1].z; 
    P = vec3(o + vec2(sin(tw), cos(tw)) * r0, -D); N = vec3(0, 0, 1); vF.x = mod(w / G[1].x, 2.); vF.y = w;
  }
  else if (uForm == 7) { float w0, w1, w2; P = torus(ab, w0); vec3 a = torus(ab + vec2(e.x, 0), w1), b = torus(ab + vec2(0, e.y), w2);
    P = torus(ab, w0); hw = w0; vH = w0; vec3 c = P / max(w0, 1e-4); N = cross(a / max(w1, 1e-4) - c, b / max(w2, 1e-4) - c);
    gl_Position = uVP * vec4(P + G[5].xyz * w0, w0); vUV = uvOut; vN = N; vW = c + G[5].xyz; return; }
  else if (uForm == 8) {                                                 // blocks: a field of square pillars that starts out as a flat check
    float nx = G[0].x, nz = G[0].y, p = G[0].z; vec2 id = vec2(mod(I, nx), floor(I / nx)) - floor(vec2(nx, nz) * .5) + floor(G[3].xy / p + .5);
    vec2 c = id * p - G[3].xy; int face = gl_VertexID / 4, k = gl_VertexID % 4; vec2 s = vec2(k == 1 || k == 2 ? 1. : -1., k >= 2 ? 1. : -1.);
    float r = length(c - G[2].zw), hsh = hash(id + 11.);
    float song = songAt(max(WALK - r * G[2].y, 0.), 1.).x;                // the bass, running outward from the middle
    float H = G[1].x * .5 * (1. + sin(r * G[1].w - G[2].x)) + G[1].y * song + G[1].z * hsh;
    H += G[4].x * specAt(max(WALK - r * .012, 0.), clamp(r * G[4].y, 0., 1.));
    for (int i = 0; i < 2; i++) { vec4 B = G[5 + i]; if (B.w != 0.) H += B.w * bump(length(c - B.xy) / max(B.z, .01)); }
    float st = max(abs(c.x - G[2].z), abs(c.y - G[2].w)); H += G[7].x * floor(st / p + .5) * p; // steps, up or down
    float ink = -1.;
    if (G[8].x > 0.) {                                                   // pins: every pillar stands as high as what the window shows there is near, and is as black or white
      vec2 at = (id + .5) / vec2(nx, nz) + .5; float l = log2(G[8].y / nz); vec4 seen = textureLod(tWindow, at, l);
      float near = max(0., G[8].z - (1. / max(textureLod(tWindow, at, l + .7).g, .004) - 1.) / .12); ink = step(seen.r, .5); H = H * .25 + G[8].x * near / (1. + near * .12); H *= smoothstep(.0, .06, H); c += p * .5;
    }
    H *= G[7].y; float q = p * .5 * G[0].w;
    vec3 top = vec3(c.x + s.x * q, H, -(c.y - s.y * q)); 
    if (face == 0) { P = top; N = vec3(0, 1, 0); uvOut = G[3].z > .5 ? vec2(0., floor(st / p + .5) * .5) : vec2(id.x + s.x * .5 * G[0].w, id.y - s.y * .5 * G[0].w) * .5; vF.x = 0.; }
    else { float a = float(face - 1) * 1.5707963; mat2 R = turn(a); vec2 n = R * vec2(0, 1), t = R * vec2(1, 0); vec2 xz = n * q + t * s.x * q; float y = s.y > 0. ? H : H + G[7].z;
      if (dot(n, EYE.xz - vec2(c.x, -c.y)) < q) y = H;                      // a side that faces away: folded up to nothing
      P = vec3(c.x + xz.x, y, -c.y + xz.y); N = vec3(n.x, 0, n.y); uvOut = vec2(s.x * .5 + float(face), y - H * G[7].w); vF.x = abs(n.x) > .5 ? 1. : 2.; }
    vF.y = hsh; vF.z = ink >= 0. ? ink : G[3].z > .5 ? mod(floor(st / p + .5), 2.) : mod(id.x + id.y, 2.);
  }
  else if (uForm == 9) {                                                 // cards: a flock that can be a sheet, a ball, a ring, a whirlwind
    float n = G[1].x; vec3 n0, u0, n1, u1; vec3 p0 = formation(int(G[0].x), I, n, n0, u0), p1 = formation(int(G[0].y), I, n, n1, u1);
    float r1 = hash(vec2(I, 1.)), r2 = hash(vec2(I, 5.)), r3 = hash(vec2(I, 9.));
    float d = mix(r1, length(p0) / (G[2].z * 3.), .6), m = clamp(G[0].z * (1. + G[0].w) - d * G[0].w, 0., 1.); m = m * m * m * (m * (m * 6. - 15.) + 10.);
    vec3 way = vec3(r1 - .5, r2 - .5, r3 - .5) * G[1].z * sin(m * 3.14159265);
    P = mix(p0, p1, m) + way; float loose = sin(m * 3.14159265);
    vec3 nn = normalize(mix(n0, n1, m) + vec3(0, 0, 1e-3)), uu = normalize(mix(u0, u1, m) + vec3(1e-3, 0, 0)); uu = normalize(uu - nn * dot(uu, nn)); vec3 tt = cross(uu, nn);
    float flip = G[3].w * 3.14159265 + G[1].w * 3.14159265 * smoothstep(0., 1., clamp(G[3].x * 1.6 - .6 * (dot(p0.xy, G[3].yz) / (G[2].y * G[2].x) + .5), 0., 1.)) + loose * (r2 * 9. - 4.5);
    float cs = cos(flip), sn = sin(flip); vec3 t2 = tt * cs + nn * sn; nn = nn * cs - tt * sn;
    vec2 s = ab * 2. - 1.; P += (t2 * s.x + uu * s.y) * G[1].y * .5; N = nn; uvOut = s;
    float cols = G[2].x; vF.x = mod(mod(I, cols) + floor(I / cols), 2.); vF.y = r1; P = spin(P, G[4]); N = spin(N, G[4]); P += G[5].xyz;
  }
  else if (uForm == 10) { P = disc(ab); N = cross(disc(ab + vec2(0, e.y)) - P, disc(ab + vec2(e.x, 0)) - P); P = disc(ab); }
  P += G[23].xyz;
  vUV = uvOut; vN = N; vW = P; gl_Position = uVP * vec4(P, 1.);
}
`;
