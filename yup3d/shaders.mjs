export const VERT = `
precision highp float; precision highp int; precision highp sampler2D;
layout(location=0) in vec3 aPlace; layout(location=1) in float aStuff; layout(location=2) in vec4 aNormal; layout(location=3) in vec2 aUv;
layout(location=4) in uvec4 aBone; layout(location=5) in vec4 aWeight; layout(location=6) in vec4 aFur; layout(location=7) in vec4 aBlink; layout(location=8) in vec4 aSmile; layout(location=9) in vec4 aBrow;
uniform mat4 uView, uSunView; uniform sampler2D uPose; uniform vec3 uFace, uMove; uniform vec2 uTurn; uniform int uKind; uniform float uLayers;
out vec3 vWorld, vNormal, vRest, vRestNormal, vHair; out vec2 vUv; out vec4 vMore; out float vHigh; flat out int vStuff;
vec3 turned(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vec3 p, n; vHair = vec3(0); vHigh = 0.; vUv = aUv; vMore = vec4(aNormal.w, aFur.w, aBlink.w, 0); vRest = aPlace; vRestNormal = aNormal.xyz;
  if (uKind == 0) {
    vStuff = int(aStuff + .5); vec3 r = aPlace * 1.2 + .02 * (aBlink.xyz * uFace.x + aSmile.xyz * uFace.y + aBrow.xyz * uFace.z), f = aFur.xyz * .09; p = n = vec3(0); vRest = aPlace * 1.2;
    vec3 hair = vec3(0);
    for (int i = 0; i < 4; i++) { if (aWeight[i] < .002) continue; int b = int(aBone[i]) * 2; vec4 q = texelFetch(uPose, ivec2(b, 0), 0); vec3 t = texelFetch(uPose, ivec2(b + 1, 0), 0).xyz; p += aWeight[i] * (turned(q, r) + t); n += aWeight[i] * turned(q, aNormal.xyz); hair += aWeight[i] * turned(q, f); }
    n = normalize(n); float l = length(hair);
#ifdef FUR
    vHigh = (float(gl_InstanceID) + 1.) / uLayers; float out_ = dot(hair, n); hair += n * max(0., .34 * l - out_); p += hair * vHigh * (1. - .12 * vHigh);
#endif
#ifdef SHADOW
    p += n * .3 * l;
#endif
    vHair = hair;
  } else {
    vStuff = 100 + uKind; p = vec3(uTurn.x * aPlace.x - uTurn.y * aPlace.y, uTurn.y * aPlace.x + uTurn.x * aPlace.y, aPlace.z) + uMove; n = vec3(uTurn.x * aNormal.x - uTurn.y * aNormal.y, uTurn.y * aNormal.x + uTurn.x * aNormal.y, aNormal.z);
  }
  vWorld = p; vNormal = n; gl_Position = uView * vec4(p, 1);
}`;
export const SHADOW_FRAG = `
precision mediump float; precision highp int; precision mediump sampler2DArray; in highp vec3 vRest; flat in int vStuff; uniform sampler2DArray uPics; uniform float uPic, uHalf;
void main() { if (vStuff == 104 && texture(uPics, vec3(vRest.xy / uHalf * .5 + .5, uPic)).a < .5) discard; }`;
export const FRAG = `
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
in vec3 vWorld, vNormal, vRest, vRestNormal, vHair; in vec2 vUv; in vec4 vMore; in float vHigh; flat in int vStuff;
uniform sampler2D uHead, uBody, uIris, uHeadNormal; uniform sampler2DShadow uShadow; uniform mat4 uSunView; uniform vec3 uSun, uEye, uBoard; uniform float uTone, uLayers, uMark[64], uPic, uHalf, uUp; uniform highp sampler2DArray uPics; uniform sampler2D uPlate;       // the last five: the board and the flat pieces
out vec4 colour;
vec3 hash3(vec3 p) { uvec3 v = uvec3(ivec3(p) + 4096); v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3(v & 65535u) / 65535.; }
float noise(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); float r = 0.; for (int k = 0; k < 8; k++) { vec3 o = vec3(k & 1, (k >> 1) & 1, (k >> 2) & 1); vec3 w = mix(1. - f, f, o); r += hash3(i + o).x * w.x * w.y * w.z; } return r; }
float lit() {
  vec3 s = (uSunView * vec4(vWorld + normalize(vNormal) * .004, 1)).xyz * .5 + .5; if (any(greaterThan(abs(s - .5), vec3(.499)))) return 1.; float a = 0.;
  for (int k = 0; k < 4; k++) a += texture(uShadow, vec3(s.xy + (vec2(k & 1, k >> 1) - .5) * 2.2 / 1024., s.z - .0012)); return a * .25;
}
float leaves(float least) { vec2 q = vWorld.xy - uSun.xy / uSun.z * (vWorld.z - .58); return mix(least, 1.15, smoothstep(.44, .62, noise(vec3(q * 9., 3.)) * .7 + noise(vec3(q * 23., 9.)) * .3)); }
vec3 linear(vec3 c) { return c * c * (c * .305306 + .682171) + c * .012523; }
vec3 film(vec3 c) { c *= 1.15; c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14); return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
const vec3 SUNLIGHT = vec3(3.3, 2.95, 2.45), SKY = vec3(.62, .74, .86), GROUND = vec3(.26, .27, .17);
void main() {
  vec3 n = normalize(vNormal), v = normalize(uEye - vWorld); float cover = 1.;
#ifdef FUR
  // Every cell of space holds one hair that stands along the skin's normal: the layers cut it again and again.
  float down = 1. - smoothstep(.010, .020, length(vHair)); vec3 rn = normalize(vRestNormal), q = vRest / (length(vHair) < .012 || vMore.z > .12 ? .0012 : .0024), id = floor(q), e = hash3(id), d = q - id - .5 - (e - .5) * .5; d -= rn * dot(d, rn); float wide = max(length(fwidth(q)) * .6, .02);
  float lock = noise(vRest * 95.), tall = (.55 + .45 * e.y) * (.62 + .55 * lock); if (e.z > vMore.y * mix(1.15, .55, step(.12, vMore.z)) || vHigh > tall) { if (wide < .9) discard; }
  float r = mix(.56, .36, down) * sqrt(max(0., 1. - vHigh / tall)), one = clamp((r - length(d)) / wide + .5, 0., 1.), many = clamp(vMore.y * (1. - vHigh * 1.15), 0., 1.) * .8; cover = mix(one, many, smoothstep(.75, 1.5, wide)); if (cover < .06) discard;
  vec3 t = normalize(vHair + .22 * (e - .5) * length(vHair)), l = uSun, h_ = normalize(l + v); float s = lit() * leaves(.55), tl = dot(t, l), th = dot(t, h_), sl = sqrt(max(0., 1. - tl * tl)), sh = sqrt(max(0., 1. - th * th)), wrap = clamp(dot(n, l) * .65 + .45, 0., 1.);
  float silver = clamp(vMore.z * 1.2, 0., 1.) * step(.12, e.x); vec3 base = mix(vec3(.0085, .0072, .0068) * (.6 + .8 * e.x), vec3(.105, .10, .095), silver); float deep = mix(mix(.16, .6, down), 1., pow(vHigh, 1.1));
  vec3 sky = mix(GROUND, SKY, n.z * .5 + .5); float rear = clamp(n.y * 1.4, 0., 1.); vec3 c = base * (SUNLIGHT * s * sl * wrap + sky * (1.1 + 2.2 * rear)) * deep; c += sky * rear * .010 * pow(sqrt(max(0., 1. - dot(t, v) * dot(t, v))), 6.) * deep; c += (SUNLIGHT * s * wrap * (.016 * pow(sh, 70.) + base * 1.5 * pow(sh, 12.)) + sky * .006 * pow(1. - abs(dot(t, v)), 1.) + sky * .030 * pow(1. - max(dot(n, v), 0.), 3.)) * deep;
  colour = vec4(film(c), cover);
#else
  vec3 base = vec3(.5); float rough = .6, spec = .04, ao = 1., soft = 0., bare = 1.;
  if (vStuff == 0 || vStuff == 9 || vStuff == 10) {
    if (vStuff == 0) { base = linear(texture(uHead, vUv).rgb) * 1.35; vec3 m = texture(uHeadNormal, vUv).xyz * 2. - 1., px = dFdx(vWorld), py = dFdy(vWorld); vec2 ux = dFdx(vUv), uy = dFdy(vUv); vec3 a = cross(py, n), b = cross(n, px), T = a * ux.x + b * uy.x, B = a * ux.y + b * uy.y; float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); n = normalize(T * k * m.x * 1.2 + B * k * m.y * 1.2 + n * m.z); }
    else base = vStuff == 9 ? vec3(.022, .019, .018) : vec3(.006);
    rough = .46; soft = .25; ao = uLayers > 0. ? 1. - .75 * vMore.y : 1. - .35 * vMore.y;
  } else if (vStuff == 1) { base = vec3(.020, .016, .0145) + .06 * linear(texture(uBody, vUv).rgb) * .5; if (uLayers > 0. && vMore.y > .2) { base = vec3(.0040, .0034, .0032); rough = 1.; spec = 0.; ao = .5; bare = 0.; } }
  else if (vStuff == 2) { base = vec3(.024, .0205, .019); ao = vMore.x; rough = .58; soft = .2; spec = .03; }
  else if (vStuff == 3) { base = vec3(.034, .028, .025); rough = .36; }
  else if (vStuff == 4) { base = vec3(.03, .01, .01); ao = .4; } else if (vStuff == 5) { base = vec3(.16, .05, .05); ao = .5; } else if (vStuff == 6) { base = vec3(.55, .48, .36); ao = .6; rough = .3; } else if (vStuff == 7) { base = vec3(.2, .06, .06); ao = .5; }
  else if (vStuff == 8) { base = linear(texture(uIris, vUv).rgb) * vec3(.105, .135, .20); rough = .08; ao = .75; }
  else if (vStuff == 101) { float g = noise(vec3(vRest.xy * 260., vRest.z * 38.)), w = noise(vec3(vRest.xy * 900., vRest.z * 120.)); base = mix(mix(vec3(.0085, .0065, .0055), vec3(.021, .0155, .0125), g), mix(vec3(.33, .27, .18), vec3(.43, .36, .25), g), uTone) * (.85 + .3 * w); rough = .33; ao = .55 + .45 * clamp(vRest.z / .02, 0., 1.); }
  else if (vStuff == 104) { vec2 q = vRest.xy / uHalf * .5 + .5;       // a magnet, layer uUp of it; below zero: its soft shadow
    if (uUp < 0.) { float far = -1. - uUp, a = textureLod(uPics, vec3(q + vec2(.012, .016) * (1. + far * 1.5), uPic), 3.2 + far).a; colour = vec4(.05, .015, 0., .62 * smoothstep(.10, .85, a) / (1. + 2. * far)); return; }
    float a = texture(uPics, vec3(q, uPic)).a; if (a < .5) discard; vec2 e = vec2(1. / 128., 0.), g = vec2(texture(uPics, vec3(q + e.xy, uPic)).a - texture(uPics, vec3(q - e.xy, uPic)).a, texture(uPics, vec3(q + e.yx, uPic)).a - texture(uPics, vec3(q - e.yx, uPic)).a);
    float brim = 1. - smoothstep(.5, .93, a), wall = length(g); vec2 o = wall > .001 ? -g / wall : vec2(0.); n = normalize(uUp > .99 ? vec3(o * brim * 1.1, 1.) : vec3(o, .15)); base = uUp < .36 ? vec3(.020, .018, .017) : uTone > .5 ? vec3(.46, .45, .425) : vec3(.0055, .0053, .0055); rough = uTone > .5 ? .46 : .50; spec = uTone > .5 ? .035 : .016; ao = .45 + .55 * uUp; }
  else if (vStuff == 105) { vec2 c = (vWorld.xy - vec2(0, uBoard.x)) / uBoard.z, o = uHalf - abs(vRest.xy); base = linear(texture(uPlate, vRest.xy / uHalf * .5 + .5).rgb) * .30; rough = .44; spec = .025; ao *= .45 + .55 * smoothstep(0., .012, min(o.x, o.y)); ivec2 k = ivec2(floor(c + 4.)); vec2 f = abs(fract(c) - .5);
    if (k.x >= 0 && k.x < 8 && k.y >= 0 && k.y < 8) { float m = uMark[k.y * 8 + k.x]; if (m > 2.5) base = mix(base, vec3(.55, .40, .05), .45); else if (m > 1.5) base = mix(base, vec3(.02, .12, .05), (m > 2.2 ? smoothstep(.40, .43, max(f.x, f.y)) : 1. - smoothstep(.13, .155, length(f))) * .75); else if (m > .5) base = mix(base, vec3(.85, .42, .05), .55); else if (m > .1) base = mix(base, vec3(.02, .05, .30), smoothstep(.41, .43, max(f.x, f.y))); } }
  else if (vStuff == 106) { vec2 o = vWorld.xy - vec2(0, uBoard.x); bool side = abs(o.x) > abs(o.y); vec2 l = side ? o.yx : o; l.y = abs(l.y) + (side ? 3. : 0.) + (o.x + o.y > 0. ? 1. : 0.); float ring = noise(vec3(l.x * 9., l.y * 420., vWorld.z * 300.)), fine = noise(vec3(l.x * 60., l.y * 1500., 1.)); base = mix(vec3(.40, .245, .12), vec3(.56, .39, .215), smoothstep(.25, .75, ring)) * (.86 + .22 * fine) * .82 * mix(.45, 1., smoothstep(.0002, .0009, abs(abs(o.x) - abs(o.y)))); rough = .55; }       // the pine frame
  else { vec2 c = (vWorld.xy - vec2(0, uBoard.x)) / uBoard.z; float g = noise(vWorld * 45.), w = noise(vWorld * 420.); base = vec3(.125, .125, .122) * (.55 + .45 * g + .5 * w); rough = .75; if (vWorld.y > .03 || vWorld.z < .47) discard; float far = length(max(abs(vWorld.xy - vec2(0, uBoard.x)) - uHalf, 0.)); ao *= mix(.35, 1., smoothstep(0., .022, far)); base *= mix(.6, 1., smoothstep(0., .014, far)); }       // the shadow of the board on the stone
  if (dot(n, v) < 0.) n = -n;
  float nl = dot(n, uSun), dif = clamp((nl + soft) / (1. + soft), 0., 1.), s = lit() * leaves(vStuff > 103 ? .72 : vStuff > 101 ? .16 : .5); vec3 h = normalize(uSun + v); float nh = max(dot(n, h), 0.), a2 = rough * rough * rough * rough, dd = nh * nh * (a2 - 1.) + 1., fr = spec + (1. - spec) * pow(1. - max(dot(h, v), 0.), 5.), k = max(dot(n, v), 0.);
  vec3 sky = mix(GROUND, SKY, n.z * .5 + .5), re = reflect(-v, n); vec3 c = base * (SUNLIGHT * dif * s + sky * ao * .85); c += SUNLIGHT * s * max(nl, 0.) * min(a2 / (3.14 * dd * dd) * fr * .5, 6.); c += mix(GROUND, SKY, re.z * .5 + .5) * (spec + .5 * pow(1. - k, 5.)) * ao * (1.1 - rough) * bare;
  colour = vec4(film(c), 1);
  if (vStuff == 102) colour.rgb = mix(vec3(.10, .14, .09), colour.rgb, smoothstep(.47, .555, vWorld.z));       // the ground of the scan has torn edges: it goes into the shade
#endif
}`;
export const BACK_VERT = `
out vec2 p;
void main() { p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(p, 1, 1); }`;
// A park out of focus: nothing from the film's own park, only soft spots of light.
export const BACK_FRAG = `
precision highp float; in vec2 p; uniform float uAspect; uniform vec2 uTurn; out vec4 colour;
float r(vec2 s) { return fract(sin(dot(s, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float wide = max(uAspect, .7) * 2.2 + .5, up = uTurn.y * 1.7, side = uTurn.x / 6.2832 * floor(10.6 / wide + .5) * wide; vec2 q = vec2(p.x * uAspect, p.y - up); vec3 c = mix(vec3(.10, .14, .09), vec3(.26, .34, .22), smoothstep(-.2, 1.1, q.y));
  for (int k = 0; k < 26; k++) { vec2 s = vec2(float(k), 3.); vec2 at = vec2((r(s) * 2. - 1.) * max(uAspect, .7) * 1.1, r(s + 7.) * 1.25 - .1); at.x = mod(at.x - side + wide * .5, wide) - wide * .5; float w = .07 + .16 * r(s + 13.), d = length(q - at); c = mix(c, mix(vec3(.16, .23, .12), vec3(.62, .66, .42), r(s + 21.)), .32 * (1. - smoothstep(w * .72, w, d))); }
  colour = vec4(c, 1);
}`;
