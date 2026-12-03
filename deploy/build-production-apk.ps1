$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$gradle = Join-Path $projectRoot '.tools/gradle/gradle-8.10.2/bin/gradle.bat'
& $gradle -p $projectRoot :app:assembleDebug `
    '-PbackendHost=xianchang.online' `
    '-PbilldApiUrl=http://xianchang.online' `
    '-PsrsPlaybackUrl=http://xianchang.online' `
    '-PlivekitUrl=ws://xianchang.online/livekit' `
    '-PopenImApiUrl=http://xianchang.online/im-api' `
    '-PopenImWsUrl=ws://xianchang.online/im-ws' `
    '-PupdateUrl=http://xianchang.online/version.json' `
    '-PappVersionCode=2026112402' '-PappVersionName=0.1.0-server-20261124-2' --console=plain
if ($LASTEXITCODE -ne 0) { throw 'Android build failed.' }
$output = Join-Path $projectRoot '.local/releases'
New-Item -ItemType Directory -Path $output -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $projectRoot 'app/build/outputs/apk/debug/app-debug.apk') `
    -Destination (Join-Path $output 'live-server-2026112402.apk') -Force
Write-Output (Join-Path $output 'live-server-2026112402.apk')
