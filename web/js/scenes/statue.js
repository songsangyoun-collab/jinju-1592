// 2장 · 김시민 장군 동상 앞 — 동상에서 걸어 나온 장군이 도움을 청합니다
import * as THREE from 'three';
import { cast, spear, sword } from '../people.js';
import { Kit, rand, pick } from '../kit.js';
import { contacts } from '../gfx.js';
import { ground, mountains, trees, castleWall, place, Flag, plaque, plume, fire } from '../world.js';
import { bowMesh } from '../bow.js';
import { grain } from '../surface.js';
import { furnish } from '../props.js';

export function build(d) {
  d.sky('war');
  d.add(ground({ color: '#94876c', path: 9 })); d.add(mountains({ color: '#5b5452' }));
  d.add(place(castleWall(-60, 60, 4.2), 0, 0, -30, Math.PI));
  d.add(trees([[-9, -12, 1.5], [9.5, -13, 1.7], [-13, -6, 1.3], [14, -7, 1.5], [-6, -18, 1.6], [7, -19, 1.4], [-10, 6, 1.4], [11, 7, 1.5]]));
  const k = new Kit(); k.box(5, 0.3, 4.4, '#8f8977', { p: [0, 0.15, 0] }).box(4, 0.3, 3.4, '#9b9583', { p: [0, 0.45, 0] }).box(2.2, 2.2, 1.9, '#a39d8c', { p: [0, 1.7, 0] }).box(2.5, 0.22, 2.2, '#8b8574', { p: [0, 2.9, 0] });
  d.add(place(k.mesh(), 0, 0, -8)); d.add(place(plaque('忠武公 金時敏', 1.7, 0.42, { bg: '#2c2a26', border: '#6d654f' }), 0, 1.8, -7.02));
  const bronze = grain(new THREE.MeshLambertMaterial({ color: '#6a5b41', side: THREE.DoubleSide }), { scale: 1.6, stain: 0.5, grain: 0.35, bump: 0.5, spec: 0.22, metal: 0.6, rough: 0.52, rvar: 0.6 }); bronze.userData.own = true;
  d.statue = cast.kim({ mat: bronze, noShadow: true, size: 1.6 }); d.statue.at(0, 3, -8, 0).play('point').hold(sword(), 'L'); d.statue.update(0, 1); d.env.add(d.statue);
  d.add(contacts([[0, 0, -8, 6.6, 6], [-4.5, 0, -7.5, 0.5, 0.5], [4.5, 0, -7.5, 0.5, 0.5]])); d.shafts([[0, 2.4, -7.9, 1.9, 13, 0.2], [-2.6, 0, -9.5, 1.1, 12, 0.13], [3.4, 0, -10.5, 1.4, 12, 0.13]], { color: '#ffc08a' });
  d.drift(320, { color: '#d9c0a8', size: 0.016, fall: 0.1, wind: 0.35, alpha: 0.6 }); // 바람에 날리는 재
  for (const x of [-4.5, 4.5]) d.add(place(new Flag(x < 0 ? '#2f5d8a' : '#b3302a', { text: '晉', pole: 4.2 }), x, 0, -7.5));
  // 군영: 병사가 뛰어오는 길(좌우 뒤쪽 → 장군 옆)은 비워 둡니다
  furnish(d, [['brazier', -3.3, -2.9], ['brazier', 3.3, -2.9], ['arrows', -4.1, -2.3], ['arrows', -4.5, -2.65, 1], ['arrows', 4.2, -3.5, 2], ['bigdrum', 5.1, -2.2, -1.1], ['rack', -5.9, -3.9, 0.85], ['crate', -4.9, -1.5, 0.5], ['shields', 6.3, -4.4, -0.8]], d.cast);
  furnish(d, [['rack', 7.4, -5.8, -0.7], ['cannon', -7.6, -1.3, 0.7], ['cannon', 8, -0.7, -0.7], ['cannon', -8.6, -13.5, 0.2], ['cannon', 8.6, -14, -0.2], ['stonepile', -6.4, 0.6], ['stonepile', 6.9, 1.4], ['tent', -13, -1.6, 1.2], ['tent', 13.4, -2, -1.2], ['tent', -14, 5, 1.5, 1.1], ['crate', 10.6, 0.8, 0.3], ['crate', 10.8, 0.8, 0.1, 0.8, 0.52], ['sack', -10.4, 1.6, 0.8], ['cart', -11, -8.5, 1.1], ['stake', -15, -13, 0.3], ['stake', 16, -14, -0.3], ['arrows', -6.9, -2.9], ['jars', 11.5, 4.6, -1.3], ['cauldron', -10.2, 3.6]]);
  d.kim = d.person(cast.kim(), 0, 0, -5.2, 0); d.kim.visible = false;
}

export async function play(d) {
  const { audio, kim } = d; audio.bed('wind'); d.fx.emit(3, plume(-30, 3, -55, 6)); d.fx.emit(6, fire(30, 4, -60, 5)); d.fx.emit(2, plume(30, 4, -60, 6)); for (const x of [-3.3, 3.3]) d.fx.emit(9, fire(x, 1.18, -2.9, 0.45));
  await d.wait(1.5); await d.say('kim1'); await d.timegate();
  // 동상의 빛이 내려와 장군이 됩니다
  audio.sfx('gate');
  d.fx.burst(150, () => ({ p: [rand(-0.8, 0.8), rand(3, 6), -7.6 + rand(-0.5, 0.5)], v: [rand(-0.3, 0.3), rand(-2.6, -1), rand(0.9, 1.8)], life: rand(1.2, 2.4), size: rand(0.06, 0.16), c: pick(['#ffd58a', '#fff3d6', '#ff9d4a']) }));
  await d.wait(1.7); kim.visible = true;
  d.fx.burst(120, () => { const a = rand(0, 6.3); return { p: [Math.cos(a) * 0.5, rand(0, 2), -5.2 + Math.sin(a) * 0.5], v: [Math.cos(a) * 0.7, rand(0.3, 1), Math.sin(a) * 0.7], life: rand(0.7, 1.6), size: rand(0.05, 0.13), c: '#ffe2a3' }; });
  audio.sfx('drum'); await d.wait(1.2); audio.music('tense');
  await kim.go([0, -2.6], { speed: 1.3 }); kim.face(0, 0); await d.say('kim2', kim);
  for (const s of [-1, 1]) { const q = d.person(cast.soldier(), s * 7, 0, -9).hold(spear()); q.go([s * 1.9, -3.9], { speed: 3, pose: 'run', then: 'guard' }).then(() => q.face(0, 0)); }
  await d.say('kim3', kim, { pose: 'point' }); audio.sfx('boom', 0.6); await d.wait(0.6); await d.say('kim4', kim);
  await d.action('방아쇠를 당겨 “함께하겠습니다” 답하기', 14, [0, 0, -1.3]);
  // 활을 건넵니다
  const bow = bowMesh(); bow.position.set(0, 1.35, -1.95); bow.rotation.z = Math.PI / 2; d.cast.add(bow); audio.sfx('bell');
  const from = bow.position.clone(); await d.say('kim5', kim, { pose: 'offer' });
  let t = 0; const h = new THREE.Vector3(), off = d.tick((dt) => { t = Math.min(1, t + dt / 1.6); d.head(h); h.y -= 0.35; h.z -= 0.6; const e = t * t * (3 - 2 * t); bow.position.lerpVectors(from, h, e); bow.rotation.z = (Math.PI / 2) * (1 - e); });
  await d.action('방아쇠를 당겨 활 받기', 8); off(); bow.removeFromParent(); audio.sfx('draw');
  d.people.forEach((p) => p !== kim && p.play('cheer')); audio.sfx('cheer', 0.5); await d.say('kim6', kim, { pose: 'point' }); await d.wait(0.6);
}
