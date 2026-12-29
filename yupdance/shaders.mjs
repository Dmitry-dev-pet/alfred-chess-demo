// Yup's own shaders began as a copy of alfred-chess-demo/yup3d; here he stands in the gym, and a glowing line takes his coat off.
export const VERT = `
precision highp float; precision highp int; precision highp sampler2D;
layout(location=0) in vec3 aPlace; layout(location=1) in float aStuff; layout(location=2) in vec4 aNormal; layout(location=3) in vec2 aUv;
layout(location=4) in uvec4 aBone; layout(location=5) in vec4 aWeight; layout(location=6) in vec4 aFur; layout(location=7) in vec4 aBlink; layout(location=8) in vec4 aSmile; layout(location=9) in vec4 aBrow;
uniform mat4 uView; uniform sampler2D uPose; uniform vec3 uFace; uniform float uLayers, uScale;
out vec3 vWorld, vNormal, vRest, vRestNormal, vHair; out vec2 vUv; out vec4 vMore; out float vHigh; flat out int vStuff;
vec3 turned(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vHigh = 0.; vUv = aUv; vMore = vec4(aNormal.w, aFur.w, aBlink.w, 0); vRestNormal = aNormal.xyz; vStuff = int(aStuff + .5);
  vec3 r = aPlace * uScale + .02 * (aBlink.xyz * uFace.x + aSmile.xyz * uFace.y + aBrow.xyz * uFace.z), f = aFur.xyz * .09, p = vec3(0), n = vec3(0), hair = vec3(0); vRest = aPlace * uScale;
  for (int i = 0; i < 4; i++) { if (aWeight[i] < .002) continue; int b = int(aBone[i]) * 2; vec4 q = texelFetch(uPose, ivec2(b, 0), 0); vec3 t = texelFetch(uPose, ivec2(b + 1, 0), 0).xyz; p += aWeight[i] * (turned(q, r) + t); n += aWeight[i] * turned(q, aNormal.xyz); hair += aWeight[i] * turned(q, f); }
  n = normalize(n); float l = length(hair);
#ifdef FUR
  vHigh = (float(gl_InstanceID) + 1.) / uLayers; float out_ = dot(hair, n); hair += n * max(0., .34 * l - out_); p += hair * vHigh * (1. - .12 * vHigh); p.z = max(p.z, .003);
#endif
#ifdef SHADOW
  p += n * .3 * l;
#endif
  vHair = hair; vWorld = p; vNormal = n; gl_Position = uView * vec4(p, 1);
}`;
export const SHADOW_FRAG = `
precision mediump float;
void main() {}`;
const COMMON = `
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
uniform sampler2DShadow uShadow; uniform mat4 uSunView; uniform vec3 uSun, uEye; uniform float uCut; out vec4 colour;
vec3 hash3(vec3 p) { uvec3 v = uvec3(ivec3(p) + 4096); v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3(v & 65535u) / 65535.; }
float noise(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); float r = 0.; for (int k = 0; k < 8; k++) { vec3 o = vec3(k & 1, (k >> 1) & 1, (k >> 2) & 1); vec3 w = mix(1. - f, f, o); r += hash3(i + o).x * w.x * w.y * w.z; } return r; }
float lit(vec3 at, vec3 n, float soft) {
  vec3 s = (uSunView * vec4(at + n * .005, 1)).xyz * .5 + .5; if (any(greaterThan(abs(s - .5), vec3(.499)))) return 1.; float a = 0.;
  for (int k = 0; k < 9; k++) a += texture(uShadow, vec3(s.xy + (vec2(k % 3, k / 3) - 1.) * soft / 1024., s.z - .0016)); return a / 9.;
}
vec3 linear(vec3 c) { return c * c * (c * .305306 + .682171) + c * .012523; }
vec3 film(vec3 c) { c *= 1.1; c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14); return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
const vec3 LAMP = vec3(3.5, 3.35, 3.0), SKY = vec3(.66, .66, .62), GROUND = vec3(.50, .20, .05), GLOW = vec3(.10, .95, .88);
vec3 edge(float z) { return GLOW * 1.6 * exp(-abs(z - uCut) * 110.); }`;
export const FRAG = `${COMMON}
in vec3 vWorld, vNormal, vRest, vRestNormal, vHair; in vec2 vUv; in vec4 vMore; in float vHigh; flat in int vStuff;
uniform sampler2D uHead, uBody, uIris, uHeadNormal; uniform float uLayers;
void main() {
  vec3 n = normalize(vNormal), v = normalize(uEye - vWorld); float cover = 1.;
#ifdef BONES
  if (vWorld.z < uCut) discard;
#else
  if (vWorld.z > uCut) discard;
#endif
#ifdef FUR
  // Every cell of space holds one hair that stands along the skin's normal: the layers cut it again and again.
  float down = 1. - smoothstep(.010, .020, length(vHair)); vec3 rn = normalize(vRestNormal), q = vRest / (length(vHair) < .012 || vMore.z > .12 ? .0012 : .0024), id = floor(q), e = hash3(id), d = q - id - .5 - (e - .5) * .5; d -= rn * dot(d, rn); float wide = max(length(fwidth(q)) * .6, .02);
  float lock = noise(vRest * 95.), tall = (.55 + .45 * e.y) * (.62 + .55 * lock); if (e.z > vMore.y * mix(1.15, .55, step(.12, vMore.z)) || vHigh > tall) { if (wide < .9) discard; }
  float r = mix(.56, .36, down) * sqrt(max(0., 1. - vHigh / tall)), one = clamp((r - length(d)) / wide + .5, 0., 1.), many = clamp(vMore.y * (1. - vHigh * 1.15) * (.55 + .9 * lock), 0., 1.) * .8; cover = mix(one, many, smoothstep(.75, 1.5, wide)); if (cover < .06) discard;
  vec3 t = normalize(vHair + .22 * (e - .5) * length(vHair)), l = uSun, h_ = normalize(l + v); float s = lit(vWorld, n, 1.2), tl = dot(t, l), th = dot(t, h_), sl = sqrt(max(0., 1. - tl * tl)), sh = sqrt(max(0., 1. - th * th)), wrap = clamp(dot(n, l) * .65 + .45, 0., 1.);
  float silver = clamp(vMore.z * 1.2, 0., 1.) * step(.12, e.x); vec3 base = mix(vec3(.0110, .0096, .0090) * (.6 + .8 * e.x) * (.7 + .6 * lock), vec3(.105, .10, .095), silver); float deep = mix(mix(.16, .6, down), 1., pow(vHigh, 1.1));
  vec3 sky = mix(GROUND, SKY, n.z * .5 + .5); vec3 c = base * (LAMP * s * sl * wrap + sky * 1.2) * deep; c += (LAMP * s * wrap * (.018 * pow(sh, 60.) + base * 1.5 * pow(sh, 12.)) + sky * .008 * pow(1. - abs(dot(t, v)), 1.) + sky * .034 * pow(1. - max(dot(n, v), 0.), 3.)) * deep;
  colour = vec4(film(c + edge(vWorld.z)), cover);
#else
  vec3 base = vec3(.5); float rough = .6, spec = .04, ao = 1., soft = 0.;
  if (vStuff == 0 || vStuff == 9 || vStuff == 10) {
    if (vStuff == 0) { base = linear(texture(uHead, vUv).rgb) * 1.35; vec3 m = texture(uHeadNormal, vUv).xyz * 2. - 1., px = dFdx(vWorld), py = dFdy(vWorld); vec2 ux = dFdx(vUv), uy = dFdy(vUv); vec3 a = cross(py, n), b = cross(n, px), T = a * ux.x + b * uy.x, B = a * ux.y + b * uy.y; float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); n = normalize(T * k * m.x * 1.2 + B * k * m.y * 1.2 + n * m.z); }
    else base = vStuff == 9 ? vec3(.022, .019, .018) : vec3(.006);
    rough = .46; soft = .25; ao = uLayers > 0. ? 1. - .75 * vMore.y : 1. - .35 * vMore.y;
  } else if (vStuff == 1) { base = vec3(.026, .021, .019) + .10 * linear(texture(uBody, vUv).rgb) * .5; if (uLayers > 0.) { base *= mix(mix(1., .42, smoothstep(.10, .16, vRest.z)), .4, vMore.y); ao = 1. - .8 * vMore.y; } }
  else if (vStuff == 2) { base = vec3(.030, .0255, .0235); ao = vMore.x; rough = .58; soft = .2; spec = .03; }
  else if (vStuff == 3) { base = vec3(.040, .033, .029); rough = .36; }
  else if (vStuff == 4) { base = vec3(.03, .01, .01); ao = .4; } else if (vStuff == 5) { base = vec3(.16, .05, .05); ao = .5; } else if (vStuff == 6) { base = vec3(.55, .48, .36); ao = .6; rough = .3; } else if (vStuff == 7) { base = vec3(.2, .06, .06); ao = .5; }
  else if (vStuff == 8) { base = linear(texture(uIris, vUv).rgb) * vec3(.105, .135, .20); rough = .08; ao = .75; }
  else { base = vStuff == 11 ? vec3(.60, .50, .36) : vec3(.42, .33, .20); base *= .82 + .3 * noise(vRest * 60.); rough = .5; soft = .2; ao = .55 + .45 * clamp(dot(n, v), 0., 1.); }
  if (dot(n, v) < 0.) n = -n;
  float nl = dot(n, uSun), dif = clamp((nl + soft) / (1. + soft), 0., 1.), s = lit(vWorld, n, 1.2); 
#ifdef BONES
  s = .55 + .45 * s; dif *= .42;
#endif
  vec3 h = normalize(uSun + v); float nh = max(dot(n, h), 0.), a2 = rough * rough * rough * rough, dd = nh * nh * (a2 - 1.) + 1., fr = spec + (1. - spec) * pow(1. - max(dot(h, v), 0.), 5.), k = max(dot(n, v), 0.);
  vec3 sky = mix(GROUND, SKY, n.z * .5 + .5), re = reflect(-v, n);
#ifdef BONES
  sky = mix(vec3(.10, .22, .22), vec3(.34, .38, .38), n.z * .5 + .5);
#endif
  vec3 c = base * (LAMP * dif * s + sky * ao * .9); c += LAMP * s * max(nl, 0.) * min(a2 / (3.14 * dd * dd) * fr * .5, 6.); c += mix(GROUND, SKY, re.z * .5 + .5) * (spec + .5 * pow(1. - k, 5.)) * ao * (1.1 - rough);
#ifndef BONES
  c += edge(vWorld.z);
#endif
  colour = vec4(film(c), 1);
#endif
}`;
export const LINE_FRAG = `
precision highp float; in vec3 vWorld, vNormal; uniform vec3 uEye; uniform float uCut; out vec4 colour;
void main() { if (vWorld.z < uCut) discard; float f = dot(normalize(vNormal), normalize(uEye - vWorld)); colour = vec4(.10, .82, .78, 1) * smoothstep(-.15, .25, f) * .62; }`;
export const HALL_VERT = `
precision highp float; layout(location=0) in vec3 aPlace; layout(location=1) in vec3 aNormal; layout(location=2) in float aSkin; uniform mat4 uView; out vec3 vWorld, vNormal; flat out int vSkin;
void main() { vWorld = aPlace; vNormal = aNormal; vSkin = int(aSkin + .5); gl_Position = uView * vec4(aPlace, 1); }`;
export const HALL_FRAG = `${COMMON}
in vec3 vWorld, vNormal; flat in int vSkin; uniform vec4 uFeet[2]; uniform float uLines, uBeat, uDim;
float line(float x, float w) { float f = max(fwidth(x), 1e-5); return (1. - smoothstep(w, w + f * 1.5, abs(x))) * min(1., 2.5 * w / f); }
float seam2(float x, float w) { float f = max(fwidth(x), 1e-5); return (1. - smoothstep(w, w + f * 1.5, abs(mod(x, 2.) - 1.))) * min(1., 2.5 * w / f); }
void main() {
  vec3 n = vNormal, v = normalize(uEye - vWorld), p = vWorld; float far = length(uEye - p);
  if (vSkin == 9) { colour = vec4(vec3(1.) * uDim, 1); return; } if (vSkin == 10) { colour = vec4(vec3(.95, .22, .16) * uDim, 1); return; } if (vSkin == 11) { colour = vec4(vec3(.25, .85, .45) * uDim, 1); return; }
  vec2 u = abs(n.x) > .5 ? p.yz : abs(n.y) > .5 ? p.xz : p.xy; vec3 base = vec3(.2); float rough = .7, dirt = noise(vec3(u * 1.7, 3.)) * .6 + noise(vec3(u * 7., 5.)) * .4;
  if (vSkin == 0) { vec2 b = vec2(u.x / .4 + .5 * step(1., mod(u.y / .2, 2.)), u.y / .2), g = abs(fract(b) - .5); float seam = smoothstep(.47, .5, max(g.x * 1.01, g.y)) * (1. - smoothstep(6., 14., far) * .6); base = vec3(.27, .235, .19) * (.62 + .45 * dirt) * (1. - .45 * seam); }
  else if (vSkin == 1) base = vec3(.36, .33, .29) * (.62 + .38 * abs(sin(p.z * 42.)) ) * (.7 + .5 * dirt);
  else if (vSkin == 2) base = vec3(.030, .029, .030); else if (vSkin == 3) base = vec3(.62, .085, .015); else if (vSkin == 4) base = vec3(.028, .027, .030); else if (vSkin == 5) base = vec3(.10, .035, .02); else if (vSkin == 6) base = vec3(.16, .15, .14); else if (vSkin == 7) base = vec3(.045, .022, .013); else if (vSkin == 8) base = vec3(.42, .40, .36);
  float s = 1., light;
  if (vSkin == 12) {
    base = vec3(.56, .118, .006) * (.80 + .28 * dirt + .06 * noise(vec3(u * 60., 1.))); rough = .42;
    float seams = max(seam2(p.x + 1.62, .006), seam2(p.y + 1.35, .006)), ring = max(line(length(p.xy - vec2(0, .2)) - 3.1, .022), line(length(p.xy - vec2(0, .2)) - .9, .014)); base = mix(base, base * .42, seams * .8); base = mix(base, vec3(.05, .02, .012), ring * .85);
    s = lit(p, n, 3.2); for (int k = 0; k < 2; k++) s *= 1. - .62 * uFeet[k].w * exp(-dot(p.xy - uFeet[k].xy, p.xy - uFeet[k].xy) / .012);       // the dark under a standing foot
    light = 1.18 / (1. + .035 * dot(p.xy, p.xy)) + .22;
  } else light = .34 + .26 * exp(-pow((p.z - 2.6) / 1.5, 2.)) - .10 * step(4.2, p.z);
  vec3 c = base * (vec3(1.0, .97, .90) * light * (.30 + .70 * s) * 1.25 + (vSkin == 12 ? vec3(0) : vec3(.20, .075, .02) * exp(-p.z * .9)));
  if (vSkin == 12) { vec3 re = reflect(-v, n); float fr = .03 + .35 * pow(1. - max(dot(n, v), 0.), 5.), t = (3.9 - p.z) / max(re.z, .02); vec2 w = p.xy + re.xy * t; float tube = 0.; for (int i = 0; i < 4; i++) { float y = i == 0 ? 8.8 : i == 1 ? 4.8 : i == 2 ? .6 : -4.2; tube += exp(-pow((w.y - y) / .5, 2.)) * exp(-pow((abs(w.x) - 2.1) / .75, 2.)); } c += fr * (vec3(.32, .30, .27) + tube * 5.) * (.45 + .55 * s) * .8; }
  c *= (.92 + .10 * uBeat) * uDim; colour = vec4(film(c * (1. - .35 * smoothstep(9., 19., far))), 1);
}`;
export const HALL_LINE = `
precision highp float; in vec3 vWorld; uniform vec3 uEye; uniform float uLines; out vec4 colour;
void main() { colour = vec4(.10, .82, .78, 1) * .5 * uLines * exp(-length(uEye - vWorld) * .07); }`;
