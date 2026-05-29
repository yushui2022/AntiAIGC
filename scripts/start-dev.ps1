param(
  [string]$BackendHost = "127.0.0.1",
  [int]$BackendPort = 8000
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$venvPath = Join-Path $root ".venv"
$pythonExe = Join-Path $venvPath "Scripts\\python.exe"
$frontendPath = Join-Path $root "frontend"

$env:PIP_CACHE_DIR = Join-Path $root ".pip-cache"
$env:npm_config_cache = Join-Path $root ".npm-cache"

$npm = (Get-Command npm.cmd -ErrorAction SilentlyContinue).Source
if (-not $npm) {
  $npm = (Get-Command npm -ErrorAction Stop).Source
}

function Start-HiddenProcess {
  param(
    [string]$FilePath,
    [string]$Arguments,
    [string]$WorkingDirectory
  )

  $processInfo = New-Object System.Diagnostics.ProcessStartInfo
  $processInfo.FileName = $FilePath
  $processInfo.Arguments = $Arguments
  $processInfo.WorkingDirectory = $WorkingDirectory
  $processInfo.UseShellExecute = $false
  $processInfo.CreateNoWindow = $true
  return [System.Diagnostics.Process]::Start($processInfo)
}

if (-not (Test-Path $venvPath)) {
  Write-Host "Creating virtual environment..."
  python -m venv $venvPath
}

Write-Host "Installing backend dependencies..."
& $pythonExe -m pip install --upgrade pip
& $pythonExe -m pip install -e "$root\\backend[dev]"

Write-Host "Installing frontend dependencies..."
Push-Location $frontendPath
if (-not (Test-Path "node_modules")) {
  & $npm ci
}
Pop-Location

$backendProcess = Start-HiddenProcess `
  -FilePath $pythonExe `
  -Arguments "-m uvicorn app.main:app --reload --host $BackendHost --port $BackendPort" `
  -WorkingDirectory (Join-Path $root "backend")
Write-Host "Backend started at http://${BackendHost}:$BackendPort (PID: $($backendProcess.Id))"

Set-Location $frontendPath
& $npm run dev -- --host

