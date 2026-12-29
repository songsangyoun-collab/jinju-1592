// 여러 도형을 색을 입혀 하나의 메시로 합치는 도구. 헤드셋에서 그리는 횟수를 줄이기 위해 모든 모델이 이걸 씁니다.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/three/BufferGeometryUtils.js';
import { grain } from './surface.js';

export const paint = grain(new THREE.MeshLambertMaterial({ vertexColors: true }), { scale: 1.1, stain: 0.22, grain: 0.3, bump: 0.45, spec: 0.04, rough: 0.72, rvar: 0.4 });
export const paintFlat = grain(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), { scale: 0.8, stain: 0.3, grain: 0.35, bump: 0.6, relief: 0.35, spec: 0.04, rough: 0.7, rvar: 0.45 });
export const rock = grain(new THREE.MeshLambertMaterial({ vertexColors: true }), { scale: 0.55, stain: 0.5, grain: 0.5, crack: 0.45, bump: 1.2, relief: 1.1, spec: 0.035, rough: 0.82, rvar: 0.5 });
export const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
const vec = (a) => new THREE.Vector3(...a);

export class Kit {
  parts = [];
  // shade: 아래쪽을 어둡게 해서 입체감을 줍니다 (0~1)
  add(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], shade = 0.18, jitter = 0 } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.computeBoundingBox();
    const { min, max } = g.boundingBox, h = max.y - min.y || 1;
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    c.set(color);
    let k = 1;
    for (let i = 0; i < pos.count; i++) {
      if (i % 3 === 0) k = 1 + (Math.random() - 0.5) * jitter;
      const f = k * (1 - shade * (1 - (pos.getY(i) - min.y) / h));
      col[i * 3] = c.r * f; col[i * 3 + 1] = c.g * f; col[i * 3 + 2] = c.b * f;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.applyMatrix4(m4.compose(vec(p), q.setFromEuler(e.set(...r)), vec(Array.isArray(s) ? s : [s, s, s])));
    this.parts.push(g);
    return this;
  }
  box(w, h, d, color, o) { return this.add(new THREE.BoxGeometry(w, h, d), color, o); }
  cyl(rt, rb, h, color, o = {}) { return this.add(new THREE.CylinderGeometry(rt, rb, h, o.seg || 10, 1, o.open || false), color, o); }
  ball(r, color, o = {}) { return this.add(new THREE.SphereGeometry(r, o.seg || 12, o.seg2 || 8), color, o); }
  pill(r, h, color, o) { return this.add(new THREE.CapsuleGeometry(r, h, 3, 8), color, o); }
  lathe(pts, color, o = {}) { return this.add(new THREE.LatheGeometry(pts.map((a) => new THREE.Vector2(...a)), o.seg || 16), color, o); }
  ring(r, t, color, o = {}) { return this.add(new THREE.TorusGeometry(r, t, 5, o.seg || 14), color, o); }
  beam(a, b, w, color, o = {}) { // 두 점을 잇는 막대
    const A = vec(a), B = vec(b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(w, o.w2 || w, d.length(), o.seg || 6);
    g.applyQuaternion(q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    const mid = A.add(B).multiplyScalar(0.5);
    return this.add(g, color, { ...o, p: mid.toArray() });
  }
  geometry() { const g = mergeGeometries(this.parts); this.parts.forEach((p) => p.dispose()); g.computeBoundingSphere(); return g; }
  mesh(mat = paint) { return new THREE.Mesh(this.geometry(), mat); }
}

export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (a) => a[Math.floor(Math.random() * a.length)];

// 장면이 끝나면 그 장면에서 만든 도형을 메모리에서 지웁니다 (재질은 공유하므로 전용 재질만 정리)
export function dispose(root) {
  root.traverse((o) => {
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    if (o.isInstancedMesh) o.dispose(); if (o.isSkinnedMesh) o.skeleton.dispose();
    for (const m of [].concat(o.material || [])) if (m.userData.own) { m.map?.dispose(); m.dispose(); }
  });
}
