param(
  [switch]$IncludeE2E
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$venvPath = Join-Path $root ".venv"
$pythonExe = Join-Path $venvPath "Scripts\python.exe"
$frontendPath = Join-Path $root "frontend"

$env:PIP_CACHE_DIR = Join-Path $root ".pip-cache"
$env:npm_config_cache = Join-Path $root ".npm-cache"

$npm = (Get-Command npm.cmd -ErrorAction SilentlyContinue).Source
if (-not $npm) {
  $npm = (Get-Command npm -ErrorAction Stop).Source
}

if (-not (Test-Path $pythonExe)) {
  python -m venv $venvPath
}

& $pythonExe -m pip install -e "$root\backend[dev]"

Push-Location $frontendPath
try {
  if (-not (Test-Path "node_modules")) {
    & $npm ci
  }
  & $npm test
  & $npm run lint
  & $npm run build
  if ($IncludeE2E) {
    & $npm run test:e2e
  }
}
finally {
  Pop-Location
}

Push-Location (Join-Path $root "backend")
try {
  & $pythonExe -m pytest
}
finally {
  Pop-Location
}
