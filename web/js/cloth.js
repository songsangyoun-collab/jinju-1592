// 옷감: 깃·동정·솔기를 그려 넣은 저고리 무늬, 주름, 갑옷 무늬, 치마·갑옷 형태를 만듭니다.
import * as THREE from 'three';
import { grain } from './surface.js';

const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const cache = new Map();
const once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
const tex = (c, { srgb = true, repeat = false, flip = true } = {}) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = flip; t.anisotropy = 4; return t; };

// 옷 주름 (이어 붙는 노멀맵)
export const wrinkles = () => once('wrinkles', () => {
  const n = 256, H = new Float32Array(n * n), P = Math.PI * 2;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, w = 0.09 * Math.sin(P * (v * 2 + 0.3)) + 0.05 * Math.sin(P * (u + v * 3)) + 0.03 * Math.sin(P * (u * 2 - v * 5));
    const a = Math.sin(P * ((u + w) * 5)), b = Math.sin(P * ((u - w * 1.4) * 3 + v * 2)), c = Math.sin(P * ((u + w) * 9 - v * 3));
    H[y * n + x] = Math.pow(Math.abs(a), 1.7) * 0.5 + Math.pow(Math.abs(b), 2.2) * 0.6 + c * 0.1;
  }
  const [c, g] = canvas(n), im = g.createImageData(n, n), at = (x, y) => H[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * 4.5, dy = (at(x, y - 1) - at(x, y + 1)) * 4.5, l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    im.data[i] = (dx / l) * 127 + 128; im.data[i + 1] = (-dy / l) * 127 + 128; im.data[i + 2] = (1 / l) * 127 + 128; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); return tex(c, { srgb: false, repeat: true });
});

const weave = (g, w, h, a = 0.05) => { // 올이 보이는 천 느낌과 옅은 얼룩
  for (let i = 0; i < w * 1.6; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * a})`; if (Math.random() < 0.5) g.fillRect(Math.random() * w, Math.random() * h, 30 + Math.random() * 90, 1); else g.fillRect(Math.random() * w, Math.random() * h, 1, 30 + Math.random() * 90); }
};

// 저고리: 아래 절반 = 앞, 위 절반 = 뒤 (tools/characters/build.py 의 planar 와 같은 약속)
export const jeogori = (o, sh, wr, lo) => once(['j', o.under, o.top, o.sleeve, o.collar, o.cuff, lo, sh, wr].join(), () => {
  const S = lo ? 512 : 1024, m = S / 1.3, [c, g] = canvas(S), base = o.sleeve || o.top;
  g.fillStyle = base; g.fillRect(0, 0, S, S); if (o.under) { g.fillStyle = o.under; g.fillRect(S / 2 - 0.215 * m, 0, 0.43 * m, S); } weave(g, S, S);
  for (const back of [0, 1]) {
    g.save(); g.beginPath(); g.rect(0, back ? 0 : S / 2, S, S / 2); g.clip(); g.translate(S / 2, (back ? 0 : S / 2) + 0.03 * m); g.scale(m, m); // 여기서부터 미터 단위, 원점은 목 아래, 아래쪽이 +
    const line = (pts, w, col, a = 1) => { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'round'; g.beginPath(); g.moveTo(...pts[0]); if (pts.length === 3) g.quadraticCurveTo(...pts[1], ...pts[2]); else pts.slice(1).forEach((p) => g.lineTo(...p)); g.stroke(); g.globalAlpha = 1; };
    for (const s of [-1, 1]) { // 소매 이음선과 끝동
      line([[s * 0.2, -0.05], [s * 0.19, 0.2]], 0.004, '#000', 0.22); line([[s * 0.204, -0.05], [s * 0.194, 0.2]], 0.003, '#fff', 0.2);
      const dx = wr[0] - sh[0], dy = wr[1] - sh[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, p = (t, n) => [s * (sh[0] + ux * t - uy * n), sh[1] + uy * t + ux * n];
      if (o.cuff) { g.fillStyle = o.cuff; g.beginPath(); g.moveTo(...p(L - 0.085, -0.2)); g.lineTo(...p(L + 0.2, -0.2)); g.lineTo(...p(L + 0.2, 0.2)); g.lineTo(...p(L - 0.085, 0.2)); g.fill(); }
      line([p(L - 0.085, -0.2), p(L - 0.085, 0.2)], 0.003, '#000', 0.25);
    }
    const col = o.collar || base;
    if (back) { line([[0, 0], [0, 0.6]], 0.004, '#000', 0.22); g.fillStyle = col; g.fillRect(-0.09, -0.04, 0.18, 0.062); line([[-0.09, 0.022], [0.09, 0.022]], 0.004, '#000', 0.3); g.fillStyle = '#f7f3e8'; g.fillRect(-0.09, -0.04, 0.18, 0.03); } else {
      const under = [[-0.066, -0.035], [-0.05, 0.07], [0.0, 0.13]], over = [[0.066, -0.035], [0.055, 0.09], [-0.042, 0.172]];
      g.fillStyle = '#efe9da'; g.beginPath(); g.moveTo(-0.066, -0.04); g.quadraticCurveTo(-0.045, 0.07, 0, 0.12); g.quadraticCurveTo(0.05, 0.08, 0.066, -0.04); g.fill();
      for (const l of [under, over]) { line(l, 0.05, '#000', 0.28); line(l, 0.042, col); if (!o.collar) line(l, 0.036, '#fff', 0.12); const k = l === over ? -0.013 : 0.013; line(l.map(([x, y]) => [x + k, y - 0.006]), 0.013, '#fbf8ef'); }
      line([[-0.042, 0.18], [-0.07, 0.4], [-0.075, 0.6]], 0.005, '#000', 0.3); line([[-0.036, 0.18], [-0.064, 0.4], [-0.069, 0.6]], 0.004, '#fff', 0.2);
    }
    g.restore();
  }
  return tex(c, { flip: false });
});

const woven = (m) => grain(m, { scale: 3.2, stain: 0.13, grain: 0.17, bump: 0.12, fuzz: 1.1, sss: ['#ffcf9a', 0.35] }); // 올이 살아 있는 천
export const cloth = (color, o = {}) => once(['c', color, JSON.stringify(o)].join(), () => {
  const n = wrinkles().clone(); n.repeat.set(o.rx || 2, o.ry || 2); n.needsUpdate = true;
  return woven(new THREE.MeshLambertMaterial({ color, normalMap: n, normalScale: new THREE.Vector2(o.n ?? 0.5, o.n ?? 0.5), side: o.double ? THREE.DoubleSide : THREE.FrontSide }));
});
export const topCloth = (map) => once(map, () => woven(new THREE.MeshLambertMaterial({ map, normalMap: once('wr2', () => { const n = wrinkles().clone(); n.repeat.set(2.6, 1.7); n.needsUpdate = true; return n; }), normalScale: new THREE.Vector2(0.24, 0.24), side: THREE.DoubleSide })));

// 갑옷 무늬: studs = 두정갑(쇠못 박은 겉감), lamellar = 작은 쇳조각을 엮은 갑옷
export const armor = (kind, color, accent) => once(['a', kind, color, accent].join(), () => {
  const [c, g] = canvas(128), [b, h] = canvas(128); g.fillStyle = color; g.fillRect(0, 0, 128, 128); h.fillStyle = '#777'; h.fillRect(0, 0, 128, 128);
  if (kind === 'studs') {
    weave(g, 128, 128, 0.08);
    for (const [x, y] of [[32, 32], [96, 96]]) { const r = g.createRadialGradient(x - 3, y - 4, 1, x, y, 11); r.addColorStop(0, '#fff3c4'); r.addColorStop(0.35, accent); r.addColorStop(1, '#4b3512'); g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(x + 2, y + 4, 12, 0, 7); g.fill(); g.fillStyle = r; g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); h.fillStyle = '#fff'; h.beginPath(); h.arc(x, y, 9, 0, 7); h.fill(); }
  } else for (let row = 0; row < 2; row++) for (let i = -1; i < 4; i++) {
    const x = i * 32 + row * 16, y = row * 64, r = g.createLinearGradient(0, y, 0, y + 64); r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(0.35, 'rgba(255,255,255,.10)'); r.addColorStop(0.85, 'rgba(255,255,255,.28)'); r.addColorStop(1, 'rgba(0,0,0,.6)');
    g.fillStyle = color; g.fillRect(x, y, 32, 64); g.fillStyle = r; g.fillRect(x + 1, y, 30, 64); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x, y, 2, 64); g.fillStyle = accent; g.fillRect(x + 8, y + 10, 4, 22); g.fillRect(x + 20, y + 10, 4, 22);
    const e = h.createLinearGradient(0, y, 0, y + 64); e.addColorStop(0, '#222'); e.addColorStop(0.9, '#fff'); e.addColorStop(1, '#111'); h.fillStyle = e; h.fillRect(x + 2, y, 29, 64);
  }
  return grain(new THREE.MeshLambertMaterial({ map: tex(c, { repeat: true }), bumpMap: tex(b, { srgb: false, repeat: true }), bumpScale: 1.5, side: THREE.DoubleSide }), { scale: 2.1, stain: 0.28, grain: 0.2, bump: 0.1, ...(kind === 'studs' ? { spec: 0.05, rough: 0.6, rvar: 0.35 } : { spec: 0.22, metal: 0.45, rough: 0.36, rvar: 0.5 }) });
});

export const strands = () => once('strands', () => { // 수염 가닥
  const [c, g] = canvas(64, 128); for (let i = 0; i < 26; i++) { const x = 4 + Math.random() * 56, l = 60 + Math.random() * 68, r = g.createLinearGradient(0, 0, 0, l); r.addColorStop(0, 'rgba(255,255,255,.95)'); r.addColorStop(0.6, 'rgba(255,255,255,.7)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.strokeStyle = r; g.lineWidth = 0.8 + Math.random() * 1.4; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + (Math.random() - 0.5) * 10, l / 2, 32 + (x - 32) * 0.6, l); g.stroke(); }
  return tex(c, { flip: false });
});
export const softShadow = () => once('shadow', () => { const [c, g] = canvas(64), r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.62)'); r.addColorStop(0.45, 'rgba(0,0,0,.34)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return tex(c); });

// 높이마다 둘레가 다른 통: levels = [{ y, a(옆 반지름), f(앞), b(뒤) }], fold(각도, 0~1) = 주름 깊이
export function shell(levels, { seg = 40, fold, u = 24, v = 18 } = {}) {
  const P = [], U = [], I = [], n = levels.length, w = seg + 1;
  levels.forEach((l, j) => { for (let i = 0; i <= seg; i++) { const t = (i / seg) * Math.PI * 2, c = Math.cos(t), d = 1 + (fold ? fold(t, j / (n - 1)) : 0); P.push(Math.sin(t) * l.a * d, l.y, c * (c > 0 ? l.f : l.b) * d); U.push((i / seg) * u, l.y * v); } });
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * w + i, b = a + w; I.push(a, a + 1, b, a + 1, b + 1, b); }
  if (levels[0].y > levels[n - 1].y) for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const N = g.attributes.normal; for (let j = 0; j < n; j++) { const a = j * w, b = a + seg, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
  g.userData.shared = true; return g;
}
export { once };
