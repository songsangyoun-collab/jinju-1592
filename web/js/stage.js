// 무대: 한 벌의 장면을 네 가지 방식으로 보여 줍니다.
//   xr       헤드셋(Quest 등) 또는 안드로이드 크롬의 WebXR — VR / AR(패스스루)
//   gyro     휴대폰: 뒷카메라 영상 위에 캐릭터 (아이폰 포함)
//   cardboard 휴대폰을 카드보드에 끼워 양눈 화면으로
//   desktop  PC 확인용 (마우스 드래그로 둘러보기)
import * as THREE from 'three';
import { Hud } from './hud.js';
import { audio } from './audio.js';
import { Placement } from './place.js';

const BASE = ['local-floor', 'hand-tracking'], AR = [...BASE, 'hit-test', 'anchors'];
const DEPTH = { optionalFeatures: [...AR, 'depth-sensing'], depthSensing: { usagePreference: ['gpu-optimized'], dataFormatPreference: ['float32', 'unsigned-short', 'luminance-alpha'] } };

export class Stage extends EventTarget {
  constructor(canvas, video) {
    super();
    this.canvas = canvas; this.video = video; this.mode = 'desktop';
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.xr.enabled = true; r.xr.setReferenceSpaceType('local-floor'); r.xr.setFoveation(0.6); r.setClearColor(0, 0);
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; this.detail = 2; this.pace = { n: 0, sum: 0 };
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; }); canvas.addEventListener('webglcontextrestored', () => { this.lost = false; });
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, 1, 0.05, 700); this.camera.position.y = 1.6; this.scene.add(this.camera);
    this.anchor = new THREE.Group(); this.scene.add(this.anchor); // 실제 공간에 맞춰 돌리고 옮기는 기준점
    this.hud = new Hud(this); this.place = new Placement(this);
    // 현실 물체가 인물을 가리게(깊이 감지). 1592년 배경을 켰을 때는 현실이 배경을 뚫고 나오지 않게 끕니다
    this.occlude = true; this.virtual = false; const mesh = r.xr.getDepthSensingMesh; r.xr.getDepthSensingMesh = () => (this.occlude && !this.virtual ? mesh.call(r.xr) : null);
    this.look = { yaw: 0, pitch: 0 }; this.pointer = new THREE.Vector2(0, 0); this.holding = false; this.last = 0;
    this.eyeL = new THREE.PerspectiveCamera(); this.eyeR = new THREE.PerspectiveCamera();
    this.setupControllers(); this.setupPointer();
    addEventListener('resize', () => this.resize()); this.resize();
    r.xr.addEventListener('sessionend', () => { this.place.end(); this.pinned = false; this.mode = 'desktop'; this.ar = false; this.needAlign = false; this.camera.position.set(0, 1.6, 0); this.resize(); this.emit('exit'); });
    r.setAnimationLoop((t, xf) => { if (this.lost) return; try { this.frame(t, xf); } catch (e) { if (this.lastError !== e.message) { this.lastError = e.message; console.error(e); } } }); // 한 번의 오류로 화면이 멈추지 않게 합니다
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  get xr() { return this.mode === 'xr'; }
  resize() {
    if (this.renderer.xr.isPresenting) return;
    this.renderer.setSize(innerWidth, innerHeight, false); this.camera.aspect = innerWidth / innerHeight;
    this.camera.fov = innerWidth < innerHeight ? 78 : 68; this.camera.updateProjectionMatrix();
  }

  // ── 입장 ──
  static async support() {
    const ok = async (m) => { try { return !!(await navigator.xr?.isSessionSupported(m)); } catch { return false; } };
    const [vr, ar] = await Promise.all([ok('immersive-vr'), ok('immersive-ar')]);
    return { vr, ar, touch: navigator.maxTouchPoints > 0 && matchMedia('(pointer:coarse)').matches };
  }
  async enterXR(kind) {
    let session; // 깊이 감지를 못 하는 기기에서는 빼고 다시 요청합니다
    if (kind === 'immersive-ar') { try { session = await navigator.xr.requestSession(kind, DEPTH); } catch (e) { if (e.name === 'NotAllowedError') throw e; session = await navigator.xr.requestSession(kind, { optionalFeatures: AR }); } } else session = await navigator.xr.requestSession(kind, { optionalFeatures: BASE });
    this.ar = kind === 'immersive-ar'; this.mode = 'xr';
    try { await this.renderer.xr.setSession(session); } catch (e) { this.mode = 'desktop'; this.ar = false; session.end(); throw e; }
    this.needAlign = true; this.session = session; this.pinned = false; this.settled = new Promise((r) => { this.settle = r; }); if (this.ar) await this.place.begin();
    session.addEventListener('visibilitychange', () => (session.visibilityState === 'hidden' ? audio.suspend() : audio.resume()));
  }
  async enterGyro(cardboard) {
    // 아이폰은 버튼을 누른 순간에만 동작 센서 권한을 물어볼 수 있습니다
    if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
      if ((await DeviceOrientationEvent.requestPermission()) !== 'granted') throw new Error('동작 센서 권한이 필요합니다');
    }
    if (!cardboard) {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } });
      this.video.srcObject = this.stream; this.video.hidden = false; await this.video.play();
    }
    this.onOrient ||= (e) => { if (e.alpha !== null) this.orient = e; };
    addEventListener('deviceorientation', this.onOrient);
    this.mode = cardboard ? 'cardboard' : 'gyro'; this.ar = !cardboard; this.needAlign = true;
    navigator.wakeLock?.request('screen').then((w) => { this.wake = w; }).catch(() => {}); // 선택 기능이므로 기다리지 않습니다
    if (cardboard) document.documentElement.requestFullscreen?.().then(() => screen.orientation.lock('landscape')).catch(() => {});
  }
  enterDesktop() { this.mode = 'desktop'; this.ar = false; this.anchor.position.set(0, 0, 0); this.anchor.rotation.y = 0; this.look = { yaw: 0, pitch: 0 }; }
  leave() {
    if (this.renderer.xr.isPresenting) { this.session.end(); return; }
    this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.video.hidden = true; this.video.srcObject = null;
    if (this.onOrient) removeEventListener('deviceorientation', this.onOrient); this.orient = null; this.wake?.release(); this.wake = null;
    if (document.fullscreenElement) document.exitFullscreen();
    this.enterDesktop(); this.emit('exit');
  }

  // 지금 보고 있는 방향을 장면의 정면으로 맞춥니다
  align() {
    const p = new THREE.Vector3(), f = new THREE.Vector3(); this.camera.getWorldPosition(p); this.camera.getWorldDirection(f);
    this.anchor.position.set(p.x, this.xr ? this.place.floor : 0, p.z); this.anchor.rotation.y = Math.atan2(-f.x, -f.z); this.place.nudge(); this.emit('align');
  }

  // ── 입력 ──
  setupControllers() {
    this.hands = [0, 1].map((i) => {
      const c = this.renderer.xr.getController(i); this.scene.add(c);
      const ray = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: '#ffd58a', transparent: true, opacity: 0.6 }));
      const grip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffd58a' }));
      ray.scale.z = 1.6; c.add(ray, grip); const hold = this.renderer.xr.getControllerGrip(i); this.scene.add(hold); // 손바닥 자리
      const h = { obj: c, hold, ray, grip, src: null, held: false };
      c.addEventListener('connected', (e) => { h.src = e.data; const s = e.data.targetRayMode === 'tracked-pointer'; ray.visible = grip.visible = s; });
      c.addEventListener('disconnected', () => { h.src = null; if (h.held) this.emit('cancel', h); h.held = false; ray.visible = grip.visible = false; });
      c.addEventListener('selectstart', () => { h.held = true; this.emit('down', h); this.select(this.rayOf(h)); });
      c.addEventListener('selectend', () => { h.held = false; this.emit('up', h); });
      c.addEventListener('squeezestart', () => (this.lockAlign ? this.emit('squeeze', h) : this.align()));
      ray.visible = grip.visible = false;
      return h;
    });
  }
  rayOf(h) {
    const o = new THREE.Vector3(), q = new THREE.Quaternion(); h.obj.getWorldPosition(o); h.obj.getWorldQuaternion(q);
    return new THREE.Ray(o, new THREE.Vector3(0, 0, -1).applyQuaternion(q));
  }
  pointerRay() {
    const r = new THREE.Raycaster(); this.camera.updateMatrixWorld();
    r.setFromCamera(this.mode === 'cardboard' ? new THREE.Vector2() : this.pointer, this.camera); return r.ray;
  }
  rays() { return this.xr ? this.hands.filter((h) => h.src).map((h) => this.rayOf(h)) : [this.pointerRay()]; }
  select(ray) { if (!this.hud.press(ray)) this.emit('select', ray); }
  setupPointer() {
    const c = this.canvas; let drag = null;
    const set = (e) => this.pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
    c.addEventListener('pointerdown', (e) => {
      if (this.xr) return; set(e); c.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, yaw: this.look.yaw, pitch: this.look.pitch };
      this.holding = true; this.emit('down', null); this.select(this.pointerRay());
    });
    c.addEventListener('pointermove', (e) => {
      if (this.xr) return; set(e);
      if (drag && this.mode === 'desktop' && !this.lockLook) { this.look.yaw = drag.yaw + (e.clientX - drag.x) * 0.004; this.look.pitch = THREE.MathUtils.clamp(drag.pitch + (e.clientY - drag.y) * 0.004, -1.3, 1.3); }
    });
    const up = (type) => () => { if (!drag) return; drag = null; this.holding = false; this.emit(type, null); };
    c.addEventListener('pointerup', up('up')); c.addEventListener('pointercancel', up('cancel')); addEventListener('blur', up('cancel'));
    addEventListener('keydown', (e) => {
      if (this.mode !== 'desktop' || !document.body.classList.contains('playing')) return;
      if (e.key === 'ArrowLeft') this.look.yaw += 0.12; if (e.key === 'ArrowRight') this.look.yaw -= 0.12;
      if (e.key === 'ArrowUp') this.look.pitch = Math.min(1.3, this.look.pitch + 0.08); if (e.key === 'ArrowDown') this.look.pitch = Math.max(-1.3, this.look.pitch - 0.08);
      if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); this.select(this.pointerRay()); }
    });
  }
  gaze() { const o = new THREE.Vector3(), n = new THREE.Vector3(); this.camera.getWorldPosition(o); this.camera.getWorldDirection(n); return new THREE.Ray(o, n); }
  buttons(dt) { // 스틱 좌우: 장면 돌리기, 스틱 앞뒤: 장면 밀고 당기기, A/X: 현실 물체 뒤로 가리기, B/Y: 현실↔1592년 배경
    for (const h of this.hands) {
      const g = h.src?.gamepad; if (!g) continue;
      const x = this.lockAlign ? 0 : g.axes[2] || 0, y = this.lockAlign ? 0 : g.axes[3] || 0;
      if (Math.abs(x) > 0.25 && Math.abs(x) > Math.abs(y)) { const eye = new THREE.Vector3(), a = -x * dt * 0.7; this.camera.getWorldPosition(eye); this.anchor.position.sub(eye.setY(this.anchor.position.y)).applyAxisAngle(new THREE.Vector3(0, 1, 0), a).add(eye); this.anchor.rotation.y += a; this.place.nudge(); }
      else if (Math.abs(y) > 0.25) { this.anchor.position.add(new THREE.Vector3(0, 0, y * dt * 1.5).applyQuaternion(this.anchor.quaternion)); this.place.nudge(); }
      const o = !!g.buttons[4]?.pressed; if (o && !h.o) { this.occlude = !this.occlude; this.emit('occlude'); } h.o = o;
      const b = !!g.buttons[5]?.pressed; if (b && !h.b) this.emit('toggle'); h.b = b;
    }
  }
  // 기기가 버거워하면 그림자부터 줄여 어지럽지 않게 합니다
  watch(raw) {
    if (document.hidden || !document.body.classList.contains('playing') || raw > 0.25) return; const p = this.pace; p.sum += raw; if (++p.n < 150) return;
    const avg = p.sum / p.n; p.n = p.sum = 0; if (avg > (this.xr ? 1 / 58 : 1 / 26) && this.detail > 0) { this.detail--; if (this.xr && !this.detail) this.renderer.xr.setFoveation(1); }
  }
  pulse(h, v = 0.5, ms = 40) { h?.src?.gamepad?.hapticActuators?.[0]?.pulse?.(v, ms); }

  // ── 매 프레임 ──
  frame(t, xf) {
    const raw = (t - this.last) / 1000 || 0, dt = Math.min(0.1, Math.max(0, raw)); this.last = t; this.watch(raw);
    if (this.xr) { this.buttons(dt); if (this.needAlign && (this.frames = (this.frames || 0) + 1) > 12) { this.needAlign = false; this.frames = 0; this.align(); this.settle?.(); } this.place.update(xf, dt); }
    else if (this.mode === 'desktop') this.camera.rotation.set(this.look.pitch, this.look.yaw, 0, 'YXZ');
    else if (this.orient) {
      const o = this.orient, R = THREE.MathUtils.DEG2RAD, so = (screen.orientation?.angle ?? window.orientation ?? 0) * R;
      this.camera.quaternion.setFromEuler(new THREE.Euler(o.beta * R, o.alpha * R, -o.gamma * R, 'YXZ')).multiply(LANDSCAPE).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -so));
      if (this.needAlign) { this.needAlign = false; this.camera.updateMatrixWorld(); this.align(); }
    }
    this.zoom = (this.zoom || 0) + ((this.aimZoom || 0) - (this.zoom || 0)) * Math.min(1, dt * 7); if (this.mode === 'desktop' || this.wasZoom) { const z = 1 + (this.mode === 'desktop' ? this.zoom * 0.28 : 0); if (Math.abs(this.camera.zoom - z) > 0.001 && !this.renderer.xr.isPresenting) { this.camera.zoom = z; this.camera.updateProjectionMatrix(); } this.wasZoom = z > 1.001; }
    this.camera.updateMatrixWorld();
    const p = new THREE.Vector3(), f = new THREE.Vector3(); this.camera.getWorldPosition(p); this.camera.getWorldDirection(f); audio.listener(p, f);
    const sm = this.renderer.shadowMap; sm.autoUpdate = !this.xr; if (this.xr) sm.needsUpdate = (this.tickNo = (this.tickNo || 0) + 1) % 2 === 0; // 헤드셋에서는 그림자를 두 번에 한 번만 다시 그립니다
    this.onframe?.(dt); this.hud.update(dt);
    if (this.mode === 'cardboard') this.stereo(); else this.renderer.render(this.scene, this.camera);
  }
  stereo() {
    const r = this.renderer, w = innerWidth, h = innerHeight; r.setScissorTest(true);
    [this.eyeL, this.eyeR].forEach((e, i) => {
      e.fov = 82; e.aspect = w / 2 / h; e.near = 0.05; e.far = 700; e.updateProjectionMatrix(); e.quaternion.copy(this.camera.quaternion); e.position.copy(this.camera.position).add(new THREE.Vector3(i ? 0.032 : -0.032, 0, 0).applyQuaternion(e.quaternion));
      r.setViewport((i * w) / 2, 0, w / 2, h); r.setScissor((i * w) / 2, 0, w / 2, h); r.render(this.scene, e);
    });
    r.setScissorTest(false); r.setViewport(0, 0, w, h);
  }
}
const LANDSCAPE = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
