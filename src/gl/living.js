// A pattern that grows. Every point turns towards what's close to it and away from what's a little further off, which is how a zebra gets its stripes.
// Left alone it makes a labyrinth. Zoomed into, its lines keep splitting so it never runs out. Pulled towards any other pattern, its lines swim into that one.
//   S[30] zoom rate, turn rate, line width in cells, how much wider lines get away from the middle     S[31] pull towards the flat picture, leaning to dots, restart, stir
import { INK, INK_FRAGMENT } from './ink.js';
export const LIVING = { w: 480, h: 270 };
export const GROW = /* glsl */`#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
${INK}
${INK_FRAGMENT}
out vec4 o;
void main() {
  vec2 n = vec2(textureSize(tLiving, 0)), uv = gl_FragCoord.xy / n, q = (uv * 2. - 1.) * vec2(ASPECT, 1.);
  vec4 A = S[30], B = S[31];
  vec2 p = turn(A.y) * q * (1. - A.x);
  vec2 d = q - S[9].xy; float r2 = dot(d, d) / max(S[9].z * S[9].z, 1e-4);
  p -= vec2(-d.y, d.x) * B.w * exp(-r2);                                  // the voice stirs it
  vec2 c = p / vec2(ASPECT, 1.) * .5 + .5;
  float wide = A.z * (1. + A.w * dot(q, q)), near = 0., far = 0.;
  float me = texture(tLiving, c).r;
  for (int i = 0; i < 12; i++) {
    float a = (float(i) + .5 * mod(float(i), 2.)) * TAU / 12.; vec2 e = vec2(cos(a), sin(a)) * wide / n;
    near += texture(tLiving, c + e * .22).r + texture(tLiving, c + e * .11).r;
    far += texture(tLiving, c + e * .62).r + texture(tLiving, c + e * .48).r;
  }
  float want = (near / 24.) * 1.25 - far / 24.;
  want = want * 5. + B.y;
  float pull = layer(B.x < 0. ? 1 : 0, q, q) * 4.;                       // the flat picture it came from, or the one it's becoming
  want = mix(want, pull * 1.6, abs(B.x));
  float next = mix(me, clamp(want, -1., 1.), .3);
  if (B.z > .5) next = clamp(pull * 1.2 + (hash(gl_FragCoord.xy) - .5) * .3 * (1. - abs(B.x)), -1., 1.);
  o = vec4(next, 0., 0., 1.);
}`;
