import { SPOTS, meters } from './spots.js';
import { Stage } from './stage.js';
import { Director, Cancelled } from './director.js';
import { audio } from './audio.js';
import * as loc from './locate.js';
import { loadPeople } from './people.js';
import { quality, saveQuality } from './gfx.js';
import { ZONE, LANDMARK, SAY, watch, verdict, home } from './safety.js';

const $ = (s, r = document) => r.querySelector(s);
const query = new URLSearchParams(location.search);
if (query.has('emu')) { // 개발용: 헤드셋 없이 Quest 3 를 흉내 냅니다 (?emu)
  const { XRDevice, metaQuest3 } = await import('../vendor/iwer.module.min.js');
  window.xrDevice = new XRDevice(metaQuest3); window.xrDevice.installRuntime({ forceInstall: true });
}

const stage = new Stage($('#view'), $('#cam'));
const lines = await fetch('data/lines.json').then((r) => r.json());
const hosted = document.documentElement.dataset.host === 'claude'; // Claude 계정에 올린 화면용 (tools/make-claude.mjs)
const support = hosted ? { vr: false, ar: false, touch: false } : await Stage.support();
const store = { get: () => { try { return JSON.parse(localStorage.getItem('jinju-done')) || []; } catch { return []; } }, add(id) { try { localStorage.setItem('jinju-done', JSON.stringify([...new Set([...this.get(), id])])); } catch { /* 저장이 막힌 곳에서는 기록만 남지 않습니다 */ } } };
let director = null, here = null, chosen = null;

// ── 첫 화면 ──
const svgEl = (n, a = {}, text) => { const e = document.createElementNS('http://www.w3.org/2000/svg', n); for (const k in a) e.setAttribute(k, a[k]); if (text) e.textContent = text; return e; };
const box = { w: 128.0760, e: 128.0827, n: 35.1908, s: 35.18875 };
const xy = (p) => [40 + ((p.lon - box.w) / (box.e - box.w)) * 550, 30 + ((box.n - p.lat) / (box.n - box.s)) * 205];
const LABEL = { /* 4·5장은 위험한 실제 장소 대신 안쪽 마당에 있습니다 */ gate: ['공북문', 0, -28, 'middle'], statue: ['김시민 동상', -28, 6, 'end'], battle: ['성벽', 0, -28, 'middle'], feast: ['연회 장면', -26, 6, 'end'], rock: ['의암 장면', 26, 6, 'start'], museum: ['박물관', 0, 42, 'middle'] };

function drawHome() {
  const map = $('#map'), done = store.get(), pts = SPOTS.map(xy); map.replaceChildren();
  map.append(svgEl('path', { class: 'river', d: 'M-10 312 C 160 330, 330 318, 470 290 S 610 262, 655 252' }), svgEl('text', { class: 'river-name', x: 290, y: 318 }, '남강'));
  map.append(svgEl('polygon', { class: 'danger', points: ZONE.map((p) => xy(p).join(',')).join(' ') })); // 기기를 쓰면 안 되는 강가
  { const [x, y] = xy(LANDMARK.pavilion), [rx, ry] = xy(LANDMARK.rock); map.append(svgEl('circle', { class: 'danger', cx: x, cy: y, r: 16 }), svgEl('text', { class: 'danger-name', x: x - 24, y: y + 7, 'text-anchor': 'end' }, '촉석루 ✕'), svgEl('text', { class: 'danger-name', x: rx + 12, y: ry + 10 }, '의암 ✕')); }
  map.append(svgEl('polyline', { class: 'route', points: pts.map((p) => p.join(',')).join(' ') }));
  SPOTS.forEach((s, i) => {
    const [x, y] = pts[i], [name, dx, dy, anchor] = LABEL[s.id], g = svgEl('g', { class: `pin${done.includes(s.id) ? ' done' : ''}${here?.inside === s ? ' here' : ''}`, transform: `translate(${x} ${y})` });
    g.append(svgEl('circle', { r: 18 }), svgEl('text', { class: 'num', y: 6 }, String(s.n)), svgEl('text', { class: 'name', x: dx, y: dy, 'text-anchor': anchor }, name)); g.onclick = () => openSpot(s); map.append(g);
  });
  if (here) { const [x, y] = xy(here.here); if (x > 0 && x < 640 && y > 0 && y < 330) map.append(svgEl('circle', { class: 'me', cx: x, cy: y, r: 8 })); }
  $('#spots').replaceChildren(...SPOTS.map((s) => {
    const li = document.createElement('li'), b = document.createElement('button'); li.className = `${done.includes(s.id) ? 'done' : ''} ${here?.inside === s ? 'here' : ''}`; b.type = 'button';
    for (const [c, t] of [['no', s.n], ['', s.title], ['when', s.when], ['p', s.place]]) { const e = document.createElement(c ? 'span' : 'b'); if (c) e.className = c; e.textContent = t; b.append(e); }
    b.onclick = () => openSpot(s); li.append(b); return li;
  }));
}

function openSpot(s, how) {
  if (how) home.arrived(); sure = false; // QR·배경·위치로 찾아 들어왔으면 현장입니다
  chosen = s; const d = $('#enter'); $('.when', d).textContent = `${s.n}장 · ${s.when}`; $('h2', d).textContent = s.title; $('.where', d).textContent = how ? `${s.place} (${how}으로 찾았어요)` : s.place; $('.body', d).textContent = s.body; $('.safety', d).textContent = s.safety; $('.err', d).textContent = '';
  const phone = support.touch, ways = []; // 기기에 맞는 입장 방법만 보여 줍니다
  if (support.ar) ways.push(['AR로 들어가기', () => stage.enterXR('immersive-ar'), 'headset']);
  if (support.vr) ways.push(['VR로 들어가기', () => stage.enterXR('immersive-vr'), 'blind']);
  if (phone && !(support.ar && support.vr && /Quest/.test(navigator.userAgent))) ways.push(['휴대폰 카메라로 보기', () => stage.enterGyro(false), 'phone'], ['카드보드 VR로 보기', () => stage.enterGyro(true), 'blind']);
  ways.push(['이 화면에서 보기', async () => stage.enterDesktop()]);
  $('#bg').hidden = !(support.ar || phone);
  $('.ways', d).replaceChildren(...ways.map(([label, go, kind], i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.kind = kind || 'screen'; if (!i) b.className = 'main'; b.onclick = () => { if (allowed(kind)) start(go); else drawGuard(); }; return b; }));
  if (!d.open) d.showModal(); const wear = ways.length > 1; $('.guard', d).hidden = !(s.risk && wear); d.querySelectorAll('.guard input').forEach((x) => { x.checked = false; });
  if (s.risk && wear) watch.start(); else if (wear) navigator.permissions?.query({ name: 'geolocation' }).then((p) => { if (p.state === 'granted' && d.open) watch.start(); }).catch(() => {}); // 이미 허락한 기기는 다른 장면에서도 위험 구역을 확인합니다
  drawGuard();
}

// ── 화질 ──
{ const f = $('#gfx'), show = () => { f.level.value = quality.level; f.reflect.checked = quality.reflect; f.blur.value = Math.round(quality.blur * 100); f.querySelector('output').textContent = quality.blur ? `${f.blur.value}%` : '끔'; }; show(); f.oninput = () => { quality.level = f.level.value; quality.reflect = f.reflect.checked; quality.blur = f.blur.value / 100; saveQuality(); show(); stage.reset(); }; f.onsubmit = (e) => e.preventDefault(); }

// ── 의암·촉석루 안전 확인 ──
//  위험 구역이면 모든 착용 방식을 막고, 위치를 모르면 안내자 확인을 받으며, 현장에서는 주변이 가려지는 방식(VR·1592년 배경)을 막습니다
const checks = () => [...document.querySelectorAll('#enter .guard input')].filter((x) => !x.closest('[hidden]'));
function allowed(kind) {
  if (!kind) return true; const v = verdict(); if (v === 'danger') return false; if (!chosen?.risk) return true;
  if (v !== 'far' && kind === 'blind') return false; if (kind === 'phone' && v === 'unsure') return false; return checks().every((x) => x.checked);
}
function drawGuard() {
  const d = $('#enter'); if (!d.open) return; const v = verdict(), risk = !!chosen?.risk, box = $('.guard', d), why = { denied: '위치 권한이 꺼져 있습니다. ', none: '이 기기는 위치를 알려 주지 않습니다. ', lost: '위치 신호를 찾는 중입니다. ' }[watch.error] || (watch.fix ? `위치 오차가 큽니다(약 ${Math.round(watch.fix.accuracy)}m). ` : '위치를 확인하는 중입니다. ');
  if (v === 'danger' && ways() > 1) { box.hidden = false; checks().forEach((x) => { x.checked = false; }); } // 자리를 옮긴 뒤 다시 확인받습니다
  box.dataset.state = v; $('.guard-state', d).textContent = home.on && v === 'far' ? '집·실내 체험입니다. 주변을 비우고 앉거나 서서 하세요. 진주성 현장에서는 이 방법을 쓰지 마세요.' : v === 'unsure' ? `${why}${SAY.unsure} 헤드셋은 안내자가 아래를 모두 확인해야 시작할 수 있고, 휴대폰은 위치가 확인되어야 시작할 수 있습니다.` : SAY[v] + (v === 'safe' && watch.fix ? ` (오차 약 ${Math.round(watch.fix.accuracy)}m)` : '');
  $('.guard-checks', d).hidden = !risk || v === 'danger'; $('.guard-guide', d).hidden = $('.guard-site', d).hidden = v === 'far'; { const b = $('.guard-home', d); b.hidden = !risk || !home.allowed; b.textContent = home.on ? '집·실내 체험 끄기' : sure ? '진주성이 아닌 것이 맞으면 한 번 더 누르세요' : '집·실내에서 해 보기 (진주성이 아님)'; } $('.guard-note', d).hidden = !risk || v === 'far' || v === 'danger';
  $('#bg').disabled = risk && v !== 'far'; if ($('#bg').disabled) $('input[name=bg][value=real]').checked = true;
  d.querySelectorAll('.ways button').forEach((b) => { b.disabled = b.dataset.kind !== 'screen' && !allowed(b.dataset.kind); });
}
let sure = false; $('.guard-home').onclick = () => { if (home.on) home.set(false); else if (sure) { home.set(true); sure = false; } else sure = true; drawGuard(); };
const ways = () => document.querySelectorAll('#enter .ways button').length;
watch.listeners.add(drawGuard); setInterval(drawGuard, 5000); $('#enter .guard').addEventListener('change', drawGuard); $('.guard-again').onclick = () => { $('.guard-state').textContent = '위치를 다시 확인하는 중입니다…'; watch.on = true; watch.ask(); };
$('#enter').addEventListener('close', () => { if (!stage.guard.active) watch.stop(); });
stage.addEventListener('unsafe', (e) => { const a = $('#stopped'); a.hidden = false; $('span', a).textContent = e.detail; a.scrollIntoView({ block: 'center' }); }); $('#stopped button').onclick = () => { $('#stopped').hidden = true; };

async function start(go) {
  const d = $('#enter'); audio.unlock();
  try { await go(); } catch (e) { console.warn(e); $('.err', d).textContent = `시작하지 못했습니다: ${e.message}`; stage.enterDesktop(); return; }
  stage.guard.active = stage.mode !== 'desktop'; stage.cleared = chosen.id; d.close(); $('#stopped').hidden = true; document.body.classList.add('playing'); stage.resize(); runScene(chosen, $('input[name=bg]:checked').value);
}

// ── 장면 진행 ──
async function runScene(spot, background, keep = false) {
  director?.stop(); chosen = spot; const real = $('input[name=bg][value=real]'), worn = stage.mode !== 'desktop';
  if (worn && spot.risk) { // 헤드셋을 쓴 채 이어서 들어올 때도 다시 확인합니다
    if (stage.cleared !== spot.id) { if (stage.xr && !home.on && home.allowed) { const i = await stage.hud.choose('지금 어디에 계신가요?', '이 장면의 실제 장소는 물가와 높은 누각이라 위험합니다. 있는 곳을 알려 주세요.', ['진주성에 있습니다', '집·실내에 있습니다']); if (chosen !== spot || stage.mode === 'desktop') return; if (i === 1) home.set(true); }
      const v = verdict(), blind = !stage.ar; if (v !== 'far' && blind) { stage.leave(); stage.emit('unsafe', '이 장면은 현장에서 AR로만 볼 수 있습니다. 성 안쪽 마당에서 다시 시작하세요'); return; }
      const i = v === 'far' && home.on ? 0 : v === 'danger' || (v === 'unsure' && !stage.xr) ? 1 : await stage.hud.choose('안전 확인', '안내자가 확인해 주세요. 성 안쪽 평평한 마당에 앉아 있고, 주변에 강가·계단·난간·바위가 없습니까?', ['네, 안내자가 확인했습니다', '아니요, 마치기']); if (chosen !== spot || stage.mode === 'desktop') return;
      if (i) { stage.leave(); stage.emit('unsafe', '안전한 자리를 확인하지 못해 장면을 시작하지 않았습니다. 성 안쪽 마당으로 옮긴 뒤 다시 시작하세요'); return; } stage.cleared = spot.id; }
    if (verdict() !== 'far') { background = 'real'; real.checked = true; } // 현장에서는 주변이 늘 보여야 합니다
  }
  stage.guard.begin(spot);
  try {
    stage.hud.tip('인물을 불러오는 중입니다…'); const [scene] = await Promise.all([spot.load(), loadPeople()]); stage.hud.tip(); if (!document.body.classList.contains('playing')) return;
    if (stage.xr && stage.ar && background === 'real' && !keep) { await stage.settled; await stage.place.choose(spot.id); if (!stage.xr || chosen !== spot) return; }
    const d = (director = new Director(stage, lines, { speed: Number(query.get('speed')) || 1, background }));
    scene.build(d); d.begin(); d.preload({ gate: 'gate', statue: 'kim', battle: 'war', feast: 'feast', rock: 'rock', museum: 'end' }[spot.id]);
    await scene.play(d); d.check(); store.add(spot.id); drawHome();
    const next = SPOTS[spot.n], tail = next ? `다음은 ${next.place}, 약 ${Math.round(meters(spot, next) / 10) * 10}m 거리입니다. 걸을 때는 반드시 기기를 벗으세요.` : '여섯 장면을 모두 마쳤습니다. 함께 진주성을 지켜 주셔서 고맙습니다.';
    const i = await stage.hud.choose(`${spot.n}장을 마쳤습니다`, tail, next ? ['여기서 마치기', '이 자리에서 이어보기'] : ['마치기', '처음부터 다시 보기']); d.check();
    if (i === 1) runScene(next || SPOTS[0], background, true); else stage.leave();
  } catch (e) { if (e instanceof Cancelled) return; console.error(e); stage.hud.tip('문제가 생겼습니다. 나가기를 눌러 다시 시작해 주세요'); }
}
stage.addEventListener('exit', () => { stage.cleared = null; });
stage.onframe = (dt) => { stage.director = director; director?.update(dt); };
stage.addEventListener('exit', () => { director?.stop(); stage.director = director = null; document.body.classList.remove('playing'); drawHome(); });
$('#leave').onclick = () => stage.leave();

// ── 장소 찾기 ──
const scanBox = $('#scanner'), scanner = new loc.Scanner($('video', scanBox)), state = $('.state', scanBox); let stopGps = null;
function startGps() {
  stopGps ||= loc.watchGps((g) => {
    const was = here?.inside; here = g; const n = g.list[0]; $('#gps').textContent = g.inside ? `지금 ${g.inside.place}에 있습니다. (오차 ${Math.round(g.accuracy)}m)` : n.d < 3000 ? `가장 가까운 곳은 ${n.spot.place}, ${Math.round(n.d)}m 떨어져 있습니다.` : '진주성에서 멀리 있습니다. 아래에서 장면을 골라 미리 볼 수 있어요.';
    drawHome(); if (g.inside && g.inside !== was && scanBox.open && !training && g.accuracy < 15) { scanBox.close(); openSpot(g.inside, '위치 확인'); }
  }, (m) => { $('#gps').textContent = `${m}. 카메라로 안내판 QR을 비추거나 아래에서 장면을 고르세요.`; stopGps = null; });
}
let training = false;
async function openScanner(train) {
  training = train; $('h2', scanBox).textContent = train ? '배경 학습시키기' : '지금 있는 곳 알아보기'; $('.train', scanBox).hidden = !train; state.textContent = '카메라를 켜는 중입니다…'; scanBox.showModal(); if (!train) startGps();
  try { await scanner.start(); } catch (e) { state.textContent = `카메라를 켤 수 없습니다. ${here?.inside ? '' : '위치로 찾거나 목록에서 고르세요.'} (${e.message})`; return; }
  if (!scanBox.open) { scanner.stop(); return; }
  if (train) { state.textContent = '인식 모델을 불러오는 중입니다…'; await loc.loadModel(); trainText(); return; }
  state.textContent = '주변 풍경이나 안내판 QR을 비춰 주세요.'; loc.loadModel().catch((e) => console.warn('배경 인식 모델을 불러오지 못했습니다', e));
  scanner.watch({ near: () => (here && here.accuracy < 40 && here.list[0].d < 150 ? here.list.filter((x) => x.d < 150).map((x) => x.spot.id) : null), onFound: (s, how) => { scanBox.close(); openSpot(s, how); }, onProgress: (m) => { const s = SPOTS.find((x) => x.id === m.id); state.textContent = s ? `${s.place} 같아요. 잠시만 그대로 계세요…` : '아직 잘 모르겠어요. 건물이 크게 보이도록 비춰 주세요.'; } });
}
scanBox.addEventListener('close', () => scanner.stop());
$('#scan').onclick = () => openScanner(false); $('#train').onclick = () => openScanner(true);
const sel = $('select', scanBox); SPOTS.forEach((s) => sel.append(new Option(s.place, s.id)));
const trainText = () => { state.textContent = `현장에서 등록하세요. 지금까지: ${SPOTS.map((s) => `${s.n}장 ${loc.places()[s.id].length}컷`).join(', ')}`; }; sel.onchange = trainText;
$('.shoot', scanBox).onclick = async (e) => {
  const b = e.currentTarget, got = []; b.disabled = true;
  try { await loc.loadModel(); for (let i = 0; i < 12; i++) { state.textContent = `천천히 좌우로 움직여 주세요… ${i + 1}/12`; got.push(loc.embed(scanner.grab())); await new Promise((r) => setTimeout(r, 450)); } loc.savePlace(sel.value, got); trainText(); } catch (err) { state.textContent = `등록하지 못했습니다: ${err.message}`; }
  b.disabled = false;
};
$('.save', scanBox).onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(loc.places())], { type: 'application/json' })); a.download = 'places.json'; a.click(); };
$('.wipe', scanBox).onclick = () => { if (confirm('이 기기에 등록한 배경을 모두 지울까요?')) { loc.clearPlaces(); trainText(); } };
$('#reset').onclick = () => { try { localStorage.removeItem('jinju-done'); } catch { /* 저장이 막힌 곳 */ } drawHome(); };

loadPeople().catch((e) => console.warn('인물 모델을 미리 받지 못했습니다', e)); // 첫 화면에 있는 동안 미리 받아 둡니다
drawHome(); const direct = SPOTS.find((s) => s.id === query.get('spot')); if (direct) openSpot(direct, 'QR 안내판');
if (!hosted && location.protocol === 'https:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
window.jinju = { stage, loc, runScene, SPOTS, support, get director() { return director; }, start: (id) => { chosen = SPOTS.find((s) => s.id === id); return start(async () => stage.enterDesktop()); } };
