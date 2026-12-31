// 각궁(조선 활). 두 손 컨트롤러·손 추적이면 실제로 시위를 당기고, 그 밖에는 누르고 있다가 놓아서 쏩니다.
//  - 활은 한 손에 고정됩니다. 다른 손의 옆 버튼(그립)을 쥐면 그 손으로 옮겨 잡습니다.
//  - 활을 든 동안에는 장면 다시 맞추기(그립)를 잠가 실수로 배경이 움직이지 않게 합니다.
import * as THREE from 'three';
import { Kit } from './kit.js';
import { audio } from './audio.js';

const G = 9.8, V = THREE.Vector3, NOCK = 0.155, MAX = 0.52, REST = 0.155, REACH = 0.5, MIN = 0.22, TIP = 0.645, DOTS = 16;
const T1 = new V(), T2 = new V(), T3 = new V(), T4 = new V(), T5 = new V(), T6 = new V(), TQ = new THREE.Quaternion(), TM = new THREE.Matrix4(), AHEAD = new V(0, 0, -1), NONE = []; // 매 프레임 다시 쓰는 임시 값
const UP = new V(0, 1, 0), clamp = THREE.MathUtils.clamp;
const bend = (y, d) => { const t = Math.max(0, (Math.abs(y) - 0.08) / 0.58); return [y - Math.sign(y) * d * 0.2 * t * t, d * 0.34 * t * t]; }; // 당긴 만큼 활대가 휘는 정도 [높이, 몸쪽]

export function bowMesh() {
  // 몸쪽(+Z)에 시위가 걸립니다: 줌통은 앞, 활대는 앞으로 살짝 나갔다가 몸쪽으로 굽고, 고자(끝)는 다시 앞으로 젖혀집니다
  const pts = [[0.672, 0.112], [0.645, 0.142], [0.58, 0.138], [0.48, 0.082], [0.34, 0.006], [0.2, -0.026], [0.08, -0.008], [0, 0]];
  const line = [...pts, ...pts.slice(0, -1).reverse().map(([y, z]) => [-y, z])].map(([y, z]) => new V(0, y, z)), curve = new THREE.CatmullRomCurve3(line);
  const path = curve.getPoints(240);
  const limb = new THREE.TubeGeometry(curve, 72, 0.014, 10), p = limb.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = Math.min(1, Math.abs(y) / 0.66); p.setX(i, p.getX(i) * (1.35 - 0.75 * t)); } // 손잡이 쪽은 넓적하고 끝은 가늘게
  const k = new Kit(); k.add(limb, '#6d3a22', { shade: 0 });
  k.cyl(0.02, 0.021, 0.12, '#cdb27c', { shade: 0, seg: 14 }); for (let i = 0; i < 7; i++) k.ring(0.0212, 0.0022, '#8a6a3f', { p: [0, -0.05 + i * 0.0165, 0], r: [Math.PI / 2, 0, 0], shade: 0, seg: 14 });
  for (const s of [-1, 1]) { k.cyl(0.019, 0.019, 0.022, '#9c3327', { p: [0, s * 0.075, 0.001], shade: 0, seg: 12 }); for (const y of [0.17, 0.33, 0.5]) { const c = path.reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a)); k.ball(0.0152, '#3a2417', { p: [0, s * c.y, c.z], s: [1.28 - y * 0.75, 0.55, 1.02], seg: 12, seg2: 6, shade: 0 }); } k.ball(0.016, '#e6d6ad', { p: [0, s * 0.674, 0.11], seg: 10, seg2: 6, shade: 0 }); }
  const g = new THREE.Group(), body = k.mesh(); body.frustumCulled = false; g.add(body); const pos = body.geometry.attributes.position, base = pos.array.slice();
  const cord = new THREE.CylinderGeometry(0.0021, 0.0021, 1, 5), mat = new THREE.MeshLambertMaterial({ color: '#efe5cb' }); mat.userData.own = true;
  g.cords = [1, -1].map((s) => { const m = new THREE.Mesh(cord, mat); m.side = s; m.frustumCulled = false; g.add(m); return m; });
  let last = -1; const a = new V(), b = new V(), dir = new V();
  g.pull = (d) => {
    if (Math.abs(d - last) < 0.0015) return; last = d;
    for (let i = 0; i < pos.count; i++) { const y = base[i * 3 + 1], [yy, z] = bend(y, d); pos.setXYZ(i, base[i * 3], yy, base[i * 3 + 2] + z); } pos.needsUpdate = true;
    const [ty, off] = bend(TIP, d), tz = REST + off, nock = NOCK + d;
    for (const m of g.cords) { a.set(0, ty * m.side, tz); b.set(0, 0, nock); m.position.copy(a).add(b).multiplyScalar(0.5); dir.copy(b).sub(a); m.scale.y = dir.length(); m.quaternion.setFromUnitVectors(UP, dir.normalize()); }
  };
  g.pull(0); return g;
}

function arrowMesh() { // 촉이 -Z, 오늬가 원점
  const k = new Kit().cyl(0.0042, 0.0042, 0.78, '#c9ab72', { p: [0, 0, -0.39], r: [Math.PI / 2, 0, 0], seg: 7, shade: 0 });
  k.add(new THREE.ConeGeometry(0.0105, 0.05, 4), '#aab1ba', { p: [0, 0, -0.805], r: [-Math.PI / 2, 0, 0], s: [1, 1, 0.45], shade: 0 }).cyl(0.0056, 0.0056, 0.035, '#3a2a1e', { p: [0, 0, -0.765], r: [Math.PI / 2, 0, 0], seg: 7, shade: 0 }).cyl(0.0056, 0.0056, 0.02, '#8f2c22', { p: [0, 0, -0.008], r: [Math.PI / 2, 0, 0], seg: 7, shade: 0 });
  for (let i = 0; i < 3; i++) for (const [z, h] of [[-0.05, 0.011], [-0.085, 0.015], [-0.12, 0.012], [-0.15, 0.007]]) k.box(0.001, h, 0.036, i ? '#e8e1d0' : '#b8372c', { p: [Math.sin(i * 2.09) * (0.004 + h / 2), Math.cos(i * 2.09) * (0.004 + h / 2), z], r: [0, 0, -i * 2.09], shade: 0 });
  const g = new THREE.Group(); g.add(k.mesh()); return g;
}

export class Bow {
  groundY = -5;
  // targets(): [{ pos: Vector3(발 위치), vel: Vector3, r?, h?, body?(화살이 꽂힐 물체), hit(점, { head, power }) }]
  constructor(d, targets) {
    this.d = d; this.stage = d.stage; this.targets = targets; this.shots = 0; this.hits = 0; this.power = 0; this.arrows = []; this.cool = 0; this.trail = []; this.spare = []; this.best = new V(); this.sol = { p: new V(), v: new V(), target: null, spot: 0 };
    const S = this.stage.scene; this.mesh = bowMesh(); this.nocked = arrowMesh(); this.nocked.visible = false; this.mesh.add(this.nocked); S.add(this.mesh); this.proto = arrowMesh();
    const streak = new THREE.Mesh(new THREE.ConeGeometry(0.008, 1.5, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.75), new THREE.MeshBasicMaterial({ color: '#fff4dc', transparent: true, opacity: 0.28, depthWrite: false })); streak.name = 'streak'; this.proto.add(streak);
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe2a3', transparent: true, opacity: 0.75, depthWrite: false, fog: false }), DOTS); this.dots.frustumCulled = false; this.dots.visible = false; S.add(this.dots);
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.39, 36), new THREE.MeshBasicMaterial({ color: '#ffc979', transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, fog: false })); this.mark.renderOrder = 20; this.mark.visible = false; S.add(this.mark);
    d.on(this.stage, 'down', (e) => this.down(e.detail)); d.on(this.stage, 'up', (e) => this.up(e.detail)); d.on(this.stage, 'cancel', () => this.reset()); d.on(this.stage, 'squeeze', (e) => this.swap(e.detail));
    d.offs.push(() => this.remove()); this.untick = d.tick((dt) => this.update(dt)); this.bowHand = null; this.drawing = null; this.dir = new V(0, 0, -1).applyQuaternion(this.stage.anchor.quaternion);
    this.stage.lockAlign = true; document.body.classList.add('aiming'); if (this.stage.mode === 'desktop') this.stage.lockLook = true;
  }
  remove() {
    if (this.gone) return; this.gone = true; this.reset(); document.body.classList.remove('aiming'); this.untick?.();
    for (const o of [this.mesh, this.proto, this.dots, this.mark]) { o.removeFromParent(); o.traverse((m) => { m.geometry?.dispose(); if (m.material?.isMeshBasicMaterial || m.material?.userData.own) m.material.dispose(); }); } this.dots.dispose(); this.arrows.forEach((a) => a.mesh.removeFromParent()); this.arrows = [];
    this.stage.lockLook = this.stage.lockAlign = false; this.stage.aimZoom = 0; this.stage.hands.forEach((h) => { h.ray.visible = h.grip.visible = h.src?.targetRayMode === 'tracked-pointer'; });
  }
  twoHands() { return this.stage.xr && this.stage.hands.every((h) => h.src?.targetRayMode === 'tracked-pointer'); }
  handPos(h, out = new V()) { return (h.hold?.visible ? h.hold : h.obj).getWorldPosition(out); }
  reset() { this.drawing = null; this.charging = false; this.power = 0; for (const s of this.trail) this.spare.push(s); this.trail.length = 0; this.stage.aimZoom = 0; }
  swap(h) { if (this.gone || !this.twoHands() || this.drawing || h === this.bowHand) return; this.bowHand = h; this.stage.pulse(h, 0.4, 40); audio.sfx('draw', 0.3); }
  note(text) { if (this.noted === text) return; this.noted = text; this.d.hud.tip(text); this.d.wait(3).then(() => { if (this.noted === text) { this.noted = null; this.d.hud.tip(); } }).catch(() => {}); }

  down(h) {
    if (this.gone || this.drawing || this.charging || this.cool > 0) return;
    if (this.twoHands()) {
      if (h === this.bowHand) { this.note('활을 들지 않은 손으로 시위를 당기세요'); return; }
      const len = this.handPos(h).distanceTo(this.mesh.position); if (len > REACH) { this.stage.pulse(h, 0.25, 30); this.note('손을 활 가까이 대고 방아쇠를 누르세요'); return; }
      this.drawing = h; this.from = clamp(len, 0.08, 0.36); this.step = 0;
    } else { this.charging = true; this.chargeHand = h; }
    audio.sfx('draw', 0.7);
  }
  up(h) {
    if (this.gone || !(this.drawing ? h === this.drawing : this.charging)) return; const p = this.power, dir = this.steady().clone(); this.reset();
    if (p > MIN) this.fire(p, dir); else audio.sfx('draw', 0.25);
  }
  // 손을 놓는 순간의 흔들림을 빼기 위해 조금 전(약 0.06초)에 겨눈 방향으로 쏩니다
  steady() { let left = 0.06; for (let i = this.trail.length - 1; i > 0; i--) if ((left -= this.trail[i].dt) <= 0) return this.trail[i].dir; return this.dir; }

  update(dt) {
    const m = this.mesh, s = this.stage; this.cool = Math.max(0, this.cool - dt); const want = T1.set(0, 0, 0); let roll = null;
    if (this.twoHands()) {
      if (!this.bowHand?.src) this.bowHand = s.hands.find((h) => h.src.handedness === 'left') || s.hands[0]; const bh = this.bowHand;
      if (this.drawing && !this.drawing.src) this.reset();
      s.hands.forEach((h) => { h.ray.visible = false; h.grip.visible = h !== bh; }); this.handPos(bh, m.position); const ray = s.rayOf(bh).direction; want.copy(ray);
      if (this.drawing) {
        const pull = T3.copy(m.position).sub(this.handPos(this.drawing, T2)), len = pull.length(), aim = THREE.MathUtils.smoothstep(len, 0.12, 0.34); want.lerp(pull.normalize(), aim).normalize();
        this.power += (clamp((len - this.from) / MAX, 0, 1) - this.power) * (1 - Math.exp(-28 * dt)); const step = Math.floor(this.power * 9); if (step !== this.step) { if (step > this.step) { s.pulse(this.drawing, 0.1 + this.power * 0.35, 16); s.pulse(bh, 0.06 + this.power * 0.15, 12); if (step % 3 === 0) audio.sfx('draw', 0.22); } this.step = step; }
      }
      bh.obj.getWorldQuaternion(TQ); roll = T2.set(0, 1, 0).applyQuaternion(TQ); // 손목을 기울이면 활도 기웁니다
    } else {
      if (this.drawing) this.reset(); const hand = s.xr ? s.hands.find((h) => h.src) : null; if (this.charging && s.xr && this.chargeHand && !this.chargeHand.src) this.reset();
      const ray = s.xr ? (hand ? s.rayOf(hand) : this.camRay()) : s.pointerRay(); if (this.charging) this.power = Math.min(1, this.power + dt / 0.8);
      const c = s.camera, q = TQ, p = T2; c.getWorldQuaternion(q); c.getWorldPosition(p); const tall = !s.xr && innerWidth < innerHeight, near = this.power * 0.1;
      m.position.copy(p).add(T3.set(tall ? 0.06 : 0.2 - near, -0.16 + near * 0.6, tall ? -1.1 : -0.85).applyQuaternion(q)); want.copy(ray.origin).addScaledVector(ray.direction, 45).sub(m.position).normalize(); s.aimZoom = this.power;
      if (s.mode === 'desktop') { const k = 1 - Math.exp(-(4 - this.power * 2) * dt); s.look.yaw += (-s.pointer.x * 0.75 - s.look.yaw) * k; s.look.pitch += (s.pointer.y * 0.4 - 0.08 - s.look.pitch) * k; }
    }
    // 떨림 걸러내기: 많이 당길수록 더 차분하게 겨눕니다
    if (want.lengthSq() > 0.5) this.dir.lerp(want, 1 - Math.exp(-(s.xr ? 34 - this.power * 18 : 60) * dt)).normalize(); this.orient(this.dir, roll);
    const ready = !!(this.drawing || this.charging); if (ready) { const k = this.trail.length > 40 ? this.trail.shift() : this.spare.pop() || { dt: 0, dir: new V() }; k.dt = dt; k.dir.copy(this.dir); this.trail.push(k); }
    this.shown = ready ? this.power * MAX : (this.shown || 0) * Math.exp(-60 * dt); m.pull(ready || this.shown > 0.002 ? this.shown : 0); this.nocked.visible = ready; this.nocked.position.z = NOCK + this.power * MAX;
    this.preview(ready && this.power > MIN); this.fly(dt);
  }
  camRay() { return this.stage.gaze(); }
  orient(dir, roll) { // 물체의 +Z 가 몸쪽을 향합니다
    const z = T4.copy(dir).negate(), x = T5; if (roll) x.copy(roll).multiplyScalar(0.55).add(UP); else x.copy(UP); x.cross(z); if (x.lengthSq() < 1e-4) return; x.normalize(); this.mesh.quaternion.setFromRotationMatrix(TM.makeBasis(x, T6.copy(z).cross(x), z));
  }

  // 겨눈 방향 가까이에 적이 있으면 그쪽으로 살짝 도와줍니다 (움직임과 낙차까지 계산)
  solve(power, dir) {
    const W = this.d.W; W.updateWorldMatrix(true, false); const inv = TM.copy(W.matrixWorld).invert(), out = this.sol, p = out.p.copy(this.mesh.position).applyMatrix4(inv), aim = T4.copy(dir).transformDirection(inv), speed = 24 + power * 28;
    let best = null, target = null, spot = 0, bestA = THREE.MathUtils.degToRad(this.stage.xr ? 5.5 : 4);
    for (const t of this.targets()) for (const part of t.aim || [0.62, 0.92]) { // 가슴과 머리 가운데 겨눈 쪽
      const flat = T5.copy(t.pos); flat.y += (t.h || 1.7) * part; const at = T6.copy(flat); if (flat.distanceToSquared(p) < 1) continue;
      for (let i = 0; i < 2; i++) { const time = at.distanceTo(p) / speed; at.copy(flat).addScaledVector(t.vel, time); at.y += 0.5 * G * time * time; }
      const a = Math.min(flat.sub(p).normalize().angleTo(aim), at.sub(p).normalize().angleTo(aim)); if (a < bestA) { bestA = a; best = this.best.copy(at); target = t; spot = part; }
    }
    out.v.copy(best || aim).multiplyScalar(speed); out.target = target; out.spot = spot; return out;
  }
  preview(on) {
    this.dots.visible = on; if (!on) { this.mark.visible = false; return; }
    const { p, v, target, spot } = this.solve(this.power, this.dir), W = this.d.W, M = TM, at = T5; let end = false;
    for (let i = 0; i < DOTS; i++) { const t = 0.1 + i * 0.075; at.copy(v).multiplyScalar(t).add(p); at.y -= 0.5 * G * t * t; if (at.y < this.groundY) end = true; W.localToWorld(at); this.dots.setMatrixAt(i, M.makeScale(end ? 0 : 0.014 + i * 0.0062, end ? 0 : 0.014 + i * 0.0062, end ? 0 : 0.014 + i * 0.0062).setPosition(at)); }
    this.dots.instanceMatrix.needsUpdate = true; this.mark.visible = !!target; if (target) { at.copy(target.pos); at.y += (target.h || 1.7) * spot; W.localToWorld(at); this.mark.position.copy(at); const c = this.camRay().origin; this.mark.lookAt(c); this.mark.scale.setScalar(clamp(at.distanceTo(c) * 0.075, 0.7, 2.6) * (!target.aim && spot > 0.8 ? 0.55 : 1)); }
  }
  fire(power, dir) {
    const sol = this.solve(power, dir), p = sol.p.clone(), v = sol.v.clone(), mesh = this.proto.clone(); mesh.scale.setScalar(1.15); mesh.position.copy(p); mesh.traverse((o) => { if (o.isMesh && o.name !== 'streak') o.castShadow = true; }); this.d.cast.add(mesh);
    this.arrows.push({ mesh, p, v, power, age: 0, stuck: false }); this.shots++; this.cool = 0.22; audio.sfx('loose', 0.6 + power * 0.5); this.stage.hands.forEach((h) => this.stage.pulse(h, 0.4 + power * 0.5, 55)); if (this.arrows.length > 30) this.arrows.shift().mesh.removeFromParent();
  }
  stick(a, life) { a.stuck = true; a.age = Math.max(a.age, 9 - life); a.shake = 0.35; a.rest = a.mesh.quaternion.clone(); const s = a.mesh.getObjectByName('streak'); if (s) s.visible = false; }
  fly(dt) {
    const seg = T1, near = T2, fwd = AHEAD; let list = NONE; for (const a of this.arrows) if (!a.stuck) { list = this.targets(); break; }
    for (const a of this.arrows) {
      a.age += dt; if (a.stuck) { if (a.shake > 0) { a.shake -= dt; a.mesh.quaternion.copy(a.rest); a.mesh.rotateX(Math.sin(a.shake * 95) * 0.09 * Math.max(0, a.shake)); } continue; } // 꽂힌 화살이 부르르 떱니다
      const old = T3.copy(a.p); a.v.y -= G * dt; a.p.addScaledVector(a.v, dt); seg.copy(a.p).sub(old); a.mesh.quaternion.setFromUnitVectors(fwd, near.copy(a.v).normalize()); let got = null, first = 2; const flat = seg.x * seg.x + seg.z * seg.z || 1e-9;
      for (const t of list) { // 몸통을 세워 둔 기둥으로 보고, 화살이 지나간 선분과 가장 가까운 점을 잽니다
        const u = clamp(((t.pos.x - old.x) * seg.x + (t.pos.z - old.z) * seg.z) / flat, 0, 1), y = old.y + seg.y * u - t.pos.y, h = t.h || 1.7; if (Math.hypot(old.x + seg.x * u - t.pos.x, old.z + seg.z * u - t.pos.z) < (t.r || 0.4) && y > -0.05 && y < h + 0.08 && u < first) { first = u; got = { t, y, h }; }
      }
      if (got) { const { t, y, h } = got; near.copy(old).addScaledVector(seg, first); a.p.copy(near); this.hits++; a.mesh.position.copy(near).addScaledVector(a.v, 0.5 / a.v.length()); this.stick(a, t.body ? 1.6 : 8); if (t.body) { a.mesh.updateMatrixWorld(true); t.body.attach(a.mesh); a.rest.copy(a.mesh.quaternion); } this.stage.hands.forEach((k) => this.stage.pulse(k, 0.3, 30)); t.hit(near.clone(), { head: y > h * 0.8, power: a.power }); continue; }
      if (a.p.y < this.groundY) { const u = (old.y - this.groundY) / Math.max(1e-6, old.y - a.p.y); a.p.copy(old).addScaledVector(seg, clamp(u, 0, 1)); a.mesh.position.copy(a.p).addScaledVector(a.v, 0.62 / a.v.length()); a.mesh.position.y = this.groundY + 0.28 * Math.abs(a.v.y) / a.v.length() + 0.04; this.stick(a, 6); if (a.p.length() < 45) { audio.sfx('stick', clamp(9 / a.p.length(), 0.08, 0.6)); this.d.fx.burst(4, () => ({ p: [a.p.x, this.groundY + 0.04, a.p.z], v: [(Math.random() - 0.5) * 0.8, 0.8 + Math.random(), (Math.random() - 0.5) * 0.8], g: 5, life: 0.5, size: 0.07, c: '#a99572', a: 0.7 })); } continue; }
      a.mesh.position.copy(a.p);
    }
    for (let i = this.arrows.length; i--; ) { const a = this.arrows[i]; if (a.age > 9 || a.p.lengthSq() > 40000) { a.mesh.removeFromParent(); this.arrows.splice(i, 1); } }
  }
}
