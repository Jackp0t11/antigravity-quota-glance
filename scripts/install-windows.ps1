$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$src = Join-Path $repoRoot 'plugin\quota-glance'
$dst = Join-Path $env:USERPROFILE '.gemini\config\plugins\quota-glance'

if (-not (Test-Path $src)) {
  throw "Plugin source folder not found: $src"
}

New-Item -ItemType Directory -Force -Path $dst | Out-Null
Copy-Item -Path (Join-Path $src '*') -Destination $dst -Recurse -Force

Write-Host "Installed Quota Glance to: $dst" -ForegroundColor Green
Write-Host "Make sure Antigravity Desktop is launched with --remote-debugging-port=0, then restart or enable the plugin."
