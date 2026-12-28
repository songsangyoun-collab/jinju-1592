# 대본(web/data/lines.json)을 Qwen3-TTS(Apache-2.0)로 연기시켜 web/audio/voice/*.mp3 를 만듭니다.
# 1) design : 배역·감정 지시문으로 대사마다 후보를 여러 개 녹음
# 2) pick   : 받아쓰기(Whisper)로 발음이 맞는지, 목소리 지문으로 같은 배역 목소리인지 보고 가장 좋은 것을 고름
# 실행: %USERPROFILE%\jinju-tools\voice\Scripts\python.exe tools\make-voice.py design|pick [대사id ...]
import difflib, glob, json, os, re, subprocess, sys
import numpy as np, soundfile as sf, torch

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = os.path.join(os.path.expanduser('~'), 'jinju-tools', 'takes'); os.makedirs(WORK, exist_ok=True)
LINES = json.load(open(os.path.join(ROOT, 'web', 'data', 'lines.json'), encoding='utf-8'))
TAKES = 4
# 미리 받아 둔 모델이 있으면 그것을, 없으면 인터넷에서 받습니다
LOCAL = os.path.join(os.path.expanduser('~'), 'jinju-tools', 'models')
model = lambda d, repo: os.path.join(LOCAL, d) if os.path.exists(os.path.join(LOCAL, d, 'model.safetensors')) else repo

ROLE = {
    'narrator': '50대 한국인 남성 다큐멘터리 해설자. 낮고 따뜻하며 깊이 있는 목소리, 표준어, 차분하고 자연스러운 호흡.',
    'general':  '40대 한국인 남성 장군, 사극 주연 배우. 굵고 낮은 흉성, 위엄 있고 단단한 발성, 또렷한 발음.',
    'nongae':   '20대 초반 한국인 여성, 사극 배우. 맑고 단아한 목소리, 부드럽지만 속에 결의가 있음.',
    'enemy':    '50대 남성 적장, 사극 악역 배우. 거칠고 걸걸한 낮은 목소리, 오만하고 술에 취한 말투.',
    'woman':    '40대 한국인 여성 장터 상인. 넉넉하고 힘 있는 생활감 있는 목소리.',
    'child':    '7살 한국인 남자아이. 높고 맑고 천진난만한 어린이 목소리.',
    'old':      '75세 한국인 할아버지. 쉰 듯 떨리는 느긋한 목소리.',
    'man':      '30대 한국인 남성 파발꾼. 숨이 턱까지 찬 다급한 목소리.',
    'soldier':  '20대 후반 한국인 남성 군사. 우렁차고 젊은 목소리.',
}
MOOD = {
    'gate1': '평화롭고 잔잔하게.', 'gate2': '손님을 반갑게 부르며 웃음을 머금고.', 'gate3': '신나고 궁금한 듯 밝게.', 'gate4': '흐뭇하게 혼잣말하듯 느리게.',
    'gate5': '공포에 질려 목청껏 외친다. 숨이 가쁘다.', 'gate6': '급박하게 큰 소리로 명령한다.', 'gate7': '겁먹고 다급하게 외친다.', 'gate8': '온 힘을 다해 고함친다.', 'gate9': '무겁고 긴장감 있게.',
    'kim1': '존경을 담아 담담하게.', 'kim2': '나그네를 반기며 엄숙하게.', 'kim3': '무겁고 근심 어린 진지한 말투로, 점점 힘주어.', 'kim4': '간절하고 진심을 담아 낮게 부탁한다.', 'kim5': '굳은 신뢰를 담아 힘 있게.', 'kim6': '급박하게 앞장서며 외친다.',
    'war1': '긴장 속에서 낮고 침착하게.', 'war2': '전장에서 온 힘을 다해 고함친다.', 'war3': '전투 중 굵고 낮은 흉성으로 힘 있게 경고한다. 목소리가 높아지지 않는다.', 'war4': '숨이 차지만 용감하고 힘차게 외친다.', 'war5': '지친 병사들을 향해 비장하게 외친다.', 'war6': '감격에 차 환호하며 외친다.', 'war7': '자랑스럽다가 뒤로 갈수록 슬프고 숙연하게.',
    'feast1': '비통하고 무겁게.', 'feast2': '낮고 굵게 껄껄 웃으며 거만하게 말한다. 목소리가 높아지지 않는다.', 'feast3': '긴장감 있게 목소리를 낮춰.', 'feast4': '들킬까 조심하며 속삭이듯 낮고 빠르게.', 'feast5': '속삭이듯 낮게, 슬프지만 결연하게.', 'feast6': '떨림을 누르고 평온하게 속삭인다.', 'feast7': '상냥하고 매혹적으로, 속내를 감추고.',
    'rock1': '고요하고 긴장감 있게.', 'rock2': '술에 취해 거만하고 느긋하게.', 'rock3': '떨림 없이 또렷하고 결연하게, 힘주어 선언한다.', 'rock4': '공포에 질려 더듬으며 비명처럼 외친다.', 'rock5': '숨을 죽이고 비통하게 천천히.', 'rock6': '숙연하고 존경을 담아.', 'rock7': '부드럽게 위로하듯.',
    'end1': '아득한 세월을 느끼게 천천히.', 'end2': '오랜 벗을 만난 듯 반갑고 따뜻하게.', 'end3': '미소를 머금고 다정하게.', 'end4': '숙연하고 따뜻하게, 당부하듯.', 'end5': '그리움을 담아 다정하고 잔잔하게.', 'end6': '희망을 담아 따뜻하고 힘 있게.',
}
mode, only = sys.argv[1], sys.argv[2:]
ids = [i for i in LINES if not only or i in only]
plain = lambda s: re.sub(r'[^가-힣0-9]', '', s)
take = lambda i, n: os.path.join(WORK, f'{i}_{n}.wav')

if mode == 'design':
    from qwen_tts import Qwen3TTSModel
    m = Qwen3TTSModel.from_pretrained(model('tts', 'Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign'), device_map='cuda:0', dtype=torch.bfloat16, attn_implementation='sdpa')
    jobs = [(i, n) for n in range(TAKES) for i in ids if only or not os.path.exists(take(i, n))]
    jobs.sort(key=lambda j: (j[1], len(LINES[j[0]]['text'])))
    for a in range(0, len(jobs), 4):
        part = jobs[a:a + 4]; torch.manual_seed(1592 + a)
        wavs, sr = m.generate_voice_design(text=[LINES[i]['text'] for i, _ in part], language=['Korean'] * len(part), instruct=[ROLE[LINES[i]['voice']] + ' ' + MOOD[i] for i, _ in part], max_new_tokens=360)
        for (i, n), w in zip(part, wavs): sf.write(take(i, n), w, sr)
        print(f'{a + len(part)}/{len(jobs)}', part[-1], f'{torch.cuda.max_memory_allocated() / 1e9:.1f}GB', flush=True)

if mode == 'pick':
    import librosa
    from transformers import pipeline, AutoFeatureExtractor, WavLMForXVector
    asr = pipeline('automatic-speech-recognition', model('asr', 'openai/whisper-large-v3-turbo'), dtype=torch.float16, device='cuda:0')
    fx = AutoFeatureExtractor.from_pretrained('microsoft/wavlm-base-plus-sv'); xv = WavLMForXVector.from_pretrained('microsoft/wavlm-base-plus-sv').cuda().eval()
    info = {}
    for i in LINES:
        for f in glob.glob(os.path.join(WORK, i + '_*.wav')):
            y, _ = librosa.load(f, sr=16000); text = asr({'raw': y, 'sampling_rate': 16000}, generate_kwargs={'language': 'korean', 'task': 'transcribe'})['text']
            with torch.no_grad(): e = xv(**fx(y, sampling_rate=16000, return_tensors='pt').to('cuda')).embeddings[0]
            sec = len(y) / 16000; info[f] = dict(id=i, text=text, ok=difflib.SequenceMatcher(None, plain(LINES[i]['text']), plain(text)).ratio(), e=torch.nn.functional.normalize(e, dim=0).cpu().numpy(), rate=len(plain(LINES[i]['text'])) / sec, sec=sec)
    report = {}
    for role in ROLE:
        mine = {f: v for f, v in info.items() if LINES[v['id']]['voice'] == role}
        # 다른 대사들과 가장 두루 비슷한 목소리를 그 배역의 기준으로 삼습니다
        E = np.array([v['e'] for v in mine.values()]); center = E.mean(0); center /= np.linalg.norm(center)
        for _ in range(3):
            best = {}
            for f, v in mine.items():
                v['same'] = float(v['e'] @ center); v['score'] = min(v['ok'], .97) * 2 + v['same'] - (.5 if not 2 < v['rate'] < 9 else 0)
                if v['id'] not in best or v['score'] > mine[best[v['id']]]['score']: best[v['id']] = f
            center = np.mean([mine[f]['e'] for f in best.values()], 0); center /= np.linalg.norm(center)
        for i, f in best.items():
            v = mine[f]; report[i] = v
            if i in ids:
                subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', f, '-af', 'silenceremove=start_periods=1:start_threshold=-48dB,areverse,silenceremove=start_periods=1:start_threshold=-48dB,areverse,loudnorm=I=-17:TP=-2,aresample=24000', '-ac', '1', '-b:a', '72k', os.path.join(ROOT, 'web', 'audio', 'voice', i + '.mp3')], check=True)
    for i in LINES:
        if i in report: v = report[i]; print(f"{i:7} 발음 {v['ok']:.2f} 음색 {v['same']:.2f} {v['sec']:.1f}초 {'' if v['ok'] > .93 else '← ' + v['text']}")
