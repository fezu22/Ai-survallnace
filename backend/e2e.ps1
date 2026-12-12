# backend/e2e.ps1
# End-to-end test for the JS backend.
# Usage: cd "D:\work\Apps\Ai Survillance\backend" ; .\e2e.ps1
# Requires: backend/.env filled in, Python in PATH (for mock_sender.py)

Set-StrictMode -Off
$ErrorActionPreference = "Stop"

$ROOT   = Split-Path $PSScriptRoot -Parent
$JSDIR  = $PSScriptRoot
$PORT   = 3001
$BASE   = "http://127.0.0.1:$PORT"

# ---------------------------------------------------------------------------
# 1. Start JS backend on port 3001
# ---------------------------------------------------------------------------
Write-Host "`n[1] Starting JS backend on port $PORT ..." -ForegroundColor Cyan
$env:PORT = $PORT
$nodeExe = (Get-Command node -ErrorAction Stop).Source
$logOut  = [System.IO.Path]::GetTempFileName()
$logErr  = [System.IO.Path]::GetTempFileName()
$server  = Start-Process -FilePath $nodeExe -ArgumentList "src/app.js" `
    -WorkingDirectory $JSDIR -PassThru -WindowStyle Hidden `
    -RedirectStandardOutput $logOut -RedirectStandardError $logErr

# Wait up to 10 s for the server to be ready
$ready = $false
for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Milliseconds 500
    try {
        $null = Invoke-WebRequest -Uri "$BASE/api/auth/login" -Method POST `
            -ContentType "application/json" -Body "{}" -ErrorAction SilentlyContinue
        $ready = $true; break
    } catch {
        # 400/401 means server is up
        if ($_.Exception.Response -ne $null) { $ready = $true; break }
    }
}
if (-not $ready) { Write-Host "Server did not start in time." -ForegroundColor Red; exit 1 }
Write-Host "  Server up (PID $($server.Id))." -ForegroundColor Green

# ---------------------------------------------------------------------------
# 2. Send 3 mock events via mock_sender.py
# ---------------------------------------------------------------------------
Write-Host "`n[2] Sending 3 mock events to JS backend ..." -ForegroundColor Cyan
$pyExe = "py"

$env:BASE_URL = $BASE
# DEVICE_KEY and CAMERA_ID must already be in .env or environment
# Load them from backend/.env if present
$envFile = "$JSDIR\.env"
if (Test-Path $envFile) {
    Get-Content $envFile | Where-Object { $_ -match '^\s*[A-Z_]+=\S' -and $_ -notmatch '^\s*#' } | ForEach-Object {
        $parts = $_ -split '=', 2
        if ($parts.Count -eq 2 -and $parts[1].Trim() -ne '') {
            [System.Environment]::SetEnvironmentVariable($parts[0].Trim(), $parts[1].Trim())
        }
    }
}

& $pyExe "$ROOT\mock\mock_sender.py" 3
if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne $null) {
    Write-Host "mock_sender.py failed (exit $LASTEXITCODE)" -ForegroundColor Red
}

# ---------------------------------------------------------------------------
# 3. Login as owner@demo.com and show /api/events
# ---------------------------------------------------------------------------
Write-Host "`n[3] Logging in as owner@demo.com ..." -ForegroundColor Cyan
$DEMO_PASS = if ($env:DEMO_PASSWORD) { $env:DEMO_PASSWORD } else { "demo1234" }
$loginBody = @{ email = "owner@demo.com"; password = $DEMO_PASS } | ConvertTo-Json
try {
    $loginResp = Invoke-RestMethod -Uri "$BASE/api/auth/login" -Method POST `
        -ContentType "application/json" -Body $loginBody
    $token = $loginResp.access
    Write-Host "  Login OK." -ForegroundColor Green
} catch {
    Write-Host "  Login FAILED: $_" -ForegroundColor Red
    $token = $null
}

if ($token) {
    $headers = @{ Authorization = "Bearer $token" }
    try {
        $evResp = Invoke-RestMethod -Uri "$BASE/api/events" -Headers $headers
        Write-Host "  /api/events count: $($evResp.count)" -ForegroundColor Green
        Write-Host "  Last 3 events:"
        $evResp.results | Select-Object -First 3 | ForEach-Object {
            Write-Host "    id=$($_.id.Substring(0,8))... type=$($_.type) status=$($_.status)"
        }
    } catch {
        Write-Host "  /api/events FAILED: $_" -ForegroundColor Red
    }
}

# ---------------------------------------------------------------------------
# 4. Decrypt check -- call /v1/edge/config and check rtsp_url is non-empty
# ---------------------------------------------------------------------------
Write-Host "`n[4] Decrypt check via /v1/edge/config ..." -ForegroundColor Cyan
$deviceKey = $env:DEVICE_KEY
if (-not $deviceKey) {
    Write-Host "  DEVICE_KEY not set in .env -- skipping decrypt check." -ForegroundColor Yellow
} else {
    try {
        $cfgResp = Invoke-RestMethod -Uri "$BASE/v1/edge/config" `
            -Headers @{ Authorization = "Bearer $deviceKey" }
        $cam = $cfgResp.cameras | Select-Object -First 1
        if ($cam -and $cam.rtsp_url -and $cam.rtsp_url.Length -gt 0) {
            Write-Host "  decrypt OK (rtsp_url present, not shown)" -ForegroundColor Green
        } elseif ($cam -and $cam.PSObject.Properties["rtsp_url"] -and $null -eq $cam.rtsp_url) {
            Write-Host "  SKIP: no camera URL configured" -ForegroundColor Yellow
        } else {
            Write-Host "  decrypt FAIL (rtsp_url empty or missing)" -ForegroundColor Red
        }
    } catch {
        Write-Host "  /v1/edge/config FAILED: $_" -ForegroundColor Red
    }
}

# ---------------------------------------------------------------------------
# 5. Stop the server
# ---------------------------------------------------------------------------
Write-Host "`n[5] Stopping server (PID $($server.Id)) ..." -ForegroundColor Cyan
try { Stop-Process -Id $server.Id -Force } catch {}
Write-Host "  Done." -ForegroundColor Green
Write-Host ""
