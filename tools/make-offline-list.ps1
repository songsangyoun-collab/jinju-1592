# 오프라인 저장 목록(web/data/files.json)을 다시 만듭니다. web 폴더에 파일을 더하거나 지웠을 때 실행하세요.
$web = Join-Path (Split-Path $PSScriptRoot) 'web'
$skip = 'iwer|people\.html|qr\.html|qrcode|sw\.js|files\.json|LICENSE'
$list = @('./') + (Get-ChildItem $web -Recurse -File | ForEach-Object { $_.FullName.Substring($web.Length + 1).Replace('\', '/') } | Where-Object { $_ -notmatch $skip })
[IO.File]::WriteAllText((Join-Path $web 'data\files.json'), (ConvertTo-Json $list))
"$($list.Count)개 파일"
