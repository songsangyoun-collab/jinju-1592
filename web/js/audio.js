// 소리: 대사(mp3) + 실시간 합성 효과음·배경음 (별도 음원 파일과 저작권 걱정이 없습니다)
import { rand, pick } from './kit.js';

let ac, master, voiceBus, sfxBus, bedBus, musicBus, noiseBuf;
const cache = new Map();
let beds = {}, music = null;

export const audio = {
  unlock() {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createDynamicsCompressor(); master.connect(ac.destination);
      const bus = (v) => { const g = ac.createGain(); g.gain.value = v; g.connect(master); return g; };
      voiceBus = bus(1.15); sfxBus = bus(0.6); bedBus = bus(0.35); musicBus = bus(0.3);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    ac.resume();
  },
  suspend() { ac?.suspend(); }, resume() { ac?.resume(); },
  async load(id) {
    if (!cache.has(id)) cache.set(id, fetch(`audio/voice/${id}.mp3`).then((r) => { if (!r.ok) throw new Error(`음성 없음: ${id}`); return r.arrayBuffer(); }).then((b) => ac.decodeAudioData(b)).catch((e) => { console.warn(e.message); cache.delete(id); return null; }));
    return cache.get(id);
  },
  // 대사 재생. pos 를 주면 그 방향에서 들립니다. 길이(초)와 정지 함수를 돌려줍니다.
  play(buf, pos) {
    const s = ac.createBufferSource(); s.buffer = buf;
    if (pos) {
      const p = new PannerNode(ac, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 4, rolloffFactor: 0.5, positionX: pos.x, positionY: pos.y, positionZ: pos.z });
      s.connect(p).connect(voiceBus);
    } else s.connect(voiceBus);
    s.start(); musicBus.gain.setTargetAtTime(0.13, ac.currentTime, 0.2); bedBus.gain.setTargetAtTime(0.2, ac.currentTime, 0.2);
    s.onended = () => { musicBus.gain.setTargetAtTime(0.3, ac.currentTime, 0.5); bedBus.gain.setTargetAtTime(0.35, ac.currentTime, 0.5); };
    return () => { try { s.stop(); } catch { /* 이미 끝남 */ } };
  },
  listener(p, f) {
    if (!ac) return; const l = ac.listener;
    if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
  },
  sfx(name, v = 1) { if (ac) SFX[name](ac.currentTime + 0.01, v); },
  bed(name, on = true) { // 배경음: birds wind river crowd war
    if (!ac) return;
    if (!on) { const b = beds[name]; if (b) { b.g.gain.setTargetAtTime(0, ac.currentTime, 0.8); clearInterval(b.iv); setTimeout(() => b.src?.stop(), 4000); delete beds[name]; } return; }
    if (beds[name]) return;
    const g = ac.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(1, ac.currentTime, 1.2); g.connect(bedBus);
    const spec = { wind: [420, 0.5, 0.4], river: [900, 0.4, 0.45], crowd: [520, 1.4, 0.7], war: [170, 0.7, 1.6] }[name];
    const b = { g };
    if (spec) {
      b.src = ac.createBufferSource(); b.src.buffer = noiseBuf; b.src.loop = true;
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = spec[0]; f.Q.value = spec[1];
      const a = ac.createGain(); a.gain.value = spec[2]; const lfo = ac.createOscillator(), la = ac.createGain(); lfo.frequency.value = name === 'crowd' ? 2.3 : 0.2; la.gain.value = spec[2] * 0.35; lfo.connect(la).connect(a.gain); lfo.start();
      b.src.connect(f).connect(a).connect(g); b.src.start();
    }
    if (name === 'birds') b.iv = setInterval(() => { if (Math.random() < 0.5) chirp(g); }, 900);
    if (name === 'war') b.iv = setInterval(() => { if (Math.random() < 0.45) clash(ac.currentTime, 0.12, g); }, 500);
    beds[name] = b;
  },
  // 가야금풍 선율. peace tense feast sad hope
  music(mood) {
    if (music) { clearInterval(music); music = null; }
    if (!ac || !mood) return;
    const M = { peace: [[0, 2, 4, 7, 9, 12, 14], 294, 0.36, 0.7, 1], tense: [[0, 0, 3, 5, 7], 110, 0.32, 0.55, 0.9], feast: [[0, 2, 5, 7, 9, 12], 330, 0.24, 0.82, 0.8], sad: [[0, 3, 5, 7, 10, 12], 220, 0.78, 0.6, 1.1], hope: [[0, 4, 7, 9, 12, 16], 262, 0.5, 0.75, 1] }[mood];
    let i = 0, n = 0, next = ac.currentTime + 0.2;
    const step = () => {
      while (next < ac.currentTime + 0.4) {
        if (Math.random() < M[3]) { i = Math.max(0, Math.min(M[0].length - 1, i + pick([-2, -1, -1, 1, 1, 2]))); pluck(next, M[1] * 2 ** (M[0][i] / 12), 0.55 * M[4]); }
        if (n % 8 === 0) pluck(next, M[1] / 2, 0.5);
        if ((mood === 'tense' && [0, 3, 4].includes(n % 8)) || (mood === 'feast' && [0, 3, 6].includes(n % 8))) SFX.drum(next, mood === 'tense' ? 0.8 : 0.4);
        n++; next += M[2];
      }
    };
    music = setInterval(step, 120); step();
  },
  silence() { this.music(null); Object.keys(beds).forEach((b) => this.bed(b, false)); },
};

const env = (t, a, peak, dec, out = sfxBus) => { const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); g.connect(out); return g; };
const noise = (t, dur, type, f0, f1, q, dest) => { const s = ac.createBufferSource(); s.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); s.connect(f).connect(dest); s.start(t, rand(0, 2)); s.stop(t + dur + 0.1); };
const tone = (t, dur, type, f0, f1, dest) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); o.connect(dest); o.start(t); o.stop(t + dur + 0.1); };
function pluck(t, f, v) { const g = env(t, 0.004, 0.5 * v, 1.5, musicBus), l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.setValueAtTime(f * 9, t); l.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.7); l.connect(g); tone(t, 1.5, 'sawtooth', f * 1.012, f, l); tone(t, 1.5, 'triangle', f, f, l); }
function chirp(out) { const t = ac.currentTime + 0.02, f = rand(2200, 3800); for (let i = 0; i < pick([2, 3, 5]); i++) tone(t + i * 0.13, 0.07, 'sine', f, f * rand(1.1, 1.4), env(t + i * 0.13, 0.01, 0.12, 0.08, out)); }
function clash(t, v, out = sfxBus) { const g = env(t, 0.002, v, 0.35, out); for (const r of [1, 1.47, 2.09, 2.8]) tone(t, 0.3, 'square', 1500 * r * rand(0.95, 1.05), 1450 * r, g); }

const SFX = {
  draw: (t, v) => noise(t, 0.35, 'bandpass', 300, 900, 9, env(t, 0.1, 0.3 * v, 0.3)),
  loose: (t, v) => { tone(t, 0.25, 'triangle', 190, 85, env(t, 0.002, 0.8 * v, 0.25)); tone(t, 0.5, 'sine', 96, 88, env(t, 0.002, 0.35 * v, 0.5)); noise(t, 0.04, 'bandpass', 3200, 1500, 1, env(t, 0.001, 0.8 * v, 0.05)); noise(t + 0.02, 0.45, 'bandpass', 2400, 600, 2.2, env(t + 0.02, 0.03, 0.4 * v, 0.4)); },
  stick: (t, v) => { tone(t, 0.09, 'triangle', 240, 90, env(t, 0.001, 0.8 * v, 0.1)); noise(t, 0.06, 'bandpass', 900, 400, 2, env(t, 0.001, 0.7 * v, 0.07)); },
  hit: (t, v) => { tone(t, 0.14, 'sine', 170, 55, env(t, 0.002, 1.1 * v, 0.15)); noise(t, 0.09, 'lowpass', 1800, 300, 1, env(t, 0.002, 0.7 * v, 0.09)); },
  drum: (t, v) => { tone(t, 0.45, 'sine', 125, 48, env(t, 0.003, 1.1 * v, 0.5)); noise(t, 0.05, 'lowpass', 900, 200, 1, env(t, 0.002, 0.4 * v, 0.06)); },
  gong: (t, v) => { for (const r of [1, 1.52, 2.43, 3.1]) tone(t, 3, 'sine', 176 * r, 172 * r, env(t, 0.01, (0.34 * v) / r, 3)); },
  horn: (t, v) => { const g = env(t, 0.25, 0.34 * v, 1.9), l = ac.createBiquadFilter(); l.frequency.value = 850; l.connect(g); tone(t, 1.9, 'sawtooth', 146, 151, l); tone(t, 1.9, 'sawtooth', 219, 224, l); },
  boom: (t, v) => { tone(t, 0.9, 'sine', 85, 28, env(t, 0.004, 1.5 * v, 0.9)); noise(t, 1.1, 'lowpass', 1100, 90, 0.7, env(t, 0.004, 1.1 * v, 1)); },
  gun: (t, v) => noise(t, 0.3, 'lowpass', 4500, 250, 0.7, env(t, 0.001, 0.8 * v, 0.3)),
  splash: (t, v) => { noise(t, 1.5, 'lowpass', 2600, 260, 0.6, env(t, 0.02, 1.5 * v, 1.5)); tone(t, 0.4, 'sine', 120, 40, env(t, 0.01, 0.9 * v, 0.4)); },
  cheer: (t, v) => { for (let i = 0; i < 9; i++) { const s = t + rand(0, 0.5), f = rand(170, 420), g = env(s, 0.15, 0.13 * v, 1.5), l = ac.createBiquadFilter(); l.type = 'bandpass'; l.frequency.value = rand(700, 1100); l.Q.value = 1.4; l.connect(g); tone(s, 1.5, 'sawtooth', f, f * rand(0.8, 1.15), l); } noise(t, 1.8, 'bandpass', 700, 1100, 0.8, env(t, 0.3, 0.45 * v, 1.6)); },
  door: (t, v) => { noise(t, 1.9, 'lowpass', 260, 160, 3, env(t, 0.5, 1.1 * v, 1.6)); tone(t + 1.9, 0.4, 'sine', 90, 36, env(t + 1.9, 0.004, 1.5 * v, 0.5)); },
  clash: (t, v) => clash(t, 0.13 * v),
  bell: (t, v) => { for (const r of [1, 2.01, 3.02]) tone(t, 2.2, 'sine', 660 * r, 658 * r, env(t, 0.005, (0.3 * v) / r, 2.2)); },
  gate: (t, v) => { for (const [i, r] of [1, 1.25, 1.5, 2].entries()) tone(t + i * 0.09, 2, 'sine', 330 * r, 330 * r, env(t + i * 0.09, 0.05, 0.17 * v, 2)); noise(t, 1.6, 'bandpass', 400, 3500, 1.5, env(t, 0.6, 0.28 * v, 1)); },
};
