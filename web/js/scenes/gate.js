// 1장 · 공북문 앞 — 평화로운 장날, 전쟁 소식, 성안으로 피란
import { cast, courier, spear } from '../people.js';
import { dog, furnish, hens } from '../props.js';
import { Kit, rand, pick } from '../kit.js';
import { contacts } from '../gfx.js';
import { ground, mountains, trees, gate, castleWall, stall, house, place, Flag, onggi, fire, plume } from '../world.js';

const Z = -16;

export function build(d) {
  d.sky('day');
  d.add(ground({ path: 3.5, ruts: 0.72 })); d.add(mountains());
  d.gate = d.add(place(gate(), 0, 0, Z)); d.add(place(castleWall(7.5, 60), 0, 0, Z)); d.add(place(castleWall(-60, -7.5), 0, 0, Z));
  d.add(place(house(5), -10.5, 0, -3, 0.9)); d.add(place(house(4.4), 11, 0, -4, -0.9)); d.add(place(house(5), -12, 0, 7, 1.6)); d.add(place(house(5), 12, 0, 8, -1.7));
  d.add(trees([[-9, -10, 1.3], [10, -11, 1.5], [15, -8, 1.2], [-15, -8, 1.6], [8, 5, 1.2], [-8, 4, 1], [13, -24, 1.6], [-14, -26, 1.7], [9, -32, 1.5], [-9, -34, 1.4]]));
  d.add(place(house(5), -11, 0, -26, 2.2)); d.add(place(house(5), 11, 0, -29, -2.3));
  for (const [x, z, g, c] of [[-4.4, -4.2, 'rice', '#c9b48a'], [-4.6, -7.6, 'cloth', '#9fb0a6'], [4.5, -5, 'pot', '#bfa27c'], [4.7, -8.6, 'cloth', '#c7a59a']]) d.add(place(stall(g, c), x, 0, z, x < 0 ? Math.PI / 2 - 0.25 : -Math.PI / 2 + 0.25), d.cast);
  const k = new Kit(); onggi(k, 5.9, 0, -3.2); onggi(k, 6.5, 0, -3.6, 0.8); onggi(k, 5.8, 0, -2.5, 0.6); d.add(k.mesh());
  const S = [[-4.4, -4.2], [-4.6, -7.6], [4.5, -5], [4.7, -8.6]]; d.add(contacts(S.map(([x, z]) => [x, 0, z, 2, 2.9, x < 0 ? 0.25 : -0.25])), d.cast);
  d.add(contacts([[-10.5, 0, -3, 6.6, 4.6, 0.9], [11, 0, -4, 6, 4.6, -0.9], [-12, 0, 7, 6.6, 4.6, 1.6], [12, 0, 8, 6.6, 4.6, -1.7], [5.9, 0, -3.2, 0.95, 0.95], [6.5, 0, -3.6, 0.8, 0.8], [5.8, 0, -2.5, 0.6, 0.6], [-33.7, 0, Z + 1.3, 54, 1.7], [33.7, 0, Z + 1.3, 54, 1.7], [-4.9, 0, Z + 2.8, 6, 1.7], [4.9, 0, Z + 2.8, 6, 1.7], [0, 0, Z, 4.4, 6]]));
  d.shafts([[-7.5, 0, -11, 1.5, 11, 0.13], [-10, 0, -8.5, 1.2, 10, 0.1], [7.8, 0, -12, 1.4, 11, 0.12], [11.5, 0, -9.5, 1.3, 10, 0.1]], { color: '#fff0c8' });
  d.drift(300, { color: '#ffe9ee', size: 0.03, fall: 0.22, wind: 0.3, alpha: 0.75 }); // 봄 꽃잎
  for (const s of [-1, 1]) for (const x of [3.2, 6.6]) d.add(place(new Flag(s < 0 ? '#2f5d8a' : '#b3302a', { text: x > 5 ? '' : '令' }), s * x, 5.2, Z + 2.4));

  // 장터 물건: 사람이 뛰어 지나는 가운데 길은 비워 둡니다
  furnish(d, [['basket', -3.3, -3.3, 0, 1], ['basket', -3.25, -4.0, 0, 0.9, 0, { c: ['#e6d8b4', '#d8c79a'], flat: 0.7 }], ['basket', -3.35, -4.75, 0, 1, 0, { c: ['#7a3b2a', '#8f4a30'] }], ['greens', -3.45, -6.5, 1.35], ['sack', -6.5, -2.7, 0.5, 1], ['sack', -6.6, -5.9, 0.2, 1, 0, { n: 2 }], ['fish', -4.4, -10.3, 1.25], ['shoes', 4.5, -10.8, -1.2], ['jige', 6.9, -6.3, -2.4], ['basket', 3.55, -6.6, 0, 1, 0, { c: ['#4c7532', '#79a04b'], flat: 0.6 }], ['basket', 3.6, -7.3, 0, 0.9], ['cart', 9.3, -10.4, -0.95], ['ox', 7.75, -9.3, -0.95], ['anvil', 6.6, 0.4, -1.5], ['cauldron', 6.4, -1.5, -1.2]], d.cast);
  furnish(d, [['well', -7, -0.3, 0.4], ['jars', 9, -1.2, -0.9], ['jars', -10.2, 4.6, 1.6, 0.9], ['jangseung', -6.3, -12, 0.35], ['jangseung', 6.3, -12, -0.35, 1, 0, { f: true }], ['rick', -14, -7.5], ['rick', 14.5, -2, 0, 1.1], ['rick', -15.5, 3, 0, 0.9], ['fence', -8.2, -6.4, 1.1, 1, 0, { w: 3.4 }], ['fence', 9.1, -6.6, -0.95, 1, 0, { w: 2.6 }], ['fence', -9.4, 1.7, 1.5, 1, 0, { w: 3 }], ['cart', -9.2, 9.5, 0.6, 1, 0, { empty: true }], ['sack', 10.4, 3.2, 0.4], ['jige', -8.4, -2.4, 2.2], ['cauldron', -8.8, 6.4], ['sack', -8.2, -28, 0.3], ['jars', 7.8, -27, -2.2], ['well', -6.8, -31, 0]]);
  d.add(hens([[-5.7, -0.7, 0.6], [-5.1, 0.1, 2.2, 0.9], [-5.9, 0.7, -1.2, 1.05], [7.6, 2.1, 1]]), d.cast); d.dog = d.add(place(dog(), 2.5, 0, -7.1, -0.5), d.cast);

  const p = (d.p = {});
  p.smith = d.person(cast.man({ lo: true, top: '#8f8168', bottom: '#5d5344', beard: true }), 5.7, 0, 0.5, -1.7, 'talk'); p.auntie = d.person(cast.woman({ lo: true, top: '#e9dcc0', bottom: '#6f4d67' }), -2.75, 0, -7.7, -2.2, 'talk');
  p.rice = d.person(cast.woman({ top: '#f0dcae', bottom: '#8a4b3c' }), -5.3, 0, -4.2, 1.25);
  p.cloth = d.person(cast.man({ lo: true, top: '#cfd8cf', bottom: '#b9a98a', beard: true }), -5.5, 0, -7.6, 1.3);
  p.pot = d.person(cast.man({ top: '#bfa780', bottom: '#8f7c5f' }), 5.4, 0, -5, -1.3);
  p.buyer = d.person(cast.woman({ top: '#dfe9ea', bottom: '#5d7f5b' }), 3.4, 0, -4.7, 1.6, 'talk');
  p.old = d.person(cast.scholar({ old: true, top: '#f1ecdf', size: 1 }), 1.9, 0, -4.4, -0.35);
  p.old2 = d.person(cast.scholar({ top: '#c7d4dd' }), 2.7, 0, -5.2, -0.9, 'talk');
  p.carry = d.person(cast.woman({ lo: true, top: '#ead0c6', bottom: '#46607e' }), -1.8, 0, -11, 0);
  const jar = new Kit(); onggi(jar, 0, 0.32, 0, 0.55); p.carry.jar = jar.mesh(); p.carry.j.head.add(p.carry.jar);
  p.kid = d.person(cast.child(), -1.2, 0, -5.5, 0); p.kid2 = d.person(cast.child({ top: '#d8697a', bottom: '#eee3c9', size: 0.92 }), -2.2, 0, -6.4, 0);
  p.g1 = d.person(cast.soldier({ lo: true }), -2.7, 0, Z + 3.4, 0, 'guard').hold(spear()); p.g2 = d.person(cast.soldier({ lo: true }), 2.7, 0, Z + 3.4, 0, 'guard').hold(spear());
  for (const x of [-5.6, 5.6]) { const up = cast.soldier({ lo: true, noShadow: true }).at(x, 5.3, Z + 1.7, 0).play('guard').hold(spear()); up.update(0, 1); d.env.add(up); }
}

export async function play(d) {
  const { p, audio } = d; let peace = true;
  audio.bed('birds'); audio.bed('crowd'); audio.music('peace');
  const chase = async (kid, off) => { let i = off; while (peace && !d.dead) { const a = (i++ / 7) * Math.PI * 2; await kid.go([Math.cos(a) * 1.7 - 0.6, Math.sin(a) * 1.4 - 6], { speed: 2.2, pose: 'run', then: 'run' }); } };
  chase(p.kid2, 3); chase(p.kid, 0);
  const o = { speed: 0.9, pose: 'carry', then: 'carry' };
  (async () => { while (peace && !d.dead) { await p.carry.go([-1.9, -2.5], o); if (peace) await p.carry.go([-1.9, -12], o); } })();

  await d.wait(1.5); await d.say('gate1'); await d.timegate();
  p.rice.face(0, 0); await d.say('gate2', p.rice); await d.say('gate4', p.old, { pose: 'point' });
  peace = false; p.kid.go([-0.45, -1.7], { speed: 1.9, pose: 'run' }); p.kid2.go([-1.3, -2.4], { speed: 1.6 }); await d.wait(2.6); p.kid.face(0, 0); p.kid2.face(0, 0);
  await d.say('gate3', p.kid, { pose: 'wave' });

  // ── 전쟁 ──
  audio.music(null); audio.bed('birds', false); audio.bed('crowd', false); await d.wait(0.8); audio.sfx('horn'); d.skyObj.fade('war', 6);
  for (const n of ['rice', 'cloth', 'pot', 'buyer', 'old', 'old2', 'carry', 'kid', 'kid2', 'smith', 'auntie']) { p[n].stop(); p[n].play('idle').face(6, 8); }
  await d.wait(1.6); audio.sfx('drum'); audio.sfx('boom', 0.5);
  for (const s of [[-46, 0, -60], [52, 0, -46], [38, 0, 40]]) { d.fx.emit(4, plume(...s, 7, '#3b3331')); d.fx.emit(9, fire(s[0], 1, s[2], 6)); }
  const runner = d.person(courier(), 4.6, 0, 5.5);
  await runner.go([[2.3, 0.6], [0.9, -2.5]], { speed: 4.4, pose: 'run' }); d.check(); runner.face(0, 0);
  audio.music('tense'); await d.say('gate5', runner, { pose: 'cheer' });
  audio.sfx('gong'); audio.bed('war'); p.carry.jar.visible = false;
  const flee = async (q, delay, x) => { await d.wait(delay); if (d.real) { await q.go([[x, Z + 4.5], [x * 0.55, Z]], { speed: q.opts.old ? 2.6 : 3.4, pose: 'run' }); d.vanish(q); return; } await q.go([[x, Z + 4.5], [x * 0.55, Z], [x + (x < 0 ? -4 : 4), Z - 9]], { speed: q.opts.old ? 2.6 : 3.4, pose: 'run' }); q.face(0, Z); };
  for (const a of [[p.rice, 0.2, -1.2], [p.cloth, 0.7, -0.6], [p.pot, 0.3, 1.1], [p.buyer, 0.1, 0.5], [p.old, 0.9, 0.9], [p.old2, 0.6, 1.3], [p.carry, 0, -0.9], [p.kid2, 1.6, -0.4], [p.smith, 1.2, 1.5], [p.auntie, 0.4, -1.4], [runner, 2.4, 0.2]]) flee(...a).catch(() => {});
  p.g1.play('wave').face(0, 0); p.g2.play('wave').face(0, 0);
  await d.say('gate6', p.g1, { pose: 'wave' }); p.kid.face(0, 0); await d.say('gate7', p.kid, { pose: 'wave' });
  p.kid.go([[0, -9], [0, Z], [1.2, Z - 5]], { speed: 3, pose: 'run' });
  await d.action('방아쇠를 당겨 성안으로 피하기', 12, [0, 0, -3]);

  if (d.real) { // 현실 배경: 사람들은 진짜 성문으로 사라지고, 군사가 문을 닫습니다
    p.kid.stop(); p.kid.go([[0, Z]], { speed: 3.4, pose: 'run' }).then(() => !d.dead && d.vanish(p.kid)); await d.say('gate8', p.g1, { pose: 'point' });
    await Promise.all([[p.g1, -0.7], [p.g2, 0.7]].map(async ([g, x]) => { await g.go([x, Z], { speed: 2.2 }); d.vanish(g); })); audio.sfx('door'); await d.wait(3); audio.sfx('boom', 0.35); await d.wait(1); await d.say('gate9'); await d.wait(1); return;
  }

  // 성안: 뒤를 돌아 닫히는 문을 봅니다
  await d.blink(() => {
    d.viewer(0, 0, Z - 10.5, Math.PI);
    p.g1.at(-1.6, 0, Z - 3.6, Math.PI).play('guard'); p.g2.at(1.6, 0, Z - 3.6, Math.PI).play('guard');
    p.kid.stop(); p.kid.at(1.1, 0, Z - 8, Math.PI).play('idle'); runner.stop(); runner.at(-2.6, 0, Z - 6.5, 2.6).play('idle');
    [p.rice, p.cloth, p.pot, p.buyer, p.old, p.old2, p.carry, p.kid2, p.smith, p.auntie].forEach((q, i) => { q.stop(); q.at((i % 2 ? 1 : -1) * rand(3, 5.5), 0, Z - 5 - i * 0.55, 0).play(pick(['idle', 'pray', 'talk'])).face(0, Z); });
  });
  p.g1.face(0, Z); await d.say('gate8', p.g1, { pose: 'point' });
  p.g1.go([-1.6, Z - 2.9], { speed: 1.5 }); p.g2.go([1.6, Z - 2.9], { speed: 1.5 }); audio.sfx('door'); d.gate.target = 0; await d.wait(3); audio.sfx('boom', 0.35);
  p.kid.play('pray').face(0, Z - 10.5); await d.wait(1); await d.say('gate9'); await d.wait(1);
}
