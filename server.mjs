// 진주성 VR 로컬 서버 — 추가 패키지 없이 Node.js 만으로 동작합니다.
//   http://localhost:8080   이 PC에서 확인 / USB(adb reverse) 연결한 헤드셋
//   https://<PC IP>:8443    같은 와이파이의 헤드셋·휴대폰 (WebXR·카메라·GPS는 HTTPS 필수)
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, 'web');
const HTTP_PORT = Number(process.env.PORT) || 8080;
const HTTPS_PORT = Number(process.env.HTTPS_PORT) || 8443;
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json',
};

function handler(req, res) {
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(root, rel);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('없는 파일입니다'); return; }
    const head = { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes' };
    const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    if (m && Number(m[1]) < st.size) {
      const start = Number(m[1]);
      const end = m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
      res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
      fs.createReadStream(file, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { ...head, 'Content-Length': st.size });
      fs.createReadStream(file).pipe(res);
    }
  });
}

const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i.family === 'IPv4' && !i.internal).map((i) => i.address);

function certificate() {
  const dir = path.join(here, '.cert');
  const key = path.join(dir, 'key.pem'), crt = path.join(dir, 'cert.pem'), stamp = path.join(dir, 'ips.txt');
  const want = ips.join(',');
  if (!fs.existsSync(crt) || !fs.existsSync(stamp) || fs.readFileSync(stamp, 'utf8') !== want) {
    const openssl = ['C:\\Program Files\\Git\\usr\\bin\\openssl.exe', 'C:\\Program Files\\Git\\mingw64\\bin\\openssl.exe'].find((p) => fs.existsSync(p)) || 'openssl';
    fs.mkdirSync(dir, { recursive: true });
    const san = ['DNS:localhost', 'IP:127.0.0.1', ...ips.map((i) => `IP:${i}`)].join(',');
    execFileSync(openssl, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '365', '-keyout', key, '-out', crt,
      '-subj', '/CN=JinjuVR', '-addext', `subjectAltName=${san}`], { stdio: 'ignore' });
    fs.writeFileSync(stamp, want);
  }
  return { key: fs.readFileSync(key), cert: fs.readFileSync(crt) };
}

const onErr = (port) => (e) => { console.error(e.code === 'EADDRINUSE' ? `포트 ${port}가 이미 사용 중입니다.` : e.message); };
http.createServer(handler).on('error', onErr(HTTP_PORT)).listen(HTTP_PORT, () => console.log(`이 PC        http://localhost:${HTTP_PORT}`));
try {
  https.createServer(certificate(), handler).on('error', onErr(HTTPS_PORT)).listen(HTTPS_PORT, () => {
    for (const ip of ips) console.log(`헤드셋·폰    https://${ip}:${HTTPS_PORT}`);
    console.log('처음 접속할 때 인증서 경고가 나오면 [고급] → [계속]을 누르세요. 종료: Ctrl+C');
  });
} catch (e) { console.warn('HTTPS를 켜지 못했습니다 (Git의 openssl 필요):', e.message); }

// 와이파이가 달라도 열리는 임시 인터넷 주소 (외부접속.bat 이 --share 로 실행). 이 창을 닫으면 주소도 사라집니다.
if (process.argv.includes('--share')) {
  const exe = ['C:\\Program Files (x86)\\cloudflared\\cloudflared.exe', 'C:\\Program Files\\cloudflared\\cloudflared.exe'].find((p) => fs.existsSync(p)) || 'cloudflared';
  const t = spawn(exe, ['tunnel', '--no-autoupdate', '--url', `http://localhost:${HTTP_PORT}`], { stdio: ['ignore', 'pipe', 'pipe'] });
  let shown = false, log = '';
  const read = (b) => { log = (log + b).slice(-4000); const m = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/.exec(log); if (m && !shown) { shown = true; console.log(`\n어디서나 열리는 주소   ${m[0]}\n주소를 아는 사람은 누구나 볼 수 있습니다. 이 창을 닫으면 주소가 사라집니다.\n`); } };
  t.stdout.on('data', read); t.stderr.on('data', read);
  t.on('error', () => console.error('인터넷 주소를 만들지 못했습니다: cloudflared 가 설치되어 있지 않습니다.'));
  t.on('exit', (c) => console.error(`인터넷 주소가 닫혔습니다 (${c}).${shown ? '' : '\n' + log.slice(-600)}`));
  process.on('exit', () => t.kill());
}
