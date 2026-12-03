param(
    [string]$PublicOrigin = 'http://xianchang.online',
    [string]$MobileWebPath,
    [string]$OutputPath,
    [string]$BasePath = '/web/'
)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
if (-not $MobileWebPath) { $MobileWebPath = Join-Path $projectRoot 'mobile-web' }
if (-not $OutputPath) { $OutputPath = Join-Path $projectRoot '.local/public-web-build' }
$OutputPath = [IO.Path]::GetFullPath($OutputPath)
$origin = [uri]$PublicOrigin
if ($origin.Scheme -notin @('http', 'https') -or -not $origin.Host -or $origin.UserInfo) { throw 'PublicOrigin must be an HTTP(S) origin.' }
if ($BasePath -notmatch '^/([a-zA-Z0-9_-]+/)+$') { throw 'BasePath must be an absolute directory path, for example /web/.' }
$PublicOrigin = $origin.GetLeftPart([System.UriPartial]::Authority)
$settings = @{
    WEBCLIP_URL = "${PublicOrigin}${BasePath}?source=webclip"
    VITE_API_BASE = '/backend'
    VITE_MEDIA_BASE = '/media'
    VITE_SOCKET_BASE = $PublicOrigin
    VITE_LIVEKIT_URL = $PublicOrigin.Replace('https:', 'wss:').Replace('http:', 'ws:') + '/livekit'
    VITE_OPENIM_WS_URL = $PublicOrigin.Replace('https:', 'wss:').Replace('http:', 'ws:') + '/im-ws'
    VITE_OPENIM_API_URL = "${PublicOrigin}/im-api"
}
$previous = @{}
$previousLocation = Get-Location
try {
    foreach ($key in $settings.Keys) {
        $previous[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
        [Environment]::SetEnvironmentVariable($key, $settings[$key], 'Process')
    }
    Set-Location -LiteralPath $MobileWebPath
    & node scripts/generate-mobileconfig.mjs
    if ($LASTEXITCODE -ne 0) { throw 'WebClip generation failed.' }
    & node node_modules/vite/bin/vite.js build --base $BasePath --outDir $OutputPath
    if ($LASTEXITCODE -ne 0) { throw 'H5 build failed.' }
    $manifestFile = Join-Path $OutputPath 'site.webmanifest'
    $manifest = Get-Content -LiteralPath $manifestFile -Raw -Encoding UTF8 | ConvertFrom-Json
    $manifest.scope = $BasePath
    $manifest.start_url = "${BasePath}?source=pwa"
    foreach ($icon in $manifest.icons) { $icon.src = $BasePath.TrimEnd('/') + '/' + $icon.src.TrimStart('/') }
    [IO.File]::WriteAllText($manifestFile, ($manifest | ConvertTo-Json -Depth 10), [Text.UTF8Encoding]::new($false))
    Write-Output "Public H5 prepared: $OutputPath -> ${PublicOrigin}${BasePath}"
} finally {
    Set-Location -LiteralPath $previousLocation.Path
    foreach ($key in $previous.Keys) { [Environment]::SetEnvironmentVariable($key, $previous[$key], 'Process') }
}
