// The last pass: black and white, or colour, or a picture for two eyes.
//
// Colour here is time. The picture is always drawn in black and white; what's printed is now, a moment ago and a moment before that, one on top of
// the other. Where nothing has moved the three agree and you get plain black and white. Only movement has colour.
export const FULL = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`;
export const POST = /* glsl */`#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray;
uniform sampler2D tInk; uniform sampler2DArray tPast;
uniform vec4 uLook, uMore; uniform vec3 uInks[8];
out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec3 c = vec3(texelFetch(tInk, at, 0).r);
  if (uLook.x > .5) {
    float now = c.r, a = texelFetch(tPast, ivec3(at, int(uLook.y)), 0).r, b = texelFetch(tPast, ivec3(at, int(uLook.z)), 0).r;
    vec3 x = mix(mix(uInks[0], uInks[1], now), mix(uInks[2], uInks[3], now), a), y = mix(mix(uInks[4], uInks[5], now), mix(uInks[6], uInks[7], now), a);
    c = mix(x, y, b);
  }
  if (uLook.w > .5) {                                                     // hidden in a wallpaper: look through the screen and the film stands out from it
    vec2 size = vec2(textureSize(tInk, 0)); float far = size.x / 9., x = gl_FragCoord.x;
    for (int i = 0; i < 14; i++) { if (x < far) break; float z = texture(tInk, vec2(x - far * .5, gl_FragCoord.y) / size).g; x -= far * (1. - .34 * uMore.y * z); }
    float u = max(size.y / 270., 1.); vec2 cell = floor(vec2(mod(x, far), gl_FragCoord.y) / u); c = vec3(step(.5, hash(cell + floor(uMore.x * 6.) * 0.)));
  }
  o = vec4(pow(c, vec3(1. / 2.2)), 1.);
}`;
