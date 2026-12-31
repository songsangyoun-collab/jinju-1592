// 안전장치: 의암·촉석루·강가에서는 기기를 쓰지 못하게 막습니다.
//  ① 위치  지도에서 얻은 위험 구역과 현재 위치(오차 포함)를 견줘 위험하면 입장을 막고, 체험 중에도 계속 확인합니다.
//  ② 움직임 위치를 모르는 기기(헤드셋에는 GPS가 없습니다)에서도 처음 자리에서 벗어나면 가상 화면을 끄고 멈춥니다.
//  ③ 사람   위치를 믿을 수 없으면 안내자가 직접 확인해야 들어갈 수 있습니다.
// 위치는 이 기기 안에서만 계산하며 저장하거나 보내지 않습니다. 이 장치는 안내자와 울타리를 대신하지 않습니다.
// 좌표 출처: © OpenStreetMap contributors (ODbL). 성벽 458958229, 남강 86822604, 촉석루 463187642, 의암 4548766850
import * as THREE from 'three';
import { audio } from './audio.js';

const O = { lat: 35.1891667, lon: 128.0822117 }, R = (Math.PI / 180) * 6371000, KX = R * Math.cos((O.lat * Math.PI) / 180); // 의암이 원점(m), x 동쪽, y 북쪽
const toXY = (p) => [(p.lon - O.lon) * KX, (p.lat - O.lat) * R];
export const LANDMARK = { rock: O, pavilion: { lat: 35.1894442, lon: 128.0818148 } };

// 남쪽 성벽 → 남강 건너편을 잇는 구역: 성벽 바깥 비탈, 의암으로 내려가는 계단, 의암, 강 전체
const WALL = [[35.189681, 128.082893], [35.189577, 128.082842], [35.189562, 128.082657], [35.189491, 128.082389], [35.189405, 128.082136], [35.189329, 128.081864], [35.189344, 128.081716], [35.189411, 128.081429], [35.189475, 128.081311], [35.189422, 128.081084], [35.189289, 128.080794], [35.189233, 128.080695], [35.189109, 128.080595], [35.188991, 128.080378], [35.188896, 128.080055], [35.188775, 128.079849], [35.188684, 128.079539], [35.188447, 128.079293], [35.188322, 128.079037], [35.188062, 128.0783], [35.187907, 128.077914], [35.187827, 128.077465], [35.187578, 128.076844], [35.187304, 128.076369], [35.187123, 128.076062]];
const RIVER = [[35.1862, 128.0776], [35.186959, 128.080343], [35.187928, 128.08263], [35.188363, 128.084026], [35.189711, 128.08372]];
export const ZONE = [...WALL, ...RIVER].map(([lat, lon]) => ({ lat, lon }));
const POLY = ZONE.map(toXY), PAV = toXY(LANDMARK.pavilion), PAV_R = 18; // 누각(난간과 높은 마루)을 넉넉히 감싸는 원

const MARGIN = 10, NEAR = 900, ROUGH = 150, FRESH = 30000; // m, m, m, ms
export function clearance(p) { // 위험 구역까지 남은 거리(m). 안쪽이면 음수
  const [x, y] = toXY(p); let d = Infinity, inside = false;
  for (let i = 0, j = POLY.length - 1; i < POLY.length; j = i++) {
    const [ax, ay] = POLY[j], [bx, by] = POLY[i], dx = bx - ax, dy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    d = Math.min(d, Math.hypot(x - ax - dx * t, y - ay - dy * t)); if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return Math.min(inside ? -d : d, Math.hypot(x - PAV[0], y - PAV[1]) - PAV_R);
}
// 판정: danger(막음) · unsure(안내자 확인) · safe(현장이지만 안전한 자리) · far(진주성에서 멂)
export function judge(fix, now = Date.now()) {
  if (!fix || !(fix.accuracy >= 0) || now - fix.at > FRESH) return 'unsure';
  const [x, y] = toXY(fix), away = Math.hypot(x - PAV[0], y - PAV[1]); if (away - fix.accuracy > NEAR) return 'far';
  if (fix.accuracy > ROUGH) return 'unsure'; const c = clearance(fix); return c <= MARGIN ? 'danger' : c - fix.accuracy <= 0 ? 'unsure' : 'safe';
}

// 멈춰 있어도 새 위치를 받도록 일정 간격으로 묻습니다
class Watch {
  constructor() { this.fix = null; this.error = null; this.on = false; this.listeners = new Set(); }
  start() { if (this.on) return; this.on = true; this.ask(); }
  stop() { this.on = false; clearTimeout(this.timer); }
  ask() {
    clearTimeout(this.timer); if (!navigator.geolocation) { this.error = 'none'; this.tell(); return; }
    const id = (this.id = (this.id || 0) + 1), next = (ms) => { if (id !== this.id) return; this.tell(); if (this.on) this.timer = setTimeout(() => this.ask(), ms); };
    navigator.geolocation.getCurrentPosition(({ coords: c, timestamp }) => { this.fix = { lat: c.latitude, lon: c.longitude, accuracy: c.accuracy, at: Math.min(Date.now(), timestamp || Date.now()) }; this.error = null; next(5000); },
      (e) => { this.error = e.code === 1 ? 'denied' : 'lost'; if (e.code === 1) this.fix = null; next(e.code === 1 ? 15000 : 5000); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 });
  }
  tell() { for (const f of this.listeners) f(this); }
}
export const watch = new Watch();
// 집·실내 체험: 위치를 알 수 없는 기기에서 사용자가 "진주성이 아니다"라고 직접 확인한 경우에만 멀리 있는 것으로 봅니다.
//  위치가 잡혀 현장으로 나오면 곧바로 무효이고, 현장 안내판 QR 이나 배경 인식으로 들어왔으면 쓸 수 없으며, 저장하지 않고 2시간 뒤 풀립니다.
let homeUntil = 0, onSite = false;
export const home = {
  get on() { return homeUntil > Date.now(); }, get allowed() { return !onSite && judge(watch.fix) === 'unsure'; },
  set(v) { homeUntil = v && this.allowed ? Date.now() + 2 * 3600e3 : 0; }, arrived() { onSite = true; homeUntil = 0; },
};
export const verdict = () => { const v = judge(watch.fix); if (v === 'danger' || v === 'safe') homeUntil = 0; return v === 'unsure' && home.on ? 'far' : v; };

export const SAY = {
  danger: '지금 계신 곳은 의암·촉석루·강가 위험 구역입니다. 여기서는 시작할 수 없습니다. 기기를 벗고 성 안쪽 마당으로 나오세요.',
  safe: '위험 구역에서 떨어진 자리로 확인했습니다.', far: '진주성에서 떨어진 곳입니다. 주변만 비우고 체험하세요.',
  unsure: '정확한 위치를 확인하지 못했습니다.',
};

// 체험 중 감시
const WARN = 0.8, STOP = 1.2, END = 2.6, BACK = 0.5;
const eye = new THREE.Vector3();
export class Guard {
  constructor(stage) {
    this.stage = stage; this.active = false; this.halted = null; this.bad = 0; this.seen = 0;
    const mat = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, side: THREE.DoubleSide, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(STOP - 0.06, STOP, 64).rotateX(-Math.PI / 2), mat('#ff4a33')); this.ring.renderOrder = 880; this.ring.visible = false; stage.scene.add(this.ring);
    watch.listeners.add(() => this.locate());
    stage.addEventListener('exit', () => this.end());
  }
  // risk: 의암·촉석루 장면. 이 장면에서만 움직임을 좁게 제한합니다
  begin(spot) {
    const { stage } = this; this.release(); this.spot = spot; this.risk = !!spot.risk; this.bad = 0; this.back = 0; this.base = null; this.lost = 0; this.start = null; this.active = stage.mode !== 'desktop'; this.warned = false; this.away = verdict() === 'far'; // 진주성에서 먼 곳(집)에서는 움직임을 좁게 묶지 않고 기기의 경계 기능에 맡깁니다
    if (this.active && (this.risk || watch.fix)) watch.start();
    if (this.active && verdict() === 'danger') this.halt('zone');
  }
  end() { this.active = false; this.release(); watch.stop(); clearTimeout(this.timer); }
  release() { if (this.halted) { this.stage.anchor.visible = this.stage.hud.follow.visible = true; audio.resume(); this.stage.hud.alarm(); } this.halted = null; this.stage.frozen = false; this.ring.visible = false; clearTimeout(this.timer); }

  locate() {
    if (!this.active || this.halted === 'zone') return; const v = verdict(), f = watch.fix; if (this.away && v !== 'far') this.base = null; this.away = v === 'far';
    if (v === 'danger') { if (++this.bad >= 2 || f.accuracy <= 25) this.halt('zone'); return; } this.bad = 0;
    if (!this.risk || this.stage.xr) return; // 휴대폰은 움직임을 잴 수 없으므로 위치로 대신합니다
    if (v === 'unsure') { if (++this.lost >= 3) this.halt('signal'); return; } this.lost = 0;
    if (v === 'far') return; if (!this.start) { this.start = f; return; }
    const [ax, ay] = toXY(this.start), [bx, by] = toXY(f); if (Math.hypot(ax - bx, ay - by) > 8 + f.accuracy * 0.6) this.halt('walk');
  }
  update(dt, frame) { // 매 프레임 (새 객체를 만들지 않습니다)
    const s = this.stage; if (!this.active || !this.risk || this.away || !s.xr || s.needAlign) return;
    s.camera.getWorldPosition(eye); if (!this.base) { this.base = { x: eye.x, z: eye.z }; this.ring.position.set(eye.x, s.place.floor + 0.02, eye.z); return; }
    if (this.halted === 'zone' || this.halted === 'ended') return;
    if (frame && (this.seen = (this.seen + 1) % 12) === 0) { const space = s.renderer.xr.getReferenceSpace(), pose = space && frame.getViewerPose(space); this.blind = !pose || pose.emulatedPosition ? (this.blind || 0) + 1 : 0; }
    const d = Math.hypot(eye.x - this.base.x, eye.z - this.base.z); this.ring.visible = d > WARN * 0.6 || !!this.halted; this.ring.material.opacity = Math.min(1, Math.max(0.35, d / STOP)); this.ring.position.y = s.place.floor + 0.02;
    if (d > END) { this.halt('ended'); return; }
    if (this.halted) { if (d < BACK && !(this.blind > 3)) { if ((this.back += dt) > 1.5) this.release(); } else this.back = 0; return; }
    if (this.blind > 5) this.halt('track'); else if (d > STOP) this.halt('move');
    else if (d > WARN) { if (!this.warned) { this.warned = true; s.hud.tip('더 움직이지 마세요. 처음 자리로 돌아오세요'); for (const h of s.hands) s.pulse(h, 1, 250); } }
    else if (this.warned && d < BACK) { this.warned = false; s.hud.tip(); }
  }
  // 가상 화면을 모두 끄고 현실을 보여 줍니다
  halt(why) {
    if (this.halted === why) return; const s = this.stage, TEXT = {
      zone: ['위험 구역입니다', '바로 멈추고 기기를 벗으세요. 안내자의 도움을 받아 성 안쪽 마당으로 나오세요.'],
      ended: ['체험을 멈췄습니다', '자리에서 너무 멀리 벗어났습니다. 그 자리에 서서 기기를 벗으세요.'],
      walk: ['걷지 마세요', '자리를 벗어났습니다. 멈춰 서서 화면이 아니라 주변을 보세요.'],
      signal: ['위치를 놓쳤습니다', '안전한 자리인지 확인할 수 없어 멈춥니다. 주변을 보세요.'],
      track: ['움직임을 놓쳤습니다', '그대로 멈추세요. 다시 잡히지 않으면 기기를 벗으세요.'],
      move: ['멈추세요', '빨간 원 가운데, 처음 자리로 천천히 돌아오면 이어집니다.'],
    }[why];
    this.halted = why; this.why = why; this.back = 0; s.frozen = true; s.anchor.visible = s.hud.follow.visible = false; for (const h of s.hands) s.pulse(h, 1, 500); audio.sfx('gong', 1); clearTimeout(this.quiet); this.quiet = setTimeout(() => this.halted && audio.suspend(), 900);
    s.hud.alarm(...TEXT); const seeThrough = s.ar; // VR 은 주변이 보이지 않으므로 곧바로 끝내 현실을 보여 줍니다
    if (why !== 'move' && why !== 'track') this.timer = setTimeout(() => this.quit(TEXT), seeThrough ? 6000 : 1500); else if (!seeThrough) this.timer = setTimeout(() => this.halted && this.quit(TEXT), 1500);
  }
  quit(text) { const s = this.stage; if (!this.active) return; s.leave(); s.emit('unsafe', text.join('. ')); }
}
