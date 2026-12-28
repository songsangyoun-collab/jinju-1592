// 연출: 장면 하나를 만들고, 대사·동작·기다림을 순서대로 진행시키고, 끝나면 깨끗이 치웁니다.
import * as THREE from 'three';
import { Sky, Particles } from './world.js';
import { Person } from './people.js';
import { dispose } from './kit.js';
import { audio } from './audio.js';
import { sunHeight } from './place.js';

export class Cancelled extends Error {}

export class Director {
  constructor(stage, lines, { speed = 1, background = 'auto' } = {}) {
    Object.assign(this, { stage, lines, speed, background, hud: stage.hud, audio });
    this.real = stage.ar && background === 'real'; // 진짜 진주성 위에 인물만 세우는 방식
    this.W = new THREE.Group(); stage.anchor.add(this.W);
    this.env = new THREE.Group(); this.cast = new THREE.Group(); this.W.add(this.env, this.cast); // env: 1592년 배경, cast: 인물·소품(현실 배경에서도 보임)
    this.fx = new Particles(500); this.cast.add(this.fx);
    this.people = []; this.ticks = [(dt) => this.fx.tick(dt)]; this.waits = []; this.offs = [];
    this.on(stage, 'toggle', () => stage.ar && !this.real && this.showEnv(!this.env.visible));
    this.on(stage, 'occlude', () => { this.hud.tip(stage.occlude ? '현실 물체 뒤로 가려집니다' : '가리기를 껐습니다'); this.wait(2).then(() => this.hud.tip()).catch(() => {}); });
  }
  on(target, type, fn) { target.addEventListener(type, fn); this.offs.push(() => target.removeEventListener(type, fn)); }

  // ── 구성 ──
  sky(mood) { this.skyObj = new Sky(this.stage.scene, this.env, mood); if (this.stage.xr) this.skyObj.sun.shadow.mapSize.set(1024, 1024); if (this.real) this.daylight(); this.stage.scene.add(...this.skyObj.lights()); return this.skyObj; }
  // 현실 배경에서는 밤 장면이라도 지금 햇빛에 맞춰 밝힙니다 (해 높이로 계산)
  daylight() {
    const s = this.skyObj, h = Number(new URLSearchParams(location.search).get('sun') ?? sunHeight()), day = THREE.MathUtils.smoothstep(h, -6, 25); s.update = s.set = s.fade = () => {};
    s.hemi.color.set('#8fa3c8').lerp(new THREE.Color('#e3ebf2'), day); s.hemi.groundColor.set('#4a4038').lerp(new THREE.Color('#9b917c'), day); s.hemi.intensity = 1.8 + day * 0.4;
    s.sun.color.set('#ffb070').lerp(new THREE.Color('#fff4e0'), THREE.MathUtils.smoothstep(h, 0, 30)); s.sun.intensity = 1.2 + day * 1.3; s.sun.position.set(0.45, Math.max(0.45, Math.sin((Math.max(h, 0) * Math.PI) / 180) * 1.3), 0.55); s.dir.copy(s.sun.position).normalize(); s.shine();
    // 현실 바닥에 드리우는 그림자
    const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 40).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.34, depthWrite: false })); floor.material.userData.own = true; floor.position.set(0, 0.006, -5); floor.renderOrder = 1; floor.receiveShadow = true; floor.userData.flat = true; this.cast.add(floor);
  }
  vanish(p) { const { x, y, z } = p.position; this.fx.burst(26, () => ({ p: [x + (Math.random() - 0.5) * 0.5, y + Math.random() * 1.7, z + (Math.random() - 0.5) * 0.4], v: [0, 0.5, 0], life: 1, size: 0.06, c: '#ffe2a3' })); p.visible = false; }
  add(obj, group = this.env) { group.add(obj); if (obj.tick && !(obj instanceof Particles)) this.ticks.push((dt) => obj.tick(dt)); return obj; }
  person(p, x, y, z, yaw = 0, pose = 'idle') { p.at(x, y, z, yaw).play(pose); this.cast.add(p); this.people.push(p); p.update(0, 1); return p; }
  showEnv(v) { this.env.visible = v; this.stage.virtual = v; this.stage.scene.fog = v ? this.skyObj.fog : null; }
  // 관람객을 장면 안의 다른 자리로 (화면이 어두울 때만 부르세요)
  viewer(x, y, z, yaw = 0) { this.W.rotation.y = -yaw; this.W.position.set(-x, -y, -z).applyAxisAngle(UP, -yaw); }
  // 관람객 머리 위치 (장면 좌표)
  head() { const v = new THREE.Vector3(); this.stage.camera.getWorldPosition(v); return this.W.worldToLocal(v); }

  // ── 진행 ──
  update(dt) {
    const h = this.head(); for (const p of this.people) p.view = p.parent === this.cast ? h : null; // 인물이 관람객을 바라봅니다
    dt *= this.speed; const parts = Math.max(1, Math.ceil(dt / 0.05));
    for (let i = 0; i < parts; i++) { const d = dt / parts; this.people.forEach((p) => p.visible && p.update(d)); for (const t of this.ticks) t(d); }
    this.skyObj?.update(dt); if ((this.shadeIn = (this.shadeIn || 0) - 1) < 0) { this.shadeIn = 30; this.shade(); } // 새로 나온 인물도 챙깁니다
    for (const w of this.waits) if ((w.t -= dt) <= 0) { w.done = true; w.res(); }
    this.waits = this.waits.filter((w) => !w.done);
  }
  check() { if (this.dead) throw new Cancelled(); }
  wait(sec) { this.check(); return new Promise((res, rej) => this.waits.push({ t: sec, res, rej })); }
  tick(fn) { this.ticks.push(fn); return () => { this.ticks = this.ticks.filter((f) => f !== fn); }; }

  async say(id, who, { pose = 'talk', gap = 0.45 } = {}) {
    this.check(); const l = this.lines[id]; let sec = l.text.length * 0.17 + 0.8, stop;
    if (this.speed === 1) {
      const buf = await audio.load(id); this.check();
      if (buf) { let pos = null; if (who) { pos = new THREE.Vector3(); who.getWorldPosition(pos); pos.y += 1.5; } sec = buf.duration; stop = audio.play(buf, pos); this.stopVoice = stop; if (who) who.lip = lipsync(buf); }
    }
    if (who && !who.lip) who.lip = () => Math.max(0, Math.sin(who.t * 13) * 0.5 + Math.sin(who.t * 7.3) * 0.4);
    this.hud.subtitle(l.who, l.text); const before = who?.pose; if (who && pose) who.play(pose);
    await this.wait(sec); if (who) who.lip = null; if (who && pose && who.pose === pose) who.play(before === 'talk' ? 'idle' : before);
    this.hud.subtitle(); await this.wait(gap);
  }
  preload(prefix) { Object.keys(this.lines).filter((k) => k.replace(/\d+$/, '') === prefix).forEach((k) => audio.load(k)); return this.hud.fonts(Object.values(this.lines).map((l) => l.who + l.text).join('')); }

  // 버튼/핀치/터치 한 번을 기다립니다. 아무것도 안 해도 sec 뒤에는 이야기가 이어집니다.
  async action(text, sec = 14, near) {
    this.check(); this.hud.tip(this.stage.xr ? text : text.replace('방아쇠를 당겨', '화면을 눌러')); let off, mark;
    if (near) { mark = this.marker(near); }
    const pressed = new Promise((res) => { const f = () => res(true); this.stage.addEventListener('select', f); off = () => this.stage.removeEventListener('select', f); this.offs.push(off); });
    const r = await Promise.race([pressed, this.wait(sec).then(() => false)]); off(); mark?.(); this.hud.tip(); this.check(); if (r) audio.sfx('bell', 0.6); return r;
  }
  marker(p) { // 바닥의 빛나는 표시
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 8, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffc979', transparent: true })); m.material.userData.own = true;
    m.position.set(p[0], p[1] + 0.05, p[2]); this.cast.add(m); let t = 0; const off = this.tick((dt) => { t += dt; m.scale.setScalar(1 + Math.sin(t * 4) * 0.12); });
    return () => { off(); m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); };
  }
  async blink(fn, color = '#000', sec = 0.6) { this.hud.veilTo(1, sec / this.speed, color); await this.wait(sec + 0.1); fn(); this.hud.veilTo(0, (sec * 1.4) / this.speed); await this.wait(sec); }

  // AR 시작: 처음엔 눈앞의 진짜 진주성 위에 인물만 보이다가, 빛과 함께 1592년 풍경이 열립니다.
  async timegate() {
    if (!this.stage.ar) return; if (this.background === 'real') return;
    audio.sfx('gate'); await this.blink(() => this.showEnv(true), '#fff3d6', 0.9);
  }
  // 그림자: 가까운 구역에만 드리우고, 기기가 버거우면 끕니다
  shade() {
    const soft = (m) => m.transparent || m.isMeshBasicMaterial || m.isShaderMaterial;
    this.W.traverse((o) => { if (!o.isMesh || o.userData.lit) return; o.userData.lit = true; const m = [].concat(o.material); if (m.every(soft)) return; o.receiveShadow = true; o.castShadow = !o.userData.flat && !/eyes|shoe|ribbon/.test(o.name); });
    const s = this.skyObj; if (!s) return; s.focus.position.set(0, 0, -4.5).applyQuaternion(this.stage.anchor.quaternion).add(this.stage.anchor.position); s.shine(); s.sun.castShadow = this.stage.detail > 0;
  }
  begin() { this.shade(); this.showEnv(!this.stage.ar || this.background === '1592'); this.hud.veilTo(0, 1.2); }

  stop() {
    if (this.dead) return; this.dead = true; this.stopVoice?.(); this.offs.forEach((f) => f()); this.waits.forEach((w) => w.rej(new Cancelled())); this.waits = [];
    audio.silence(); this.hud.clear(); this.stage.scene.fog = null; this.W.removeFromParent(); this.skyObj?.lights().forEach((l) => l.removeFromParent()); this.skyObj?.sun.dispose(); dispose(this.W); this.ticks = []; this.people = []; this.stage.lockLook = this.stage.lockAlign = false; this.stage.aimZoom = 0;
  }
}
const UP = new THREE.Vector3(0, 1, 0);
// 음성의 크기를 따라 입을 벌립니다
function lipsync(buf) {
  const d = buf.getChannelData(0), n = Math.round(buf.sampleRate * 0.04), env = []; let top = 0.001;
  for (let i = 0; i < d.length; i += n) { let e = 0; const m = Math.min(d.length, i + n); for (let j = i; j < m; j += 4) e += d[j] * d[j]; e = Math.sqrt((e * 4) / (m - i)); env.push(e); top = Math.max(top, e); }
  const t0 = performance.now(); return () => Math.min(1, ((env[Math.floor((performance.now() - t0) / 40)] || 0) / top) * 1.25);
}
export { Person };
