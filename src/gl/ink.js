// The ink: every black-and-white pattern in the film, as signed distances.
//
// A pattern is a field d(u, v): white where d > 0, black where d < 0. One period (one black and one white) is one unit of u or v.
// Because everything is a distance, two patterns mix by mixing their distances, so one grows out of the other's lines, and the picture stays
// black and white all the way.
//
// Lines never dissolve to grey in the distance: when a period would get smaller than a few pixels, neighbours zip together in pairs
// (split() below). The same thing run on purpose, by `fine`, makes a pattern divide in two while you watch.
export const KIND = {
  stripes: 0, checks: 1, dots: 2, triangles: 3, rings: 4, weave: 5, chevrons: 6, cubes: 7, living: 8, tiles: 9, waves: 10, zebra: 11, solid: 12, scales: 13, rings3: 14, nest: 15,
};

export const INK = /* glsl */`
// Shared by everything drawn in one frame
layout(std140) uniform Shared { vec4 S[64]; };
#define TIME   S[0].x
#define WALK   S[0].y
#define ASPECT S[0].z
#define HPX    S[0].w
const float TAU = 6.28318530718;
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;

export const INK_FRAGMENT = /* glsl */`
uniform sampler2D tLiving;

float tri(float x) { return .25 - abs(fract(x) - .5); }                 // white in the middle half of each period
float both(float a, float b) { return a * b / (max(abs(a), abs(b)) + 1e-5); }   // white where the two agree: a check's own distance

// Which halving to draw: x periods, f periods per pixel. Returns (halving, how far to the next one)
vec2 split(float f, float fine, float px) {
  float l = max(log2(max(f * px, 1e-7)), -fine), n = floor(l);
  return vec2(exp2(-n), smoothstep(.12, .88, l - n));
}
float line(float x, float f, float fine, float px) {
  vec2 s = split(f, fine, px);
  return mix(tri(x * s.x), tri(x * s.x * .5), s.y);
}

// The pattern that grows (gl/living.js), read smoothly enough that its edges stay sharp however big it's drawn
float living(vec2 uv) {
  vec2 n = vec2(textureSize(tLiving, 0)), x = uv * n - .5, i = floor(x), f = x - i;
  vec2 a = f * f, b = a * f, w0 = (1. - 3. * f + 3. * a - b) / 6., w1 = (4. - 6. * a + 3. * b) / 6., w2 = (1. + 3. * f + 3. * a - 3. * b) / 6., w3 = b / 6.;
  vec2 g0 = w0 + w1, g1 = w2 + w3, h0 = (i - .5 + w1 / g0) / n, h1 = (i + 1.5 + w3 / g1) / n;
  float v = g0.y * (g0.x * textureLod(tLiving, vec2(h0.x, h0.y), 0.).r + g1.x * textureLod(tLiving, vec2(h1.x, h0.y), 0.).r)
          + g1.y * (g0.x * textureLod(tLiving, vec2(h0.x, h1.y), 0.).r + g1.x * textureLod(tLiving, vec2(h1.x, h1.y), 0.).r);
  return clamp(v * .25, -.25, .25);
}

float dotAt(vec2 q, float shape) {
  float l2 = length(q), m = abs(q.x) > abs(q.y) ? abs(q.x) : abs(q.y);
  return shape >= 0. ? mix(l2, m * 1.06, shape) : mix(l2, (abs(q.x) + abs(q.y)) * .82, -shape);
}
// One of the patterns that lives in cells. a, b are its own two knobs.
float cellular(int k, vec2 p, float a, float b, float duty) {
  if (k == 2) {                                                          // dots: a from diamond (-1) through circle (0) to square (1), b staggers the rows
    float r = 9.;
    for (int j = 0; j < 2; j++) {
      float row = floor(p.y) + (fract(p.y) > .5 ? 1. : 0.) * float(j) - (fract(p.y) > .5 ? 0. : 1.) * float(j);
      vec2 q = vec2(p.x + b * .5 * mod(row, 2.), p.y);
      r = min(r, dotAt(vec2(fract(q.x) - .5, p.y - row - .5), a));
    }
    return clamp(.375 - r, -.25, .25);
  }
  if (k == 3) {                                                          // triangles: a slides them into hexagons and stars
    float x = p.x, y = -.5 * p.x + .8660254 * p.y;
    float A = tri(x), B = tri(y), C = tri(.25 + a * .25 - x - y);
    return both(both(A, B), C);
  }
  if (k == 4) {                                                          // a target in every cell; a is where its rings have got to
    vec2 q = fract(p) - .5;
    return tri(length(q) * 3. - a + .25) * .333 * step(-1., b);
  }
  if (k == 5) {                                                          // quarter-circle ribbons that join into a labyrinth; a turns tiles over
    vec2 c = floor(p), q = fract(p);
    float h = hash(c + 7.), o = step(.5, h), o2 = step(.5, fract(h * 7.31));
    float w = clamp(a * 1.6 - fract(h * 3.7) * .6, 0., 1.);
    vec2 q1 = o > .5 ? vec2(1. - q.x, q.y) : q, q2 = o2 > .5 ? vec2(1. - q.x, q.y) : q;
    float r1 = min(length(q1), length(1. - q1)), r2 = min(length(q2), length(1. - q2));
    float n = b;
    return mix(tri(r1 * n), tri(r2 * n), w) / n * 1.6;
  }
  if (k == 7) {                                                          // tumbling blocks: a white face, a black one and a striped one
    vec2 R = vec2(1., 1.7320508), h1 = mod(p, R) - R * .5, h2 = mod(p - R * .5, R) - R * .5;
    vec2 best = dot(h1, h1) < dot(h2, h2) ? h1 : h2;                      // from the middle of this block
    // three rhombi: top, left, right
    float dTop = best.y - abs(best.x) * .57735;                           // > 0 in the top face
    float dSide = best.x;
    if (dTop > 0.) return min(dTop, .25);
    if (dSide < 0.) return -min(min(-dTop, -dSide), .25);
    return tri((best.y + best.x * .57735) * 5.) * .2;
  }
  if (k == 9) {                                                          // squares that turn on the spot, neighbours opposite ways; a is the turn
    vec2 c = floor(p), q = fract(p) - .5; float s = mod(c.x + c.y, 2.) * 2. - 1.;
    q = turn(s * a) * q;
    float m = max(abs(q.x), abs(q.y));
    return clamp(.3535 - m, -.25, .25);
  }
  if (k == 13) {                                                         // fish scales: arcs laid over arcs
    float d = 0., y = p.y * 4., row = floor(y);
    for (int j = 0; j < 3; j++) {
      float rj = row - float(j); vec2 q = vec2(fract(p.x + .5 * mod(rj, 2.)) - .5, (y - rj) * .25);
      float l = length(q); if (l < .5625) d = tri(l * b + .25 + a) / b * 1.4;
    }
    return d;
  }
  return 0.;
}

#ifdef ALL
// A check whose every square holds the whole check again (the black ones the other way round), and so on down, each m times finer.
// Far down they're specks; coming closer they grow until they fill their half. grow is how far that has got at all.
// The square in the middle of the middle of the middle, S[13].x levels down, holds a window (S[13].x < 0: none)
vec3 nestDoor = vec3(0.);
float nest(vec2 s, float f, float grow, float m) {
  float amp = 1., way = 1., lo = -9., hi = 9.; bool mid = true;            // what the bigger squares make of a smaller one's distance: clamp(way * d, lo, hi)
  for (int j = 0; j < 6; j++) {
    float dj = both(tri(s.x), tri(s.y));
    vec2 c1 = floor(s) + .5, c2 = floor(s + .5), e1 = abs(s - c1), e2 = abs(s - c2), c = max(e1.x, e1.y) < max(e2.x, e2.y) ? c1 : c2;
    if (dj < 0.) { c1 = vec2(floor(s.x) + .5, floor(s.y + .5)); c2 = vec2(floor(s.x + .5), floor(s.y) + .5); e1 = abs(s - c1); e2 = abs(s - c2); c = max(e1.x, e1.y) < max(e2.x, e2.y) ? c1 : c2; }
    if (j > 0) dj += .25 * (1. - grow * smoothstep(-4.6, -.5, -log(f * HPX)));
    mid = mid && all(lessThan(abs(c - .5), vec2(.1))); bool door = mid && float(j) == S[13].x; if (door) nestDoor = vec3((s - c) * 4., 1.);
    if (door || f * HPX > 90. || j == 5) return clamp(way * dj * amp, lo, hi);
    float a = abs(dj) * amp; if (dj < 0.) way = -way; if (way > 0.) hi = max(lo, min(hi, a)); else lo = min(hi, max(lo, -a));
    s = (s - c) * m + .5; f *= m; amp /= m;
  }
  return 0.;
}
#endif

// kind, coordinates, periods per pixel along each, the paint's own knobs
float patternOf(int k, vec2 uv, vec2 f, vec4 A2, float fine, float px, float duty) {
  float a = A2.x, b = A2.y;
  if (k == 0) return line(uv.y, f.y, fine, px);
  if (k == 1) return both(line(uv.x, f.x, fine, px), line(uv.y, f.y, fine, px));
  if (k == 6) { float z = uv.y + a * (abs(fract(uv.x * b) - .5) * 2. - .5); return line(z, f.y + abs(a) * 2. * f.x * b, fine, px); }
  if (k == 10) { float z = uv.y + a * sin(TAU * (uv.x * b + .13 * sin(uv.y * 1.7))); return line(z, f.y * (1. + a) + abs(a) * TAU * b * f.x, fine, px); }
  if (k == 11) {
    vec2 q = uv * b; float t = TIME * .12;
    float z = uv.y + a * (sin(q.x * 1.7 + sin(q.y * 1.3 + t) * 1.4 + t) + .6 * sin(q.x * .8 - q.y * 1.9 - t * 1.3 + 2.) + .35 * sin(q.x * 3.1 + q.y * 2.3 + t));
    return line(z, length(vec2(dFdx(z), dFdy(z))), fine, px);
  }
  if (k == 12) return a;
  if (k == 14) {                                                          // rings with corners: a sides, b rings to each doubling of size, so it can be zoomed for ever
    float r = length(uv), seg = TAU / a, th = atan(uv.x, uv.y), e = a > 20. ? r : r * cos(mod(th + seg * .5, seg) - seg * .5);
    float z = log2(max(e, 1e-5)) * b; return line(z, max(f.x, f.y) * b * 1.4427 / max(r, 1e-5), fine, px);
  }
#ifdef ALL
  if (k == 15) return nest(uv, max(f.x, f.y), a, b);
  if (k == 8) return living(uv);
#endif
  float px2 = px * (k == 4 ? 2.4 : k == 5 ? 1.5 : k == 7 ? 2.6 : k == 13 ? 2. : 1.3);
  vec2 s = split(max(f.x, f.y), fine, px2);
  float d = cellular(k, uv * s.x, a, b, duty);
  if (s.y > .001) d = mix(d, cellular(k, uv * s.x * .5, a, b, duty), s.y);
  return d;
}

// A paint is four vec4s:
//   A0 kind, kind it's becoming, how far, ink weight     A1 scale u, scale v, turn, fineness (halvings)
//   A2 the pattern's knobs a, b, and the next pattern's   A3 offset u, offset v, outline in pixels, smallest period in pixels
float paintAt(vec2 uv, vec2 f, vec4 A0, vec4 A1, vec4 A2, vec4 A3) {
  uv *= A1.xy; f *= abs(A1.xy);
  if (A1.z != 0.) { mat2 m = turn(A1.z); uv = m * uv; f = vec2(length(vec2(m[0][0], m[1][0]) * f), length(vec2(m[0][1], m[1][1]) * f)); }
  uv += A3.xy;
  float px = A3.w * S[5].w;
  int k = int(A0.x + .5), k2 = int(A0.y + .5);
  float d = patternOf(k, uv, f, A2.xyxy, A1.w, px, A0.w);
  if (A0.z > .0005) d = mix(d, patternOf(k2, uv, f, A2.zwzw, A1.w, px, A0.w), A0.z);
  return d + A0.w;
}
vec2 footprint(vec2 uv) { return vec2(length(vec2(dFdx(uv.x), dFdy(uv.x))), length(vec2(dFdx(uv.y), dFdy(uv.y)))); }

// The flat picture: a sheet seen from straight above, with the voice pushing up under it. It's always one pattern (layer 0) or one turning into another
// (layer 1), and the change spreads outward from a point.
//   S[9], S[10] the voice and what answers it: x, y, radius, how far up     S[12] ripple amount, wavelength, phase, twist
//   S[40+8j...] layer j: 0 where on the sheet the middle is x, y, turn, zoom   1 pole x, y, how many periods go round it (0: no pole), middle x   2 second pole x, y, strength, middle y   4-7 its paint
//   S[56] how far the change has got, how gradual it is across the picture, where from x, y
//   S[18] a window in layer 0's sheet: x, y, half its width, its turn     S[19] window: 0 none, 1 in the sheet, 2 fills the picture; round
void polar(vec2 p, vec4 M1, vec4 M2, out vec2 uv, out vec2 f) {
  vec2 z = p - M1.xy, w = p - M2.xy; float n = M1.z / TAU, s = M2.z;
  float r = max(length(z), 1e-5), r2 = max(length(w), 1e-5);
  uv = vec2(atan(z.x, -z.y) + s * atan(w.x, -w.y), log(r) + s * log(r2)) * n;
  vec2 g = z / (r * r) + s * w / (r2 * r2);
  f = vec2(max(length(dFdx(p)), length(dFdy(p))) * length(g) * n);
}
vec2 sheetAt = vec2(0.);                                                  // where on the sheet layer 0 last looked
float layer(int j, vec2 p, vec2 q) {
  int o = 40 + 8 * j; vec4 M = S[o];
  p = turn(M.z) * (p - vec2(S[o + 1].w, S[o + 2].w)) * M.w + M.xy; if (j == 0) sheetAt = p;
#ifdef ALL
  if (S[o + 4].x == 8.) return living(q / vec2(ASPECT, 1.) * .5 + .5) + S[o + 4].w;   // the growing pattern lies on the screen, not on the sheet
#endif
  vec2 uv = p, f = footprint(p); if (S[o + 1].z > .5) polar(p, S[o + 1], S[o + 2], uv, f);
  return paintAt(uv, f, S[o + 4], S[o + 5], S[o + 6], S[o + 7]);
}
float flatPaint(vec2 q) {
  vec2 p = q;
  for (int i = 0; i < 2; i++) {
    vec4 V = S[9 + i];
    if (V.w != 0.) { vec2 d = p - V.xy; float r = dot(d, d) / (V.z * V.z); p = V.xy + d * (1. - V.w * exp(-r * r * .6 - r * .4)); }
  }
  if (S[12].w != 0.) { float r = length(p); p = turn(S[12].w * exp(-r * r * .9)) * p; }
  if (S[12].x != 0.) { p += S[12].x * vec2(sin(p.y * S[12].y + S[12].z), cos(p.x * S[12].y * .83 - S[12].z * .9)); }
  float d = S[56].x < 1. ? layer(0, p, q) : 0.;
  if (S[56].x > 0.) { float m = clamp(S[56].x * (1. + S[56].y) - S[56].y * min(length(q - S[56].zw) * .5, 1.), 0., 1.); d = mix(d, layer(1, p, q), m * m * (3. - 2. * m)); }
  return d;
}

float cover(float d) { float w = length(vec2(dFdx(d), dFdy(d))) * .75; return clamp(.5 + d / max(w, 1e-5), 0., 1.); }
`;
