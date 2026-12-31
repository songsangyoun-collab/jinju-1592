// 등장인물: MakeHuman 으로 만든 사람 모델(models/*.glb)에 옷·갑옷·모자를 입히고 움직입니다. 앞쪽은 +Z.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { clone } from '../vendor/three/SkeletonUtils.js';
import { Kit, paint, rand } from './kit.js';
import { grain } from './surface.js';
import { armor, cloth, jeogori, once, shell, softShadow, strands, topCloth } from './cloth.js';

const HAIR = '#17130f', WHITE = '#e9e2d2', IRON = '#474d58', GOLD = '#b98d3a';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), DOWN = V(0, -1, 0);
const steel = grain(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { scale: 5, stain: 0.2, grain: 0.2, bump: 0.1, spec: 0.35, metal: 0.6, rough: 0.34, rvar: 0.45 }); // 투구 쇠
const shadowGeo = new THREE.PlaneGeometry(1.15, 1).rotateX(-Math.PI / 2); shadowGeo.userData.shared = true;

// ── 모델 불러오기 ──
const models = {}; let loading = null;
export const MODEL_FILES = ['kim', 'nongae', 'lord', 'soldier', 'man', 'old', 'woman', 'child', 'man_lo', 'soldier_lo', 'woman_lo'];
export function loadPeople() {
  const loader = new GLTFLoader(), get = async (url) => { for (let i = 0; ; i++) try { return await loader.loadAsync(url); } catch (e) { if (i === 2) throw e; await new Promise((r) => setTimeout(r, 700 * (i + 1))); } }; // 현장 신호가 끊겨도 두 번 더 받아 봅니다
  return (loading ||= Promise.all(MODEL_FILES.map(async (n) => { models[n] ||= prepare(await get(`models/${n}.glb`), n.endsWith('_lo')); })).catch((e) => { loading = null; throw e; }));
}
const kindOf = (o) => o.name.replace(/[.\d]+$/, '');

function prepare({ scene }, lo) {
  scene.updateMatrixWorld(true);
  const bone = {}, mesh = {}, box = new THREE.Box3();
  scene.traverse((o) => { if (o.isBone) { const q = Q(); o.getWorldQuaternion(q); bone[o.name] = { p: o.getWorldPosition(V()), q, local: o.quaternion.clone(), parent: o.parent.name }; } if (o.isSkinnedMesh) { mesh[kindOf(o)] = o; o.geometry.userData.shared = true; } });
  Object.values(mesh).forEach((m) => { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); });
  const k = bone.neck_01.p.y / 1.35, dir = (a, b) => bone[b].p.clone().sub(bone[a].p).normalize(), align = {};
  for (const s of ['l', 'r']) {
    align['upperarm_' + s] = Q().setFromUnitVectors(dir('upperarm_' + s, 'lowerarm_' + s), DOWN); align['lowerarm_' + s] = Q().setFromUnitVectors(dir('lowerarm_' + s, 'hand_' + s), DOWN); align['hand_' + s] = Q().setFromUnitVectors(dir('hand_' + s, 'middle_01_' + s), DOWN).slerp(align['lowerarm_' + s], 0.25); // 손목이 꺾이지 않게 손을 팔뚝과 나란히 둡니다
    align['thigh_' + s] = Q().setFromUnitVectors(dir('thigh_' + s, 'calf_' + s), DOWN); align['calf_' + s] = align['foot_' + s] = Q().setFromUnitVectors(dir('calf_' + s, 'foot_' + s), DOWN);
  }
  // 손가락을 굽힐 축과 손바닥 자리
  const palm = {}, curl = [];
  for (const s of ['l', 'r']) {
    const h = bone['hand_' + s].p, n = bone['index_01_' + s].p.clone().sub(h).cross(bone['pinky_01_' + s].p.clone().sub(h)).normalize(); if (bone['thumb_03_' + s].p.clone().sub(h).dot(n) < 0) n.negate();
    palm[s] = h.clone().lerp(bone['middle_01_' + s].p, 0.8).addScaledVector(n, 0.028);
    for (const f of ['index', 'middle', 'ring', 'pinky']) for (const i of [1, 2, 3]) { const id = `${f}_0${i}_${s}`, d = i < 3 ? dir(id, `${f}_0${i + 1}_${s}`) : dir(`${f}_02_${s}`, id); curl.push({ id, s, i, f, axis: d.cross(n).normalize().applyQuaternion(bone[id].q.clone().invert()) }); }
  }
  // 몸통 둘레 재기: 갑옷과 치마를 몸에 맞추기 위함
  const g = mesh.top.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, names = mesh.top.skeleton.bones.map((b) => b.name), torso = [];
  for (let i = 0; i < pos.count; i++) { let b = 0; for (let j = 1; j < 4; j++) if (sw.getComponent(i, j) > sw.getComponent(i, b)) b = j; if (/spine|pelvis/.test(names[si.getComponent(i, b)])) torso.push([pos.getX(i), pos.getY(i), pos.getZ(i)]); }
  const low = Math.min(...torso.map((t) => t[1])), fit = (y) => { const yy = Math.max(y, low + 0.05 * k); let a = 0, f = 0, b = 0; for (const t of torso) if (Math.abs(t[1] - yy) < 0.04 * k) { a = Math.max(a, Math.abs(t[0])); f = Math.max(f, t[2]); b = Math.max(b, -t[2]); } return { a: Math.min(a, 0.2 * k), f, b }; };
  const hb = mesh.hair.geometry.boundingBox, hs = (hb.max.x - hb.min.x) / 0.216;
  return { scene, bone, align, palm, curl, fit, k, lo, height: box.max.y, hip: bone.thigh_l.p.y, hs, head: V(0, hb.max.y - 0.308 * hs, (hb.max.z + hb.min.z) / 2 + 0.012 * hs) };
}

// ── 모자·머리 장식 (머리 크기에 맞춰 늘려 씌웁니다) ──
function hatKit(o) {
  const k = new Kit(), hair = o.old ? '#d8d5cc' : HAIR;
  switch (o.hat) {
    case 'gat': // 갓
      k.cyl(0.118, 0.116, 0.034, '#191614', { p: [0, 0.232, -0.004], seg: 24, s: [0.95, 1, 1.06], open: true }); k.cyl(0.088, 0.106, 0.14, '#151515', { p: [0, 0.35, -0.01], seg: 24 });
      k.cyl(0.235, 0.24, 0.008, '#1d1d1d', { p: [0, 0.283, -0.01], seg: 32 });
      for (const s of [-1, 1]) k.beam([s * 0.112, 0.28, 0.01], [s * 0.03, 0.03, 0.08], 0.004, '#222');
      break;
    case 'helmet': // 조선 투구
      k.lathe([[0.128, 0], [0.126, 0.05], [0.105, 0.115], [0.05, 0.16], [0.014, 0.18], [0.01, 0.27], [0, 0.29]], o.helm || IRON, { p: [0, 0.2, -0.008], seg: 36 });
      k.cyl(0.14, 0.142, 0.026, GOLD, { p: [0, 0.212, -0.008], seg: 36 }); for (let i = 0; i < 4; i++) { const a = (i + 0.5) * PI / 2; k.beam([Math.sin(a) * 0.127, 0.25, Math.cos(a) * 0.127 - 0.008], [Math.sin(a) * 0.02, 0.375, Math.cos(a) * 0.02 - 0.008], 0.0045, GOLD, { shade: 0 }); }
      k.ball(0.055, '#c0342b', { p: [0, 0.475, -0.008], s: [1, 0.7, 1] });
      k.ball(0.026, GOLD, { p: [0, 0.272, 0.112], s: [0.8, 1.25, 0.35], r: [-0.32, 0, 0], seg: 12 }); k.ball(0.01, '#b8302a', { p: [0, 0.272, 0.122], seg: 8 });
      for (const s of [-1, 1]) k.box(0.02, 0.17, 0.15, o.flap || '#8d2a24', { p: [s * 0.128, 0.13, -0.015], r: [0, 0, s * 0.18] });
      k.box(0.2, 0.18, 0.02, o.flap || '#8d2a24', { p: [0, 0.12, -0.13], r: [0.2, 0, 0] });
      break;
    case 'jeonrip': // 벙거지
      k.ball(0.115, '#26211d', { p: [0, 0.25, -0.01], s: [1, 0.85, 1] });
      k.cyl(0.2, 0.215, 0.014, '#2b2521', { p: [0, 0.235, -0.01], seg: 22 });
      k.ball(0.035, '#b8302a', { p: [0, 0.35, -0.01] });
      break;
    case 'band': k.cyl(0.115, 0.118, 0.035, o.bandColor || WHITE, { p: [0, 0.225, -0.006], seg: 16 }); // 이어서 상투
    case 'topknot': k.pill(0.028, 0.035, hair, { p: [0, 0.325, -0.02] }); break;
    case 'jingasa': k.add(new THREE.ConeGeometry(0.22, 0.13, 18), '#3a2c24', { p: [0, 0.285, 0] }); k.ball(0.02, GOLD, { p: [0, 0.245, 0.165] }); break;
    case 'kabuto': // 왜장 투구
      k.ball(0.138, '#241f27', { p: [0, 0.262, -0.016], s: [1, 0.95, 1.05] });
      k.box(0.2, 0.02, 0.09, '#241f27', { p: [0, 0.262, 0.122], r: [0.3, 0, 0] });
      k.add(new THREE.LatheGeometry([new THREE.Vector2(0.2, 0), new THREE.Vector2(0.135, 0.12)], 14, 1.1, Math.PI * 2 - 2.2), '#5e1f22', { p: [0, 0.13, -0.03] });
      for (const s of [-1, 1]) k.beam([s * 0.02, 0.3, 0.12], [s * 0.15, 0.48, 0.11], 0.015, GOLD, { w2: 0.008 });
      break;
    case 'chonmage': k.cyl(0.02, 0.026, 0.12, HAIR, { p: [0, 0.3, -0.01], r: [1.35, 0, 0] }); break;
    case 'bun': k.ball(0.055, HAIR, { p: [0, 0.12, -0.125] }); k.beam([-0.1, 0.12, -0.14], [0.1, 0.12, -0.14], 0.007, o.pin || '#d9c27a'); break;
    case 'gache': // 가체: 세 가닥으로 땋아 올린 머리
      for (let n = 0; n < 3; n++) { const pts = []; for (let i = 0; i < 40; i++) { const a = (i / 40) * PI * 2, w = a * 7 + (n * PI * 2) / 3, r = 0.088 + Math.cos(w) * 0.02; pts.push(new THREE.Vector3(Math.sin(a) * r * 1.08, 0.306 + Math.sin(w) * 0.02 - Math.cos(a) * 0.026, Math.cos(a) * r - 0.042)); } k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 110, 0.021, 9, true), HAIR, { shade: 0.1 }); }
      k.ball(0.075, HAIR, { p: [0, 0.3, -0.045], s: [1, 0.5, 1] }); k.ball(0.05, HAIR, { p: [0, 0.11, -0.115] }); k.beam([-0.1, 0.11, -0.125], [0.1, 0.11, -0.125], 0.006, GOLD);
      k.ball(0.015, '#b8342f', { p: [0.07, 0.338, 0.036] }); k.ball(0.01, GOLD, { p: [0.045, 0.346, 0.046] });
      break;
    case 'child': k.pill(0.02, 0.17, HAIR, { p: [0, 0.03, -0.12] }); k.box(0.06, 0.05, 0.012, '#c4322f', { p: [0, -0.08, -0.125] }); break;
  }
  return k;
}

const JOINTS = ['torso', 'head', 'armL', 'foreL', 'armR', 'foreR', 'legL', 'shinL', 'legR', 'shinR'];
const S = Math.sin, PI = Math.PI;

// 방향으로 팔다리 놓기: 팔·다리가 뻗을 방향(과 앞면이 향할 방향)을 주면 관절 회전으로 바꿉니다. up 은 바로 위 관절의 회전들.
const eul = (r) => Q().setFromEuler(new THREE.Euler(...r)), chain = (up) => up.reduce((q, r) => q.multiply(eul(r)), Q()).invert(); // 불러올 때 한 번만 계산합니다
const reach = (dir, ...up) => { const d = V(...dir).normalize().applyQuaternion(chain(up)); let a = Math.atan2(-d.z, -d.y); if (a > 1.8) a -= PI * 2; return [a, 0, Math.asin(d.x)]; };
const place = (dir, front, ...up) => { const y = V(...dir).normalize().negate(), z = V(...front).addScaledVector(y, -V(...front).dot(y)).normalize(), q = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z)).premultiply(chain(up)), e = new THREE.Euler().setFromQuaternion(q); return [e.x, e.y, e.z]; };
const flip = ([x, y, z]) => [x, -y, -z], mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], REST = 0.1; // REST: 팔은 늘 몸에서 이만큼 떨어져 있습니다
// 책상다리: 허벅지는 옆으로 눕고 종아리는 몸 앞에서 안쪽으로 접힙니다
const SIT = (() => { const thigh = [0.84, -0.1, 0.54], legL = place(thigh, [0.35, 0.7, -0.5]), legR = flip(legL); return { legL, legR, shinL: place([-0.97, -0.06, 0.12], [0.1, 0.3, 1], legL), shinR: place([0.97, -0.06, -0.16], [-0.1, 0.3, 1], legR) }; })();
// 활쏘기: 왼팔은 과녁 쪽으로 곧게, 오른손은 시위를 잡아 턱까지 당깁니다
const BOW = (() => { const torso = [0, -1.1, 0], L = reach([0.03, 0.02, 1], torso), arm = (u, f) => { const a = reach(u, torso); return [[a[0], 0, a[2] + REST], reach(f, torso, a)]; }; return { torso, armL: [L[0], 0, L[2] - REST], near: arm([0.1, -0.2, 0.95], [0.2, 0.2, 0.95]), full: arm([-0.62, 0.02, -0.7], [0.42, 0.2, 0.9]) }; })();

// 팔 들기: 위팔이 뻗을 방향과 팔꿈치가 굽을 방향을 함께 정합니다. 팔뚝은 x 회전(팔꿈치가 실제로 굽는 방향)으로만 굽습니다
const lift = (dir, bend) => { const r = place(dir, bend), l = flip(r); return { R: [r[0], r[1], r[2] + REST], L: [l[0], l[1], l[2] - REST] }; };
const WAVE = lift([-0.7, -0.3, 0.5], [0.1, 0.95, 0.35]), CHEER = lift([-0.3, 1, 0.1], [0.9, 0.2, 0.25]), CARRY = lift([-0.8, 0.5, 0.12], [0.55, 0.85, 0]), HUG = lift([-0.12, -0.12, 1], [0.95, 0.15, 0.1]);

// 자세: 관절마다 [x, y, z] 회전. y 는 몸 높이 변화, lean 은 몸 전체 기울기.
const ZERO = [0, 0, 0], SIDES = ['L', 'R'];
const POSES = {
  idle: (t) => { const w = S(t * 0.37), b = S(t * 1.6); return { y: -0.006 - Math.abs(w) * 0.006, torso: [0.02 + b * 0.014, w * 0.05, w * 0.025], head: [S(t * 0.43) * 0.05, S(t * 0.5) * 0.16 + S(t * 0.19) * 0.1, -w * 0.03], armL: [0.04 + b * 0.012, 0, 0.12 + w * 0.02], armR: [0.07 + S(t * 0.6) * 0.03, 0, -0.14 + w * 0.02], foreL: [-0.24 + S(t * 0.7) * 0.03, 0, 0], foreR: [-0.17, 0, 0], legL: [0.02, 0.05, 0.035 + w * 0.02], legR: [-0.05, -0.05, -0.05 + w * 0.02], shinL: [0.02, 0, -0.02], shinR: [0.09, 0, 0.02] }; }, // 무게를 옮겨 가며 서 있습니다
  talk: (t) => ({ torso: [0.03, S(t * 0.9) * 0.06, 0], head: [S(t * 3.1) * 0.05, S(t * 1.1) * 0.1, 0], armL: [-0.15 - S(t * 1.7) * 0.15, 0, 0.2], foreL: [-0.9 - S(t * 2.1) * 0.25, 0, 0], armR: [-0.3 + S(t * 1.4) * 0.2, 0, -0.18], foreR: [-1.0 + S(t * 1.9) * 0.3, 0, 0] }),
  walk: (t, k = 1) => { const a = S(t * 7 * k); return { torso: [0.05, a * 0.05, 0], armL: [-a * 0.45, 0, 0.1], armR: [a * 0.45, 0, -0.1], foreL: [-0.3, 0, 0], foreR: [-0.3, 0, 0], legL: [a * 0.5, 0, 0], legR: [-a * 0.5, 0, 0], shinL: [Math.max(0, S(t * 7 * k + 1.9)) * 0.8, 0, 0], shinR: [Math.max(0, S(t * 7 * k + 1.9 + PI)) * 0.8, 0, 0], y: Math.abs(a) * -0.025 }; },
  run: (t) => { const a = S(t * 12); return { torso: [0.28, a * 0.1, 0], head: [-0.2, 0, 0], armL: [0.15 - a * 0.7, 0, 0.12], armR: [0.15 + a * 0.7, 0, -0.12], foreL: [-1.55 - a * 0.2, 0, -0.2], foreR: [-1.55 + a * 0.2, 0, 0.2], legL: [a * 0.9 - 0.15, 0, 0], legR: [-a * 0.9 - 0.15, 0, 0], shinL: [0.35 + Math.max(0, S(t * 12 + 1.9)) * 1.2, 0, 0], shinR: [0.35 + Math.max(0, S(t * 12 + 1.9 + PI)) * 1.2, 0, 0], y: Math.abs(a) * 0.05 - 0.04 }; },
  sit: (t) => ({ y: -0.68, torso: [0.05 + S(t * 1.3) * 0.02, 0, 0], head: [0, S(t * 0.6) * 0.2, 0], ...SIT, armL: [-0.35, 0, 0.3], armR: [-0.35, 0, -0.3], foreL: [-0.75, 0, -0.35], foreR: [-0.75, 0, 0.35] }),
  drink: (t) => { const u = Math.max(0, S(t * 0.9)); return { ...POSES.sit(t), armR: [-0.5 - u * 0.75, 0, -0.35], foreR: [-0.9 - u * 1.15, 0, 0.5], head: [-u * 0.3, S(t * 0.4) * 0.2, 0], torso: [-u * 0.1, S(t * 0.7) * 0.08, S(t * 0.8) * 0.06] }; },
  drum: (t) => ({ ...POSES.sit(t), armL: [-0.7 - Math.max(0, S(t * 6)) * 0.6, 0, 0.1], armR: [-0.7 - Math.max(0, -S(t * 6)) * 0.6, 0, -0.1], foreL: [-0.8, 0, 0], foreR: [-0.8, 0, 0] }),
  strum: (t) => ({ ...POSES.sit(t), armL: [-0.75, 0, 0.35 + S(t * 1.5) * 0.15], armR: [-0.7 + S(t * 5) * 0.12, 0, -0.1], foreL: [-0.55, 0, 0], foreR: [-0.7 + S(t * 5) * 0.2, 0, 0], head: [0.25, 0, S(t * 0.8) * 0.08] }),
  dance: (t) => { const a = S(t * 1.25), b = S(t * 1.25 + 1.2); return { y: -Math.abs(S(t * 2.5)) * 0.035, torso: [a * 0.05, b * 0.35, a * 0.08], head: [0.06, -b * 0.25, a * 0.12], armL: [-0.25, 0, 1.45 + a * 0.55], armR: [-0.25, 0, -1.45 + a * 0.55], foreL: [-0.32 - b * 0.16, 0, 0.1], foreR: [-0.32 + b * 0.16, 0, -0.1] }; },
  greet: () => ({ torso: [0.55, 0, 0], head: [0.2, 0, 0], armL: [-0.45, 0, -0.12], armR: [-0.45, 0, 0.12], foreL: [-0.6, 0, -0.35], foreR: [-0.6, 0, 0.35] }),
  point: (t) => ({ torso: [0.05, 0.15, 0], armR: [-1.55, 0, -0.1], foreR: [-0.05, 0, 0], armL: [0.05, 0, 0.2], foreL: [-0.5 + S(t * 2) * 0.05, 0, 0] }),
  offer: (t) => ({ torso: [0.12, 0, 0], armL: [-1.1, 0, -0.05], armR: [-1.1, 0, 0.05], foreL: [-0.35 + S(t * 1.5) * 0.03, 0, 0], foreR: [-0.35 + S(t * 1.5) * 0.03, 0, 0] }),
  wave: (t) => ({ armR: WAVE.R, foreR: [-1.8 + S(t * 6.5) * 0.24, 0, 0], armL: [0.05, 0, 0.13], head: [0, 0, S(t * 2) * 0.08] }),
  cheer: (t) => ({ y: Math.max(0, S(t * 7)) * 0.1, armL: CHEER.L, armR: CHEER.R, foreL: [-0.45 - S(t * 7) * 0.25, 0, 0], foreR: [-0.45 - S(t * 7) * 0.25, 0, 0], head: [-0.25, 0, 0] }),
  guard: (t) => ({ torso: [S(t * 1.4) * 0.01, 0, 0], armR: [-0.55, 0, -0.18], foreR: [-1.0, 0, 0], armL: [0.05, 0, 0.12], foreL: [-0.12, 0, 0] }),
  archer: (t) => { const u = (t * 0.4) % 1, d = u < 0.6 ? Math.min(1, u * 2.4) : 0; return { draw: d, torso: BOW.torso, head: [0, 1.0, 0], armL: BOW.armL, foreL: ZERO, armR: mix(BOW.near[0], BOW.full[0], d), foreR: mix(BOW.near[1], BOW.full[1], d), legL: [-0.15, 0, 0.18], legR: [0.15, 0, -0.18] }; },
  climb: (t) => { const a = S(t * 6); return { torso: [0.12, 0, 0], armL: [-2.5 + a * 0.4, 0, 0.1], armR: [-2.5 - a * 0.4, 0, -0.1], foreL: [-0.5, 0, 0], foreR: [-0.5, 0, 0], legL: [-0.7 - a * 0.5, 0, 0], legR: [-0.7 + a * 0.5, 0, 0], shinL: [1.0, 0, 0], shinR: [1.0, 0, 0] }; },
  hug: () => ({ torso: [0.12, 0, 0], head: [0, 0.5, 0.15], armL: HUG.L, armR: HUG.R, foreL: [-1.15, 0, 0], foreR: [-1.15, 0, 0] }),
  struggle: (t) => ({ torso: [-0.15, S(t * 9) * 0.15, 0], head: [-0.3, S(t * 8) * 0.3, 0], armL: [-0.8 + S(t * 8) * 0.25, 0, 0.9 + S(t * 7) * 0.2], armR: [-0.8 + S(t * 7.4) * 0.25, 0, -0.9 + S(t * 8.3) * 0.2], foreL: [-0.9 + S(t * 9) * 0.25, 0, 0], foreR: [-0.9 + S(t * 8) * 0.25, 0, 0], legL: [S(t * 11) * 0.4, 0, 0], legR: [-S(t * 11) * 0.4, 0, 0] }),
  fall: () => ({ y: -0.2, lean: -1.35, armL: [-0.6, 0, 1.6], armR: [-0.4, 0, -1.5], foreL: [-0.4, 0, 0], foreR: [-0.4, 0, 0], legL: [-0.5, 0, 0.2], legR: [-0.2, 0, -0.2], shinL: [0.6, 0, 0] }),
  pray: (t) => ({ torso: [0.08, 0, 0], head: [0.22, 0, 0], armL: [-0.75, 0, -0.2], armR: [-0.75, 0, 0.2], foreL: [-1.15, 0, -0.35], foreR: [-1.15, 0, 0.35] }),
  carry: (t) => { const w = POSES.walk(t, 0.8); return { ...w, armL: CARRY.L, armR: CARRY.R, foreL: [-1.55, 0, 0], foreR: [-1.55, 0, 0] }; },
};


const damp = THREE.MathUtils.damp;
// 뼈마다 어떤 관절 회전을 따라갈지. [뼈, 관절 묶음, 비율]
const DRIVE = [['pelvis', 'torso', 0.15], ['spine_01', 'torso', 0.55], ['spine_02', 'torso', 1], ['spine_03', 'torso', 1], ['neck_01', 'neck', 1], ['head', 'head', 1]];
for (const [s, S1] of [['l', 'L'], ['r', 'R']]) DRIVE.push(['clavicle_' + s, 'torso', 1], ['upperarm_' + s, 'arm' + S1, 1], ['lowerarm_' + s, 'fore' + S1, 1], ['hand_' + s, 'fore' + S1, 1], ['thigh_' + s, 'leg' + S1, 1], ['calf_' + s, 'shin' + S1, 1], ['foot_' + s, 'shin' + S1, 1]);
const FACE = { cheer: { smile: 0.8 }, wave: { smile: 0.7 }, greet: { smile: 0.4 }, dance: { smile: 0.25 }, drink: { smile: 0.5 }, run: { frown: 0.8, open: 0.25 }, struggle: { frown: 1, open: 0.7 }, fall: { frown: 0.6, open: 0.5 }, archer: { frown: 0.6 }, climb: { frown: 0.8, open: 0.2 }, point: { frown: 0.6 }, hug: { frown: 0.35 }, pray: { blink: 0.25 } };
const GRIP = { wave: 0.03, cheer: 1.2, run: 0.95, walk: 0.45, offer: 0.1, pray: 0.12, greet: 0.15, dance: 0.12, carry: 0.2, point: 1.25, climb: 1, struggle: 0.8, guard: 0.5 }, LIMBS = ['armL', 'foreL', 'armR', 'foreR', 'legL', 'shinL', 'legR', 'shinR']; // GRIP: 자세마다 손을 얼마나 쥐는지
const LOOKS = { idle: 1, talk: 1, offer: 1, guard: 0.7, wave: 1, cheer: 0.6, pray: 0.5 };
const e1 = new THREE.Euler(), q1 = Q(), q2 = Q(), ID = Q();

const step = THREE.MathUtils.smoothstep;
// 겉에 두른 옷의 점마다 바로 밑에 있는 옷(저고리·바지)의 뼈 비율을 물려받습니다. 몸을 숙이거나 달려도 서로 떨어지지 않습니다
const samples = (T, mesh, lo, hi) => { const g = mesh.geometry, p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, names = mesh.skeleton.bones.map((b) => b.name), out = []; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < lo || y > hi) continue; const w = []; let arm = 0; for (let j = 0; j < 4; j++) { const v = sw.getComponent(i, j); if (v > 0.01) { w.push(si.getComponent(i, j), v); if (/arm|hand|clavicle/.test(names[si.getComponent(i, j)])) arm += v; } } if (arm < 0.2) out.push({ x: p.getX(i), y, z: p.getZ(i), w }); } return out; };
function borrow(x, y, z, src, r) { const sum = new Map(); let near = Infinity; for (const s of src) near = Math.min(near, (s.x - x) ** 2 + (s.y - y) ** 2 + (s.z - z) ** 2); for (const s of src) { const d = (s.x - x) ** 2 + (s.y - y) ** 2 + (s.z - z) ** 2 - near; if (d > r * r * 9) continue; const g = Math.exp(-d / (2 * r * r)); for (let j = 0; j < s.w.length; j += 2) sum.set(s.w[j], (sum.get(s.w[j]) || 0) + g * s.w[j + 1]); } const a = [...sum].sort((m, n) => n[1] - m[1]).slice(0, 4), t = a.reduce((m, n) => m + n[1], 0) || 1; return a.map(([b, v]) => [b, v / t]); }
// 자락의 점마다 어느 뼈를 얼마나 따라갈지: 허리는 골반, 아래로 갈수록 가까운 쪽 다리, 무릎 밑은 종아리
function weigh(geo, bones, T, y0, src, short) {
  const p = geo.attributes.position, k = T.k, hip = T.hip, knee = T.bone.calf_l.p.y, at = (n) => bones.indexOf(n), I = [], W = []; let a = 0.01; for (let i = 0; i < p.count; i++) a = Math.max(a, Math.abs(p.getX(i)));
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), leg = 0.94 * (1 - step(y, hip - 0.17 * k, hip + 0.03 * k)), l = step(p.getX(i) / a, -0.5, 0.5), c = 1 - step(y, knee - 0.12 * k, knee + 0.05 * k), up = step(y, hip + 0.03 * k, y0);
    const w = [[at('pelvis'), (1 - leg) * (1 - up * 0.6)], [at('spine_01'), (1 - leg) * up * 0.6], [at('thigh_l'), leg * l * (1 - c)], [at('thigh_r'), leg * (1 - l) * (1 - c)], [at('calf_l'), leg * l * c], [at('calf_r'), leg * (1 - l) * c]], own = short ? 0 : 1 - step(y, hip - 0.14 * k, hip + 0.02 * k); w.forEach((m) => { m[1] *= own; }); if (own < 1) for (const [b, v] of borrow(p.getX(i), y, p.getZ(i), src, 0.03 * k)) { const m = w.find((n) => n[0] === b); if (m) m[1] += v * (1 - own); else w.push([b, v * (1 - own)]); } w.sort((m, n) => n[1] - m[1]); w.length = Math.min(w.length, 4); while (w.length < 4) w.push([0, 0]); const sum = w.reduce((m, n) => m + n[1], 0);
    for (const [b, v] of w) { I.push(b); W.push(v / sum); }
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4));
}
// 저고리 다듬기: 들쭉날쭉한 소매 끝과 밑단을 반듯하게 자르고, 갑옷 속에 입을 때는 몸통과 어깨를 안쪽으로 들여 비어져 나오지 않게 합니다
function trim(mesh, T, o) {
  const g = mesh.geometry.clone(), p = g.attributes.position.clone(), n = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, k = T.k, names = mesh.skeleton.bones.map((b) => b.name), ny = T.bone.neck_01.p.y, joint = { upperarm_l: T.bone.upperarm_l.p, upperarm_r: T.bone.upperarm_r.p }, v = V();
  for (let i = 0; i < p.count; i++) {
    let m = 0; v.fromBufferAttribute(p, i); for (let j = 0; j < 4; j++) { const b = names[si.getComponent(i, j)], w = sw.getComponent(i, j); if (joint[b]) m += w * (1 - step(v.distanceTo(joint[b]), 0.1 * k, 0.17 * k)); else if (/spine|clavicle|pelvis/.test(b)) m += w; }
    m *= 0.034 * k * (1 - step(v.y, ny - 0.03 * k, ny + 0.02 * k)); if (!o.armor) { let body = 0; for (let j = 0; j < 4; j++) if (/spine|pelvis/.test(names[si.getComponent(i, j)])) body += sw.getComponent(i, j); m = o.skirt === 'chima' ? 0 : 0.03 * k * body * (1 - step(v.y, T.hip + 0.185 * k, T.hip + 0.235 * k)); } // 허리띠 아래는 자락 안으로 들입니다 v.set(v.x - n.getX(i) * m, v.y - n.getY(i) * m, v.z - n.getZ(i) * m);
    const s = v.x > 0 ? 'l' : 'r', a = T.bone['lowerarm_' + s].p, d = T.bone['hand_' + s].p.clone().sub(a), t = v.clone().sub(a).dot(d) / d.lengthSq(); let arm = 0, body = 0; for (let j = 0; j < 4; j++) { const b = names[si.getComponent(i, j)], w = sw.getComponent(i, j); if (/lowerarm|hand/.test(b)) arm += w; else if (/spine|pelvis/.test(b)) body += w; }
    if (arm > 0.5 && t > 0.87) v.addScaledVector(d, 0.96 - t); if (o.skirt === 'chima' && body > 0.5 && v.y < T.hip + 0.168 * k) v.y = T.hip + 0.142 * k; p.setXYZ(i, v.x, v.y, v.z);
  }
  g.setAttribute('position', p); g.userData.shared = true; return g;
}

export class Person extends THREE.Group {
  constructor(o = {}) {
    super(); this.opts = o;
    const T = (this.T = models[(o.lo && models[o.model + '_lo'] ? o.model + '_lo' : o.model) || 'man']); if (!T) throw new Error('인물 모델을 먼저 불러와야 합니다');
    this.body = new THREE.Group(); this.model = new THREE.Group(); this.add(this.body); this.body.add(this.model);
    this.s = ((o.tall || 1.66) * (o.size || 1)) / T.height; this.model.scale.setScalar(this.s);
    const root = clone(T.scene); this.model.add(root); this.b = {}; this.faces = []; this.fine = []; this.near = true;
    root.traverse((m) => { if (m.isBone) this.b[m.name] = m; else if (m.isSkinnedMesh) { // 부위마다 따로 계산하지 않게 뼈대를 함께 씁니다
      const id = m.skeleton.bones.map((b) => b.name).join() + m.skeleton.boneInverses.map((x) => x.elements[12].toFixed(4) + x.elements[13].toFixed(4)).join(), one = ((this.skeletons ||= {})[id] ||= m.skeleton); if (one !== m.skeleton) m.bind(one, m.bindMatrix); this.dress(m, kindOf(m)); (this.cloths ||= {})[kindOf(m)] = m; } });
    this.r = Object.fromEntries(JOINTS.map((n) => [n, V()])); this.w = Object.fromEntries([...JOINTS, 'neck'].map((n) => [n, Q()])); this.limb = Object.fromEntries(LIMBS.map((n) => [n, Q()]));
    // 손에 쥐는 물건과 모자를 다는 자리: 축은 항상 몸 기준(위 +Y, 앞 +Z)
    this.j = { head: this.mount('head', T.head, T.hs), foreL: this.mount('hand_l', T.palm.l, 1 / this.s), foreR: this.mount('hand_r', T.palm.r, 1 / this.s) };
    if (o.hat) { const key = ['hat', o.hat, o.old, o.helm, o.flap, o.bandColor, o.pin].join(), h = new THREE.Mesh(once(key, () => { const g = hatKit(o).geometry(); g.userData.shared = true; return g; }), o.mat || (/helmet|kabuto|jingasa/.test(o.hat) ? steel : paint)); if (/helmet|kabuto|jingasa|jeonrip|band/.test(o.hat)) { h.scale.set(o.hat === 'band' ? 1.1 : 1.04, 1, o.hat === 'band' ? 1.19 : 1.13); h.position.z = 0.008; } this.j.head.add(h); }
    this.outfit(o, T); root.traverse((m) => { if (m.isSkinnedMesh && m.visible && /lashes|brows|eyes|shoe|ribbon/.test(m.name)) this.fine.push(m); });
    this.grip = { l: 0.35, r: 0.35 }; this.held = {}; this.fingers();
    if (!o.noShadow) { this.shadow = new THREE.Mesh(shadowGeo, once('shadowMat', () => new THREE.MeshBasicMaterial({ map: softShadow(), transparent: true, depthWrite: false }))); this.shadow.position.y = 0.012; this.shadow.renderOrder = 1; this.shadow.scale.setScalar(o.skirt === 'chima' ? 1.15 : 0.95); this.add(this.shadow); }
    this.t = rand(0, 10); this.nextBlink = rand(0.5, 4); this.pose = 'idle'; this.path = null; this.faceY = null; this.view = null; this.lip = null; this.mouth = 0;
    this.update(0, 1);
  }
  mount(name, p, scale) { const T = this.T, b = T.bone[name], g = new THREE.Group(); g.quaternion.copy(T.align[name] || ID).multiply(b.q).invert(); g.position.copy(p).sub(b.p).applyQuaternion(q1.copy(b.q).invert()); g.scale.setScalar(scale); this.b[name].add(g); return g; }

  // 옷감 입히기
  dress(m, kind) {
    const o = this.opts, T = this.T; m.boundingSphere = new THREE.Sphere(V(0, 0.85, 0), 1.6); m.boundingBox = new THREE.Box3(V(-1.6, -0.8, -1.6), V(1.6, 2.4, 1.6));
    if (m.morphTargetDictionary) this.faces.push(m);
    if (o.mat) { if (/lashes|brows|beard/.test(kind)) m.visible = false; m.material = o.mat; return; }
    const map = m.material.map, bone = T.bone, n = bone.neck_01.p, flat = (b) => [bone[b].p.x / T.k * 0.965, (n.y - bone[b].p.y) / T.k * 0.965];
    if (kind === 'skin') m.material = once(['skin', map.uuid, o.tan, o.old].join(), () => grain(new THREE.MeshStandardMaterial({ map, color: o.tan || (o.old ? '#cfe0dc' : o.female ? '#fdeae0' : '#f3dccb'), roughness: o.female ? 0.52 : 0.58, metalness: 0, vertexColors: !!m.geometry.attributes.color }), { scale: 9, stain: 0.035, grain: 0.03, bump: 0.012, fuzz: 0.5, sss: ['#ff5a3a', 0.55], spec: 0.022, rough: 0.55, sun: 0 })); // 살결
    else if (kind === 'eyes') m.material = once('e' + map.uuid, () => { const e = new THREE.MeshPhongMaterial({ map, specular: '#888', shininess: 120, alphaTest: 0.05 }); e.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(1.05, 0.98, 0.92), diffuseColor.rgb, 0.18);'); }; return e; });
    else if (kind === 'brows' || kind === 'lashes') m.material = once('b' + map.uuid + o.old, () => new THREE.MeshLambertMaterial({ map, color: o.old && kind === 'brows' ? '#cfcac0' : '#ffffff', transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    else if (kind === 'hair') { if (/helmet|kabuto|jingasa/.test(o.hat)) m.visible = false; m.material = once('h' + !!o.old, () => new THREE.MeshPhongMaterial({ color: o.old ? '#b9b5ac' : HAIR, vertexColors: true, transparent: true, specular: '#2b2622', shininess: 28 })); } else if (kind === 'beard') { m.visible = !!o.beard; m.material = once('bd' + !!o.old, () => new THREE.MeshLambertMaterial({ color: o.old ? '#d6d2c8' : '#1d1713', map: strands(), transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 2; } else if (kind === 'top') m.material = topCloth(jeogori({ under: o.armor, top: o.top || WHITE, sleeve: o.sleeve, collar: o.collar, cuff: o.cuff || o.bracer }, flat('upperarm_l'), flat('hand_l'), T.lo));
    else if (kind === 'bottom') { m.visible = o.skirt !== 'chima'; m.material = cloth(o.bottom || WHITE, { double: true, rx: 3, ry: 1.2, n: 0.2 }); } else if (kind === 'shoe') m.material = cloth(o.shoe || '#57493a', { n: 0.15 });
    else if (kind === 'ribbon') { m.visible = !o.armor && !o.belt; m.material = cloth(o.ribbon || o.collar || o.top || WHITE, { double: true, n: 0.3 }); }
  }
  part(geo, mat, parent) { const m = new THREE.Mesh(geo, this.opts.mat || mat); parent.add(m); return m; }
  outfit(o, T) {
    const k = T.k, id = [o.model, T.lo], hipY = T.hip, seg = T.lo ? 32 : 72, waist = hipY + 0.13 * k, L = (y, add, m = 1) => { const f = T.fit(y); return { y, a: (f.a + add * k) * m, f: (f.f + add * k) * m, b: (f.b + add * k) * m }; };
    let src; const leg0 = this.cloths.bottom, under = () => (src ||= [...samples(T, leg0, hipY - 0.3 * k, waist - 0.02 * k), ...samples(T, this.cloths.top, waist - 0.04 * k, 9)]);
    const worn = (geo, mat) => { const m = new THREE.SkinnedMesh(geo, o.mat || mat); m.boundingSphere = leg0.boundingSphere; m.boundingBox = leg0.boundingBox; leg0.parent.add(m); m.position.copy(leg0.position); m.quaternion.copy(leg0.quaternion); m.scale.copy(leg0.scale); m.bind(leg0.skeleton, leg0.bindMatrix); return m; };
    const band = (key, levels, mat) => { const geo = once([key, 'w', ...id].join(), () => shell(levels(), { seg: 40 })); if (!geo.attributes.skinIndex) weigh(geo, leg0.skeleton.bones.map((b) => b.name), T, waist, under(), true); return worn(geo, mat); }; // 허리띠도 옷과 함께 움직입니다
    const skirt = (key, y0, y1, r, amp, folds, inset, mat, uv = {}) => { // 허리에서 자락까지 퍼지는 치마
      const geo = once(['sk', key, ...id].join(), () => { const n = T.lo ? 7 : 12, top = L(y0, inset), lv = []; for (let i = 0; i <= n; i++) { const t = i / n, e = Math.pow(t, 0.72); lv.push({ y: y0 + (y1 - y0) * t, a: top.a + (r * k - top.a) * e, f: top.f + (r * k * 0.92 - top.f) * e, b: top.b + (r * k - top.b) * e }); }
        return shell(lv, { seg, ...uv, fold: (a, t) => amp * Math.min(1, t * 1.6) * (Math.pow(Math.abs(Math.sin((a * folds) / 2 + Math.sin(a * 3) * 0.6)), 0.8) - 0.5 + 0.35 * Math.sin(a * 5 + t * 2)) }); });
      if (o.skirt === 'chima') { // 앉으면 허리는 그대로 두고 아래만 둥글게 퍼집니다
        if (!geo.morphAttributes.position) { const p = geo.attributes.position, D = []; let ta = 0; for (let i = 0; i <= seg; i++) ta = Math.max(ta, Math.abs(p.getX(i))); for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), t = Math.max(0, (y0 - p.getY(i)) / (y0 - y1)), now = ta + (r * k - ta) * Math.pow(t, 0.72), f = (ta * (0.92 + 0.08 * Math.min(1, t * 6)) + (0.6 * k - ta) * Math.pow(Math.max(0, (t - 0.07) / 0.93), 0.62)) / now - 1; D.push(x * f, 0, z * f); } geo.morphAttributes.position = [new THREE.Float32BufferAttribute(D, 3)]; geo.morphTargetsRelative = true; }
        const m = this.part(geo, mat, this.model); this.skirt = m; m.y0 = y0; return m; }
      // 다리뼈를 따라가는 자락: 걷거나 앉을 때 무릎이 옷을 뚫지 않습니다
      const leg = this.cloths.bottom, bones = leg.skeleton.bones.map((b) => b.name); if (!geo.attributes.skinIndex) weigh(geo, bones, T, y0, under(), key === 'hem');
      return (this.robe = worn(geo, mat));
    };
    const top = this.cloths.top; top.geometry = once(['trim', !!o.armor, o.skirt, ...id].join(), () => trim(top, T, o));
    if (o.skirt === 'chima') skirt('chima', hipY + 0.2 * k, 0.012, 0.4, 0.13, T.lo ? 14 : 24, -0.004, cloth(o.bottom || '#8e2f3f', { double: true, rx: 0.25, ry: 0.1, n: 0.35 }), { u: 24, v: 6 });
    if (o.skirt === 'robe') { skirt('robe', waist, 0.24 * k, 0.29, 0.07, 9, 0.006, cloth(o.top || WHITE, { double: true, rx: 0.12, ry: 0.05, n: 0.13 })); }
    if (!o.skirt && !o.armor) { skirt('hem', waist + 0.05 * k, hipY - 0.07 * k, 0.205, 0.05, 5, 0.004, cloth(o.top || WHITE, { double: true, rx: 0.12, ry: 0.05, n: 0.13 })); band('tie', () => [L(waist + 0.022 * k, 0.014), L(waist + 0.026 * k, 0.02), L(waist + 0.054 * k, 0.02), L(waist + 0.058 * k, 0.012)], cloth(o.bandColor || o.bottom || WHITE, { double: true, n: 0.2 })); }
    if (o.belt && !o.armor) band('belt', () => [L(waist - 0.014 * k, 0.014), L(waist + 0.012 * k, 0.015)], cloth(o.belt, { double: true }));
    if (!o.armor) return;
    const mat = armor(o.weave || 'lamellar', o.armor, o.accent || GOLD), sy = T.bone.upperarm_l.p.y, ny = T.bone.neck_01.p.y;
    const body = once(['cu', ...id].join(), () => { const lv = [], a = hipY + 0.06 * k, b = sy - 0.075 * k; for (let i = 0; i <= 8; i++) lv.push(L(a + ((b - a) * i) / 8, 0.018)); const t = L(sy - 0.06 * k, 0.018); lv.push({ y: sy + 0.018 * k, a: 0.18 * k, f: t.f * 0.88, b: t.b }, { y: sy + 0.062 * k, a: 0.134 * k, f: t.f * 0.66, b: t.b * 0.88 }, { y: ny + 0.012 * k, a: 0.074 * k, f: 0.062 * k, b: 0.075 * k }); return shell(lv, { seg: T.lo ? 28 : 48 }); });
    this.part(body, mat, this.mount('spine_02', V(), 1));
    if (o.collar) this.part(once(['ac', ...id].join(), () => new THREE.TorusGeometry(0.074 * k, 0.012 * k, 8, 28).rotateX(PI / 2 - 0.12)), cloth(o.collar), this.mount('spine_02', V(0, ny + 0.012 * k, 0.0), 1));
    skirt('ar' + (o.hem || 0.36), waist - 0.03 * k, (o.hem || 0.36) * k, 0.275, 0.05, 8, 0.017, mat, { u: 24 });
    this.part(once(['ab', ...id].join(), () => shell([L(waist - 0.045 * k, 0.022), L(waist - 0.02 * k, 0.027), L(waist + 0.012 * k, 0.022)], { seg: 36 })), cloth(o.belt || '#3b2018', { double: true }), this.mount('spine_01', V(), 1));
    const pad = once(['pad', ...id].join(), () => { const p = [[0.092, -0.17], [0.09, -0.08], [0.082, -0.005], [0.06, 0.035], [0.02, 0.055]].map(([x, y]) => new THREE.Vector2(x * k, y * k)), g = new THREE.LatheGeometry(p, 18), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 10, u.getY(i) * 4); g.userData.shared = true; return g; });
    for (const s of ['l', 'r']) this.part(pad, o.pad ? armor(o.weave || 'lamellar', o.pad, o.accent || GOLD) : mat, this.mount('upperarm_' + s, T.bone['upperarm_' + s].p, 1));
  }
  fingers() { for (const c of this.T.curl) this.b[c.id].quaternion.copy(this.T.bone[c.id].local).multiply(q1.setFromAxisAngle(c.axis, (c.f === 'index' && c.s === 'r' && this.index > 0 && !this.held.r ? this.index : this.grip[c.s]) * (c.i === 1 ? 0.8 : 1))); }

  // 멀리 있으면 속눈썹·신발 같은 잔부분을 그리지 않습니다 (헤드셋에서 그리는 횟수를 줄임)
  lod(near) { if (near === this.near) return; this.near = near; for (const m of this.fine) m.visible = near; }
  play(pose) { this.pose = pose; return this; }
  at(x, y, z, yaw) { this.position.set(x, y, z); if (yaw !== undefined) { this.rotation.y = yaw; this.faceY = null; } return this; }
  face(x, z) { this.faceY = Math.atan2(x - this.position.x, z - this.position.z); return this; }
  hold(obj, hand = 'R') { this.j['fore' + hand].add(obj); this.held[hand.toLowerCase()] = true; this.grip[hand.toLowerCase()] = 1.25; this.fingers(); return this; }
  // 목적지까지 이동. 점을 여러 개 주면 차례로 지나갑니다.
  go(points, { speed = 1.2, pose = 'walk', then = 'idle' } = {}) {
    if (typeof points[0] === 'number') points = [points];
    this.play(pose);
    this.path?.done();
    return new Promise((done) => { this.path = { points: [...points], speed, then, done }; });
  }
  stop() { this.path?.done(); this.path = null; }
  update(dt, snap = 0) {
    this.t += dt;
    if (this.path) {
      const p = this.path, [x, z, y] = p.points[0], dx = x - this.position.x, dz = z - this.position.z, d = Math.hypot(dx, dz), step = p.speed * dt;
      if (d > 0.01) this.faceY = Math.atan2(dx, dz);
      if (y !== undefined && d > 0.001) this.position.y += (y - this.position.y) * Math.min(1, step / d);
      if (d <= step) {
        this.position.x = x; this.position.z = z; if (y !== undefined) this.position.y = y;
        p.points.shift();
        if (!p.points.length) { this.path = null; this.play(p.then); p.done(); }
      } else { this.position.x += (dx / d) * step; this.position.z += (dz / d) * step; }
    }
    if (this.faceY !== null) {
      const diff = Math.atan2(S(this.faceY - this.rotation.y), Math.cos(this.faceY - this.rotation.y));
      this.rotation.y += diff * (1 - Math.exp(-8 * dt));
    }
    const target = POSES[this.pose](this.t); this.draw = target.draw || 0; const k = snap ? 1e6 : 11, d = snap ? 1 : dt, long = !!this.skirt && this.opts.skirt === 'chima';
    let hx = 0, hy = 0, hw = 0;
    if (this.view && LOOKS[this.pose]) { // 가까이 있는 관람객과 눈을 맞춥니다
      const dx = this.view.x - this.position.x, dz = this.view.z - this.position.z, dist = Math.hypot(dx, dz), a = Math.atan2(dx, dz) - this.rotation.y, yaw = Math.atan2(S(a), Math.cos(a));
      if (dist < 7 && Math.abs(yaw) < 1.5) { hw = LOOKS[this.pose] * 0.9; hy = Math.max(-0.95, Math.min(0.95, yaw)) - this.r.torso.y; hx = -Math.atan2(this.view.y - this.position.y - this.T.height * this.s * 0.93, dist) - this.r.torso.x; }
    }
    for (const n of JOINTS) {
      const r = this.r[n], a = target[n] || ZERO; let [x, y, z] = a;
      if (n === 'head' && hw) { x = x * 0.6 + hx * hw; y = y * (1 - hw) + hy * hw; }
      if (n === 'armL') z += 0.1; if (n === 'armR') z -= 0.1; if ((this.skirt || this.robe) && /leg|shin/.test(n) && !(target.y < -0.4)) x *= long ? 0.6 : this.pose === 'run' ? 0.72 : 1;
      const kk = n === 'head' ? (snap ? k : 5) : k; r.x = damp(r.x, x, kk, d); r.y = damp(r.y, y, kk, d); r.z = damp(r.z, z, kk, d);
      const l = this.limb[n]; if (l) l.slerp(q1.setFromEuler(e1.set(x, y, z)), snap ? 1 : 1 - Math.exp(-9 * dt)); // 팔다리는 가장 짧은 길로 돌려 자세가 바뀔 때 뒤틀리지 않습니다
    }
    if (this.near) { const want = GRIP[this.pose] ?? 0.35, f = this.pose === 'point' ? 0.05 : -1; let moved = this.index !== f; this.index = f; for (const s in this.grip) if (!this.held[s]) { const w = this.pose === 'point' && s === 'l' ? 0.35 : want, g = this.grip[s]; if (Math.abs(g - w) > 0.01) { this.grip[s] = damp(g, w, snap ? 1e6 : 9, d); moved = true; } } if (moved) this.fingers(); }
    const drop = (target.y || 0) * (target.y < -0.4 ? (this.T.hip * this.s) / 0.86 : 1);
    this.body.position.y = damp(this.body.position.y, drop, k, d); this.body.rotation.x = damp(this.body.rotation.x, target.lean || 0, snap ? 1e6 : 6, d);
    this.pose3d(); this.express(dt, snap);
    if (this.skirt) { // 긴 치마는 앉으면 퍼지고 걸으면 살랑입니다
      const m = this.skirt, sit = drop < -0.4, by = this.body.position.y / this.s, sy = Math.max(0.3, (m.y0 + by) / m.y0), w = damp(m.morphTargetInfluences[0], sit ? 1 : 0, k, d), move = Math.abs(this.r.legL.x - this.r.legR.x);
      m.morphTargetInfluences[0] = w; if (this.near) this.cloths.shoe.visible = !sit; m.scale.set(1 + (sit ? 0 : move * 0.05), sy, 1 + (sit ? 0 : move * 0.22)); m.position.y = m.y0 * (1 - sy); m.rotation.set(this.r.torso.x * 0.12 + S(this.t * 2.6) * 0.008, this.r.torso.y * 0.3 + S(this.t * 1.3) * 0.02, S(this.t * 2.2) * (0.012 + move * 0.03));
    }
  }
  // 관절 회전을 실제 뼈대로 옮깁니다
  pose3d() {
    const w = this.w, r = this.r, rot = (this.rot ||= (n) => q1.setFromEuler(e1.set(r[n].x, r[n].y, r[n].z))), B = this.T.bone, A = this.T.align, W = (this.W ||= {});
    w.torso.copy(rot('torso')); w.neck.copy(ID).slerp(rot('head'), 0.45).premultiply(w.torso); w.head.copy(w.torso).multiply(rot('head'));
    for (const s of SIDES) { const l = this.limb; w['arm' + s].copy(w.torso).multiply(l['arm' + s]); w['fore' + s].copy(w['arm' + s]).multiply(l['fore' + s]); w['leg' + s].copy(l['leg' + s]); w['shin' + s].copy(w['leg' + s]).multiply(l['shin' + s]); }
    for (const [name, j, part] of DRIVE) {
      const b = B[name], world = (W[name] ||= Q()); world.copy(part < 1 ? q2.copy(ID).slerp(w[j], part) : w[j]); if (A[name]) world.multiply(A[name]); world.multiply(b.q);
      this.b[name].quaternion.copy(q2.copy(W[b.parent] || B[b.parent]?.q || ID).invert()).multiply(world);
    }
  }
  express(dt, snap) { // 표정: 눈 깜빡임, 말할 때 입, 동작에 맞는 얼굴
    if (!this.faces.length) return; const f = FACE[this.pose] || ZERO, o = this.opts;
    if ((this.nextBlink -= dt) < -0.16) this.nextBlink = rand(1.8, 5.5);
    const blink = this.nextBlink < 0 ? S(Math.min(1, -this.nextBlink / 0.16) * PI) : 0;
    this.mouth = damp(this.mouth, this.lip ? this.lip() : f.open || 0, 22, snap ? 1 : dt);
    const v = (this.mood ||= { blink: 0, open: 0, smile: 0, frown: 0 }); v.blink = Math.max(blink, f.blink || 0); v.open = this.mouth * 0.55; v.smile = damp(v.smile, f.smile || (o.fierce ? 0 : o.female ? 0.32 : 0.2), 4, dt); v.frown = damp(v.frown, f.frown ?? (o.fierce ? 0.5 : o.female ? -0.3 : 0), 4, dt);
    for (const m of this.faces) for (const n in v) { const i = m.morphTargetDictionary[n]; if (i !== undefined) m.morphTargetInfluences[i] = v[n]; }
  }
}
// ── 소품 ──
export function spear() { const k = new Kit().cyl(0.014, 0.014, 2.3, '#5c3b22', { p: [0, 0.15, 0] }); k.add(new THREE.ConeGeometry(0.028, 0.24, 6), '#c9ced6', { p: [0, 1.4, 0] }); k.ball(0.045, '#b52a25', { p: [0, 1.25, 0], s: [1, 1.3, 1] }); const m = k.mesh(); m.rotation.x = 1.55; return m; }
export function sword() { const k = new Kit().box(0.012, 0.8, 0.035, '#cfd5dd', { p: [0, 0.5, 0] }).box(0.05, 0.02, 0.09, GOLD, { p: [0, 0.1, 0] }).cyl(0.016, 0.016, 0.2, '#2a1c18'); const m = k.mesh(); m.rotation.x = 1.4; return m; }
// 파발꾼 차림: 등에 멘 문서 보따리와 허리춤의 방울
export function courier() {
  const p = cast.man({ hat: 'jeonrip', top: '#a89474', bottom: '#8d7a5d', bandColor: '#a63a2c' }), T = p.T, k = T.k, y = T.bone.upperarm_l.p.y - 0.13 * k, b = -T.fit(y).b - 0.05 * k;
  const pack = new Kit().cyl(0.075, 0.075, 0.4, '#b8a06c', { p: [0, y, b], r: [0, 0, Math.PI / 2 + 0.35], seg: 16 }).ring(0.077, 0.012, '#8f2f25', { p: [-0.1, y + 0.036, b], r: [0, Math.PI / 2, 0.35], seg: 18 }).ring(0.077, 0.012, '#8f2f25', { p: [0.1, y - 0.036, b], r: [0, Math.PI / 2, 0.35], seg: 18 }).box(0.13, 0.09, 0.02, '#efe6d0', { p: [0, y, b - 0.075], r: [0, 0, 0.35], shade: 0 }).mesh();
  p.mount('spine_02', V(), 1).add(pack); const bell = new Kit().ball(0.028, GOLD, { p: [0.13 * k, T.hip + 0.12 * k, T.fit(T.hip + 0.13 * k).f + 0.02 * k], seg: 10 }).beam([0.13 * k, T.hip + 0.14 * k, T.fit(T.hip + 0.13 * k).f + 0.02 * k], [0.12 * k, T.hip + 0.19 * k, T.fit(T.hip + 0.13 * k).f + 0.01 * k], 0.005, '#a63a2c').mesh(); p.mount('spine_01', V(), 1).add(bell); return p;
}
export function cup() { return new Kit().lathe([[0.012, 0], [0.028, 0.004], [0.036, 0.045], [0.03, 0.045]], '#e9e4d2').mesh(); }

// ── 배역 ── (lo: 멀리 있는 군중용 가벼운 모델)
export const cast = {
  kim: (x = {}) => new Person({ model: 'kim', tall: 1.76, hat: 'helmet', weave: 'studs', armor: '#7a201c', collar: '#2a2422', belt: '#1c1614', sleeve: '#7a201c', bracer: '#2b2a30', bottom: '#2b272a', shoe: '#1a1614', hem: 0.3, beard: true, fierce: true, ...x }),
  nongae: (x = {}) => new Person({ model: 'nongae', tall: 1.6, female: true, hat: 'gache', skirt: 'chima', top: '#eadcb8', collar: '#8f2c40', ribbon: '#8f2c40', cuff: '#8f2c40', bottom: '#8b2438', ...x }),
  shogun: (x = {}) => new Person({ model: 'lord', tall: 1.69, hat: 'kabuto', armor: '#2a2329', accent: '#8a2b26', belt: GOLD, sleeve: '#352733', bracer: '#1c191f', bottom: '#2a2630', shoe: '#1a1718', beard: true, fierce: true, ...x }),
  raider: (x = {}) => new Person({ model: 'soldier', tall: 1.63, hat: 'jingasa', armor: '#352b2d', accent: '#5e2a25', belt: '#6d2623', sleeve: '#5b4b45', bottom: '#4c423d', hem: 0.45, fierce: true, tan: '#e3c3aa', ...x }),
  soldier: (x = {}) => new Person({ model: 'soldier', tall: 1.68, hat: 'jeonrip', weave: 'studs', armor: '#2c4468', accent: '#8d8f96', belt: '#8f3427', sleeve: '#ddd5c3', bottom: '#ddd5c3', hem: 0.4, ...x }),
  man: (x = {}) => new Person({ model: 'man', tall: 1.65, hat: 'band', ...x }),
  scholar: (x = {}) => new Person({ model: x.old ? 'old' : 'man', tall: x.old ? 1.6 : 1.66, hat: 'gat', skirt: 'robe', belt: '#4b5d72', beard: true, ...x }),
  woman: (x = {}) => new Person({ model: 'woman', tall: 1.56, female: true, hat: 'bun', skirt: 'chima', top: '#e6dcc4', bottom: '#4b6885', ...x }),
  child: (x = {}) => new Person({ model: 'child', tall: 1.12, child: true, hat: 'child', top: '#d3a63e', bottom: '#3f6a86', ...x }),
};
