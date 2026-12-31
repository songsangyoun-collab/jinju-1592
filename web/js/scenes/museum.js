// 6장 · 국립진주박물관 앞 — 논개와 김시민, 그리고 마지막 등불
import * as THREE from 'three';
import { cast, spear } from '../people.js';
import { Kit, rand, pick, paintFlat, glow } from '../kit.js';
import { contacts } from '../gfx.js';
import { furnish } from '../props.js';
import { ground, mountains, trees, roof, place, lantern, lanterns, plaque } from '../world.js';

export function build(d) {
  d.sky('night'); d.add(ground({ color: '#77736a', color2: '#4f5d45', path: 10 })); d.add(mountains({ color: '#1d2a47' }));
  // 목탑을 층층이 펼친 듯한 박물관
  const k = new Kit(); k.box(30, 0.6, 12, '#8d887c', { p: [0, 0.3, 0] });
  for (let i = 0; i < 5; i++) k.box(9, 0.12, 0.45, '#9d988b', { p: [0, 0.06 + i * 0.12, 8.2 - i * 0.45] });
  for (const [x, w, y, dd, H] of [[0, 13, 0.6, 9, 3], [-10.6, 8, 0.6, 7, 2.35], [10.6, 8, 0.6, 7, 2.35]]) { k.box(w - 2, H, dd - 2, '#a89f8c', { p: [x, y + H / 2, 0] }); for (let i = 0; i < 6; i++) k.box(0.3, H, 0.35, '#c4bca8', { p: [x - (w - 2) / 2 + ((w - 2) * i) / 5, y + H / 2, dd / 2 - 0.9] }); const r = new Kit(); roof(r, w + 1.6, dd + 1.6, x ? 1.3 : 1.8, y + H + 0.1, { lift: x ? 0.15 : 0.3, crest: !!x }); r.parts.forEach((g) => { g.translate(x, 0, 0); k.parts.push(g); }); }
  for (const s of [-1, 1]) k.box(2.4, 2.1, 3, '#a89f8c', { p: [s * 6.6, 1.65, 0] }); // 옆채로 이어지는 복도
  k.box(6, 1.5, 4.5, '#a89f8c', { p: [0, 6, 0] }); roof(k, 9, 7, 1.9, 6.8, { lift: 0.4 });
  d.add(place(k.mesh(paintFlat), 0, 0, -24)); d.add(place(plaque('국립진주박물관', 3.4, 0.6), 0, 3.35, -18.55));
  const win = new Kit(); for (let i = 0; i < 5; i++) win.box(1.5, 2, 0.05, '#ffcf85', { p: [-4.4 + i * 2.2, 2, -20.45], shade: 0 }); d.add(win.mesh(glow));
  d.add(trees([[-13, -11, 1.7], [13, -12, 1.8], [-17, -4, 1.4], [17, -5, 1.6], [-11, 7, 1.5], [12, 8, 1.4]]));
  furnish(d, [['lampstone', -4.7, -3.6], ['lampstone', 4.7, -3.6], ['sign', -4.2, -1.5, 0.95], ['sign', 4.2, -1.5, -0.95], ['flowers', -5.2, -5.2], ['flowers', 5.2, -5.2], ['flowers', -5.1, -2.5, 1], ['flowers', 5.1, -2.5, 1]], d.cast);
  furnish(d, [['lampstone', -4.7, -10], ['lampstone', 4.7, -10], ['lampstone', -4.7, -15.5], ['lampstone', 4.7, -15.5], ['pagoda', -9, -8.6, 0.3], ['cannon', 8.6, -8.4, -0.5, 1.1], ['sign', 6.9, -7, -0.6], ['sign', -7, -7, 0.6], ['bench', -6.6, -1.4, 1.3], ['bench', 6.6, -1.4, -1.3], ['bench', -7.4, -12.4, 0.4], ['bench', 7.4, -12.4, -0.4], ['jars', 11.8, -4.2, -0.9], ['jangseung', -9.6, -14, 0.4, 1.1], ['jangseung', -8.5, -14.4, 0.3, 1.1, 0, { f: true }], ['flowers', -9, -6.9], ['flowers', 8.6, -6.4], ['flowers', -10.4, -9], ['flowers', 6.2, -14.6, 0, 1.2], ['flowers', -6.2, -14.6, 0, 1.2]]);
  const L0 = []; for (const s of [-1, 1]) for (let i = 0; i < 6; i++) L0.push([s * (2.7 + i * 0.12), 0, -2 - i * 2.4, 0.9, pick(['#ff9f45', '#ffcf70', '#ff7f6a', '#9fd6c2'])]); d.add(lanterns(L0), d.cast); d.add(contacts(L0.map(([x, y, z]) => [x, y, z, 0.55, 0.55])), d.cast);
  d.add(contacts([[0, 0, -18.4, 33, 2.4]])); d.shafts([[-4, 0, -9, 1.6, 15, 0.09], [4.5, 0, -11, 1.8, 16, 0.09], [0, 0, -14, 2, 17, 0.09]], { color: '#a9c2f5' }); d.drift(260, { color: '#ffce86', size: 0.018, fall: -0.09, wind: 0.08, alpha: 0.8 }); // 떠오르는 불티
  d.kim = d.person(cast.kim(), -0.95, 0, -4.6, 0.15, 'guard'); d.nongae = d.person(cast.nongae(), 0.95, 0, -4.6, -0.15, 'pray');
  d.crowd = [[cast.soldier({ lo: true }).hold(spear()), -2.6, -6.4], [cast.woman({ lo: true, top: '#f0dcae', bottom: '#8a4b3c' }), 2.5, -6.2], [cast.child(), 1.75, -5.7], [cast.scholar({ old: true }), -1.9, -7.2], [cast.man({ lo: true }), 3.2, -7.2], [cast.soldier({ lo: true }), -3.5, -7.4], [cast.woman({ lo: true }), 0.5, -7.6]].map(([p, x, z]) => d.person(p, x, 0, z, -x * 0.09));
  [d.kim, d.nongae, ...d.crowd].forEach((p) => { p.visible = false; });

  // 하늘로 오르는 등불
  const N = 170, geo = lantern('#ffb45c', 1.1); d.sky2 = new THREE.InstancedMesh(geo.geometry, glow, N); d.sky2.frustumCulled = false; const M = new THREE.Matrix4(), c = new THREE.Color();
  const L = Array.from({ length: N }, (_, i) => { d.sky2.setColorAt(i, c.set(pick(['#ffffff', '#ffd9b0', '#ffb0a0', '#d9ffe9']))); const a = rand(-2.2, 2.2), r = rand(7, 60); return { x: Math.sin(a) * r, z: -Math.cos(a) * r, y: -rand(1, 26), s: rand(0.45, 0.8), o: rand(0, 9) }; });
  let on = false, t = 0; d.sky2.release = () => { on = true; d.sky2.visible = true; }; d.sky2.visible = false;
  d.sky2.tick = (dt) => { if (!on) return; t += dt; L.forEach((l, i) => { l.y += l.s * dt * 1.5; d.sky2.setMatrixAt(i, M.makeScale(l.y > 0 ? 1 : 0.0001, l.y > 0 ? 1 : 0.0001, l.y > 0 ? 1 : 0.0001).setPosition(l.x + Math.sin(t * 0.4 + l.o) * 0.6, l.y, l.z)); }); d.sky2.instanceMatrix.needsUpdate = true; }; d.add(d.sky2, d.cast);
}

export async function play(d) {
  const { audio, kim, nongae } = d; audio.bed('wind'); audio.music('hope');
  const appear = (p, n = 60) => { p.visible = true; const { x, z } = p.position; d.fx.burst(n, () => { const a = rand(0, 6.3); return { p: [x + Math.cos(a) * 0.4, rand(0, 1.9), z + Math.sin(a) * 0.4], v: [Math.cos(a) * 0.4, rand(0.3, 1), Math.sin(a) * 0.4], life: rand(0.8, 1.8), size: rand(0.04, 0.11), c: pick(['#ffe2a3', '#ffc979']) }; }); };
  await d.wait(1.5); await d.say('end1'); await d.timegate(); audio.sfx('gate'); appear(kim, 90); await d.wait(0.8); appear(nongae, 90); await d.wait(1);
  kim.go([-0.75, -2.7], { speed: 0.9, then: 'guard' }); await nongae.go([0.75, -2.7], { speed: 0.9 }); kim.face(0, 0); nongae.face(0, 0);
  await d.say('end2', kim); nongae.play('greet'); await d.wait(1.3); await d.say('end3', nongae, { pose: 'pray' });
  for (const p of d.crowd) { appear(p, 30); await d.wait(0.35); } await d.say('end4', kim); await d.say('end5', nongae, { pose: 'offer' });
  const mine = lantern('#ffb45c', 0.8), h = d.head(); mine.position.set(h.x, h.y - 0.45, h.z - 0.75); d.cast.add(mine); await d.action('방아쇠를 당겨 등불 띄우기', 14);
  let v = 0; d.tick((dt) => { v = Math.min(0.8, v + dt * 0.25); mine.position.y += v * dt; mine.position.z -= dt * 0.3; }); audio.sfx('bell'); await d.wait(1.5); d.sky2.release();
  kim.play('idle'); nongae.play('idle'); await d.wait(4); d.crowd.forEach((p, i) => p.play(i % 2 ? 'pray' : 'wave')); await d.say('end6'); nongae.play('greet'); kim.play('greet'); await d.wait(2); kim.play('guard'); nongae.play('wave'); await d.wait(8);
}
