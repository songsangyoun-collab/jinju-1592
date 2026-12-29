// 현실에 붙이기: 바닥 높이를 재고, 인물이 설 자리를 골라 그 자리에 고정합니다.
// 한 번 고른 자리는 헤드셋에 저장되어(지속 앵커) 다음 관람객부터는 자동으로 같은 자리에 나타납니다.
import * as THREE from 'three';
import { audio } from './audio.js';

const AHEAD = 2.6; // 주인공이 관람객 앞 몇 m에 서는지 (장면들의 공통 약속)
const key = (id) => `jinju-anchor-${id}`;
const TU = new THREE.Vector3(), TA = new THREE.Vector3(), TB = new THREE.Vector3(), TQ = new THREE.Quaternion(), down = (r) => !!r && r.direction.y < -0.12;
const flatYaw = (v) => Math.atan2(-v.x, -v.z);

export class Placement {
  constructor(stage) { this.stage = stage; this.floor = 0; this.xrAnchor = null; this.spot = null; }
  get session() { return this.stage.session; }
  async begin() { // 세션 시작 때 한 번: 바닥 찾기 준비
    this.end(); this.floor = 0; this.live = true; const s = this.session;
    try { if (s.requestHitTestSource) { const view = await s.requestReferenceSpace('viewer'); this.hits = await s.requestHitTestSource({ space: view, offsetRay: new XRRay({ x: 0, y: 0, z: 0, w: 1 }, { x: 0, y: -0.55, z: -1, w: 0 }) }); } } catch (e) { console.warn('바닥 찾기를 쓸 수 없어 헤드셋의 바닥 설정을 따릅니다', e.message); }
  }
  end() { try { this.hits?.cancel(); } catch { /* 세션이 이미 끝남 */ } this.hits = null; this.xrAnchor = null; this.live = false; this.pick?.(null); this.ring?.removeFromParent(); this.ring = null; this.dirty = 0; }

  // 매 프레임: 바닥 높이 갱신, 고정점 따라가기
  update(frame, dt) {
    if (!this.live || !frame) return; const space = this.stage.renderer.xr.getReferenceSpace(); if (!space) return; this.frame = frame;
    if (this.hits && this.ring) for (const h of frame.getHitTestResults(this.hits)) {
      const p = h.getPose(space); if (!p) continue; const { position: a, orientation: q } = p.transform, up = TU.set(0, 1, 0).applyQuaternion(TQ.set(q.x, q.y, q.z, q.w));
      if (up.y > 0.85 && Math.abs(a.y) < 1.2) { this.floor += (a.y - this.floor) * Math.min(1, dt * 6); break; } // 바닥처럼 누운 면만
    }
    if (this.probe) { const p = frame.getPose(this.probe.anchorSpace, space); if (p) this.found = { position: xyz(p.transform.position), orientation: { ...xyz(p.transform.orientation), w: p.transform.orientation.w } }; }
    if (this.ring && this.stage.frozen) this.ring.visible = false; else if (this.ring) this.aim();
    else if (this.dirty) { if ((this.dirty -= dt) <= 0) { this.dirty = 0; this.pin(); } } // 스틱으로 옮긴 뒤 다시 고정
    else if (this.xrAnchor) { const p = frame.getPose(this.xrAnchor.anchorSpace, space); if (p) this.apply(p.transform); }
  }
  apply({ position: p, orientation: q }) {
    const a = this.stage.anchor, f = TU.set(0, 0, -1).applyQuaternion(TQ.set(q.x, q.y, q.z, q.w)); a.position.set(p.x, p.y, p.z); a.rotation.set(0, flatYaw(f), 0);
  }
  nudge() { if (this.live && this.stage.pinned) { this.xrAnchor = null; this.dirty = 0.8; } }
  async pin() { // 지금 자리를 현실에 고정하고 저장
    const { anchor: a, renderer } = this.stage, space = renderer.xr.getReferenceSpace(), q = a.quaternion; if (!this.frame?.createAnchor) return;
    try {
      const x = await this.frame.createAnchor(new XRRigidTransform({ x: a.position.x, y: a.position.y, z: a.position.z }, { x: q.x, y: q.y, z: q.z, w: q.w }), space); if (!this.live || this.dirty) return; this.xrAnchor = x;
      if (x.requestPersistentHandle && this.spot) { const old = localStorage.getItem(key(this.spot)); if (old) this.session.deletePersistentAnchor?.(old).catch(() => {}); localStorage.setItem(key(this.spot), await x.requestPersistentHandle()); }
    } catch (e) { console.warn('자리를 고정하지 못했습니다', e.message); }
  }
  async restore() { // 지난번에 저장한 자리 찾기 (최대 5초)
    const id = localStorage.getItem(key(this.spot)); if (!id || !this.session.restorePersistentAnchor) return false;
    try {
      const x = await this.session.restorePersistentAnchor(id), eye = new THREE.Vector3(); this.probe = x; this.found = null;
      for (let i = 0; i < 25 && this.live; i++) {
        const p = this.found; this.stage.camera.getWorldPosition(eye);
        if (p) { this.probe = null; if (Math.hypot(p.position.x - eye.x, p.position.z - eye.z) > 4) return false; this.apply(p); this.xrAnchor = x; return true; } // 너무 멀면 다른 곳이므로 새로 고릅니다
        await new Promise((r) => setTimeout(r, 200));
      }
    } catch (e) { console.warn('저장한 자리를 찾지 못했습니다', e.message); }
    this.probe = null; return false;
  }

  // 관람객이 가리킨 바닥에 고리를 띄우고, 누르면 그 자리로 정합니다
  async choose(id) {
    this.spot = id; this.xrAnchor = null; const { stage } = this, { hud } = stage; stage.pinned = false;
    if (await this.restore()) { stage.pinned = true; hud.tip('저장해 둔 자리에 맞췄습니다'); await sleep(1500); hud.tip(); return true; }
    if (!this.live) return false;
    const g = (this.ring = new THREE.Group()), mat = new THREE.MeshBasicMaterial({ color: '#ffc979', transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false }), m = (geo) => { const x = new THREE.Mesh(geo, mat); x.renderOrder = 20; g.add(x); return x; };
    m(new THREE.RingGeometry(0.36, 0.42, 48).rotateX(-Math.PI / 2)); m(new THREE.RingGeometry(0.05, 0.08, 24).rotateX(-Math.PI / 2)); const arrow = m(new THREE.CircleGeometry(0.12, 3, Math.PI / 2).rotateX(Math.PI / 2)); arrow.position.z = 0.56; stage.scene.add(g);
    hud.tip('인물이 설 바닥을 가리키고 방아쇠를 당기세요'); const press = (e) => { this.aim(e.detail); if (this.valid) this.pick?.(g.position.clone()); }; stage.addEventListener('select', press);
    const spot = await new Promise((r) => { this.pick = r; }); this.pick = null; stage.removeEventListener('select', press); g.removeFromParent(); g.traverse((o) => o.geometry?.dispose()); mat.dispose(); this.ring = null; hud.tip(); if (!spot) return false;
    const eye = new THREE.Vector3(); stage.camera.getWorldPosition(eye); const to = new THREE.Vector3(spot.x - eye.x, 0, spot.z - eye.z).normalize(), a = stage.anchor;
    a.position.copy(spot).addScaledVector(to, -AHEAD); a.position.y = this.floor; a.rotation.set(0, flatYaw(to), 0); stage.pinned = true; audio.sfx('bell'); this.dirty = 0.001; return true; // 앵커는 프레임 안에서만 만들 수 있어 update() 가 이어서 고정합니다
  }
  aim(by) { // 방아쇠를 당긴 손 → 바닥을 향한 손 → 바라보는 방향 순서로 씁니다
    const { stage, ring } = this, gaze = stage.gaze(), ray = (down(by) && by) || stage.rays().find(down) || gaze; if (ray === gaze && !down(gaze)) { gaze.direction.y = -0.6; gaze.direction.normalize(); } const t = (this.floor + 0.02 - ray.origin.y) / ray.direction.y, eye = TU; stage.camera.getWorldPosition(eye); this.valid = false;
    if (t > 0) { const p = TA.copy(ray.origin).addScaledVector(ray.direction, t), d = TB.copy(p).sub(eye).setY(0), l = d.length(); if (l > 0.3) { d.normalize(); p.copy(eye).addScaledVector(d, Math.min(6, Math.max(1.5, l))).setY(this.floor + 0.02); ring.position.copy(p); ring.rotation.y = Math.atan2(-d.x, -d.z); this.valid = true; } }
    ring.visible = this.valid;
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), xyz = (v) => ({ x: v.x, y: v.y, z: v.z });

// 지금 진주의 해 높이(도). 현실 배경에 선 인물의 밝기를 실제 햇빛에 맞추는 데 씁니다.
export function sunHeight(when = new Date(), lat = 35.19, lon = 128.08) {
  const R = Math.PI / 180, n = when / 86400000 + 2440587.5 - 2451545, g = (357.529 + 0.98560028 * n) * R, l = (280.459 + 0.98564736 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R, e = 23.439 * R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l)), st = (18.697374558 + 24.06570982441908 * n) * 15 * R + lon * R, h = st - ra;
  return Math.asin(Math.sin(lat * R) * Math.sin(dec) + Math.cos(lat * R) * Math.cos(dec) * Math.cos(h)) / R;
}
