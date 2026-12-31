# 대본(web/data/lines.json)을 VoxCPM2(Apache-2.0)로 읽혀 web/audio/voice/*.mp3 를 만듭니다.
# 1) cast : 배역마다 목소리를 여러 개 지어 보고, 가장 자연스럽고 또렷한 것을 그 배역의 기준 목소리로 고름
# 2) read : 기준 목소리로 모든 대사를 여러 번 녹음 (한 배역은 처음부터 끝까지 같은 사람 목소리)
# 3) pick : 자연스러움(UTMOS)·발음(Whisper)·음색(WavLM)·빠르기를 재어 가장 좋은 녹음을 넣음
# 실행: %USERPROFILE%\jinju-tools\voxcpm\Scripts\python.exe tools\make-voice.py cast|read|pick|score [배역 또는 대사id ...]
import difflib, glob, json, os, re, subprocess, sys
for k in ('OMP_NUM_THREADS', 'MKL_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'NUMBA_NUM_THREADS'): os.environ.setdefault(k, '4')  # 만드는 동안 PC가 느려지지 않게 CPU를 조금만 씁니다
import numpy as np, soundfile as sf, torch

HOME = os.path.join(os.path.expanduser('~'), 'jinju-tools')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK, REFS = os.path.join(HOME, 'takes2'), os.path.join(HOME, 'cast2'); os.makedirs(WORK, exist_ok=True); os.makedirs(REFS, exist_ok=True)
LINES = json.load(open(os.path.join(ROOT, 'web', 'data', 'lines.json'), encoding='utf-8'))
CASTS, TAKES = 8, 4
# 미리 받아 둔 모델이 있으면 그것을, 없으면 인터넷에서 받습니다
model = lambda d, repo: os.path.join(HOME, 'models', d) if os.path.exists(os.path.join(HOME, 'models', d, 'model.safetensors')) else repo

# 배역: (목소리 설명, 기준 목소리를 고를 때 읽힐 글). 과장된 연기 대신 사람이 편하게 말하는 톤으로 적습니다
ROLE = {
    'narrator': ('A Korean man in his late 40s, warm low voice, slow and unhurried storyteller, soft and sincere, pauses between phrases', '승리에 취한 연회. 그 한가운데에 한 여인이 있습니다. 논개입니다.'),
    'general':  ('A Korean man in his 40s, deep steady chest voice, dignified and sincere, speaks firmly but naturally', '오늘 밤은 달이 밝구나. 군사들에게 따뜻한 밥을 먹이고, 성문을 한 번 더 살펴보아라. 내일은 긴 하루가 될 것이다.'),
    'nongae':   ('A Korean woman in her early 20s, clear soft voice, gentle and composed, natural speaking', '장군, 강가의 경치가 좋습니다. 바위 위에서 춤을 보여 드리지요.'),
    'enemy':    ('A man in his 50s, husky low voice, arrogant and relaxed, slow drawling natural speaking', '좋다, 좋아. 술을 더 가져오너라. 오늘은 아주 기분이 좋구나. 저 강이 달빛에 반짝이는 것을 보아라.'),
    'woman':    ('A Korean woman in her 40s, bright friendly market seller, lively natural voice', '어서 오세요. 오늘 아침에 갓 쪄 낸 거라 아직 따뜻해요. 하나 드셔 보시고 천천히 고르세요.'),
    'child':    ('A young Korean child, clear bright voice, talking naturally to a parent', '처음 보는 얼굴이네? 나랑 같이 놀자!'),
    'old':      ('A Korean grandfather in his 70s, slightly hoarse gentle slow voice, relaxed and kind', '허허, 날이 참 좋구먼. 젊었을 적에는 이 들판을 하루 종일 뛰어다녔지. 이제는 이렇게 앉아 구경만 한다네.'),
    'man':      ('A Korean man in his 30s, strong clear voice, energetic, natural', '여기서 고개를 두 개만 넘으면 됩니다. 새벽에 떠나면 해가 지기 전에는 닿을 수 있을 겁니다. 서두릅시다.'),
    'soldier':  ('A Korean man in his late 20s, clear resonant voice, confident, natural', '북쪽 망루는 이상 없습니다. 횃불도 모두 갈아 두었습니다. 교대할 사람이 오면 바로 내려가겠습니다.'),
}
# 해설·논개·아이는 지어 본 목소리보다 예전 녹음 한 줄(feast3·feast7·gate3)이 더 자연스러워, 그것을 cast2 폴더에 기준 목소리로 넣어 두었습니다 (이 셋은 cast를 다시 돌리면 바뀝니다)
# 크게 외치거나 웃는 대사만 짧게 귀띔합니다. 조용한 대사는 귀띔하지 않는 편이 더 자연스러웠습니다. 적지 않은 대사는 기준 목소리의 말투를 그대로 이어서 읽습니다
STYLE = {
    'gate2': 'cheerful, calling out to a customer', 'gate3': 'curious and excited', 'gate5': 'shouting urgently, out of breath', 'gate6': 'shouting urgently', 'gate7': 'scared, calling out urgently', 'gate8': 'shouting a command loudly',
    'kim4': 'earnest, asking sincerely', 'kim6': 'urgent, raising his voice',
    'war1': 'low and calm, tense', 'war2': 'shouting a command loudly', 'war3': 'loud and forceful', 'war4': 'brave, calling out loudly', 'war5': 'shouting to encourage soldiers', 'war6': 'overjoyed, shouting',
    'feast2': 'laughing heartily, boastful',
    'rock4': 'panicked, shouting in fear', 'end2': 'warm and glad',
}
PITCH = {'child': (250, 400), 'nongae': (180, 280), 'woman': (180, 280)}  # 목소리 높이(Hz). 점수만 보면 아이 역에 어른 목소리가 뽑히기도 합니다. 적지 않은 배역은 남자 어른
hurry = lambda v, top: 0.5 * max(0, v['rate'] - top)  # 급하게 읽을수록 감점
mode, only = sys.argv[1], sys.argv[2:]
ids = [i for i in LINES if not only or i in only or LINES[i]['voice'] in only]
roles = [r for r in ROLE if not only or r in only]
plain = lambda s: re.sub(r'[^가-힣0-9]', '', s)
ref = lambda r: os.path.join(REFS, r + '.wav')


def trim(src, out):  # 앞뒤의 숨소리·빈틈을 잘라내고, 문장 사이 침묵은 0.7초까지만 둡니다
    y, sr = sf.read(src); y = y if y.ndim == 1 else y.mean(1); h = sr // 100; y = y[:len(y) // h * h]
    r = np.sqrt((y.reshape(-1, h) ** 2).mean(1)); r = np.convolve(np.pad(r, 2, 'edge'), np.ones(5) / 5, 'valid'); loud = np.flatnonzero(r > .02 * r.max()); a, b = max(0, loud[0] - 12), min(len(r), loud[-1] + 20)
    keep = np.ones(len(r), bool); keep[:a] = keep[b:] = False
    for p, q in zip(loud[:-1], loud[1:]):
        if q - p > 70: keep[p + 35:q - 35] = False
    parts = [y[s[0] * h:(s[-1] + 1) * h].copy() for s in np.split(np.flatnonzero(keep), np.flatnonzero(np.diff(np.flatnonzero(keep)) > 1) + 1)]; f = np.linspace(0, 1, sr // 100)
    for w in parts: w[:len(f)] *= f; w[-len(f):] *= f[::-1]
    sf.write(out, np.concatenate(parts), sr)


def save(src, i):
    tmp = os.path.join(HOME, 'trim.wav'); trim(src, tmp)
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', tmp, '-af', 'loudnorm=I=-17:TP=-2,aresample=44100', '-ac', '1', '-b:a', '80k', os.path.join(ROOT, 'web', 'audio', 'voice', i + '.mp3')], check=True); os.remove(tmp)


def speaker():
    from voxcpm import VoxCPM
    m = VoxCPM.from_pretrained(model('voxcpm2', 'openbmb/VoxCPM2'), load_denoiser=False, optimize=False); sr = m.tts_model.sample_rate
    def say(path, text, seed, **kw):
        if os.path.exists(path): return  # 이미 녹음한 것은 건너뜁니다 (다시 하려면 파일을 지우세요)
        torch.manual_seed(seed); np.random.seed(seed); w = m.generate(text=text, inference_timesteps=10, cfg_value=2.0, **kw)
        sf.write(path, np.asarray(w, dtype=np.float32), sr)
    return say


class Judge:  # 귀 대신 재는 자: 자연스러움 점수, 받아쓰기, 목소리 지문
    def __init__(s):
        import librosa
        from transformers import AutoFeatureExtractor, WavLMForXVector, pipeline
        s.load = lambda f: librosa.load(f, sr=16000)[0]
        s.mos = torch.hub.load('tarepan/SpeechMOS:v1.2.0', 'utmos22_strong', trust_repo=True).cuda().eval()
        s.asr = pipeline('automatic-speech-recognition', model('asr', 'openai/whisper-large-v3-turbo'), dtype=torch.float16, device='cuda:0')
        s.fx = AutoFeatureExtractor.from_pretrained('microsoft/wavlm-base-plus-sv'); s.xv = WavLMForXVector.from_pretrained('microsoft/wavlm-base-plus-sv').cuda().eval()
    def __call__(s, f, want):
        y = s.load(f); k = np.flatnonzero(np.abs(y) > 0.02 * max(1e-4, np.abs(y).max())); y = y[k[0]:k[-1] + 1] if len(k) else y; sec = len(y) / 16000
        with torch.no_grad():
            mos = float(s.mos(torch.from_numpy(y).cuda()[None], 16000)); e = s.xv(**s.fx(y, sampling_rate=16000, return_tensors='pt').to('cuda')).embeddings[0]
        text = s.asr({'raw': y.copy(), 'sampling_rate': 16000}, generate_kwargs={'language': 'korean', 'task': 'transcribe'})['text']
        import librosa
        f0 = librosa.yin(y, fmin=60, fmax=500, sr=16000, frame_length=1024); r = librosa.feature.rms(y=y, frame_length=1024, hop_length=256)[0][:len(f0)]
        return dict(hz=float(np.median(f0[:len(r)][r > .25 * r.max()])), mos=mos, text=text, ok=difflib.SequenceMatcher(None, plain(want), plain(text)).ratio(), rate=len(plain(want)) / max(sec, 0.1), sec=sec, e=torch.nn.functional.normalize(e, dim=0).cpu().numpy())


if mode == 'cast':
    say = speaker()
    for r in roles:
        for n in range(CASTS): say(os.path.join(REFS, f'{r}_{n}.wav'), f'({ROLE[r][0]}){ROLE[r][1]}', 1592 + n)
        print('지음', r, flush=True)
    del say; torch.cuda.empty_cache(); judge = Judge()
    for r in roles:
        got = []
        for n in range(CASTS):
            v = judge(os.path.join(REFS, f'{r}_{n}.wav'), ROLE[r][1]); v['n'] = n; v['score'] = v['mos'] + 4 * min(v['ok'], .97) - (1 if v['rate'] < 3.2 else 0) - hurry(v, 5) - (0 if PITCH.get(r, (75, 170))[0] < v['hz'] < PITCH.get(r, (75, 170))[1] else 3); got.append(v)
        best = max(got, key=lambda v: v['score']); y, sr = sf.read(os.path.join(REFS, f"{r}_{best['n']}.wav")); sf.write(ref(r), y, sr)
        print(r, '→', best['n'], ' '.join(f"{v['n']}:{v['mos']:.2f}/{v['ok']:.2f}/{v['rate']:.1f}/{v['hz']:.0f}Hz" for v in got), flush=True)

if mode == 'read':
    say = speaker()
    for c, i in enumerate(ids):
        r = LINES[i]['voice']; text = LINES[i]['text']
        for n in range(TAKES):
            if i not in STYLE and n == TAKES - 1: continue  # 귀띔 없는 대사는 녹음끼리 차이가 작아 한 번 덜 합니다
            path = os.path.join(WORK, f'{i}_{n}.wav')
            if i in STYLE and n < TAKES - 1: say(path, f'({STYLE[i]}){text}', 700 + n, reference_wav_path=ref(r))
            else: say(path, text, 700 + n, reference_wav_path=ref(r), prompt_wav_path=ref(r), prompt_text=ROLE[r][1])
        print(f'{c + 1}/{len(ids)}', i, flush=True)

if mode in ('pick', 'score'):  # score: 지금 들어 있는 음성만 재어 봅니다
    judge = Judge(); total = []; have = {r: judge(ref(r), ROLE[r][1])['e'] for r in {LINES[i]['voice'] for i in ids} if os.path.exists(ref(r))}
    for i in ids:
        r = LINES[i]['voice']; files = [os.path.join(ROOT, 'web', 'audio', 'voice', i + '.mp3')] if mode == 'score' else sorted(glob.glob(os.path.join(WORK, i + '_*.wav'))); got = []
        for f in files:
            v = judge(f, LINES[i]['text']); v['f'] = f; v['same'] = float(v['e'] @ have[r]) if r in have else 0; v['score'] = v['mos'] + 5 * min(v['ok'], .97) + 1.5 * v['same'] - (1 if v['rate'] < 2.6 else 0) - hurry(v, 5.5) - (0.7 if mode == 'pick' and i in STYLE and f.endswith(f'_{TAKES - 1}.wav') else 0); got.append(v)
        v = max(got, key=lambda v: v['score']); total.append(v)
        if mode == 'pick': print('   후보', ' '.join(f"{g['mos']:.2f}/{g['ok']:.2f}/{g['rate']:.1f}/{g['hz']:.0f}Hz" for g in got))  # 마지막 후보는 감정 지시 없이 읽은 것
        if mode == 'pick': save(v['f'], i)
        print(f"{i:7} {os.path.basename(v['f']):12} 자연 {v['mos']:.2f} 발음 {v['ok']:.2f} 음색 {v['same']:.2f} {v['hz']:.0f}Hz {v['rate']:.1f}자/초 {v['sec']:.1f}초 {'' if v['ok'] > .93 else '← ' + v['text']}", flush=True)
    print(f"평균 자연 {np.mean([v['mos'] for v in total]):.2f} 발음 {np.mean([v['ok'] for v in total]):.3f} 음색 {np.mean([v['same'] for v in total]):.2f}")
