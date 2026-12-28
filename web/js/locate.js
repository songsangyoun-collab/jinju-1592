// 장소 인식 세 가지: ① GPS ② 안내판 QR ③ 카메라로 배경 알아보기
// 카메라 인식은 기기 안에서만 처리되며 영상은 어디에도 전송·저장되지 않습니다.
import { SPOTS, meters } from './spots.js';

// ── GPS ──
export function watchGps(onSpot, onError) {
  if (!navigator.geolocation) { onError('이 기기에는 GPS가 없습니다'); return () => {}; }
  const id = navigator.geolocation.watchPosition(({ coords }) => {
    const here = { lat: coords.latitude, lon: coords.longitude }, list = SPOTS.map((s) => ({ spot: s, d: meters(here, s) })).sort((a, b) => a.d - b.d);
    const near = list[0], slack = Math.min(coords.accuracy, 25); onSpot({ here, accuracy: coords.accuracy, list, inside: near.d <= near.spot.radius + slack ? near.spot : null });
  }, (e) => onError(e.code === 1 ? '위치 권한이 꺼져 있습니다' : '위치를 찾지 못했습니다'), { enableHighAccuracy: true, maximumAge: 4000, timeout: 20000 });
  return () => navigator.geolocation.clearWatch(id);
}

// ── 카메라 배경 인식 ──
const KEY = 'jinju-places';
let embedder, shared = {};

export async function loadModel() {
  if (embedder) return embedder;
  const { FilesetResolver, ImageEmbedder } = await import('../vendor/mediapipe/vision_bundle.mjs');
  const base = new URL('../vendor/mediapipe/', import.meta.url).href;
  const files = await FilesetResolver.forVisionTasks(`${base}wasm`);
  embedder = await ImageEmbedder.createFromOptions(files, { baseOptions: { modelAssetPath: `${base}embedder.tflite` }, runningMode: 'IMAGE' });
  shared = await fetch('data/places.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  return embedder;
}
export function embed(source) { // 숫자 묶음으로 된 "장면의 지문"
  const v = embedder.embed(source).embeddings[0].floatEmbedding, n = Math.hypot(...v) || 1; return Array.from(v, (x) => Math.round((x / n) * 1e4) / 1e4);
}
const mine = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
export const places = () => { const m = mine(), out = {}; for (const s of SPOTS) out[s.id] = [...(shared[s.id] || []), ...(m[s.id] || [])]; return out; };
export function savePlace(id, vectors) { const m = mine(); m[id] = vectors; localStorage.setItem(KEY, JSON.stringify(m)); }
export function clearPlaces() { localStorage.removeItem(KEY); }

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
// 등록된 사진 중 가장 닮은 3장의 평균 점수로 겨룹니다. near(GPS로 가까운 곳)가 있으면 후보를 좁힙니다.
export function match(vec, db = places(), near = null) {
  const list = Object.entries(db).filter(([id, v]) => v.length && (!near || near.includes(id))).map(([id, vs]) => { const s = vs.map((v) => dot(v, vec)).sort((a, b) => b - a).slice(0, 3); return { id, score: s.reduce((a, b) => a + b, 0) / s.length }; }).sort((a, b) => b.score - a.score);
  if (!list.length) return { list, id: null };
  const gap = list[0].score - (list[1]?.score ?? 0); return { list, id: list[0].score > 0.6 && gap > 0.05 ? list[0].id : null };
}

export function spotFromQr(text) { try { const id = new URL(text, location.href).searchParams.get('spot'); return SPOTS.find((s) => s.id === id) || null; } catch { return null; } }

export class Scanner {
  constructor(video) { this.video = video; this.canvas = document.createElement('canvas'); }
  async start() {
    if (!navigator.mediaDevices) throw new Error('카메라는 HTTPS 주소에서만 켤 수 있습니다');
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 960 } } });
    this.video.srcObject = this.stream; await this.video.play();
    if (!window.jsQR) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/jsQR.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
  }
  grab(max = 480) {
    const v = this.video, k = Math.min(1, max / Math.max(v.videoWidth, v.videoHeight)); this.canvas.width = Math.round(v.videoWidth * k); this.canvas.height = Math.round(v.videoHeight * k);
    this.canvas.getContext('2d', { willReadFrequently: true }).drawImage(v, 0, 0, this.canvas.width, this.canvas.height); return this.canvas;
  }
  qr(c = this.canvas) { const i = c.getContext('2d').getImageData(0, 0, c.width, c.height), r = window.jsQR(i.data, c.width, c.height); return r ? spotFromQr(r.data) : null; }
  // 0.4초마다 확인. 같은 장소가 3번 연속이면 확정
  watch({ near, onFound, onProgress }) {
    let run = 0, last = null; const tick = () => {
      if (!this.stream) return; if (this.video.videoWidth) {
        const c = this.grab(), q = this.qr(c); if (q) { onFound(q, 'QR 안내판'); return; }
        if (embedder && Object.values(places()).some((v) => v.length)) { const m = match(embed(c), places(), near?.()); run = m.id && m.id === last ? run + 1 : m.id ? 1 : 0; last = m.id; onProgress?.(m, run); if (run >= 3) { onFound(SPOTS.find((s) => s.id === m.id), '배경 인식'); return; } }
      } this.timer = setTimeout(tick, 400);
    }; tick();
  }
  stop() { clearTimeout(this.timer); this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.video.srcObject = null; }
}
