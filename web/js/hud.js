// 화면 안내: 자막, 안내 문구, 버튼, 암전. 헤드셋에서는 공중에 뜬 판으로, PC·폰에서는 화면 글자로 보여 줍니다.
import * as THREE from 'three';

const FONT = '"Gowun Dodum","Noto Sans KR","Malgun Gothic",sans-serif', SERIF = '"Gowun Batang","Noto Serif KR","Batang",serif';
const TP = new THREE.Vector3(), TF = new THREE.Vector3(), RC = new THREE.Raycaster(), HITS = [];

function board(w, h, px = 1024) {
  const c = document.createElement('canvas'); c.width = px; c.height = Math.round((px * h) / w);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
  m.renderOrder = 900; m.visible = false;
  return { mesh: m, c, g: c.getContext('2d'), t };
}
function round(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function wrap(g, text, max) { // 한국어 어절 단위 줄바꿈
  const out = []; let line = '';
  for (const word of text.split(' ')) { const n = line ? `${line} ${word}` : word; if (g.measureText(n).width > max && line) { out.push(line); line = word; } else line = n; }
  out.push(line); return out;
}

export class Hud {
  constructor(stage) {
    this.stage = stage; this.dom = { sub: document.querySelector('#sub'), who: document.querySelector('#sub b'), text: document.querySelector('#sub span'), hint: document.querySelector('#hint'), choice: document.querySelector('#choice'), info: document.querySelector('#info') };
    this.follow = new THREE.Group(); stage.scene.add(this.follow);
    this.sub = board(1.5, 0.42); this.sub.mesh.position.set(0, -0.52, -1.9); this.hint = board(1.1, 0.16); this.hint.mesh.position.set(0, -0.2, -1.88); this.info = board(0.8, 0.13); this.info.mesh.position.set(0, 0.52, -1.9);
    this.follow.add(this.sub.mesh, this.hint.mesh, this.info.mesh);
    this.panel = board(1.5, 1.0); this.panel.mesh.renderOrder = 910; stage.scene.add(this.panel.mesh);
    this.veil = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshBasicMaterial({ color: 0, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    this.veil.renderOrder = 1000; this.veil.visible = false; stage.camera.add(this.veil);
    this.warn = board(1.3, 0.62); this.warn.mesh.renderOrder = 1100; this.warn.mesh.position.set(0, 0, -1.3); stage.camera.add(this.warn.mesh); this.dom.alarm = document.querySelector('#alarm');
    this.yaw = 0; this.buttons = [];
  }
  get flat() { return this.stage.mode === 'desktop' || this.stage.mode === 'gyro'; }
  async fonts(text) { await Promise.all([document.fonts.load(`40px "Gowun Dodum"`, text), document.fonts.load(`700 40px "Gowun Batang"`, text)]).catch(() => {}); }

  subtitle(who, text) {
    const d = this.dom; d.sub.hidden = !(text && this.flat); d.who.textContent = who || ''; d.text.textContent = text || '';
    this.sub.mesh.visible = !!text && !this.flat; if (!text || this.flat) return;
    const { g, c, t } = this.sub; g.clearRect(0, 0, c.width, c.height); g.font = `44px ${FONT}`;
    const lines = wrap(g, text, 900), H = 84 + lines.length * 58, y0 = c.height - H;
    g.fillStyle = 'rgba(12,16,24,.82)'; round(g, 20, y0, 984, H - 4, 26); g.fill();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffc979'; g.font = `700 34px ${SERIF}`; g.fillText(who, 512, y0 + 36);
    g.fillStyle = '#f6f1e6'; g.font = `44px ${FONT}`; lines.forEach((l, i) => g.fillText(l, 512, y0 + 88 + i * 58)); t.needsUpdate = true;
  }
  strip(b, dom, text, color, ink) {
    dom.hidden = !(text && this.flat); dom.textContent = text || ''; b.mesh.visible = !!text && !this.flat; if (!text || this.flat) return;
    const { g, c, t } = b; g.clearRect(0, 0, c.width, c.height); g.font = `700 50px ${FONT}`; const w = Math.min(1000, g.measureText(text).width + 90);
    g.fillStyle = color; round(g, (1024 - w) / 2, 10, w, c.height - 20, 50); g.fill(); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, c.height / 2 + 2, 940); t.needsUpdate = true;
  }
  tip(text) { this.strip(this.hint, this.dom.hint, text, 'rgba(255,201,121,.95)', '#23170a'); }
  score(text) { this.strip(this.info, this.dom.info, text, 'rgba(12,16,24,.8)', '#f6f1e6'); }

  // 위험 경고: 무엇보다 앞에, 보는 방향을 따라다닙니다
  alarm(title, body) {
    const el = this.dom.alarm, { g, c, t, mesh } = this.warn; el.hidden = !(title && this.flat); el.querySelector('b').textContent = title || ''; el.querySelector('span').textContent = body || ''; mesh.visible = !!title && !this.flat; if (!title || this.flat) return;
    g.clearRect(0, 0, c.width, c.height); g.fillStyle = 'rgba(150,20,12,.96)'; round(g, 8, 8, c.width - 16, c.height - 16, 44); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 8; g.stroke(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = `700 92px ${FONT}`; g.fillText(title, 512, 118, 930); g.font = `48px ${FONT}`; wrap(g, body, 880).slice(0, 5).forEach((l, i) => g.fillText(l, 512, 226 + i * 64)); t.needsUpdate = true;
  }

  // 선택지 판. 고른 번호를 돌려줍니다.
  async choose(title, body, options) {
    await this.fonts(title + body + options.join(''));
    if (this.flat) {
      const el = this.dom.choice; el.replaceChildren(); const h = document.createElement('h2'), p = document.createElement('p'); h.textContent = title; p.textContent = body; el.append(h, p);
      el.hidden = false;
      return new Promise((res) => { this.cancelChoice = () => { el.hidden = true; }; options.forEach((o, i) => { const b = document.createElement('button'); b.textContent = o; b.onclick = () => { el.hidden = true; res(i); }; el.append(b); }); });
    }
    const { g, c, t, mesh } = this.panel;
    this.buttons = options.map((o, i) => ({ label: o, x: 112, y: 330 + i * 150, w: 800, h: 124 }));
    this.draw = () => {
      g.clearRect(0, 0, c.width, c.height); g.fillStyle = 'rgba(12,16,24,.92)'; round(g, 8, 8, c.width - 16, c.height - 16, 40); g.fill(); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#ffc979'; g.font = `700 62px ${SERIF}`; g.fillText(title, 512, 92, 940); g.fillStyle = '#f6f1e6'; g.font = `38px ${FONT}`; wrap(g, body, 860).slice(0, 3).forEach((l, i) => g.fillText(l, 512, 172 + i * 52));
      this.buttons.forEach((b, i) => { g.fillStyle = i === this.hover ? '#ffc979' : '#2b3650'; round(g, b.x, b.y, b.w, b.h, 30); g.fill(); g.fillStyle = i === this.hover ? '#23170a' : '#fff'; g.font = `44px ${FONT}`; g.fillText(b.label, 512, b.y + b.h / 2, 760); });
      t.needsUpdate = true;
    };
    this.hover = -1; this.draw(); mesh.visible = true;
    const cam = this.stage.camera, p = new THREE.Vector3(), f = new THREE.Vector3(); cam.getWorldPosition(p); cam.getWorldDirection(f); f.y = 0; f.normalize();
    mesh.position.copy(p).addScaledVector(f, 1.9); mesh.position.y = p.y - 0.05; mesh.lookAt(p);
    return new Promise((res) => { this.pick = res; this.cancelChoice = () => { mesh.visible = false; this.pick = null; }; });
  }
  hitButton(ray) {
    if (!this.panel.mesh.visible) return -1; HITS.length = 0; RC.ray.copy(ray); const hit = RC.intersectObject(this.panel.mesh, false, HITS)[0]; if (!hit) return -1;
    const x = hit.uv.x * this.panel.c.width, y = (1 - hit.uv.y) * this.panel.c.height; return this.buttons.findIndex((b) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h);
  }
  press(ray) {
    if (!this.panel.mesh.visible || !this.pick) return false; const i = this.hitButton(ray);
    if (i >= 0) { const f = this.pick; this.pick = null; this.panel.mesh.visible = false; f(i); } return true;
  }
  clear() { this.subtitle(); this.tip(); this.score(); this.cancelChoice?.(); this.cancelChoice = null; this.fade = null; this.veil.visible = false; this.veil.material.opacity = 0; }

  veilTo(o, sec, color) { if (color !== undefined) this.veil.material.color.set(color); this.fade = { from: this.veil.material.opacity, to: o, t: 0, sec }; }
  update(dt) {
    if (this.fade) { const f = this.fade; f.t += dt; const k = Math.min(1, f.t / f.sec); this.veil.material.opacity = f.from + (f.to - f.from) * k; this.veil.visible = this.veil.material.opacity > 0.002; if (k === 1) this.fade = null; }
    if (this.flat) return;
    // 자막은 고개를 많이 돌렸을 때만 천천히 따라옵니다 (멀미 방지)
    const cam = this.stage.camera, p = TP, f = TF; cam.getWorldPosition(p); cam.getWorldDirection(f);
    const want = Math.atan2(-f.x, -f.z), diff = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)); if (Math.abs(diff) > 0.38) this.chase = true; if (Math.abs(diff) < 0.04) this.chase = false;
    if (this.chase) this.yaw += diff * (1 - Math.exp(-4 * dt)); this.follow.position.lerp(p, 1 - Math.exp(-8 * dt)); this.follow.rotation.y = this.yaw;
    if (this.panel.mesh.visible) { let h = -1; for (const r of this.stage.rays()) h = Math.max(h, this.hitButton(r)); if (h !== this.hover) { this.hover = h; this.draw(); } }
  }
}
