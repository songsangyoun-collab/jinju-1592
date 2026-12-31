// 1592년 진주성의 풍경: 하늘, 땅, 강, 산, 성벽, 공북문, 촉석루, 의암, 소품
import * as THREE from 'three';
import { mergeVertices } from '../vendor/three/BufferGeometryUtils.js';
import { Kit, paint, paintFlat, rock, glow, rand, pick } from './kit.js';
import { ENV_GLSL, U, bakeSky, contacts, envUniforms } from './gfx.js';
import { cards, chiseled, grain, leafMat, noiseMap } from './surface.js';

const PI = Math.PI;
const STONE = ['#8d8776', '#9b9584', '#7f7a6b', '#a39c89', '#8a8573'];
const RED = '#7f4639', GREEN = '#45695d', TILE = '#3d4247';

// ── 시간대별 분위기 ──
export const MOODS = {
  day:   { top: '#4d86b8', bottom: '#dfe6dc', sun: '#fff1cf', hemi: '#dbe8f2', ground: '#8d8161', hemiI: 1.7, sunI: 2.3, dir: [0.5, 0.8, 0.45], stars: 0, cloud: 0.5, disc: 9 },
  war:   { top: '#4b4450', bottom: '#cf8a63', sun: '#ffd0a4', hemi: '#dcc6bd', ground: '#6e5b50', hemiI: 1.95, sunI: 2.2, dir: [-0.6, 0.38, 0.5], stars: 0, cloud: 0.85, disc: 4 },
  battle:{ top: '#5d6f82', bottom: '#dcc09a', sun: '#ffe0ae', hemi: '#d8d2c8', ground: '#75664c', hemiI: 1.6, sunI: 2.1, dir: [0.7, 0.55, 0.4], stars: 0, cloud: 0.8, disc: 7 },
  dusk:  { top: '#2b2f55', bottom: '#dd8a63', sun: '#ffb27d', hemi: '#b9a3bd', ground: '#7a625a', hemiI: 1.9, sunI: 1.5, dir: [-0.7, 0.3, -0.4], stars: 0.35, cloud: 0.6, disc: 6 },
  night: { top: '#0a1128', bottom: '#2f4468', sun: '#b9cdf5', hemi: '#7f95c4', ground: '#262b3d', hemiI: 1.35, sunI: 1.25, dir: [0.35, 0.6, 0.55], stars: 1, cloud: 0.3, disc: 0 },
};

const skyVert = 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }';
const skyColor = `uniform vec3 top,bottom,sun,dir; uniform float stars,cloud,t,disc; uniform sampler2D gMap;
float h(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
vec3 skyColor(vec3 n){ float y=max(n.y,0.); vec3 c=mix(bottom,top,pow(min(y*1.25,1.),.62));
 float s=max(dot(n,normalize(dir)),0.);
 if(stars>.01){ vec3 q=n*120., b=floor(q); float r=h(b), a=smoothstep(.34,.0,length(q-b-.5))*step(.972,r)*(.35+.65*h(b+7.)); c+=vec3(.95,.97,1.)*a*stars*smoothstep(.03,.35,n.y)*1.3; }
 // 구름: 하늘에 펼친 잡음 두 겹
 vec2 p=n.xz/(n.y+.16); float a=textureLod(gMap,p*.075+vec2(t*.0011,0.),0.).r*.62+textureLod(gMap,p*.21-vec2(0.,t*.0016),1.).r*.28+textureLod(gMap,p*.6,2.).g*.1;
 float k=smoothstep(.66-cloud*.24,.92-cloud*.18,a)*smoothstep(.02,.22,n.y), lit=clamp(1.35-a*1.2,0.,1.);
 vec3 cc=mix(mix(top,bottom,.45)*.82,mix(bottom,sun,.55)*1.08,lit); c=mix(c,cc,k*(.35+.5*cloud));
 c+=sun*(pow(s,900.)*1.4*(1.-k*.8)+pow(s,14.)*.16+pow(s,90.)*.12+smoothstep(.99976,.99988,s)*disc*(1.-k*.85)); // 해 원반은 화면 밝기를 넘는 값(HDR)
 return c; }`;
const skyFrag = `varying vec3 d; ${skyColor}
void main(){ gl_FragColor=vec4(skyColor(normalize(d)),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

export class Sky {
  constructor(scene, env, mood) {
    this.scene = scene;
    const u = { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, sun: { value: new THREE.Color() }, dir: { value: new THREE.Vector3() }, stars: { value: 0 }, cloud: { value: 0 }, disc: { value: 0 }, t: { value: 0 }, gMap: { value: noiseMap() } }; this.u = u;
    this.mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false, fog: false });
    this.mat.userData.own = true;
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), this.mat); this.dome.renderOrder = -10;
    env.add(this.dome);
    this.hemi = new THREE.HemisphereLight(); this.sun = new THREE.DirectionalLight(); this.focus = this.sun.target; // 그림자가 또렷한 구역의 가운데
    const s = this.sun.shadow; s.mapSize.set(2048, 2048); Object.assign(s.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 110 }); s.bias = -0.0005; s.normalBias = 0.03; s.radius = 2.4; this.dir = new THREE.Vector3(); this.yaw = 0; this.envK = 1;
    this.fog = new THREE.Fog('#fff', 45, 330);
    this.cur = null; this.set(mood);
  }
  lights() { return [this.hemi, this.sun, this.focus]; }
  shine() { this.sun.position.copy(this.dir).applyAxisAngle(UP, this.yaw).multiplyScalar(50).add(this.focus.position); } // 장면을 돌리면 햇빛도 하늘의 해와 함께 돕니다
  turn(yaw) { if (yaw === this.yaw) return; this.yaw = yaw; U.yaw.value.set(Math.cos(yaw), Math.sin(yaw)); this.shine(); }
  read(m) { return { top: new THREE.Color(m.top), bottom: new THREE.Color(m.bottom), sun: new THREE.Color(m.sun), hemi: new THREE.Color(m.hemi), ground: new THREE.Color(m.ground), hemiI: m.hemiI, sunI: m.sunI, stars: m.stars, cloud: m.cloud, disc: m.disc, dir: new THREE.Vector3(...m.dir).normalize() }; }
  bake(name) { const m = this.read(MOODS[name]), u = { t: { value: 0 }, gMap: this.u.gMap }; for (const n of ['top', 'bottom', 'sun', 'dir', 'stars', 'cloud', 'disc']) u[n] = { value: n === 'stars' ? 0 : m[n] }; return bakeSky(name, skyColor, u, m.ground); }
  set(name) { this.name = name; this.cur = this.read(MOODS[name]); this.to = null; this.apply(this.cur); U.env.value = this.bake(name); }
  fade(name, sec = 4) { this.name = name; this.from = this.cur; this.cur = this.read(MOODS[name]); this.to = this.read(MOODS[name]); this.k = 0; this.sec = sec; this.next = this.bake(name); }
  update(dt) {
    this.u.t.value += dt; if (!this.to) return;
    const k = (this.k = Math.min(1, this.k + dt / this.sec)), a = this.from, b = this.to, o = this.cur;
    for (const n in b) if (typeof b[n] === 'number') o[n] = a[n] + (b[n] - a[n]) * k; else o[n].copy(a[n]).lerp(b[n], k);
    this.envK = Math.abs(k * 2 - 1); if (k >= 0.5) U.env.value = this.next; // 반사는 잠깐 옅어졌다가 새 하늘로 바뀝니다
    this.apply(o); if (k === 1) this.to = null;
  }
  apply(m) {
    const u = this.mat.uniforms;
    u.top.value.copy(m.top); u.bottom.value.copy(m.bottom); u.sun.value.copy(m.sun); u.dir.value.copy(m.dir); u.stars.value = m.stars; u.cloud.value = m.cloud; u.disc.value = m.disc;
    this.hemi.color.copy(m.hemi); this.hemi.groundColor.copy(m.ground); this.hemi.intensity = m.hemiI;
    this.sun.color.copy(m.sun); this.sun.intensity = m.sunI; this.dir.copy(m.dir); this.shine();
    this.fog.color.copy(m.bottom);
  }
}
const UP = new THREE.Vector3(0, 1, 0);

// ── 땅과 산 ──
export function ground({ color = '#9a8a67', color2 = '#7d8656', r = 330, path = 5, grass = 1700, ruts = 0 } = {}) {
  const G = new THREE.Group(), mat = grain(new THREE.MeshLambertMaterial({ color }), { bump: 1.4, ground: { grass: color2, path, ruts } }); mat.userData.own = true;
  const base = new THREE.Mesh(new THREE.CircleGeometry(r, 64).rotateX(-PI / 2), mat); base.userData.flat = true; G.add(base);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  const tuft = cards([0, 1, 2].map((i) => ({ p: [0, 0.5, 0], n: [0, 1, 0.25], size: 1, rot: [0, (i * PI) / 3, 0], color: '#fff' })));
  const T = new THREE.InstancedMesh(tuft, leafMat('grass'), grass); // 풀포기
  for (let i = 0; i < grass; i++) { const a = rand(0, PI * 2), d = path + 1 + Math.pow(Math.random(), 1.6) * 34, x = Math.sin(a) < 0 ? -d : d, z = rand(-42, 26), s = rand(0.09, 0.26) * (Math.random() < 0.1 ? 1.7 : 1); T.setMatrixAt(i, M.compose(new THREE.Vector3(x + rand(-0.8, 0.8), -0.02, z), q.setFromEuler(e.set(rand(-0.12, 0.12), a * 3, 0)), new THREE.Vector3(s * 1.25, s, s * 1.25))); T.setColorAt(i, c.set(color2).lerp(new THREE.Color('#ffffff'), 0.45).multiplyScalar(rand(0.75, 1.15))); }
  T.userData.flat = true; T.frustumCulled = false; G.add(T);
  const S = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), stoneMat, 150); // 잔돌
  for (let i = 0; i < 150; i++) { const s = rand(0.012, 0.045); S.setMatrixAt(i, M.compose(new THREE.Vector3(rand(-1, 1) * (path + 5), 0, rand(-20, 10)), q.setFromEuler(e.set(0, rand(0, 6), 0)), new THREE.Vector3(s * 1.5, s * 0.8, s))); S.setColorAt(i, c.set(pick(STONE))); }
  S.userData.flat = true; S.frustumCulled = false; G.add(S); return G;
}

export function mountains({ color = '#56695c', r = 250, from = 0, to = PI * 2, h = 46 } = {}) { // 겹겹이 물러나는 산줄기
  const P = [], C = [], I = [], full = to - from > 6.2, A = Math.round(((to - from) / (PI * 2)) * 260), R = 10, base = new THREE.Color(color), c = new THREE.Color();
  for (const [far, tall] of [[1.22, 1], [0.86, 0.5]]) {
    const w = [[3, 0.5], [7, 0.3], [13, 0.2], [29, 0.1], [61, 0.05]].map(([f, a]) => [f, a, rand(0, 6.28)]), off = P.length / 3, spur = rand(0, 6);
    for (let i = 0; i <= A; i++) {
      const a = from + (i / A) * (to - from), aa = full && i === A ? from : a, edge = full ? 1 : Math.min(1, i / 14, (A - i) / 14); let top = 0; for (const [f, k, p] of w) top += k * (1 - Math.abs(Math.sin((aa * f) / 1 + p)));
      for (let j = 0; j <= R; j++) {
        const t = j / R, prof = t < 0.6 ? Math.pow(t / 0.6, 1.25) : 1 - Math.pow((t - 0.6) / 0.4, 1.6), s = Math.abs(Math.sin(aa * 41 + Math.sin(t * 4 + spur) * 1.2 + spur)), hh = h * tall * (0.18 + top) * prof * (1 - (1 - prof) * 0.55 * s) * edge, d = r * far * (0.84 + t * 0.32);
        P.push(Math.sin(a) * d, hh - 3, -Math.cos(a) * d); c.copy(base).multiplyScalar(0.78 + 0.3 * prof - 0.16 * s * (1 - prof)); C.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < A; i++) for (let j = 0; j < R; j++) { const a = off + i * (R + 1) + j, b = a + R + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
  const m = new THREE.Mesh(g, hillMat); m.userData.flat = true; return m;
}
const hillMat = grain(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { scale: 0.028, stain: 0.3, grain: 0.4, bump: 0 });

const pines = []; function pine(n) { // 휘어 오르는 붉은 줄기와 층층이 퍼진 솔잎
  if (pines[n]) return pines[n]; const k = new Kit(), leaves = [], dir = rand(0, 6.28), lean = rand(0.3, 0.8), H = 3.3 + n * 0.45, N = 7, ph = rand(0, 6), at = (t) => [Math.cos(dir) * lean * t * t + Math.sin(t * 5 + ph) * 0.13, H * t, Math.sin(dir) * lean * t * t + Math.cos(t * 4 + ph) * 0.11], rad = (t) => 0.19 - 0.13 * t;
  for (let i = 0; i < N; i++) k.beam(at(i / N), at((i + 1.08) / N), rad((i + 1) / N), new THREE.Color('#4b3c32').lerp(new THREE.Color('#8f5a40'), THREE.MathUtils.smoothstep(i / N, 0.15, 0.75)), { w2: rad(i / N), seg: 9, shade: 0 });
  for (let i = 0; i < 5; i++) { const a = dir + i * 1.26 + rand(-0.3, 0.3); k.beam(at(0), [Math.cos(a) * 0.42, -0.12, Math.sin(a) * 0.42], 0.03, '#4b3c32', { w2: 0.1, seg: 6, shade: 0 }); } // 뿌리
  for (let i = 0; i < 7; i++) {
    const t = i === 6 ? 1 : 0.5 + i * 0.085, a = ph + i * 2.4, reach = i === 6 ? 0.1 : rand(0.95, 1.6) * (1.25 - t * 0.55), b = at(t), c = [b[0] + Math.cos(a) * reach, b[1] + rand(0.12, 0.4), b[2] + Math.sin(a) * reach], R = rand(0.72, 1.02); k.beam(b, c, 0.022, '#805039', { w2: 0.055, seg: 6, shade: 0 });
    for (let j = 0; j < 30; j++) { const u = rand(0, 6.28), v = Math.sqrt(Math.random()), up = rand(-0.12, 0.3) * (1.1 - v), n = [Math.cos(u) * v * 0.7, 0.55 + up, Math.sin(u) * v * 0.7], l = 0.5 + 0.5 * Math.min(1, Math.max(0, (up + 0.14) / 0.36)); leaves.push({ p: [c[0] + Math.cos(u) * v * R, c[1] + up * R + 0.05, c[2] + Math.sin(u) * v * R], n, size: rand(0.55, 0.85), rot: [rand(-1.25, -0.15), rand(0, 6.28), rand(0, 6.28)], color: new THREE.Color(l, l, l * 0.95) }); }
  }
  const wood = k.geometry(), leaf = cards(leaves); wood.userData.shared = leaf.userData.shared = true; return (pines[n] = { wood, leaf });
}
export function trees(spots) { // [x, z, 크기, 높이]
  const G = new THREE.Group(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
  for (let n = 0; n < 2; n++) {
    const own = spots.filter((_, i) => i % 2 === n); if (!own.length) continue; const { wood, leaf } = pine(n), a = new THREE.InstancedMesh(wood, paint, own.length), b = new THREE.InstancedMesh(leaf, leafMat('pine'), own.length);
    own.forEach(([x, z, s = 1, y = 0], i) => { M.compose(P.set(x, y, z), q.setFromAxisAngle(UP, rand(0, 6.28)), S.set(s * rand(0.92, 1.08), s * rand(0.92, 1.1), s * rand(0.92, 1.08))); a.setMatrixAt(i, M); b.setMatrixAt(i, M); }); G.add(a, b);
  }
  G.add(contacts(spots.map(([x, z, s = 1, y = 0]) => [x, y, z, 2.4 * s, 2.4 * s]))); return G;
}
// 바위: 울퉁불퉁한 덩어리 하나를 크기·방향·색만 달리해 찍어 냅니다. [x, y, z, [가로, 높이, 세로], [기울기], 색]
let lump = null; export function boulders(list) {
  if (!lump) { let g = new THREE.IcosahedronGeometry(1, 3); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4); const p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const r = 1 + Math.sin(v.x * 3.1 + v.y * 2.3) * 0.1 + Math.sin(v.z * 4.7 - v.x * 2.2) * 0.08 + Math.sin(v.y * 7.9 + v.z * 5.3) * 0.045 - Math.pow(Math.abs(Math.sin(v.x * 2.7 + v.z * 3.3 - v.y * 1.9)), 10) * 0.09; p.setXYZ(i, v.x * r, v.y * r, v.z * r); } g.computeVertexNormals(); lump = new Kit().add(g, '#ffffff', { shade: 0.45 }).geometry(); lump.userData.shared = true; }
  const m = new THREE.InstancedMesh(lump, rock, list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(), P = new THREE.Vector3(), S = new THREE.Vector3();
  list.forEach(([x, y, z, s, r, color], i) => { m.setMatrixAt(i, M.compose(P.set(x, y, z), q.setFromEuler(e.set(...r)), S.set(...s))); m.setColorAt(i, c.set(color).multiplyScalar(rand(0.86, 1.12))); }); return m;
}

// ── 남강 ──
export function river({ w = 300, d = 90, tint = '#3e6a78', fog, dark = false, sun = [0.22, 0.34, -0.92] } = {}) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { t: { value: 0 }, c: { value: new THREE.Color(tint) }, s: { value: new THREE.Color(dark ? '#b8cdf5' : '#ffdcae') }, f: { value: fog ? fog.color : new THREE.Color(tint) }, l: { value: new THREE.Vector3(...sun).normalize() }, gMap: { value: noiseMap() }, gRefl: U.refl, gReflK: U.reflK, gReflM: U.reflM, ...envUniforms({}) },
    vertexShader: 'varying vec3 w, L; varying float z; uniform vec3 l; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; L=normalize(mat3(modelMatrix)*l); vec4 v=viewMatrix*p; z=-v.z; gl_Position=projectionMatrix*v; }',
    fragmentShader: `varying vec3 w, L; varying float z; uniform float t; uniform vec3 c,s,f; uniform sampler2D gMap, gRefl; uniform float gReflK; uniform mat4 gReflM; ${ENV_GLSL}
      vec2 r(vec2 p){ return texture2D(gMap,p).rg-.5; }
      void main(){ vec2 a=r(w.xz*vec2(.022,.05)+vec2(t*.006,t*.004)), b=r(w.xz*vec2(.09,.17)-vec2(t*.013,t*.009)), e=r(w.xz*vec2(.31,.52)+vec2(-t*.02,t*.031));
      float far=smoothstep(8.,150.,z); vec3 n=normalize(vec3((a+b*.8+e*.55)*mix(.55,.16,far),1.).xzy), v=normalize(cameraPosition-w);
      float fr=.03+.97*pow(1.-max(dot(n,v),0.),5.); vec3 q=reflect(-v,n); // 물에 비친 하늘
      vec3 sky=mix(f*1.04,c*1.15,clamp(q.y*1.6,0.,1.)); if(gEnvI>0.) sky=mix(sky,gSky(normalize(vec3(q.x,abs(q.y)+.02,q.z)),.22),.55*gEnvI);
      if(gReflK>0.){ vec4 m=gReflM*vec4(w,1.); vec2 uv=m.xy/m.w+n.xz*vec2(.05,.09)*(1.-far*.6); vec4 g=texture2D(gRefl,clamp(uv,.002,.998)); sky=mix(sky,min(g.rgb,vec3(4.)),gReflK*g.a); } // 물에 비친 풍경 (PC·휴대폰)
      vec3 col=mix(c*(.55+.5*a.x+.25*b.x),sky,clamp(fr*1.25+.12+gReflK*.26*(1.-far),0.,1.));
      col+=c*vec3(.55,1.1,.95)*s*pow(max(dot(v,-normalize(vec3(L.x,-.25,L.z))),0.),3.)*clamp(.35+a.x+b.x*1.4,0.,1.)*.55; // 물결 마루를 지나온 빛
      col+=s*(pow(max(dot(q,L),0.),180.)*1.6+pow(max(dot(q,L),0.),22.)*.16); col=mix(col,f,smoothstep(40.,230.,z)*.7); gl_FragColor=vec4(col,.985);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  mat.userData.own = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), mat); m.userData.flat = true; m.userData.mirror = true;
  m.tick = (dt) => { mat.uniforms.t.value += dt; };
  return m;
}

// ── 기와지붕: 처마 끝이 들린 팔작지붕 ──
export function roof(k, w, d, h, y, { lift = 0.5, cols = 34, crest = true } = {}) { // crest: 용마루 (위에 층이 더 있으면 그리지 않습니다)
  const ridge = Math.max(0.3, w / 2 - d * 0.42), ROWS = 7;
  const at = (side, u, v, drop = 0) => {
    const yy = y + h * Math.pow(1 - v, 1.45) + lift * Math.pow(Math.abs(u), 3) * v * v - drop, out = ridge + (w / 2 - ridge) * v;
    return side < 2 ? [(side ? -1 : 1) * u * (ridge + (w / 2 - ridge) * v), yy, (side ? -1 : 1) * v * d / 2] : [(side === 2 ? 1 : -1) * out, yy, (side === 2 ? -1 : 1) * u * v * d / 2];
  };
  for (let side = 0; side < 4; side++) {
    const n = side < 2 ? cols : Math.round((cols * d) / w), top = [], under = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < ROWS; j++) {
      const u0 = (i / n) * 2 - 1, u1 = ((i + 1) / n) * 2 - 1, v0 = j / ROWS, v1 = (j + 1) / ROWS, um = (u0 + u1) / 2, rib = 0.07;
      const up = (p) => [p[0], p[1] + rib, p[2]];
      const a = at(side, u0, v0), b = at(side, u1, v0), c = at(side, u0, v1), e = at(side, u1, v1), m0 = up(at(side, um, v0)), m1 = up(at(side, um, v1));
      top.push(...a, ...c, ...m1, ...a, ...m1, ...m0, ...m0, ...m1, ...e, ...m0, ...e, ...b);
      const [A, B, C, E] = [at(side, u0, v0, 0.12), at(side, u1, v0, 0.12), at(side, u0, v1, 0.12), at(side, u1, v1, 0.12)];
      under.push(...A, ...E, ...C, ...A, ...B, ...E);
      if (j === ROWS - 1) under.push(...C, ...E, ...e, ...C, ...e, ...c);
    }
    for (const [arr, color, shade] of [[top, TILE, -0.25], [under, GREEN, 0.1]]) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals(); k.add(g, color, { shade });
    }
  }
  // 처마 밑 서까래
  for (let side = 0; side < 4; side++) { const n = Math.round((side < 2 ? w : d) / 0.42); for (let i = 1; i < n; i++) { const u = (i / n) * 2 - 1, a = at(side, u, 0.5, 0.2), b = at(side, u, 0.985, 0.2); k.beam(a, b, 0.055, RED, { seg: 5, shade: 0 }); k.ball(0.062, i % 2 ? '#d9d2bd' : '#3f8f78', { p: b, seg: 5, seg2: 3, shade: 0 }); } }
  // 용마루와 내림마루 (흰 회칠)
  if (crest) { k.box(ridge * 2 + 0.3, 0.32, 0.26, '#cfcabd', { p: [0, y + h + 0.12, 0] }); k.box(ridge * 2 + 0.5, 0.09, 0.34, TILE, { p: [0, y + h + 0.32, 0] }); }
  for (const sx of [-1, 1]) {
    if (crest) k.box(0.2, 0.55, 0.3, TILE, { p: [sx * (ridge + 0.2), y + h + 0.28, 0], r: [0, 0, -sx * 0.25] });
    for (const sz of [-1, 1]) for (let j = 0; j < 6; j++) {
      const P = (v) => { const p = at(0, 1, v); return [sx * p[0], p[1] + 0.13, sz * p[2]]; };
      k.beam(P(j / 6), P((j + 1) / 6), 0.1, '#b9b4a6', { seg: 5 });
    }
  }
}

function bays(k, w, d, y, h, nx, nz, r = 0.17) { // 기둥과 단청 도리
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    if (i > 0 && i < nx && j > 0 && j < nz) continue;
    const x = -w / 2 + (w * i) / nx, z = -d / 2 + (d * j) / nz;
    k.cyl(r, r * 1.08, h, RED, { p: [x, y + h / 2, z] }); k.cyl(r * 1.5, r * 1.7, 0.18, '#97917f', { p: [x, y + 0.05, z] });
    k.box(r * 4.4, 0.14, r * 4.4, GREEN, { p: [x, y + h + 0.02, z] }); k.box(r * 6, 0.12, r * 2.4, '#9d6650', { p: [x, y + h + 0.17, z] });
  }
  for (const s of [-1, 1]) {
    k.box(w + 0.4, 0.3, 0.2, GREEN, { p: [0, y + h - 0.2, (s * d) / 2] }); k.box(0.2, 0.3, d + 0.4, GREEN, { p: [(s * w) / 2, y + h - 0.2, 0] });
    k.box(w + 0.4, 0.06, 0.22, '#b3955f', { p: [0, y + h - 0.38, (s * d) / 2] }); k.box(0.22, 0.06, d + 0.4, '#b3955f', { p: [(s * w) / 2, y + h - 0.38, 0] });
    k.box(w + 0.5, 0.2, 0.3, RED, { p: [0, y + h + 0.32, (s * d) / 2] }); k.box(0.3, 0.2, d + 0.5, RED, { p: [(s * w) / 2, y + h + 0.32, 0] });
  }
}

function railing(k, w, d, y, skip = []) {
  const seg = (ax, az, bx, bz) => {
    for (const [yy, r] of [[0.72, 0.045], [0.4, 0.028], [0.12, 0.035]]) k.beam([ax, y + yy, az], [bx, y + yy, bz], r, RED);
    const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 0.8);
    for (let i = 0; i <= n; i++) k.box(0.05, 0.7, 0.05, i % 2 ? GREEN : RED, { p: [ax + ((bx - ax) * i) / n, y + 0.36, az + ((bz - az) * i) / n] });
  };
  const x = w / 2, z = d / 2;
  if (!skip.includes('back')) seg(-x, -z, x, -z); if (!skip.includes('front')) seg(-x, z, x, z);
  if (!skip.includes('left')) seg(-x, -z, -x, z); if (!skip.includes('right')) seg(x, -z, x, z);
}

// 돌쌓기 (인스턴싱 한 번으로 그림). faces: [[x0,x1,y0,y1,z,ry]]
export function stones(rects, { w = 0.75, h = 0.42, depth = 0.5 } = {}) {
  const list = [];
  for (const { x0, x1, y0, y1, z, hole } of rects) for (let y = y0, row = 0; y < y1 - 0.05; y += h, row++) for (let x = x0 - (row % 2) * w * 0.5; x < x1; ) {
    const ww = w * rand(0.75, 1.25), a = Math.max(x, x0), b = Math.min(x + ww, x1), cx = (a + b) / 2;
    if (b - a > 0.08 && !(hole && hole(cx, y + h / 2))) list.push([cx, y + h / 2, z + rand(-0.05, 0.05), b - a - 0.012, h - 0.012, z < 0]);
    x += ww;
  }
  const m = new THREE.InstancedMesh(chiseled(), stoneMat, list.length), M = new THREE.Matrix4(), c = new THREE.Color();
  list.forEach(([x, y, z, ww, hh, back], i) => { m.setMatrixAt(i, M.makeRotationY(back ? PI : 0).scale(new THREE.Vector3(ww, hh, depth)).setPosition(x, y, z)); m.setColorAt(i, c.set(pick(STONE)).multiplyScalar(rand(0.74, 1.12))); });
  return m;
}
const stoneMat = grain(new THREE.MeshLambertMaterial(), { scale: 0.62, stain: 0.55, grain: 0.5, crack: 0.35, bump: 1.6 });

// ── 공북문: 홍예 석축 위 2층 문루. 바깥쪽이 +Z ──
export function gate() {
  const G = new THREE.Group(), D = 5.4, H = 5.2, W = 15, aw = 1.9, ah = 2.3;
  const inArch = (x, y, m = 0) => Math.abs(x) < aw + m && (y < ah || Math.hypot(x, y - ah) < aw + m);
  for (const s of [1, -1]) G.add(stones([{ x0: -W / 2, x1: W / 2, y0: 0, y1: H, z: (s * D) / 2, hole: (x, y) => inArch(x, y, 0.35) }]));
  const k = new Kit(), sh = new THREE.Shape(); // 몸통 (아치 구멍)
  sh.moveTo(-W / 2, 0); sh.lineTo(-aw, 0); sh.lineTo(-aw, ah); sh.absarc(0, ah, aw, PI, 0, true); sh.lineTo(aw, 0); sh.lineTo(W / 2, 0); sh.lineTo(W / 2, H); sh.lineTo(-W / 2, H);
  k.add(new THREE.ExtrudeGeometry(sh, { depth: D - 0.3, bevelEnabled: false, curveSegments: 14 }), '#7d7767', { p: [0, 0, -D / 2 + 0.15] });
  for (const s of [1, -1]) for (let i = 0; i < 11; i++) { const a = (PI * (i + 0.5)) / 11; k.box(0.5, 0.52, 0.62, STONE[i % 5], { p: [Math.cos(a) * (aw + 0.24), ah + Math.sin(a) * (aw + 0.24), (s * D) / 2], r: [0, 0, a] }); }
  k.box(W + 0.4, 0.22, D + 0.5, '#a49d8a', { p: [0, H + 0.1, 0] });
  for (const s of [1, -1]) for (let x = -W / 2 + 0.6; x < W / 2; x += 1.35) k.box(1.1, 0.8, 0.35, pick(STONE), { p: [x, H + 0.6, (s * D) / 2] });
  // 문루 1층
  bays(k, 9.6, 3.9, H + 0.2, 2.6, 3, 2); k.box(9.8, 0.15, 4.1, '#6d4a33', { p: [0, H + 0.28, 0] }); railing(k, 9.5, 3.8, H + 0.35);
  roof(k, 13, 7.2, 1.25, H + 3.2, { lift: 0.55, crest: false });
  // 문루 2층
  bays(k, 7.6, 2.8, H + 4.1, 1.7, 3, 2, 0.14);
  for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) k.box(0.95, 1.05, 0.05, '#31594f', { p: [i * 1.05, H + 4.9, s * 1.36] });
  for (let i = -1; i <= 1; i++) for (const s of [-1, 1]) k.box(0.05, 1.05, 0.86, '#31594f', { p: [s * 3.76, H + 4.9, i * 0.9] });
  roof(k, 11.2, 6.2, 2.0, H + 6.25, { lift: 0.6 });
  G.add(k.mesh(paintFlat));
  // 현판
  G.add(place(plaque('拱北門', 2.3, 0.8), 0, H + 3.05, 2.35));
  // 문짝
  G.doors = [-1, 1].map((s) => {
    const d = new Kit(); d.box(aw, 4, 0.16, '#5a3a27', { p: [(-s * aw) / 2, 2, 0] });
    for (let y = 0.4; y < 4; y += 0.6) for (let x = 0.25; x < aw; x += 0.45) d.ball(0.05, '#2d2a28', { p: [-s * x, y, 0.1], seg: 6, seg2: 4 });
    const p = new THREE.Group(); p.position.set(s * aw, 0, 0.6); p.add(d.mesh()); G.add(p); p.rotation.y = -s * 1.5; return p;
  });
  G.openness = 1; G.target = 1;
  G.tick = (dt) => { G.openness = THREE.MathUtils.damp(G.openness, G.target, 1.3, dt); G.doors[0].rotation.y = 1.5 * G.openness; G.doors[1].rotation.y = -1.5 * G.openness; };
  return G;
}

export function castleWall(x0, x1, h = 4.4, D = 2.4, merlons = 0.95) { // 바깥쪽 +Z
  const G = new THREE.Group(), k = new Kit();
  G.add(stones([{ x0, x1, y0: 0, y1: h, z: D / 2 }], { w: 0.95, h: 0.5 }));
  k.box(x1 - x0, h, D - 0.2, '#7a7465', { p: [(x0 + x1) / 2, h / 2, -0.1] });
  if (merlons) for (let x = x0 + 0.8; x < x1; x += 1.75) { k.box(1.45, merlons, 0.4, pick(STONE), { p: [x, h + merlons / 2, D / 2 - 0.1], jitter: 0.05 }); k.box(1.55, 0.1, 0.55, '#565b5e', { p: [x, h + merlons + 0.05, D / 2 - 0.1] }); }
  G.add(k.mesh(paintFlat));
  return G;
}

// ── 촉석루: 바닥 높이가 y=0 (누마루 위에 앉은 시점) ──
export function pavilion({ w = 15, d = 10, inside = true } = {}) {
  const k = new Kit(), h = 3.3;
  for (let i = 0; i < 24; i++) k.box(w + 0.6, 0.12, (d + 0.6) / 24 - 0.02, pick(['#7a5539', '#83603f', '#6f4c33']), { p: [0, -0.06, -d / 2 - 0.3 + ((i + 0.5) * (d + 0.6)) / 24], shade: 0 });
  bays(k, w, d, 0, h, 5, 4, 0.19); railing(k, w, d, 0);
  for (let i = 0; i <= 5; i++) for (let j = 0; j <= 4; j++) k.cyl(0.22, 0.26, 3.4, '#8b8574', { p: [-w / 2 + (w * i) / 5, -1.8, -d / 2 + (d * j) / 4] });
  if (inside) { // 천장 들보
    for (let i = 0; i <= 5; i++) { k.box(0.26, 0.34, d, GREEN, { p: [-w / 2 + (w * i) / 5, h + 0.35, 0] }); k.box(0.28, 0.07, d, '#b3955f', { p: [-w / 2 + (w * i) / 5, h + 0.2, 0] }); }
    for (let i = 0; i < 26; i++) k.box(0.1, 0.12, d + 1.5, i % 2 ? RED : '#a7573a', { p: [-w / 2 + (w * (i + 0.5)) / 26, h + 0.62, 0] });
  }
  roof(k, w + 4.6, d + 4.6, 3, h + 0.75, { lift: 0.8, cols: 46 });
  const G = new THREE.Group(); G.add(k.mesh(paintFlat));
  const p = plaque('矗石樓', 2.6, 0.9); p.position.set(0, h - 0.05, -d / 2 + 0.25); p.rotation.x = 0.15; G.add(p);
  return G;
}

export function plaque(text, w, h, { bg = '#17201f', fg = '#eee4c8', border = '#a63a2c' } = {}) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round((512 * h) / w);
  const g = c.getContext('2d'); g.fillStyle = border; g.fillRect(0, 0, 512, c.height); g.fillStyle = bg; g.fillRect(16, 16, 480, c.height - 32);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${c.height * 0.62}px "Batang","Noto Serif CJK KR","Noto Serif KR",serif`; g.fillText(text, 256, c.height * 0.53, 450);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshLambertMaterial({ map: t }); m.userData.own = true;
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), m);
}

// ── 의암: 윗면이 y=0 인 너른 바위 ──
export function uiamRock() {
  const g = new THREE.SphereGeometry(1, 72, 48), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = Math.sin(x * 5.1 + z * 2) * 0.05 + Math.sin(z * 7.3 + y * 4) * 0.04 + Math.sin(x * 13 + y * 9) * 0.02 + Math.sin(x * 23 + z * 17 + y * 6) * 0.012 - Math.pow(Math.abs(Math.sin(x * 3.1 - y * 6 + z)), 14) * 0.05;
    x *= 1 + n; z *= 1 + n; const top = 0.42; if (y < 0.3) { const w = Math.min(4, (1 + (0.3 - y) * 0.16) * 0.954 / Math.max(0.05, Math.hypot(p.getX(i), p.getZ(i)))); x *= w; z *= w; } y = y > top ? top + (y - top) * 0.04 : y * (1 + n);
    p.setXYZ(i, x * 2.25, (y - top) * 2.3, z * 2.0);
  }
  g.computeVertexNormals();
  const G = new THREE.Group(); G.add(new Kit().add(g, '#8a8474', { shade: 0.55 }).mesh(rock));
  G.updateMatrixWorld(true); // 바위 겉면을 따라 새긴 글씨
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.font = '700 210px "Batang","Noto Serif CJK KR","Noto Serif KR",serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(235,228,208,.55)'; x.fillText('義巖', 259, 139); x.fillStyle = 'rgba(30,27,22,.92)'; x.fillText('義巖', 255, 134);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false }); m.userData.own = true;
  const s = new THREE.PlaneGeometry(1.1, 0.55, 14, 7), v = s.attributes.position, ray = new THREE.Raycaster(); for (let i = 0; i < v.count; i++) { ray.set(new THREE.Vector3(v.getX(i) + 0.1, v.getY(i) - 0.62, 6), new THREE.Vector3(0, 0, -1)); const h = ray.intersectObject(G.children[0])[0]; v.setXYZ(i, v.getX(i) + 0.1, v.getY(i) - 0.62, (h ? h.point.z : 2) + 0.012); }
  s.computeVertexNormals(); G.add(new THREE.Mesh(s, m));
  return G;
}

// ── 소품 ──
const place = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; return o; };
export { place };

export function stall(goods = 'rice', cloth = '#c9b48a') {
  const k = new Kit();
  for (const x of [-1, 1]) for (const z of [-0.6, 0.6]) k.cyl(0.035, 0.04, z < 0 ? 2.3 : 2.0, '#6b4b33', { p: [x, z < 0 ? 1.15 : 1, z] });
  k.box(2.4, 0.04, 1.7, cloth, { p: [0, 2.18, 0], r: [0.24, 0, 0] }); k.box(2, 0.07, 1, '#8a6545', { p: [0, 0.75, 0.1] }); k.box(1.9, 0.68, 0.05, '#79563a', { p: [0, 0.38, 0.52] });
  for (let i = 0; i < 6; i++) {
    const x = -0.8 + i * 0.32;
    if (goods === 'rice') { k.cyl(0.14, 0.11, 0.08, '#b08a55', { p: [x, 0.83, 0.1] }); for (let j = 0; j < 4; j++) k.ball(0.05, pick(['#f3ead6', '#dfa9a0', '#9db17a']), { p: [x + rand(-0.06, 0.06), 0.9, 0.1 + rand(-0.06, 0.06)], s: [1, 0.7, 1], seg: 7, seg2: 5 }); }
    else if (goods === 'cloth') k.cyl(0.07, 0.07, 0.8, pick(['#a8324a', '#33608a', '#d9b13b', '#e9dfc6', '#4c7d5a']), { p: [x, 0.86, 0.1], r: [PI / 2, 0, 0] });
    else onggi(k, x, 0.79, 0.1, 0.32);
  }
  return k.mesh();
}
export function onggi(k, x, y, z, s = 1) { k.lathe([[0, 0], [0.2, 0], [0.33, 0.3], [0.31, 0.55], [0.2, 0.7], [0.23, 0.74], [0, 0.78]], pick(['#5a3826', '#4a2e20', '#6a4630']), { p: [x, y, z], s, seg: 12 }); return k; }

// 초가지붕: 네 귀를 둥글린 이엉이 벽 밖으로 고르게 나오고, 처마 끝은 도톰하게 말려 벽 위로 이어집니다
function thatch(k, w, d, y, h) {
  const N = 48, E = 0.42, P = (v, i, lift = 0) => { const t = (i / N) * PI * 2, c = Math.cos(t), s = Math.sin(t), q = 2 / 3.6, x = Math.sign(c) * Math.pow(Math.abs(c), q), z = Math.sign(s) * Math.pow(Math.abs(s), q), r = Math.min(1, v); return [x * ((w / 2 - 0.55) * Math.min(1, r * 1.5) * 0.62 + (w / 2 - (w / 2 - 0.55) * 0.62) * r), y + h * (1 - Math.pow(r, 2.1)) + lift, (z * d * r) / 2]; };
  const rows = [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.82, 0.92, 1].map((v) => (i) => P(v, i)); // 겉면
  const inset = (f, dy) => (i) => { const p = P(1, i); return [p[0] * (1 - f / w), p[1] + dy, p[2] * (1 - f / d)]; }; rows.push(inset(-0.05, -0.07), inset(0.02, -0.16), inset(0.22, -0.2), inset(E * 2 + 0.35, -0.1)); // 말린 처마와 밑면
  const a = []; for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < N; i++) { const A = rows[j](i), B = rows[j](i + 1), C = rows[j + 1](i), D = rows[j + 1](i + 1); if (j) a.push(...A, ...B, ...C); a.push(...B, ...D, ...C); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g = mergeVertices(g, 1e-3); g.computeVertexNormals(); k.add(g, '#b2955a', { shade: 0.42, jitter: 0.1 });
  const rope = (f) => { for (let j = 0; j < 10; j++) k.beam(f(j / 10), f((j + 1) / 10), 0.014, '#8a6f3e', { seg: 4, shade: 0 }); }, top = (x, z) => { const q = 3.6; let lo = 0, hi = 1; for (let n = 0; n < 14; n++) { const m = (lo + hi) / 2, X = (w / 2 - 0.55) * Math.min(1, m * 1.5) * 0.62 + (w / 2 - (w / 2 - 0.55) * 0.62) * m; if (Math.pow(Math.abs(x) / X, q) + Math.pow(Math.abs(z) / ((m * d) / 2), q) > 1) lo = m; else hi = m; } return [x, y + h * (1 - Math.pow(hi, 2.1)) + 0.012, z]; };
  for (let i = -3; i <= 3; i++) rope((t) => top((i / 3.6) * (w / 2), (t * 2 - 1) * d * 0.485)); for (let i = -2; i <= 2; i++) rope((t) => top((t * 2 - 1) * w * 0.485, (i / 2.8) * (d / 2))); // 바람에 날리지 않게 맨 새끼줄
  k.beam([-w * 0.2, y + h - 0.06, 0], [w * 0.2, y + h - 0.06, 0], 0.1, '#9c814a', { seg: 8, shade: 0.2 }); // 용마름
}
export function house(w = 5) { // 초가집
  const k = new Kit(), D = 3, H = 1.9, wood = '#5d432f', paper = '#e8dfc8';
  k.box(w + 0.3, 0.16, D + 0.5, '#8f8672', { p: [0, 0.08, 0.05] }); k.box(w, H, D, '#c9b48f', { p: [0, H / 2, 0], shade: 0.25 });
  for (let i = 0; i <= 3; i++) for (const s of [-1, 1]) k.box(0.14, H - 0.1, 0.14, wood, { p: [-w / 2 + (w * i) / 3, H / 2, (s * D) / 2] }); for (const s of [-1, 1]) k.box(w + 0.1, 0.12, 0.1, wood, { p: [0, H - 0.12, (s * D) / 2] });
  const pane = (x, y, W, h, n) => { k.box(W + 0.1, h + 0.1, 0.05, wood, { p: [x, y, D / 2 + 0.01] }); k.box(W, h, 0.05, paper, { p: [x, y, D / 2 + 0.022] }); for (let i = 1; i < n; i++) k.box(0.018, h, 0.012, wood, { p: [x - W / 2 + (W * i) / n, y, D / 2 + 0.052], shade: 0 }); for (const f of [-0.28, 0, 0.28]) k.box(W, 0.018, 0.012, wood, { p: [x, y + h * f, D / 2 + 0.052], shade: 0 }); }; // 창호지 문
  pane(-w / 3, 0.94, w / 3 - 0.6, 1.4, 6); pane(0, 0.94, w / 3 - 0.6, 1.4, 6); pane(w / 3, 1.12, w / 3 - 0.85, 0.62, 5);
  thatch(k, w + 1.1, D + 1.3, H - 0.02, 1.2); onggi(k, w / 2 + 0.75, 0, 1.2, 0.9); onggi(k, w / 2 + 1.35, 0, 0.9, 0.7);
  return k.mesh();
}

export class Flag extends THREE.Group {
  constructor(color = '#b3302a', { w = 0.9, h = 1.3, pole = 3.4, text = '' } = {}) {
    super();
    this.add(new Kit().cyl(0.022, 0.028, pole, '#4f3524', { p: [0, pole / 2, 0] }).ball(0.05, '#c89a3c', { p: [0, pole, 0] }).mesh());
    const g = new THREE.PlaneGeometry(w, h, 8, 2); g.translate(w / 2, 0, 0); this.base = g.attributes.position.array.slice();
    let mat;
    const c = document.createElement('canvas'); c.width = 128; c.height = Math.round((128 * h) / w); const x = c.getContext('2d');
    x.fillStyle = color; x.fillRect(0, 0, 128, c.height); x.strokeStyle = '#e4c066'; x.lineWidth = 6; x.strokeRect(5, 5, 118, c.height - 10);
    if (text) { x.fillStyle = '#f5ecd6'; x.font = '700 88px "Batang","Noto Serif CJK KR",serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 64, c.height / 2); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    mat = new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }); mat.userData.own = true;
    this.cloth = new THREE.Mesh(g, mat); this.cloth.position.y = pole - h / 2 - 0.1; this.add(this.cloth); this.t = rand(0, 9);
  }
  tick(dt) {
    this.t += dt; const p = this.cloth.geometry.attributes.position, b = this.base;
    for (let i = 0; i < p.count; i++) { const x = b[i * 3]; p.setZ(i, Math.sin(x * 5 - this.t * 5) * 0.13 * x); }
    p.needsUpdate = true;
  }
}

export function lantern(color = '#ffb347', s = 1) { // 유등
  const k = new Kit();
  k.lathe([[0.1, 0], [0.15, 0.03], [0.19, 0.09], [0.21, 0.17], [0.205, 0.24], [0.175, 0.32], [0.1, 0.38]], color, { shade: -0.3, seg: 24, s }); for (let i = 0; i < 6; i++) { const y = 0.05 + i * 0.056, r = 0.1 + 0.11 * Math.sin((y / 0.38) * PI) ** 0.6; k.ring(r * s, 0.0022 * s, '#b8662c', { p: [0, y * s, 0], r: [PI / 2, 0, 0], seg: 24, shade: 0 }); }
  k.cyl(0.11 * s, 0.11 * s, 0.03 * s, '#5b2a1c', { p: [0, 0, 0] }); k.cyl(0.1 * s, 0.1 * s, 0.03 * s, '#5b2a1c', { p: [0, 0.385 * s, 0] });
  return k.mesh(glow);
}

export function lanterns(list, base = '#ffffff') { // 여러 개를 한 번에. [x, y, z, 크기, 색]
  const one = lantern(base, 1), m = new THREE.InstancedMesh(one.geometry, glow, list.length), M = new THREE.Matrix4(), c = new THREE.Color(); list.forEach(([x, y, z, s = 1, color], i) => { m.setMatrixAt(i, M.makeScale(s, s, s).setPosition(x, y, z)); if (color) m.setColorAt(i, c.set(color)); }); return m;
}
export function table(food = true) { // 소반
  const k = new Kit().cyl(0.34, 0.34, 0.04, '#5a2f20', { p: [0, 0.28, 0], seg: 12 });
  for (let i = 0; i < 4; i++) k.box(0.05, 0.27, 0.05, '#4a261a', { p: [Math.cos(i * PI / 2 + 0.78) * 0.24, 0.135, Math.sin(i * PI / 2 + 0.78) * 0.24] });
  if (food) {
    k.lathe([[0, 0], [0.05, 0], [0.075, 0.08], [0.03, 0.15], [0.035, 0.19]], '#d8dccf', { p: [0.14, 0.3, 0.02], seg: 10 });
    for (const [x, z, c] of [[-0.14, 0.08, '#c96b3c'], [-0.05, -0.15, '#7d9b52'], [0.02, 0.17, '#e6c76a'], [-0.16, -0.08, '#a5483a']]) { k.cyl(0.075, 0.05, 0.035, '#efe9da', { p: [x, 0.32, z] }); k.ball(0.05, c, { p: [x, 0.345, z], s: [1, 0.6, 1], seg: 8, seg2: 5 }); }
  }
  return k.mesh();
}
export function drum() { return new Kit().cyl(0.27, 0.27, 0.34, '#9c3328', { p: [0, 0.3, 0], r: [PI / 2, 0, 0], seg: 18 }).cyl(0.25, 0.25, 0.36, '#ead9b4', { p: [0, 0.3, 0], r: [PI / 2, 0, 0], seg: 18, shade: 0 }).mesh(); }
export function gayageum() { const k = new Kit().box(0.26, 0.06, 1.4, '#8a5a34', { p: [0, 0.2, 0] }); for (let i = 0; i < 8; i++) k.box(0.003, 0.003, 1.3, '#efe6cf', { p: [-0.1 + i * 0.028, 0.255, 0], shade: 0 }); return k.mesh(); }
export function ladder(h = 5.6) { const k = new Kit(); for (const x of [-0.28, 0.28]) k.beam([x, 0, 0], [x, h, 0], 0.04, '#7a5a3a'); for (let y = 0.3; y < h; y += 0.38) k.beam([-0.28, y, 0], [0.28, y, 0], 0.028, '#8d6b47'); return k.mesh(); }

// 멀리 있는 군대 (인스턴싱)
export function army(n, area, { armor = '#3a2f33', flag = '#8d2a27' } = {}) {
  const k = new Kit(); k.lathe([[0.3, 0], [0.24, 0.8], [0.2, 1.35], [0.08, 1.5]], armor, { seg: 6 }); k.ball(0.12, '#d9a985', { p: [0, 1.58, 0], seg: 6, seg2: 4 });
  k.add(new THREE.ConeGeometry(0.24, 0.16, 7), '#2c2220', { p: [0, 1.73, 0] }); k.beam([0.28, 0, 0], [0.28, 2.6, 0], 0.02, '#5c3b22', { seg: 3 }); k.box(0.02, 0.8, 0.28, flag, { p: [0.28, 2.3, 0.14], shade: 0 });
  const m = new THREE.InstancedMesh(k.geometry(), paint, n), M = new THREE.Matrix4(), base = [];
  for (let i = 0; i < n; i++) base.push([rand(area[0], area[1]), rand(area[2], area[3]), rand(0, 9)]);
  let t = 0;
  m.tick = (dt) => { t += dt; base.forEach(([x, z, o], i) => m.setMatrixAt(i, M.makeRotationY(Math.sin(t * 0.5 + o) * 0.2).setPosition(x, (m.baseY || 0) + Math.abs(Math.sin(t * 2.4 + o)) * 0.1, z))); m.instanceMatrix.needsUpdate = true; };
  m.tick(0); m.frustumCulled = false;
  return m;
}

// ── 입자: 불꽃·연기·꽃잎·물보라 ──
export class Particles extends THREE.Points {
  constructor(max = 400) {
    const g = new THREE.BufferGeometry();
    for (const [n, s] of [['position', 3], ['pcolor', 4], ['psize', 1], ['pseed', 1]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(max * s), s).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { vh: { value: 900 }, gMap: { value: noiseMap() } },
      vertexShader: 'attribute vec4 pcolor; attribute float psize, pseed; varying vec4 c; varying vec2 k; uniform float vh; void main(){ c=pcolor; k=vec2(pseed, smoothstep(.2,.45,psize)); vec4 v=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; gl_PointSize=psize*projectionMatrix[1][1]*vh*.5/max(.1,-v.z); }',
      fragmentShader: `varying vec4 c; varying vec2 k; uniform sampler2D gMap; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard;
      float n=texture2D(gMap,gl_PointCoord*.42+k.x).r*.65+texture2D(gMap,gl_PointCoord*.9+k.x*3.).r*.35, soft=1.-d*d; // 큰 입자는 뭉게뭉게 일그러집니다
      gl_FragColor=vec4(c.rgb*mix(1.,.72+.55*n,k.y),c.a*mix(soft,soft*smoothstep(.28,.72,n+soft*.3),k.y));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    });
    mat.userData.own = true; super(g, mat); this.max = max; this.n = 0; this.emitters = []; this.frustumCulled = false; this.renderOrder = 5; this.d = new Float32Array(max * F); g.setDrawRange(0, 0);
    this.onBeforeRender = (r) => { mat.uniforms.vh.value = r.xr.isPresenting ? (r.xr.getBaseLayer()?.framebufferHeight || r.xr.getBaseLayer()?.textureHeight || 1700) : r.domElement.height; };
  }
  put(x, y, z, vx, vy, vz, life, size, grow, color, a = 1, g = 0, sway = 0) {
    if (this.n >= this.max) return; const D = this.d, i = this.n++ * F; let c = tints.get(color); if (!c) tints.set(color, (c = new THREE.Color(color)));
    D[i] = x; D[i + 1] = y; D[i + 2] = z; D[i + 3] = vx; D[i + 4] = vy; D[i + 5] = vz; D[i + 6] = life; D[i + 7] = 0; D[i + 8] = size; D[i + 9] = grow; D[i + 10] = c.r; D[i + 11] = c.g; D[i + 12] = c.b; D[i + 13] = a; D[i + 14] = g; D[i + 15] = sway; D[i + 16] = Math.random();
  }
  spawn(o) { const p = o.p, v = o.v || STILL; this.put(p[0], p[1], p[2], v[0], v[1], v[2], o.life || 1, o.size || 0.1, o.grow || 0, o.c || '#fff', o.a ?? 1, o.g || 0, o.sway || 0); }
  burst(n, f) { for (let i = 0; i < n; i++) this.spawn(f(i)); }
  emit(rate, f) { const e = { rate, f, acc: 0 }; this.emitters.push(e); return () => { const i = this.emitters.indexOf(e); if (i >= 0) this.emitters.splice(i, 1); }; }
  smoke(p, n = 10, c = '#b9b0a4', s = 1) { for (let i = 0; i < n; i++) this.put(p[0] + rand(-0.3, 0.3) * s, p[1] + rand(0, 0.8) * s, p[2] + rand(-0.3, 0.3) * s, rand(-0.5, 0.5) * s, rand(0.2, 0.9) * s, rand(-0.5, 0.5) * s, rand(0.7, 1.5), 0.5 * s, 0.8 * s, c, 0.5); }
  tick(dt) {
    for (const e of this.emitters) { e.acc += dt * e.rate; while (e.acc > 1) { e.acc--; this.spawn(e.f()); } }
    const D = this.d, { position, pcolor, psize, pseed } = this.geometry.attributes, P = position.array, C = pcolor.array, Z = psize.array, K = pseed.array; if (!this.n && !this.shown) return;
    for (let i = 0; i < this.n; i++) { // 수명이 다한 자리는 마지막 입자로 메웁니다
      let o = i * F; while (i < this.n && (D[o + 7] += dt) >= D[o + 6]) { const l = --this.n * F; if (l === o) break; D.copyWithin(o, l, l + F); } if (i >= this.n) break;
      D[o + 4] -= D[o + 14] * dt; D[o] += D[o + 3] * dt; D[o + 1] += D[o + 4] * dt; D[o + 2] += D[o + 5] * dt; const age = D[o + 7], life = D[o + 6], f = age / life; if (D[o + 15]) D[o] += Math.sin(age * 2.4 + life * 9) * D[o + 15] * dt;
      P[i * 3] = D[o]; P[i * 3 + 1] = D[o + 1]; P[i * 3 + 2] = D[o + 2]; C[i * 4] = D[o + 10]; C[i * 4 + 1] = D[o + 11]; C[i * 4 + 2] = D[o + 12]; C[i * 4 + 3] = D[o + 13] * Math.min(1, f * 8) * (1 - f * f); Z[i] = D[o + 8] + D[o + 9] * age; K[i] = D[o + 16];
    }
    this.shown = this.n; this.geometry.setDrawRange(0, this.n); position.needsUpdate = pcolor.needsUpdate = psize.needsUpdate = pseed.needsUpdate = true;
  }
}
const F = 17, STILL = [0, 0, 0], tints = new Map(); // F: 입자 하나가 쓰는 숫자 개수
export const petals = (area, c = ['#f1b8c6', '#f7dfe2', '#e58aa0']) => () => ({ p: [rand(area[0], area[1]), rand(2.5, 5), rand(area[2], area[3])], v: [rand(-0.25, 0.1), rand(-0.6, -0.3), rand(-0.1, 0.2)], life: rand(5, 8), size: rand(0.05, 0.09), c: pick(c), sway: 0.6 });
export const fire = (x, y, z, s = 1) => () => ({ p: [x + rand(-0.2, 0.2) * s, y, z + rand(-0.2, 0.2) * s], v: [rand(-0.15, 0.15), rand(0.8, 1.8) * s, rand(-0.15, 0.15)], life: rand(0.4, 0.9), size: rand(0.25, 0.5) * s, c: pick(['#ff8a2b', '#ffc04a', '#f2541b']), a: 0.8 });
export const plume = (x, y, z, s = 1, c = '#4a4340') => () => ({ p: [x + rand(-0.4, 0.4) * s, y, z + rand(-0.4, 0.4) * s], v: [rand(0.3, 0.8) * s, rand(1, 1.8) * s, rand(-0.2, 0.2)], life: rand(4, 7), size: 1.1 * s, grow: 0.9 * s, c, a: 0.34 });
