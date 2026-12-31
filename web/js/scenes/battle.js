// 3장 · 성벽 — 활을 들고 진주성을 지킵니다 (1차 진주성 전투, 1592년 10월)
import * as THREE from 'three';
import { cast, spear } from '../people.js';
import { Kit, rand, pick } from '../kit.js';
import { grain } from '../surface.js';
import { ground, mountains, trees, castleWall, place, Flag, ladder, army, plume, fire } from '../world.js';
import { Bow, bowMesh } from '../bow.js';
import { furnish } from '../props.js';

let LOW = -5; // 적이 서 있는 높이: 성벽 아래. 현실 배경에서는 관람객과 같은 땅
const LADDERS = [-6.2, 0.4, 6.4];

export function build(d) {
  LOW = d.real ? 0 : -5; if (d.real) d.add(shieldWall(), d.cast);
  d.sky('battle');
  d.add(place(ground({ color: '#83765a', color2: '#77784f', path: 30 }), 0, LOW, 0)); d.add(place(mountains({ color: '#596553' }), 0, LOW, 0));
  d.add(place(castleWall(-70, 70, 5, 2.6, 0.62), 0, LOW, 0.35, Math.PI));
  d.add(trees([[-26, -30, 1.6, LOW], [25, -34, 1.8, LOW], [-34, -46, 2, LOW], [36, -50, 2, LOW], [-14, 12, 1.7, LOW], [15, 14, 1.8, LOW]]));
  d.shafts([[-7, LOW, -16, 1.8, 17, 0.12], [3, LOW, -20, 2.2, 18, 0.12], [11, LOW, -15, 1.7, 17, 0.12], [-15, LOW, -24, 2.4, 20, 0.12]], { color: '#ffdca8' }); d.drift(360, { color: '#e0cdb0', size: 0.016, fall: 0.12, wind: 0.5, alpha: 0.6 });
  furnish(d, [['arrows', -1.15, -0.5], ['arrows', 3.45, -0.45, 1], ['arrows', -6.6, -0.45, 2], ['stonepile', -3.8, -0.4, 0, 0.62], ['stonepile', 5.6, -0.4, 1, 0.62], ['cannon', 2.95, 0.55, Math.PI, 0.85], ['bigdrum', -10.4, 0.55, 0.4], ['brazier', -6.4, 0.95, 0, 0.9], ['brazier', 6, 0.95, 0, 0.9], ['shields', 8.2, 1.15, Math.PI, 0.8], ['crate', -4.4, 1.2, 0.1, 0.8]], d.cast);
  furnish(d, [['stake', -13, -15, 0.2, 1.2, LOW, { w: 5 }], ['stake', 14, -17, -0.2, 1.2, LOW, { w: 5 }], ['stake', -22, -22, 0.4, 1.2, LOW, { w: 5 }], ['stake', 23, -24, -0.3, 1.2, LOW, { w: 5 }], ['tent', -30, -58, 0.3, 1.8, LOW], ['tent', -17, -61, 0, 1.8, LOW], ['tent', 16, -61, 0.1, 1.8, LOW], ['tent', 31, -57, -0.3, 1.8, LOW], ['cart', -20, -40, 1.1, 1.1, LOW], ['cart', 21, -44, -0.8, 1.1, LOW], ['shields', -11, -26, 0, 1.3, LOW], ['shields', 12, -29, 0, 1.3, LOW], ['drift', -9, -19, 0.7, 1.4, LOW], ['drift', 10, -12, 2.1, 1.4, LOW]]);
  d.army = army(260, [-48, 48, -96, -62]); d.army.baseY = LOW; d.add(d.army);
  for (const x of [-24, -9, 9, 24]) d.add(place(new Flag('#7d2a27', { pole: 5, h: 2.4, w: 0.8 }), x, LOW, -60));
  for (const x of [-9, -3.4, 3.4, 9]) d.add(place(new Flag(x < 0 ? '#2f5d8a' : '#b3302a', { text: '晉' }), x, 0, 1.3));
  d.kim = d.person(cast.kim(), 1.55, 0, -0.35, Math.PI - 0.3, 'point');
  d.allies = [-8, -5.2, -2.4, 4.2, 6.9].map((x) => { const q = d.person(cast.soldier({ lo: true }), x, 0, -0.1, Math.PI, 'archer'); const b = (q.bow = bowMesh()); b.rotation.x = -Math.PI / 2; q.hold(b, 'L'); return q; }); // 시위가 몸쪽으로 오게 쥡니다
  d.enemies = Array.from({ length: 13 }, (_, i) => { const q = d.person(cast.raider(i % 3 ? { lo: true } : { lo: true, armor: '#4b2628' }), 0, LOW, -80); if (i % 2) q.hold(spear()); q.visible = false; q.state = 'free'; q.vel = new THREE.Vector3(); q.mark = { pos: q.position, vel: q.vel, body: q.body, hit: null }; return q; });
  d.ladders = LADDERS.map((x) => { const l = place(ladder(5.7), x, LOW, -2.4); l.rotation.x = 0.2; l.visible = false; return d.add(l, d.cast); });
}

// 현실 배경용 방패 벽: 관람객 앞은 낮게 틔워 둡니다
function shieldWall() {
  const k = new Kit(); for (let x = -9.2; x <= 9.2; x += 0.66) { const h = Math.abs(x) < 1.3 ? 0.82 : 1.12, t = rand(-0.03, 0.03), z = -1.75 + rand(-0.05, 0.05); k.box(0.6, h, 0.045, pick(['#6b4a30', '#74523a', '#5f422c']), { p: [x, h / 2, z], r: [-0.14, 0, t], shade: 0.35 }); k.box(0.62, 0.05, 0.06, '#34373c', { p: [x, h * 0.8, z - 0.02], r: [-0.14, 0, t] }).box(0.62, 0.05, 0.06, '#34373c', { p: [x, h * 0.25, z + 0.02], r: [-0.14, 0, t] }); k.beam([x, h * 0.75, z + 0.05], [x, 0, z + 0.55], 0.022, '#4f3524'); }
  return k.mesh();
}

// 볏짚 과녁
function strawTarget() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#c9a964'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 1500; i++) { g.strokeStyle = `rgba(${Math.random() < 0.5 ? '90,64,28' : '244,224,164'},${Math.random() * 0.5})`; g.beginPath(); const a = Math.random() * 6.3, r = Math.random() * 126; g.arc(128, 128, r, a, a + 0.25); g.stroke(); }
  for (const [r, f] of [[92, '#e9e2cf'], [66, '#23303f'], [40, '#e9e2cf'], [20, '#b3302a']]) { g.globalAlpha = 0.86; g.fillStyle = f; g.beginPath(); g.arc(128, 128, r, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const face = new THREE.MeshLambertMaterial({ map: t }), side = grain(new THREE.MeshLambertMaterial({ color: '#b08f4f' }), { scale: 3 }); face.userData.own = side.userData.own = true;
  const o = new THREE.Group(), disc = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.16, 32), [side, face, side]); disc.rotation.x = Math.PI / 2; disc.position.y = 1.25; const k = new Kit(); for (const x of [-0.42, 0.42]) k.beam([x, 1.75, -0.14], [x * 1.35, 0, 0.06], 0.03, '#5f422c'); k.beam([0, 1.7, -0.14], [0, 0, -0.75], 0.03, '#5f422c').beam([-0.5, 0.62, -0.02], [0.5, 0.62, -0.02], 0.028, '#5f422c'); o.add(disc, k.mesh()); return o;
}

export async function play(d) {
  const { audio, kim, enemies } = d; let down = 0, morale = 5, left = 0, heads = 0, practice = [];
  const show = () => d.hud.score(`물리친 적 ${down}${heads ? `  급소 ${heads}` : ''}   성벽 ${'●'.repeat(morale)}${'○'.repeat(5 - morale)}`);
  const free = (e) => { e.stop(); e.visible = false; e.state = 'free'; left--; };
  const strike = (e, p, { head, power }) => { // 약하게 쏜 화살은 갑옷에 막혀 주춤하기만 합니다
    if (!head && power < 0.45 && !e.hurt) { e.hurt = true; if (e.path) e.path.speed *= 0.55; audio.sfx('clash', 0.7); d.fx.smoke(p.toArray(), 3, '#d9cdb8', 0.3); return; }
    if (head) heads++; topple(e, p.toArray());
  };
  const topple = (e, at) => {
    if (e.state !== 'run' && e.state !== 'climb') return; e.stop(); const high = e.state === 'climb'; e.state = 'down'; e.play('fall'); e.t0 = 1.5; e.vy = 0; e.drop = high; down++; show();
    audio.sfx('hit'); d.fx.smoke(at || [e.position.x, e.position.y + 1, e.position.z], 5, '#d9cdb8', 0.5);
  };
  const breach = (e) => { const g = d.allies.reduce((a, b) => (Math.abs(a.position.x - e.position.x) < Math.abs(b.position.x - e.position.x) ? a : b)); g.play('cheer'); setTimeout(() => !d.dead && g.play('archer'), 900); morale = Math.max(1, morale - 1); topple(e); down--; show(); audio.sfx('clash'); };
  const marks = []; for (const e of enemies) e.mark.hit = (p, how) => strike(e, p, how);
  const live = () => { marks.length = 0; for (const e of enemies) if (e.state === 'run' || e.state === 'climb') marks.push(e.mark); for (const t of practice) if (!t.done) marks.push(t); return marks; };
  const spawn = () => {
    const e = enemies.find((x) => x.state === 'free'); if (!e) return false; const i = Math.floor(rand(0, 3)), lx = LADDERS[i]; e.lane = i; e.hurt = false; e.state = 'run'; e.visible = true; e.body.rotation.x = 0;
    if (d.real) { // 연기 속에서 나타나 땅 위로 달려옵니다
      e.at(rand(-10, 10), 0, rand(-27, -21), 0); d.fx.smoke([e.position.x, 0.9, e.position.z], 12, '#cfc6b6', 1.8);
      e.go([[e.position.x * 0.6 + rand(-2, 2), -11], [lx * 0.7 + rand(-0.8, 0.8), -2.9]], { speed: rand(2.1, 2.9), pose: 'run' }).then(() => { if (e.state === 'run' && !d.dead) breach(e); }); return true;
    }
    e.at(rand(-17, 17), LOW, rand(-52, -44), 0); const mid = [THREE.MathUtils.lerp(e.position.x, lx, 0.5) + rand(-3, 3), rand(-26, -20)];
    e.go([mid, [lx + rand(-0.1, 0.1), -3.1]], { speed: rand(2.6, 3.5), pose: 'run' }).then(() => { if (e.state !== 'run' || d.dead) return; e.state = 'climb'; e.at(lx, LOW, -2.75, 0).play('climb'); }); return true;
  };
  d.tick(() => { for (const q of d.allies) q.bow.pull(q.draw * 0.36); });
  d.tick((dt) => { for (const e of enemies) {
    if (e.state === 'run') { const p = e.path?.points[0]; if (p) e.vel.set(p[0] - e.position.x, 0, p[1] - e.position.z).normalize().multiplyScalar(e.path.speed); }
    else if (e.state === 'climb') {
      e.vel.set(0, 0.75, 0.15); e.position.addScaledVector(e.vel, dt);
      if (e.position.y > -1.05) breach(e);
    } else if (e.state === 'down') {
      if (e.drop && e.position.y > LOW) { e.vy -= 9.8 * dt; e.position.y = Math.max(LOW, e.position.y + e.vy * dt); e.position.z -= dt * 1.2; }
      if ((e.t0 -= dt) < 0) { d.fx.smoke([e.position.x, e.position.y + 0.3, e.position.z], 8, '#b9ab93', 0.8); free(e); }
    } } });
  const wave = async (n, every) => {
    left = n; let made = 0; const t0 = d.tick(() => {}); d.ladders.forEach((l) => { l.visible = !d.real; });
    while (made < n) { if (spawn()) made++; await d.wait(rand(every * 0.6, every * 1.3)); }
    let limit = 32; while (left > 0 && limit-- > 0) await d.wait(1);
    enemies.filter((e) => e.state !== 'free').forEach((e) => { e.stop(); e.state = 'free'; e.visible = false; }); t0();
  };

  audio.bed('war'); audio.bed('wind'); audio.music('tense'); d.fx.emit(3, plume(-34, LOW, -70, 7, '#3d3735')); d.fx.emit(8, fire(-34, LOW + 1, -70, 5)); d.fx.emit(2, plume(40, LOW, -80, 8, '#4a423d'));
  await d.wait(1); d.timegate().catch(() => {}); await d.wait(1.8); audio.sfx('horn');
  const bow = new Bow(d, live); bow.groundY = LOW; show();
  await d.say('war1', kim, { pose: 'point' });
  // 과녁 두 개를 맞히거나 20초가 지나면 전투가 시작됩니다
  const how = () => (bow.twoHands() ? '활 가까이에서 다른 손 방아쇠를 누른 채 뒤로 당겼다가 놓으세요' : '꾹 눌러 시위를 당기고, 손을 떼면 쏩니다'); d.hud.tip(how());
  practice = [-2.6, 0.2, 3].map((x, i) => { const z = d.real ? -9 - i : -12 - i * 1.5, o = d.add(place(strawTarget(), x, LOW, z), d.cast), t = { pos: new THREE.Vector3(x, LOW, z), vel: new THREE.Vector3(), r: 0.6, h: 1.85, aim: [0.676], mesh: o, hit: (p) => { t.done = true; audio.sfx('stick'); audio.sfx('bell', 0.35); d.fx.smoke([p.x, p.y, p.z], 4, '#d9bd7a', 0.35); d.hud.tip(practice.filter((q) => q.done).length > 1 ? '좋습니다! 이제 적을 막아 주세요' : '명중! 하나 더 맞혀 보세요'); } }; return t; });
  for (let i = 0; i < 40 && practice.filter((t) => t.done).length < 2; i++) await d.wait(0.5);
  await d.wait(1.2); d.hud.tip(); const targets = practice; practice = []; targets.forEach((t) => { d.fx.smoke([t.pos.x, LOW + 1.2, t.pos.z], 8, '#cfc0a0', 0.9); t.mesh.visible = false; });
  // 전장의 소리와 총 연기, 아군의 지원 사격
  (async () => { while (!d.over) {
    await d.wait(rand(1.6, 3.4)); const x = rand(-40, 40);
    if (Math.random() < 0.55) { audio.sfx('gun', 0.35); d.fx.smoke([x, LOW + 1.5, -60], 5, '#d8d2c6', 2); } else if (Math.random() < 0.4) { audio.sfx('boom', 0.4); d.fx.smoke([x, LOW, rand(-40, -22)], 9, '#8c7a5d', 2.4); }
    const run = enemies.filter((e) => e.state === 'run' && e.position.z > (d.real ? -14 : -24)); if (run.length > 3) { topple(pick(run)); down--; show(); }
  } })().catch(() => {});
  const w1 = wave(6, 1.9); w1.catch(() => {}); await d.wait(3); await d.say('war2', kim, { pose: 'cheer' }); await w1;
  audio.sfx('drum'); await d.say('war3', kim, { pose: 'point' });
  const helper = d.person(cast.woman({ top: '#e5d3b0', bottom: '#6d5a49' }), -4.5, 0, 1.25, 1.6); helper.go([-1.5, 1.1], { speed: 1.2 }).then(() => !d.dead && helper.play('offer').face(0, 0));
  const w2 = wave(9, 1.6); w2.catch(() => {}); await d.wait(2.5); await d.say('war4', helper); morale = Math.min(5, morale + 1); show(); helper.play('pray'); await w2;
  audio.sfx('gong'); await d.say('war5', kim, { pose: 'cheer' }); await wave(12, 1.25);
  // 승리
  d.over = true; bow.remove(); d.stage.aimZoom = 0; if (d.stage.mode === 'desktop') { let k = 0; const l = d.stage.look, turn = d.tick((dt) => { l.yaw += (-1.0 - l.yaw) * dt * 2; l.pitch += (-0.04 - l.pitch) * dt * 2; if ((k += dt) > 2.5) turn(); }); } d.hud.tip(); audio.music('hope'); audio.sfx('cheer'); audio.sfx('gong'); d.ladders.forEach((l) => { l.visible = false; }); audio.bed('war', false);
  const away = d.tick((dt) => { d.army.position.z -= dt * 5; }); d.allies.forEach((a) => a.play('cheer')); helper.play('cheer'); kim.play('cheer').face(0, 0); d.skyObj.fade('day', 5);
  await d.say('war6', d.allies[2], { pose: 'cheer' }); audio.sfx('cheer'); d.result = { down, heads, shots: bow.shots, hits: bow.hits };
  d.hud.score(bow.shots ? `맞힌 화살 ${bow.hits}/${bow.shots}발${heads ? `  급소 ${heads}` : ''}` : `물리친 적 ${down}`); await d.wait(2.5); kim.play('guard'); audio.music('sad'); await d.say('war7'); away(); await d.wait(1);
}
