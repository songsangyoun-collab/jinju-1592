// 그래픽 파이프라인: 하늘 환경맵, 물 반사, 빛줄기, 접지 음영, 떠다니는 먼지, 모션 블러, 색 보정, 품질 자동 조절
// 모든 그림은 코드로 만들고 처음 한 번만 만들어 다시 씁니다. 매 프레임 도는 함수는 객체를 새로 만들지 않습니다.
import * as THREE from 'three';

// ── 색 보정 ── 내장 ACES 뒤에 그늘은 차갑게, 밝은 곳은 따뜻하게. 화면을 한 번 더 그리지 않습니다
{ const k = 'color = ACESOutputMat * color;\n\treturn saturate( color );', c = THREE.ShaderChunk;
  if (c.tonemapping_pars_fragment.includes(k)) c.tonemapping_pars_fragment = c.tonemapping_pars_fragment.replace(k, `color = saturate( ACESOutputMat * color );
	float gradeL = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
	color = mix( vec3( gradeL ), color, 1.05 ) * mix( vec3( 0.955, 0.99, 1.05 ), vec3( 1.025, 1.0, 0.965 ), smoothstep( 0.0, 0.6, gradeL ) );
	return saturate( color );`); else console.warn('색 보정을 넣을 자리를 찾지 못했습니다'); }

// 모든 재질이 함께 쓰는 값. gEnvI 가 0 이면 셰이더가 반사 계산을 건너뜁니다
export const U = { env: { value: null }, envI: { value: 0 }, hq: { value: 1 }, yaw: { value: new THREE.Vector2(1, 0) }, refl: { value: null }, reflK: { value: 0 }, reflM: { value: new THREE.Matrix4() } };
export const ENV_GLSL = `uniform sampler2D gEnv; uniform float gEnvI; uniform vec2 gYaw;
vec3 gSky(vec3 d, float r) { d.xz = vec2(gYaw.x * d.x - gYaw.y * d.z, gYaw.y * d.x + gYaw.x * d.z); return textureLod(gEnv, vec2(atan(d.z, d.x) * .15915494 + .5, 1. - acos(clamp(d.y, -1., 1.)) * .31830989), r * 6.).rgb; }`;
export const envUniforms = (u) => Object.assign(u, { gEnv: U.env, gEnvI: U.envI, gYaw: U.yaw });

let R = null; const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadGeo = new THREE.PlaneGeometry(2, 2);
export const setRenderer = (r) => { R = r; r.domElement.addEventListener('webglcontextrestored', () => { baked.clear(); Drift.t = 0; }); };
const quadVert = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }';

// ── 하늘 환경맵 (HDR) ── 하늘 셰이더를 파노라마로 한 번 구워 거칠기에 따라 흐린 단계(밉맵)를 골라 씁니다
const baked = new Map();
export function bakeSky(key, glsl, uniforms, ground) {
  if (!R) return null; let t = baked.get(key);
  if (!t) {
    t = new THREE.WebGLRenderTarget(256, 128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, wrapS: THREE.RepeatWrapping });
    const m = new THREE.ShaderMaterial({ uniforms: { ...uniforms, soil: { value: ground } }, depthTest: false, depthWrite: false, vertexShader: quadVert,
      fragmentShader: `varying vec2 u; uniform vec3 soil; ${glsl}\nvoid main() { float a = (u.x - .5) * 6.2831853, h = (1. - u.y) * 3.14159265; vec3 n = vec3(cos(a) * sin(h), cos(h), sin(a) * sin(h)); vec3 c = skyColor(normalize(vec3(n.x, max(n.y, 0.), n.z))); gl_FragColor = vec4(min(mix(c, soil * .45, smoothstep(.02, -.12, n.y)), vec3(24.)), 1.); }` });
    const mesh = new THREE.Mesh(quadGeo, m), xr = R.xr.enabled, was = R.getRenderTarget(), sm = R.shadowMap.autoUpdate; mesh.frustumCulled = false;
    R.xr.enabled = false; R.shadowMap.autoUpdate = false; R.setRenderTarget(t); R.render(mesh, quadCam); R.setRenderTarget(was); R.xr.enabled = xr; R.shadowMap.autoUpdate = sm; m.dispose(); baked.set(key, t);
  }
  return t.texture;
}

// ── 물 반사 ── 수면 아래에서 올려다본 장면을 절반 크기로 그립니다. 헤드셋·카드보드에서는 눈마다 두 번 더 그려야 해서 항상 끄고 하늘 반사로 대신합니다
const plane = new THREE.Plane(), nrm = new THREE.Vector3(), at = new THREE.Vector3(), cam = new THREE.Vector3(), look = new THREE.Vector3(), view = new THREE.Vector3(), rot = new THREE.Matrix4(), clip = new THREE.Vector4(), qq = new THREE.Vector4(), size = new THREE.Vector2(), mirror = new THREE.PerspectiveCamera();
export class Mirror {
  static target = null;
  static render(stage, water, hide) {
    const cam0 = stage.camera, scene = stage.scene; at.setFromMatrixPosition(water.matrixWorld); cam.setFromMatrixPosition(cam0.matrixWorld); if (cam.y <= at.y + 0.02 || !shown(water)) { U.reflK.value = 0; return; }
    R.getDrawingBufferSize(size); const w = Math.min(1024, Math.round(size.x * 0.5)), h = Math.round((w * size.y) / size.x); let t = Mirror.target;
    if (!t) t = Mirror.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 0 }); else if (t.width !== w || t.height !== h) t.setSize(w, h);
    nrm.set(0, 1, 0); view.copy(cam); view.y = 2 * at.y - cam.y; rot.extractRotation(cam0.matrixWorld); look.set(0, 0, -1).applyMatrix4(rot).add(cam); look.y = 2 * at.y - look.y;
    mirror.position.copy(view); mirror.up.set(0, 1, 0).applyMatrix4(rot); mirror.up.y *= -1; mirror.lookAt(look); mirror.far = cam0.far; mirror.updateMatrixWorld(); mirror.projectionMatrix.copy(cam0.projectionMatrix);
    U.reflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
    // 수면 아래 물체가 비치지 않게 가까운 자르기 면을 수면에 맞춥니다
    plane.setFromNormalAndCoplanarPoint(nrm, at).applyMatrix4(mirror.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const p = mirror.projectionMatrix.elements;
    qq.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]); clip.multiplyScalar(2 / clip.dot(qq)); p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w;
    for (const o of hide) { o.userData.was = o.visible; o.visible = false; } water.visible = false; const sm = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; U.reflK.value = 0;
    R.setRenderTarget(t); R.clear(); R.render(scene, mirror); R.setRenderTarget(null); R.shadowMap.autoUpdate = sm; water.visible = true; for (const o of hide) o.visible = o.userData.was; U.refl.value = t.texture; U.reflK.value = 0.85;
  }
}
const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };

// ── 빛줄기 ── 해를 향한 반투명 원뿔. [x, y, z, 바닥 반지름, 길이, 세기]
export function lightShafts(list, dir, color = '#ffe2b0') {
  const geo = new THREE.CylinderGeometry(0.42, 1, 1, 20, 1, true).translate(0, 0.5, 0), mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) }, t: { value: 0 }, k: { value: 1 } },
    vertexShader: 'varying float h, a, e; varying vec3 w; attribute float power; void main() { h = position.y; a = power; vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.); w = p.xyz; vec3 n = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * vec3(normal.x, 0., normal.z)); vec3 v = cameraPosition - p.xyz; e = abs(dot(n, normalize(v))) * smoothstep(.4, 2.2, length(v)); gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: 'varying float h, a, e; varying vec3 w; uniform vec3 c; uniform float t, k; void main() { float d = .82 + .18 * sin(w.x * 2.1 + w.z * 1.7 + t * .5) * sin(w.y * 1.3 - t * .33); gl_FragColor = vec4(c * d, k * a * pow(e, 1.8) * smoothstep(0., .16, h) * (1. - smoothstep(.45, 1., h)));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }); mat.userData.own = true;
  const m = new THREE.InstancedMesh(geo, mat, list.length), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize()), M = new THREE.Matrix4(), P = new Float32Array(list.length);
  list.forEach(([x, y, z, r, len, power = 0.2], i) => { m.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(r, len, r))); P[i] = power; }); geo.setAttribute('power', new THREE.InstancedBufferAttribute(P, 1));
  m.frustumCulled = false; m.renderOrder = 4; m.userData.flat = true; m.userData.tier = 2; m.want = 1; m.tick = (dt) => { const u = mat.uniforms; u.t.value += dt; u.k.value += (m.want - u.k.value) * Math.min(1, dt * 0.8); }; return m;
}

// ── 접지 음영 ── 물건이 바닥에 닿는 곳의 어둠. [x, y, z, 가로, 세로, 돌림]
let spotTex = null; const aoTex = () => { if (spotTex) return spotTex; const n = 64, d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = Math.abs((x + 0.5) / n - 0.5) * 2, v = Math.abs((y + 0.5) / n - 0.5) * 2, r = Math.pow(u ** 3 + v ** 3, 1 / 3), a = Math.pow(Math.max(0, 1 - r), 1.35); d[(y * n + x) * 4 + 3] = Math.min(255, a * 300); } spotTex = new THREE.DataTexture(d, n, n); spotTex.magFilter = spotTex.minFilter = THREE.LinearFilter; spotTex.needsUpdate = true; return spotTex; };
let aoMat = null; const aoGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); aoGeo.userData.shared = true;
export function contacts(list) {
  aoMat ||= new THREE.MeshBasicMaterial({ map: aoTex(), color: '#1a140d', transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const m = new THREE.InstancedMesh(aoGeo, aoMat, list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  list.forEach(([x, y, z, w, d, ry = 0], i) => m.setMatrixAt(i, M.compose(new THREE.Vector3(x, y + 0.014, z), q.setFromEuler(e.set(0, ry, 0)), new THREE.Vector3(w, 1, d)))); m.renderOrder = 1; m.userData.flat = true; return m;
}

// ── 공기 중의 먼지·재·홀씨 ── 움직임을 모두 그래픽 칩에서 계산해 CPU 를 쓰지 않습니다
export class Drift extends THREE.Points {
  constructor(n = 360, { color = '#fff3d8', size = 0.018, fall = 0.05, wind = 0.12, alpha = 0.5, box = [16, 6, 16] } = {}) {
    const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p[i * 3] = Math.random(); p[i * 3 + 1] = Math.random(); p[i * 3 + 2] = Math.random(); s[i] = Math.random(); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, c: { value: new THREE.Color(color) }, k: { value: new THREE.Vector4(size, fall, wind, alpha) }, b: { value: new THREE.Vector3(...box) }, vh: { value: 900 } },
      vertexShader: 'attribute float seed; uniform float t, vh; uniform vec4 k; uniform vec3 b; varying float a; void main() { vec3 q = position; q.y = fract(q.y - t * k.y * (.6 + seed) / b.y); q.x = fract(q.x + t * k.z * (.5 + seed) / b.x + sin(t * .4 + seed * 40.) * .02); q.z = fract(q.z + cos(t * .3 + seed * 60.) * .02); vec3 f = abs(q - .5) * 2.; a = (1. - f.x * f.x) * (1. - f.y * f.y) * (1. - f.z * f.z) * (.6 + .4 * sin(t * 1.7 + seed * 90.)); vec4 v = viewMatrix * modelMatrix * vec4((q - vec3(.5, 0., .5)) * b + vec3(0., 0., -2.5), 1.); a *= smoothstep(.35, 1.2, -v.z); gl_Position = projectionMatrix * v; gl_PointSize = min(24., k.x * (.6 + seed) * projectionMatrix[1][1] * vh * .5 / max(.2, -v.z)); }',
      fragmentShader: 'uniform vec3 c; uniform vec4 k; varying float a; void main() { float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; gl_FragColor = vec4(c, a * k.w * (1. - d * d));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    m.userData.own = true; super(g, m); this.frustumCulled = false; this.renderOrder = 5; this.userData.tier = 1; this.onBeforeRender = (r) => { m.uniforms.vh.value = r.xr.isPresenting ? r.xr.getBaseLayer()?.framebufferHeight || r.xr.getBaseLayer()?.textureHeight || 1700 : r.domElement.height; };
  }
  tick(dt) { this.material.uniforms.t.value += dt; }
}

// ── 모션 블러 (PC 화면 전용) ── 시점이 빠르게 돌 때 지난 화면을 가장자리에 옅게 겹칩니다. 헤드셋에서는 쓰지 않습니다
const org = new THREE.Vector2();
export class Trail {
  constructor() {
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { p: { value: null }, k: { value: 0 } }, vertexShader: quadVert, fragmentShader: 'varying vec2 u; uniform sampler2D p; uniform float k; void main() { float d = length((u - .5) * vec2(1.15, 1.)) * 2.; gl_FragColor = vec4(texture2D(p, mix(u, vec2(.5), .006 * k)).rgb, k * (.25 + .75 * smoothstep(.25, 1.05, d))); }' });
    this.quad = new THREE.Mesh(quadGeo, this.mat); this.quad.frustumCulled = false; this.k = 0; this.have = false; this.yaw = this.pitch = 0;
  }
  render(look, dt, strength) {
    const v = Math.hypot(look.yaw - this.yaw, look.pitch - this.pitch) / Math.max(dt, 0.004); this.yaw = look.yaw; this.pitch = look.pitch; const want = strength * Math.min(1, Math.max(0, v - 0.25) / 1.6); this.k += (want - this.k) * Math.min(1, dt * 14);
    if (this.k < 0.01) { this.have = false; return; } R.getDrawingBufferSize(size);
    if (!this.tex || this.tex.image.width !== size.x || this.tex.image.height !== size.y) { this.tex?.dispose(); this.tex = new THREE.FramebufferTexture(size.x, size.y); this.mat.uniforms.p.value = this.tex; this.have = false; }
    if (this.have) { this.mat.uniforms.k.value = Math.min(0.85, this.k); const a = R.autoClear, s = R.shadowMap.autoUpdate; R.autoClear = R.shadowMap.autoUpdate = false; R.render(this.quad, quadCam); R.autoClear = a; R.shadowMap.autoUpdate = s; }
    R.copyFramebufferToTexture(this.tex, org); this.have = true;
  }
}

// ── 헤드셋 이동 가림막 ── 스틱으로 장면을 옮길 때만 시야 가장자리를 좁히고 옅은 속도선을 그립니다 (고개를 돌릴 때는 나타나지 않습니다)
export class Rush {
  constructor(camera) {
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide, uniforms: { k: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec3 d; uniform float k, t; void main() { vec3 n = normalize(d); float r = acos(clamp(-n.z, -1., 1.)), a = atan(n.y, n.x), e = smoothstep(mix(1.1, .52, k), mix(1.35, .95, k), r); float s = pow(max(0., sin(a * 46. + sin(a * 13.) * 3.)), 14.) * step(.5, fract(r * 1.6 - t * 1.7 + sin(a * 23.) * .5)); gl_FragColor = vec4(vec3(.62, .7, .8) * s * .35, e * k * .82); }' });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), this.mat); this.mesh.renderOrder = 890; this.mesh.visible = false; this.mesh.frustumCulled = false; camera.add(this.mesh); this.want = 0;
  }
  update(dt) { const u = this.mat.uniforms; u.k.value += (this.want - u.k.value) * Math.min(1, dt * 7); u.t.value += dt; this.want = 0; this.mesh.visible = u.k.value > 0.01; }
}

// ── 화질 ── 고른 값은 이 기기에 저장합니다. level: auto(기기에 맞춤) · high · low
const KEY = 'jinju-quality';
export const quality = { level: 'auto', reflect: true, blur: 0.3 };
try { const q = JSON.parse(localStorage.getItem(KEY)) || {}; for (const k in quality) if (typeof q[k] === typeof quality[k]) quality[k] = q[k]; } catch { /* 저장이 막힌 곳 */ }
export const saveQuality = () => { try { localStorage.setItem(KEY, JSON.stringify(quality)); } catch { /* 저장이 막힌 곳 */ } };
