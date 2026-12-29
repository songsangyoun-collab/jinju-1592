// 표면의 사실감: 돌·나무·흙의 결, 솔잎, 풀잎, 구름 무늬를 코드로 그려 냅니다 (외부 사진을 쓰지 않아 저작권 걱정이 없습니다).
import * as THREE from 'three';
import { ENV_GLSL, U, envUniforms } from './gfx.js';

const cache = new Map(), once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

// 이어 붙는 잡음. R: 큰 얼룩, G: 잔 결, B: 갈라진 틈
export const noiseMap = () => once('noise', () => {
  const N = 256, seed = 1592, h = (x, y, s) => { let n = Math.imul(x * 374761393 + y * 668265263 + s * 982451653 + seed, 1274126177); n ^= n >>> 13; n = Math.imul(n, 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  // 펄린 잡음: 격자마다 기울기를 두어 네모난 흔적이 남지 않습니다
  const fade = (a) => a * a * a * (a * (a * 6 - 15) + 10), val = (u, v, f, s) => { const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, p = fade(a), q = fade(b), g = (m, n, dx, dy) => { const t = h(m % f, n % f, s) * 6.2831853; return Math.cos(t) * dx + Math.sin(t) * dy; }; return 0.5 + 0.72 * ((g(i, j, a, b) * (1 - p) + g(i + 1, j, a - 1, b) * p) * (1 - q) + (g(i, j + 1, a, b - 1) * (1 - p) + g(i + 1, j + 1, a - 1, b - 1) * p) * q); };
  const fbm = (u, v, f, o, s) => { let a = 0.5, r = 0, t = 0; for (let i = 0; i < o; i++) { r += a * val(u, v, f, s + i); t += a; a *= 0.55; f *= 2; } return r / t; };
  const data = new Uint8Array(N * N * 4), px = (n) => Math.max(0, Math.min(255, n * 255));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = (y * N + x) * 4;
    data[i] = px((fbm(u, v, 4, 5, 1) - 0.5) * 1.7 + 0.5); data[i + 1] = px((fbm(u, v, 24, 3, 9) - 0.5) * 1.8 + 0.5);
    data[i + 2] = px(Math.min(1, Math.abs(fbm(u, v, 5, 4, 20) - 0.5) * 11)); data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
});

// 요철(노멀) 지도. RG: 기울기, B: 거칠기, A: 틈새 어둠. 흙알갱이·잔돌·패임을 높이로 그린 뒤 한 번에 계산합니다
export const reliefMap = () => once('relief', () => {
  const N = 512, src = noiseMap().image.data, H = new Float32Array(N * N), n = (x, y, c) => { const fx = (x / N) * 256, fy = (y / N) * 256, i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j, g = (p, q) => src[((q & 255) * 256 + (p & 255)) * 4 + c] / 255; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = n(x, y, 0) * 0.55 + n(x * 2, y * 2, 1) * 0.3 + n(x * 4 + 90, y * 4, 1) * 0.12 + n(x, y, 2) * 0.12;
  let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 420; k++) { const cx = rnd() * N, cy = rnd() * N, R = 2 + rnd() * rnd() * 11, up = 0.05 + rnd() * 0.2, a = 0.7 + rnd() * 0.6; for (let y = -Math.ceil(R); y <= R; y++) for (let x = -Math.ceil(R); x <= R; x++) { const d = Math.hypot(x * a, y / a) / R; if (d < 1) { const i = ((Math.round(cy + y) + N) % N) * N + ((Math.round(cx + x) + N) % N); H[i] = Math.max(H[i], H[i] * 0.4 + 0.36 + up * Math.sqrt(1 - d * d)); } } }
  const out = new Uint8Array(N * N * 4), at = (x, y) => H[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4, c = at(x, y), dx = (at(x + 1, y) - at(x - 1, y)) * 5, dy = (at(x, y + 1) - at(x, y - 1)) * 5, around = (at(x + 5, y) + at(x - 5, y) + at(x, y + 5) + at(x, y - 5)) / 4; out[i] = Math.max(0, Math.min(255, 128 + dx * 127)); out[i + 1] = Math.max(0, Math.min(255, 128 + dy * 127)); out[i + 2] = Math.max(0, Math.min(255, 255 * (0.62 + (around - c) * 1.6 + (n(x, y, 1) - 0.5) * 0.5))); out[i + 3] = Math.max(0, Math.min(255, 255 * (1 - Math.max(0, around - c) * 4.5))); }
  const t = new THREE.DataTexture(out, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
});

// 재질에 결을 입힙니다. 물체 좌표를 세 방향에서 비추므로 UV 가 없는 도형에도 쓸 수 있습니다.
//   scale: 1m 에 무늬가 몇 번 도는지, stain: 얼룩, grain: 잔 결, crack: 틈, bump: 요철, fuzz: 옷감 가장자리의 보풀 빛
//   relief: 노멀 지도 요철, rough: 거칠기(0 매끈~1 거침), rvar: 거칠기의 얼룩, spec: 정면 반사율, metal: 반사에 제 색이 묻는 정도
//   sss: [색, 세기] 빛이 스며 번지는 살결, ruts: 수레바퀴 자국의 반간격(m)
export function grain(mat, { scale = 0.7, stain = 0.35, grain: g = 0.35, crack = 0, bump = 0.6, fuzz = 0, ground = null, relief = 0, rough = 1, rvar = 0.3, spec = 0, metal = 0, sun = 1, sss = null } = {}) {
  const f = (n) => Number(n).toFixed(4), key = ['grain', scale, stain, g, crack, bump, fuzz, !!ground, !!ground?.ruts, relief, rough, rvar, spec, metal, sun, sss].join(), map = ground || relief; if (sss) sss = [new THREE.Color(sss[0]), sss[1]];
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (s) => {
    s.uniforms.gMap = { value: noiseMap() }; if (spec) envUniforms(s.uniforms); if (map) { s.uniforms.gRel = { value: reliefMap() }; s.uniforms.gHQ = U.hq; }
    if (ground) Object.assign(s.uniforms, { gGrass: { value: new THREE.Color(ground.grass) }, gPath: { value: ground.path } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 gP; varying vec3 gN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        gP = (instanceMatrix * vec4(position, 1.)).xyz; gN = mat3(instanceMatrix) * normal;
      #else
        gP = position; gN = normal;
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 gP; varying vec3 gN; uniform sampler2D gMap; ${map ? 'uniform sampler2D gRel; uniform float gHQ; uniform mat3 normalMatrix;' : ''} ${spec ? ENV_GLSL : ''} ${ground ? 'uniform vec3 gGrass; uniform float gPath;' : ''}
      vec3 gBump(vec3 n, vec3 p, float h, float k) { vec3 sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1); vec3 gr = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * n - k * gr); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${ground ? `
      vec2 gR = mat2(.8, .6, -.6, .8) * gP.xz, gS = mat2(.5, -.866, .866, .5) * gP.xz; float gD = clamp(vViewPosition.z / 45., 0., 1.); // 방향과 크기가 다른 결을 섞어 반복이 보이지 않게
      vec4 gA = texture2D(gMap, gP.xz * .031), gC = mix(texture2D(gMap, gR * .19), texture2D(gMap, gS * .071), .35 + .5 * gD), gT = mix(mix(texture2D(gMap, gS * 1.35), texture2D(gMap, gR * .83), .4), vec4(.5), gD * .75);
      float gMix = smoothstep(gPath - 1.5, gPath + 5., abs(gP.x) + (gA.r - .5) * 9. + (gC.r - .5) * 3.) * smoothstep(.22, .62, gA.g * .4 + gC.r * .7 + .12);
      diffuseColor.rgb = mix(diffuseColor.rgb * (.82 + .36 * gC.r), gGrass * (.62 + .7 * gT.g) * (.8 + .4 * gA.r), gMix);
      diffuseColor.rgb *= 1. + (gT.r - .5) * .34 + (gT.g - .5) * .5; diffuseColor.rgb *= mix(1., .72, (1. - gMix) * (1. - gC.b) * .55);
      vec4 gQ1 = vec4(.5, .5, .5, 1.), gQ2 = gQ1; if (gHQ > 0.) { gQ1 = texture2D(gRel, gR * .43); gQ2 = texture2D(gRel, gS * 1.37); } float gFade = clamp(1. - vViewPosition.z / 30., 0., 1.); vec2 gSl = ((gQ1.rg - .5) * mat2(.8, .6, -.6, .8) * 1.25 + (gQ2.rg - .5) * mat2(.5, -.866, .866, .5) * .7) * gFade; float gRgh = mix(.95, .42, smoothstep(.6, .3, gC.r) * (1. - gMix)); // 젖어 다져진 흙은 매끈하고 풀밭은 거칩니다
      diffuseColor.rgb *= mix(1., gQ1.a * .6 + .4, gFade) * mix(1., gQ2.a * .5 + .5, gFade) * mix(.78, 1., smoothstep(.42, .7, gRgh));
      ${ground.ruts ? `{ float wob = (gA.g - .5) * 1.1 + (gC.g - .5) * .3, side = abs(gP.x + wob) - ${f(ground.ruts)}, k = exp(-side * side * 70.) * (.55 + .9 * gC.r) * (1. - gMix) * gFade; gSl.x += -side * 20. * k * sign(gP.x + wob); diffuseColor.rgb *= 1. - .42 * k; gRgh = mix(gRgh, .5, k); }` : ''}` : `
      vec3 gW = pow(abs(gN) + 1e-4, vec3(4.)); gW /= gW.x + gW.y + gW.z; vec3 gQ = gP * ${f(scale)};
      vec4 gT = texture2D(gMap, gQ.zy) * gW.x + texture2D(gMap, gQ.xz) * gW.y + texture2D(gMap, gQ.xy) * gW.z;
      float gD = clamp(vViewPosition.z / 70. - .08, 0., .8), gL = texture2D(gMap, (gP.xy * vec2(1., .8) + gP.z * vec2(.7, .6)) * ${f(scale * 0.17)}).r; gT = mix(gT, vec4(.5, .5, .85, 1.), gD); // 멀리서는 반복 무늬를 지우고 큰 얼룩만 남깁니다
      diffuseColor.rgb *= (1. + (gL - .5) * ${f(stain * 1.3)}) * (1. + (gT.r - .5) * ${f(stain * 2)}) * (1. + (gT.g - .5) * ${f(g * 2)}) * mix(1., .45 + .55 * gT.b, ${f(crack)});
      ${relief ? `vec4 gX = vec4(.5, .5, .5, 1.), gY = gX, gZ = gX; if (gHQ > 0.) { gX = texture2D(gRel, gQ.zy * .8); gY = texture2D(gRel, gQ.xz * .8); gZ = texture2D(gRel, gQ.xy * .8); } float gFade = clamp(1. - vViewPosition.z / 34., 0., 1.); vec3 gTilt = vec3(0., gX.g - .5, gX.r - .5) * gW.x + vec3(gY.r - .5, 0., gY.g - .5) * gW.y + vec3(gZ.r - .5, gZ.g - .5, 0.) * gW.z; float gAO = gX.a * gW.x + gY.a * gW.y + gZ.a * gW.z; diffuseColor.rgb *= mix(1., .35 + .65 * gAO, gFade);` : ''}
      float gRgh = clamp(${f(rough)} + (gT.g - .5) * ${f(rvar)} + (gT.r - .5) * ${f(rvar * 0.8)}, .04, 1.);`}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      ${ground ? 'normal = normalize(normal - normalMatrix * vec3(gSl.x, 0., gSl.y));' : ''} ${relief ? `normal = normalize(normal - normalMatrix * gTilt * ${f(relief)} * gFade);` : ''}
      ${ground ? '' : '{ float gFar = clamp(1. - vViewPosition.z / 26., 0., 1.); if (gFar > 0.) normal = gBump(normal, -vViewPosition, gT.g * .5 + gT.r * .5 + gT.b * ' + f(crack * 0.5) + ', ' + f(bump * 0.03) + ' * gFar); }'}`);
    let end = ''; if (fuzz || spec || sss) end += 'vec3 gV = normalize(vViewPosition); float gNV = clamp(dot(gV, normal), 0., 1.);';
    if (fuzz) end += `outgoingLight += diffuseColor.rgb * reflectedLight.indirectDiffuse * pow(1. - gNV, 3.) * ${f(fuzz)};`;
    if (spec) end += `if (gEnvI > 0.) { vec3 gF0 = mix(vec3(${f(spec)}), diffuseColor.rgb * 1.6, ${f(metal)}), gF = gF0 + (max(vec3(1. - gRgh), gF0) - gF0) * pow(1. - gNV, 5.); // 거칠기에 맞춘 하늘 반사와 해 반짝임
      vec3 gR0 = inverseTransformDirection(reflect(-gV, normal), viewMatrix); outgoingLight += gSky(gR0, sqrt(gRgh)) * gF * gEnvI * (1. - .55 * gRgh);
      #if NUM_DIR_LIGHTS > 0 && ${sun ? 1 : 0}
        vec3 gH = normalize(directionalLights[0].direction + gV); float gA2 = gRgh * gRgh; gA2 *= gA2; float gNH = clamp(dot(normal, gH), 0., 1.), gDn = gNH * gNH * (gA2 - 1.) + 1., gLit = clamp(dot(reflectedLight.directDiffuse, vec3(1.)) / (dot(diffuseColor.rgb * directionalLights[0].color, vec3(.3183)) + 1e-3), 0., 1.); // 그늘에서는 반짝이지 않습니다
        outgoingLight += directionalLights[0].color * gF * min(gA2 / (3.1416 * gDn * gDn + 1e-5), 40.) * gLit * .25;
      #endif
    }`;
    if (sss) end += `
      #if NUM_DIR_LIGHTS > 0
        { vec3 gL = directionalLights[0].direction; float gNL = dot(normal, gL), gWr = clamp((gNL + .4) / 1.4, 0., 1.) - clamp(gNL, 0., 1.) + pow(clamp(dot(-gV, gL), 0., 1.), 4.) * pow(1. - gNV, 2.) * 2.; // 빛이 살을 지나 그늘 쪽으로 번집니다
        outgoingLight += diffuseColor.rgb * directionalLights[0].color * vec3(${f(sss[0].r)}, ${f(sss[0].g)}, ${f(sss[0].b)}) * gWr * ${f(sss[1])} * .3183; }
      #endif`;
    if (end) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{ ${end}\n}\n#include <opaque_fragment>`);
  };
  return mat;
}

// 솔잎 뭉치 (알파로 오려 낸 그림)
export const needles = () => once('needles', () => {
  const [c, g] = canvas(256); g.lineCap = 'round';
  for (let k = 0; k < 11; k++) { // 잔가지마다 바늘잎이 부채처럼 돋습니다
    const a0 = (k / 11) * 6.283 + Math.random() * 0.5, d = 18 + Math.random() * 62, cx = 128 + Math.cos(a0) * d, cy = 128 + Math.sin(a0) * d;
    for (let i = 0; i < 60; i++) {
      const a = a0 + (Math.random() - 0.5) * 3.6, l = 24 + Math.random() * 26, v = 0.55 + Math.random() * 0.45; g.strokeStyle = `rgb(${88 * v + 20},${124 * v + 22},${62 * v + 12})`; g.lineWidth = 1.6 + Math.random() * 1.3;
      g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(cx + Math.cos(a) * l * 0.6, cy + Math.sin(a) * l * 0.6 - 2, cx + Math.cos(a) * l, cy + Math.sin(a) * l); g.stroke();
    }
  }
  return cut(c);
});
export const blades = () => once('blades', () => { // 풀포기
  const [c, g] = canvas(128); g.lineCap = 'round';
  for (let i = 0; i < 34; i++) { const x = 64 + (Math.random() - 0.5) * 46, l = 46 + Math.random() * 74, b = (x - 64) * 0.9 + (Math.random() - 0.5) * 34, v = 0.6 + Math.random() * 0.4, r = g.createLinearGradient(0, 128, 0, 128 - l); r.addColorStop(0, `rgb(${70 * v},${78 * v},${40 * v})`); r.addColorStop(1, `rgb(${172 * v},${176 * v},${98 * v})`); g.strokeStyle = r; g.lineWidth = 2 + Math.random() * 2.2; g.beginPath(); g.moveTo(x, 130); g.quadraticCurveTo(x + b * 0.2, 128 - l * 0.6, x + b, 128 - l); g.stroke(); }
  return cut(c);
});
function cut(c) { // 투명한 곳의 색을 잎 색으로 채우고(캔버스는 투명한 색을 잃으므로 배열로), 멀리서도 잎이 검게 뭉치지 않게 합니다
  const w = c.width, h = c.height, src = c.getContext('2d').getImageData(0, 0, w, h).data, out = new Uint8Array(w * h * 4); let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < src.length; i += 4) if (src[i + 3] > 200) { r += src[i]; g += src[i + 1]; b += src[i + 2]; n++; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = (y * w + x) * 4, o = ((h - 1 - y) * w + x) * 4, solid = src[a + 3] > 60; out[o] = solid ? src[a] : r / n; out[o + 1] = solid ? src[a + 1] : g / n; out[o + 2] = solid ? src[a + 2] : b / n; out[o + 3] = src[a + 3]; }
  const t = new THREE.DataTexture(out, w, h); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export const leafMat = (kind) => once('leaf' + kind, () => { // 잎은 뒤집힌 면도 같은 빛을 받습니다
  const m = new THREE.MeshLambertMaterial({ map: kind === 'grass' ? blades() : needles(), vertexColors: kind !== 'grass', alphaTest: 0.42, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;').replace('#include <opaque_fragment>', `
#if NUM_DIR_LIGHTS > 0
{ vec3 gV = normalize(vViewPosition), gL = directionalLights[0].direction; float gB = pow(clamp(dot(-gV, normalize(gL + normal * .35)), 0., 1.), 3.) * .9 + clamp(-dot(normal, gL), 0., 1.) * .35; outgoingLight += diffuseColor.rgb * vec3(1.15, 1.25, .55) * directionalLights[0].color * gB * .3183; }
#endif
#include <opaque_fragment>`); }; return m;
});

// 그림 카드 여러 장을 한 도형으로 합칩니다. cards: [{ p, n(빛 받는 방향), size, rot, color }]
export function cards(list) {
  const P = [], N = [], U = [], C = [], I = [], x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  for (const k of list) {
    q.setFromEuler(e.set(...k.rot)); x.set(k.size, 0, 0).applyQuaternion(q); y.set(0, k.size, 0).applyQuaternion(q); z.set(...k.n).normalize(); c.set(k.color); const b = P.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(k.p[0] + x.x * (u - 0.5) + y.x * (v - 0.5), k.p[1] + x.y * (u - 0.5) + y.y * (v - 0.5), k.p[2] + x.z * (u - 0.5) + y.z * (v - 0.5)); N.push(z.x, z.y, z.z); U.push(u, v); C.push(c.r, c.g, c.b); }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); g.setIndex(I); return g;
}

// 모서리를 깎은 돌 (앞면만 다듬은 상자, 크기 1). 상자와 비슷한 삼각형 수로 훨씬 자연스럽습니다
export const chiseled = () => {
  const a = 0.5, b = 0.455, z0 = -0.5, z1 = 0.36, z2 = 0.5, P = [], quad = (...v) => { const [p, q, r, s] = v; P.push(...p, ...q, ...r, ...p, ...r, ...s); };
  const ring = (m, z) => [[-m, -m, z], [m, -m, z], [m, m, z], [-m, m, z]], A = ring(a, z0), B = ring(a, z1), D = ring(b, z2);
  quad(...D); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(B[i], B[j], D[j], D[i]); quad(A[i], A[j], B[j], B[i]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
};
