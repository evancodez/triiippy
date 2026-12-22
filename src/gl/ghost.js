// The ghost: a field of black and white dots with something in it that can only be seen while it moves.
// Every dot, still or moving, is the same size and as likely to be black as white, and they're piled at random, so any single frame is plain static.
//   S[32] how much static, how much of the next picture shows in it, dot size in pixels, how many are the ghost's     S[33] shape, next shape, how far, size     S[34] centre, -     S[35] its turning
import { INK } from './ink.js';
export const GHOST_DOTS = 190000;
export const GHOST_VERTEX = /* glsl */`#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
${INK}
uniform mat4 uVP; uniform sampler2D tWindow; flat out float vInk;
vec3 turned(vec3 v, vec4 q) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec3 shape(int k, float a, float b, out vec3 n) {
  if (k == 0) { float z = b * 2. - 1., r = sqrt(1. - z * z); n = vec3(cos(a * TAU) * r, z, sin(a * TAU) * r); return n; }
  if (k == 1) { float t = b * TAU; t += .45 * sin(t); vec3 c = vec3(cos(a * TAU), 0., sin(a * TAU)); n = c * cos(t) + vec3(0, sin(t), 0); return c * .8 + n * .36; }
  if (k == 2) {                                                          // a knot
    float t = a * TAU, e = .01; 
    #define KNOT(t) (vec3(sin(t) + 2. * sin(2. * (t)), cos(t) - 2. * cos(2. * (t)), -sin(3. * (t))) * .36)
    vec3 c = KNOT(t), g = normalize(KNOT(t + e) - c), u = normalize(cross(g, vec3(.1, .3, 1.))), v = cross(g, u); n = u * cos(b * TAU) + v * sin(b * TAU); return c + n * .2; }
  float x = (a * 2. - 1.) * 2.6, z = (b * 2. - 1.) * 2.6, h = .28 * sin(x * 2.2 + TIME * 1.3) * cos(z * 2. - TIME); n = vec3(0, 1, 0); return vec3(x, h, z);   // a sea
}
void main() {
  float id = float(gl_VertexID), n = ${GHOST_DOTS}., mine = S[32].w;
  float r1 = hash(vec2(id * .37, 1.7)), r2 = hash(vec2(id * .71, 9.1)), r3 = hash(vec2(id * .13, 4.3)), r4 = hash(vec2(id * .53, 6.9));
  vec2 at; float z = .5 + .49 * id / n;                                            // nearest first, so nothing hidden is ever drawn
  bool show = true;
  if (id < mine) {
    vec3 na, nb, a = shape(int(S[33].x), r1, r2, na), b = shape(int(S[33].y), r1, r2, nb);
    vec3 P = mix(a, b, S[33].z), N = mix(na, nb, S[33].z); P = turned(P * S[33].w, S[35]) + S[34].xyz; N = turned(N, S[35]);
    vec4 h = uVP * vec4(P, 1.); at = h.xy / h.w; show = h.w > .1 && (int(S[33].x) == 3 || dot(N, S[2].xyz - P) > 0.); 
    z = id / mine * .4;
  } else at = (vec2(r1, r2) * 2. - 1.) * 1.02;
  if (r4 > S[32].x) show = false;
  float own = step(.5, r3);
  float pic = step(.5, textureLod(tWindow, at * .5 + .5, 0.).r);
  vInk = fract(r4 * 7.7) < S[32].y ? pic : own;
  gl_PointSize = S[32].z; gl_Position = show ? vec4(at, z * 2. - 1., 1.) : vec4(9., 9., 9., 1.);
}`;
export const GHOST_FRAGMENT = `#version 300 es
precision highp float; flat in float vInk; out vec4 o; void main() { o = vec4(vInk, .5, 0., 1.); }`;
