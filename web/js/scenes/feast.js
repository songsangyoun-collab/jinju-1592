// 4장 · 촉석루 — 성이 무너진 뒤 왜장들의 연회, 그리고 논개 (1593년 6월)
import * as THREE from 'three';
import { cast, cup } from '../people.js';
import { Kit, rand, glow } from '../kit.js';
import { contacts } from '../gfx.js';
import { furnish, screen } from '../props.js';
import { mountains, pavilion, river, table, lanterns, drum, gayageum, place, Flag, trees } from '../world.js';

export function build(d) {
  const sky = d.sky('dusk'), low = -9; d.viewer(0, 0, 3.5);
  d.add(pavilion()); d.add(place(mountains({ color: '#4c4660', from: -1.9, to: 1.9, h: 38, r: 200 }), 0, low, 0));
  d.add(place(river({ w: 420, d: 130, tint: '#4a4f74', fog: sky.fog, sun: [-0.62, 0.2, -0.75] }), 0, low, -76));
  const far = new Kit().box(420, 2, 60, '#4c4a45', { p: [0, low - 0.2, -168] }).box(420, 1, 80, '#5c5546', { p: [0, low + 5.6, 32] }).box(420, 7, 6, '#696253', { p: [0, low + 2.4, -9], r: [0.35, 0, 0] }); d.add(far.mesh());
  d.add(trees([[-15, 2, 1.6, -3.3], [15, 1, 1.7, -3.3], [-17, -5, 1.3, -4], [17, -6, 1.5, -4], [-13, 12, 1.5, -3.3], [13, 13, 1.6, -3.3]]));
  const L = []; for (const x of [-5.9, -3, 3, 5.9]) for (const z of [-4.2, 0.5]) L.push([x, d.real ? 0.02 : 2.45, z, 0.95]); d.add(lanterns(L, '#ffb04d'), d.cast); // 현실에서는 매달 곳이 없어 바닥에 둡니다
  if (d.real) { const m = new Kit(); for (let i = 0; i < 9; i++) m.box(8.6, 0.012, 0.56, i % 2 ? '#b59b62' : '#a98e56', { p: [0, 0.006, -4.6 + i * 0.57], shade: 0 }); d.add(m.mesh(), d.cast); } // 돗자리
  for (const x of [-7.9, 7.9]) d.add(place(new Flag('#7d2a27', { pole: 3.2 }), x, -1.2, -5.6));

  for (const x of [-2.6, 2.6]) { const l = new THREE.PointLight('#ffb56a', d.real ? 2 : 6.5, 12, 1.5); l.position.set(x, d.real ? 0.5 : 2, 1.5); d.add(l, d.cast); } // 등불 빛
  d.lord = d.person(cast.shogun(), 0, 0.02, -3.9, 0, 'drink'); d.lord.hold(cup()); const T = [[0, -3.05]];
  d.guests = [];
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const z = -2.7 + i * 1.75, big = i === 0, q = d.person((big ? cast.shogun : cast.raider)({ lo: !big, hat: 'chonmage', armor: big ? '#3b2a33' : '#4a4238', size: 1 }), s * 3.5, 0.02, z, -s * Math.PI / 2, 'drink'); q.hold(cup()); d.guests.push(q); T.push([s * 2.72, z]);
  }
  { const g = table(), m = new THREE.InstancedMesh(g.geometry, g.material, T.length), M = new THREE.Matrix4(); T.forEach(([x, z], i) => m.setMatrixAt(i, M.makeTranslation(x, 0, z))); d.add(m, d.cast); } // 소반은 한 번에 그립니다
  d.add(contacts([...T.map(([x, z]) => [x, 0, z, 0.95, 0.95]), [-5.05, 0, -3.25, 0.8, 0.8], [5.1, 0, -3.25, 0.5, 1.7, 0.55]]), d.cast);
  d.shafts([[-3.6, 0, -2.6, 0.75, 9, 0.2], [-1.3, 0, -3.3, 0.6, 9, 0.16], [-5.6, 0, -1.2, 0.8, 9, 0.18], [1.4, 0, -4.2, 0.7, 9, 0.14]], { color: '#ffb27d' }); d.drift(260, { color: '#ffd9a6', size: 0.011, fall: 0.03, wind: 0.05, alpha: 0.75, box: [13, 3.6, 10] }); // 햇살 속 먼지
  d.band = [d.person(cast.woman({ lo: true, top: '#dbe3d2', bottom: '#3f5f6e' }), -5.6, 0.02, -3.6, 1.0, 'drum'), d.person(cast.woman({ lo: true, top: '#e8d3c3', bottom: '#6b4a72' }), 5.6, 0.02, -3.6, -1.0, 'strum')];
  d.add(place(drum(), -5.05, 0, -3.25, 1.0), d.cast); d.add(place(gayageum(), 5.1, 0.02, -3.25, 0.55), d.cast);
  furnish(d, [['candle', -2.35, -4.2], ['candle', 4.55, -2.2], ['candle', -4.55, -2.2], ['candle', 4.5, 1.7], ['candle', -4.5, 1.7], ['wine', -4.1, -4.4], ['wine', 4.1, -4.5, 1], ['feast', -4.7, -0.9, Math.PI / 2], ['feast', 4.7, -0.9, Math.PI / 2], ['katana', -1.55, -4.15, 0.15], ['censer', -1.05, -3.3], ['wine', 4.9, 0.6, 2, 0.8], ['wine', -4.9, 0.6, 0.5, 0.8]], d.cast);
  d.add(place(screen(3.9, 1.6), 0, 0, -4.72), d.cast); // 상석 뒤 산수 병풍
  d.dancers = [-1.35, 1.35].map((x, i) => d.person(cast.nongae({ top: i ? '#d9e4dc' : '#e6dcec', bottom: i ? '#3f6f74' : '#56518a', collar: '#5a4a80', ribbon: '#5a4a80', sleeve: i ? '#d9e4dc' : '#e6dcec' }), x, 0, -1.5, 0, 'dance'));
  d.nongae = d.person(cast.nongae(), 0, 0, -0.9, 0, 'dance');
}

export async function play(d) {
  const { audio, nongae, lord } = d; audio.bed('river'); audio.music('sad');
  await d.wait(1.2); await d.say('feast1'); await d.timegate(); audio.music('feast'); audio.bed('crowd'); await d.wait(1.5);
  await d.say('feast2', lord, { pose: 'drink' }); audio.sfx('cheer', 0.35); d.guests.forEach((g) => { g.t = rand(0, 1); });
  await d.say('feast3'); audio.bed('crowd', false);
  await nongae.go([0.25, 1.95], { speed: 0.8 }); nongae.face(0, 3.4); audio.music('sad'); await d.wait(0.5); await d.say('feast4', nongae, { pose: 'pray' });
  // 가락지
  const ring = new Kit().ring(0.045, 0.011, '#8fd0ae', { shade: -0.5, seg: 26 }).mesh(glow); const h = d.head(); ring.position.set(h.x + 0.02, Math.max(0.95, h.y - 0.32), h.z - 0.62); d.cast.add(ring);
  let to = null, t = 0; const from = ring.position.clone();
  d.tick((dt) => { ring.rotation.y += dt * 1.6; if (to) { t = Math.min(1, t + dt / 1.3); ring.position.lerpVectors(from, to, t * t * (3 - 2 * t)); ring.position.y += Math.sin(t * Math.PI) * 0.12; if (t === 1) ring.visible = false; } });
  d.fx.burst(24, () => ({ p: from.toArray(), v: [rand(-0.3, 0.3), rand(-0.3, 0.3), rand(-0.3, 0.3)], life: rand(0.6, 1.2), size: 0.03, c: '#c9f2dc' }));
  await d.say('feast5', nongae, { pose: 'offer' }); nongae.play('offer');
  await d.action('방아쇠를 당겨 가락지 건네기', 14); to = new THREE.Vector3(); nongae.j.foreR.getWorldPosition(to); d.W.worldToLocal(to); await d.wait(1.4); audio.sfx('bell'); nongae.play('pray');
  await d.say('feast6', nongae, { pose: 'greet' });
  await nongae.go([[0.9, -0.4], [0.75, -2.5]], { speed: 0.85 }); nongae.face(0, -3.9); await d.say('feast7', nongae, { pose: 'offer' });
  lord.play('idle').face(nongae.position.x, nongae.position.z); await d.wait(1.2); d.dancers.forEach((x) => x.play('greet'));
  nongae.go([[2.2, -3.8], [2.5, -4.6]], { speed: 0.9 }); await d.wait(0.8); lord.go([[1.2, -3.7], [1.6, -4.4]], { speed: 0.8 }); await d.wait(3.2); audio.music(null); nongae.face(0, 3.4); await d.wait(1.8);
}
