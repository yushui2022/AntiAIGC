param(
  [Parameter(ValueFromRemainingArguments = $true)]
  [string[]]$PlaywrightArgs
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$frontendPath = Join-Path $root "frontend"
$playwrightCli = Join-Path $frontendPath "node_modules\@playwright\test\cli.js"
$viteCli = Join-Path $frontendPath "node_modules\vite\bin\vite.js"
$serverUrl = "http://127.0.0.1:4173"
$serverProcess = $null
$startedServer = $false

function Test-E2EServer {
  try {
    Invoke-WebRequest -Uri $serverUrl -UseBasicParsing -TimeoutSec 1 | Out-Null
    return $true
  }
  catch {
    return $false
  }
}

if (-not (Test-Path $playwrightCli)) {
  throw "Frontend dependencies are missing. Run npm ci in the frontend directory first."
}

if (-not (Test-E2EServer)) {
  $serverProcess = Start-Process `
    -FilePath node `
    -ArgumentList $viteCli, "--host", "127.0.0.1", "--port", "4173" `
    -WorkingDirectory $frontendPath `
    -PassThru `
    -WindowStyle Hidden
  $startedServer = $true

  $ready = $false
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    Start-Sleep -Milliseconds 500
    if (Test-E2EServer) {
      $ready = $true
      break
    }
  }

  if (-not $ready) {
    if ($serverProcess -and -not $serverProcess.HasExited) {
      Stop-Process -Id $serverProcess.Id -Force
    }
    throw "Timed out waiting for the Vite E2E server at $serverUrl."
  }
}

$exitCode = 0
try {
  Push-Location $frontendPath
  try {
    & node $playwrightCli test @PlaywrightArgs
    $exitCode = $LASTEXITCODE
  }
  finally {
    Pop-Location
  }
}
finally {
  if ($startedServer -and $serverProcess -and -not $serverProcess.HasExited) {
    Stop-Process -Id $serverProcess.Id -Force
  }
}

exit $exitCode
