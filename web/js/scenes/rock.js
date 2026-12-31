// 5장 · 의암 — 논개가 왜장을 끌어안고 남강으로
import * as THREE from 'three';
import { cast } from '../people.js';
import { Kit, rand, rock, glow } from '../kit.js';
import { U } from '../gfx.js';
import { furnish, scatter } from '../props.js';
import { boulders, lanterns, mountains, pavilion, river, uiamRock, trees, petals, place, lantern } from '../world.js';

const WATER = -1.25, RZ = -6.6;

function flower() {
  const k = new Kit(); for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + r * 0.5; k.ball(0.06, r ? '#f8d6df' : '#ee9db4', { p: [Math.cos(a) * (0.085 - r * 0.035), 0.02 + r * 0.03, Math.sin(a) * (0.085 - r * 0.035)], r: [0, -a, 0.5], s: [1, 0.28, 0.6], seg: 8, seg2: 5, shade: 0 }); }
  return k.ball(0.022, '#f5c95a', { p: [0, 0.06, 0] }).mesh(glow);
}

function pool() { // 가장자리가 스러지는 강물
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), r = g.createRadialGradient(n / 2, n / 2, n * 0.12, n / 2, n / 2, n / 2); r.addColorStop(0, 'rgba(24,52,74,1)'); r.addColorStop(0.7, 'rgba(34,70,94,.94)'); r.addColorStop(1, 'rgba(60,100,120,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n);
  g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(200,225,240,${Math.random() * 0.22})`; g.beginPath(); const x = Math.random() * n, y = Math.random() * n, w = 5 + Math.random() * 18; g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 2.5, x + w, y); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.CircleGeometry(5.2, 64).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ map: t, transparent: true, shininess: 90, specular: '#9fc0d6' })); m.material.userData.own = true; m.userData.mirror = true;
  m.material.onBeforeCompile = (s) => { Object.assign(s.uniforms, { gRefl: U.refl, gReflK: U.reflK, gReflM: U.reflM }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 gW;').replace('#include <project_vertex>', '#include <project_vertex>\ngW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 gW; uniform sampler2D gRefl; uniform float gReflK; uniform mat4 gReflM;').replace('#include <opaque_fragment>', 'if (gReflK > 0.) { vec4 m = gReflM * vec4(gW, 1.); vec4 g = texture2D(gRefl, m.xy / m.w + vec2(sin(gW.x * 9. + gW.z * 4.), sin(gW.z * 13.)) * .006); outgoingLight = mix(outgoingLight, min(g.rgb, vec3(4.)), g.a * gReflK * .55); }\n#include <opaque_fragment>'); }; // 인물과 바위가 물에 비칩니다
  let a = 0; m.tick = (dt) => { a += dt; m.rotation.y = Math.sin(a * 0.25) * 0.05; m.scale.setScalar(1 + Math.sin(a * 0.7) * 0.012); }; return m;
}

function moonMap() { // 얼룩진 보름달과 달무리
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), h = n / 2, R = 66, a = g.createRadialGradient(h, h, R * 0.9, h, h, h); a.addColorStop(0, 'rgba(214,224,255,.42)'); a.addColorStop(0.3, 'rgba(190,206,250,.13)'); a.addColorStop(1, 'rgba(180,200,250,0)'); g.fillStyle = a; g.fillRect(0, 0, n, n);
  g.save(); g.beginPath(); g.arc(h, h, R, 0, 7); g.clip(); g.fillStyle = '#f7f2e2'; g.fillRect(0, 0, n, n); g.filter = 'blur(5px)'; for (const [x, y, r] of [[-22, -20, 22], [4, -28, 15], [18, -8, 17], [-30, 8, 16], [-6, 4, 12], [26, 18, 9], [-14, 30, 8]]) { g.fillStyle = 'rgba(150,146,140,.42)'; g.beginPath(); g.ellipse(h + x, h + y, r, r * 0.8, x, 0, 7); g.fill(); } g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function build(d) {
  const sky = d.sky('night');
  d.water = d.add(place(river({ w: 420, d: 170, tint: '#22395c', fog: sky.fog, dark: true }), 0, WATER, -87.4)); d.add(place(mountains({ color: '#1d2a47', from: -1.7, to: 1.7, h: 40, r: 190 }), 0, WATER, 0));
  const k = new Kit(); // 강기슭과 벼랑
  k.box(60, 2.4, 14, '#5d5a50', { p: [0, -1.2, 4.4], jitter: 0.1 });
  const B = []; for (let i = 0; i < 46; i++) { const r = rand(0.4, 1.1); const x = rand(-28, 28); B.push([x, rand(-1.3, -0.6), -2.9 + rand(-0.4, 0.6), [r * 1.3, r * 0.8, r], [0, rand(0, 6), 0], '#6c675b']); }
  B.forEach((b) => { if (Math.abs(b[0]) < 4.5) { b[1] = rand(-0.62, -0.42); b[3] = [rand(0.5, 0.8), rand(0.32, 0.42), rand(0.35, 0.5)]; } }); for (let x = -4.4; x < 4.5; x += 0.8) B.push([x + rand(-0.2, 0.2), rand(-0.4, -0.3), -2.62 + rand(-0.15, 0.1), [rand(0.45, 0.65), rand(0.3, 0.38), rand(0.3, 0.45)], [0, rand(0, 6), 0], '#6c675b']); // 관람객 앞은 낮게
  for (let i = 0; i < 26; i++) { const r = rand(2, 3.6); B.push([-22 + rand(-9, 7), rand(-1, 5), 1 + rand(-4, 5), [r, r * 1.3, r], [rand(-0.4, 0.4), rand(0, 6), 0], '#5a564d']); }
  d.add(k.mesh(rock)); d.add(boulders(B));
  const pv = d.add(place(pavilion({ inside: false }), -21, 9.6, 1, 0.5)); pv.scale.setScalar(0.85);
  for (const [x, z] of [[-25, -2], [-21, -3.4], [-17, -5]]) d.add(place(lantern('#ff9f45', 1.7), x, 11.5, z));
  d.add(trees([[-11, 5, 1.4, 0], [12, 4, 1.7, 0], [17, 6, 1.5, 0], [-15, -1, 1, 5], [8, 9, 1.4, 0]]));
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(64, 64), new THREE.MeshBasicMaterial({ map: moonMap(), fog: false, transparent: true, depthWrite: false })); moon.material.userData.own = true; moon.position.set(52, 88, -215); moon.lookAt(0, 0, 0); d.add(moon);
  d.add(place(uiamRock(), 0, 0, RZ), d.cast);
  { // 바위 둘레에 부딪히는 잔물결
    const g = new THREE.RingGeometry(0.9, 1.32, 96, 6).rotateX(-Math.PI / 2), p = g.attributes.position, c = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), r = Math.hypot(p.getX(i), p.getZ(i)), w = Math.sin(a * 5) * 0.5 + Math.sin(a * 11 + 2) * 0.3 + Math.sin(a * 23) * 0.2; c.set([0.78, 0.86, 1, Math.max(0, 1 - Math.abs(r - 1.08 - w * 0.03) / 0.17) * (0.5 + w * 0.3)], i * 4); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 4)); const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }); m.userData.own = true;
    const foam = d.add(place(new THREE.Mesh(g, m), 0, WATER + 0.025, RZ), d.cast); foam.userData.flat = true; let t = 0; d.tick((dt) => { t += dt; const k = 1 + Math.sin(t * 1.3) * 0.018; foam.scale.set(2.25 * k, 1, 2 * k); m.opacity = 0.5 + Math.sin(t * 1.3 + 1) * 0.14; });
  }
  d.shafts([[-0.3, WATER, RZ - 0.6, 1.7, 26, 0.13], [2.6, WATER, RZ - 3, 1.1, 26, 0.09], [-3.4, WATER, RZ - 2.4, 1, 26, 0.08]], { color: '#b9cdf5', dir: [52, 88, -215] }); // 달빛
  if (d.real) { d.viewer(0, WATER, 0); d.add(place(pool(), 0, WATER + 0.02, RZ), d.cast); } // 현실 배경: 땅 위에 남강 물결을 둥글게 펼치고 바위를 세웁니다
  // 강가의 물건: 두 사람이 떨어지는 바위 오른쪽은 비워 둡니다. 현실 배경에서는 바닥 높이가 물 높이와 같습니다
  const land = d.real ? WATER : 0, bank = d.real ? WATER : -0.5; furnish(d, [['incense', -1.35, -1.75, 0.3, 1, land], ['reeds', -3.3, -3, 0, 1, bank], ['reeds', 4.3, -3, 1, 0.9, bank], ['drift', 2.9, -2.1, 0.4, 0.8, land]], d.cast);
  furnish(d, [['reeds', -6, -3, 0, 1.2, -0.7], ['reeds', -8.6, -3.3, 1, 1.1, -0.9], ['reeds', 6.6, -3.2, 2, 1.2, -0.8], ['reeds', 9.6, -3, 0, 1, -0.7], ['reeds', 13, -3.2, 1, 1.3, -0.9], ['reeds', -13, -3.2, 0, 1.2, -0.9], ['boat', 8.4, -1.6, 1.2, 1, 0], ['drift', -5.2, -1.2, 1.3, 1, 0], ['fish', 6.4, 0.8, -0.8], ['basket', 5.6, -0.6, 0, 1, 0, { c: ['#9fa6a4', '#7f8a8c'], flat: 0.5 }]]);
  { const boat = d.add(place(scatter([['boat', 0, 0, 0, 0.9, 0, { float: true }], ['candle', 0, -0.1, 0, 0.5, 0.5, { float: true }]]), -3.7, WATER - 0.16, -8.4, 0.85), d.cast); let t = 0; d.tick((dt) => { t += dt; boat.position.y = WATER - 0.16 + Math.sin(t * 0.9) * 0.025; boat.rotation.z = Math.sin(t * 0.7) * 0.03; }); }
  { const g = d.add(lanterns([[-5.4, 0, -11, 0.9, '#ffb45c'], [-2.2, 0, -12.5, 0.8, '#ffcf70'], [1.6, 0, -13.5, 0.9, '#ff9f45'], [5.8, 0, -12, 0.8, '#ffb0a0'], [9, 0, -16, 1, '#ffcf70'], [-9.5, 0, -15, 1, '#ff9f45'], [-13, 0, -21, 1.1, '#ffd9b0'], [3.6, 0, -21, 1.1, '#ffb45c'], [14, 0, -24, 1.2, '#ff9f45'], [-4, 0, -27, 1.2, '#ffcf70']])); let t = 0; d.tick((dt) => { t += dt; g.position.set(Math.sin(t * 0.11) * 0.8, WATER + 0.02 + Math.sin(t * 0.8) * 0.015, 0); }); } // 강물에 뜬 유등
  d.pair = new THREE.Group(); d.pair.position.set(0, 0, RZ); d.cast.add(d.pair);
  const put = (p, x, z, yaw, pose) => { p.at(x, 0.02, z, yaw).play(pose); p.update(0, 1); d.pair.add(p); d.people.push(p); return p; };
  d.nongae = put(cast.nongae(), -0.7, 0.35, 0.3, 'dance'); d.lord = put(cast.shogun({ hat: 'chonmage' }), 0.75, -0.35, -0.7, 'idle');
}

export async function play(d) {
  const { audio, nongae, lord, pair } = d; audio.bed('river'); audio.bed('wind'); audio.music('sad'); d.fx.emit(5, petals([-5, 5, -9, -2]));
  await d.wait(1.5); await d.say('rock1'); await d.timegate(); await d.say('rock2', lord, { pose: 'offer' }); lord.play('idle'); await d.wait(4);
  nongae.play('idle').face(0, 9); await d.wait(0.8); audio.music(null); await d.say('rock3', nongae, { pose: 'pray' });
  await nongae.go([0.36, -0.5], { speed: 0.75 }); // 다가가서
  lord.face(-0.6, -0.5); nongae.face(0.9, -0.38); await d.wait(0.7); nongae.at(0.4, 0.02, -0.38, Math.PI / 2 + 0.05).play('hug'); lord.at(0.68, 0.02, -0.38, -Math.PI / 2).play('struggle'); audio.sfx('drum');
  await d.say('rock4', lord, { pose: 'struggle' }); lord.play('struggle');
  // 바위 옆 끝으로 밀고 나가 강으로
  let z = 0; const off = d.tick((dt) => { z = Math.min(1.3, z + dt * 1.1); pair.position.x = z; }); await d.wait(1.3); off();
  audio.sfx('horn', 0.4); let t = 0; const slow = 0.62, base = pair.position.clone();
  await new Promise((res) => { const stop = d.tick((dt) => { t += dt * slow; pair.rotation.z = -Math.min(1.75, t * t * 2.1 + t * 0.5); pair.position.set(base.x + 1.3 * t, base.y + 0.25 * t - 2.3 * t * t, base.z); if (pair.position.y < WATER - 0.35) { stop(); res(); } }); }); d.check();
  pair.visible = false; const c = [pair.position.x + 0.7, WATER, RZ - 0.3]; audio.sfx('splash');
  d.fx.burst(110, () => { const a = rand(0, 6.3), s = rand(0.3, 1.8); return { p: [...c], v: [Math.cos(a) * s, rand(1.5, 5), Math.sin(a) * s], g: 8, life: rand(0.7, 1.3), size: rand(0.06, 0.2), c: '#cfe0ff', a: 0.75 }; });
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#cfe0ff', transparent: true, depthWrite: false })); m.material.userData.own = true; m.position.set(c[0], WATER + 0.03, c[2]); d.cast.add(m); let a = -i * 0.6; m.visible = false; d.tick((dt) => { a += dt; m.visible = a > 0 && a < 5; if (m.visible) { m.scale.setScalar(0.3 + a * 1.1); m.material.opacity = 0.6 * (1 - a / 5); } }); }
  await d.wait(3.5); audio.music('sad'); await d.say('rock5'); await d.wait(1); await d.say('rock6');
  // 꽃 띄우기
  await d.say('rock7'); await d.action('방아쇠를 당겨 꽃 띄우기', 14);
  const put = (delay, x, z0) => { const f = flower(); let a = -delay; f.visible = false; d.cast.add(f); d.tick((dt) => { a += dt; f.visible = a > 0; if (a > 0) { const k = Math.min(1, a / 1.2); f.position.set(x + Math.sin(a * 0.5 + x) * 0.25, THREE.MathUtils.lerp(0.9, WATER + 0.05, k * k) + Math.sin(a * 1.8) * 0.02, z0 - Math.min(1, k) * 1.8 - Math.max(0, a - 1.2) * 0.22); f.rotation.y += dt * 0.25; } }); };
  put(0, 0.9, -2); audio.sfx('bell'); await d.wait(1.6); for (let i = 0; i < 26; i++) put(i * 0.12, ...(d.real ? [rand(-3.2, 3.2), rand(-2.2, -4.6)] : [rand(-6, 6), rand(-2.6, -9)])); audio.music('hope'); await d.wait(7);
}
