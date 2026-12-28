# 대본(web/data/lines.json)을 윈도우 한국어 음성으로 읽어 web/audio/voice/*.mp3 를 만듭니다.
# 성우 녹음으로 바꾸려면 같은 이름의 mp3 로 덮어쓰면 됩니다.
# 실행: powershell.exe -ExecutionPolicy Bypass -File tools\make-voice.ps1 [-Only kim1,kim2]
param([string[]]$Only)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$root = Split-Path $PSScriptRoot
$out = Join-Path $root 'web\audio\voice'
$lines = [IO.File]::ReadAllText((Join-Path $root 'web\data\lines.json'), [Text.Encoding]::UTF8) | ConvertFrom-Json
# 배역별: 음높이, 말하기 속도(-10~10)
$cast = @{
  narrator = @(0.93, 0); woman = @(1.04, 1); child = @(1.30, 2); old = @(0.72, -1); man = @(0.76, 3); soldier = @(0.74, 2)
  general  = @(0.68, 0); enemy = @(0.62, 1); nongae = @(1.0, -1)
}
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('jinju-voice-' + [guid]::NewGuid()); New-Item -ItemType Directory $tmp | Out-Null
$tts = New-Object System.Speech.Synthesis.SpeechSynthesizer
$tts.SelectVoice('Microsoft Heami Desktop')
foreach ($p in $lines.PSObject.Properties) {
  if ($Only -and $Only -notcontains $p.Name) { continue }
  $c = $cast[$p.Value.voice]; $wav = Join-Path $tmp "$($p.Name).wav"
  $tts.Rate = $c[1]; $tts.SetOutputToWaveFile($wav); $tts.Speak($p.Value.text); $tts.SetOutputToNull()
  $pitch = $c[0].ToString([Globalization.CultureInfo]::InvariantCulture)
  & ffmpeg -hide_banner -loglevel error -y -i $wav -af "silenceremove=start_periods=1:start_threshold=-50dB,rubberband=pitch=$($pitch),loudnorm=I=-17:TP=-2,aresample=24000" -ac 1 -b:a 56k (Join-Path $out "$($p.Name).mp3")
  if ($LASTEXITCODE) { throw "$($p.Name) 변환 실패" }
}
$tts.Dispose(); Remove-Item -Recurse -Force $tmp
"완료: $((Get-ChildItem $out -Filter *.mp3).Count)개"
