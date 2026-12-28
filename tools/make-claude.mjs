// Claude 계정에 올릴 화면용 묶음을 만듭니다: node tools/make-claude.mjs  →  claude/ 폴더
// 카메라·위치·헤드셋을 쓸 수 없는 곳이라 장소 찾기 기능과 큰 인식 모델은 뺍니다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), web = path.join(root, 'web'), out = path.join(root, 'claude');
const skip = /mediapipe|jsQR|qrcode|iwer|fonts|^(qr|people)\.html$|^sw\.js$|manifest|places\.json|files\.json/;
fs.rmSync(out, { recursive: true, force: true }); let n = 0, size = 0;
for (const f of fs.readdirSync(web, { recursive: true })) {
  const rel = f.replaceAll('\\', '/'), from = path.join(web, f); if (skip.test(rel) || !fs.statSync(from).isFile()) continue;
  const to = path.join(out, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); n++; size += fs.statSync(from).size;
}
const page = path.join(out, 'index.html'); let html = fs.readFileSync(page, 'utf8').replaceAll('\r\n', '\n');
const swap = (a, b) => { if (html.split(a).length !== 2) throw new Error('index.html 에서 찾지 못함: ' + a); html = html.replace(a, () => b); };
swap('<html lang="ko">', '<html lang="ko" data-host="claude">');
swap('<title>진주성 1592</title>', '<title>진주성 1592</title>\n<meta name="claude:search" content="진주성을 배경으로 임진왜란 이야기 여섯 장면을 3D로 보는 체험입니다. 약도에서 장면을 고르고, 화면을 끌어 둘러보고, 전투 장면에서는 활을 쏩니다. 김시민, 논개, 촉석루, 의암이 나오는 역사 게임, VR 미리보기입니다.">');
swap('<link rel="manifest" href="manifest.webmanifest">\n', '');
swap('<link rel="stylesheet" href="vendor/fonts/gowun-batang-400.css">\n<link rel="stylesheet" href="vendor/fonts/gowun-batang-700.css">\n<link rel="stylesheet" href="vendor/fonts/gowun-dodum-400.css">', '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&family=Gowun+Dodum&display=swap">');
swap('<section class="find">', '<p class="note">화면을 끌어 둘러보세요. 헤드셋 AR과 휴대폰 카메라는 이 페이지에서 쓸 수 없고, 현장용 주소에서만 켜집니다. 음성은 AI가 만든 목소리입니다.</p>\n  <section class="find" hidden>');
swap('<a href="qr.html">안내판 QR 인쇄</a>\n    <button id="train" type="button">', '<button id="train" type="button" hidden>');
fs.writeFileSync(page, html); console.log(`${n}개 파일, ${(size / 1e6).toFixed(1)}MB → ${out}`);
