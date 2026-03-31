param(
  [string]$BackendHost = "127.0.0.1",
  [int]$BackendPort = 8000
)

$root = Split-Path -Parent $PSScriptRoot
$venvPath = Join-Path $root ".venv"
$pythonExe = Join-Path $venvPath "Scripts\\python.exe"

if (-not (Test-Path $venvPath)) {
  Write-Host "Creating virtual environment..."
  python -m venv $venvPath
}

Write-Host "Installing backend dependencies..."
& $pythonExe -m pip install --upgrade pip
& $pythonExe -m pip install -e "$root\\backend[dev]"

Write-Host "Installing frontend dependencies..."
Push-Location "$root\\frontend"
if (-not (Test-Path "node_modules")) {
  npm install
}
Pop-Location

$backendCommand = "Set-Location '$root\\backend'; & '$pythonExe' -m uvicorn app.main:app --reload --host $BackendHost --port $BackendPort"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $backendCommand | Out-Null

Set-Location "$root\\frontend"
npm run dev -- --host

