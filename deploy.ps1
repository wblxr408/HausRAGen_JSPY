# =========================================================
#  HausRAGen Deployment Script
#  Supports local run and PM2 process management
#  Contains Python ML service and Node.js API service
# =========================================================
param(
    [ValidateSet("start", "stop", "restart", "status", "logs", "ml", "api", "all")]
    [string]$Action = "all"
)

$ErrorActionPreference = "Continue"
$PROJECT_ROOT = $PSScriptRoot

# ---- Color Definitions ----
function Write-Step($msg) { Write-Host "[*] $msg" -ForegroundColor Cyan }
function Write-Success($msg) { Write-Host "[+] $msg" -ForegroundColor Green }
function Write-Warn($msg) { Write-Host "[!] $msg" -ForegroundColor Yellow }
function Write-Fail($msg) { Write-Host "[x] $msg" -ForegroundColor Red }
function Write-Info($msg) { Write-Host "    $msg" -ForegroundColor Gray }

# ---- Banner ----
function Show-Banner {
    $bannerLines = @(
        '===============================================================',
        '===============================================================',
        '  _    _                 _____  ___   ____',
        ' | |  | |               | ___ \/ _ \ |  __ \',
        ' | |__| | __ _ _   _ ___| |_/ / /_\ \| |  \/  ___   _ __',
        ' |  __  |/ _` | | | / __|    /|  _  || | __  / _ \ | __  \',
        ' | |  | | (_| | |_| \__ \ |\ \| | | || |_\ \ |  __/| | | |',
        ' |_|  |_|\__,_|\__,_|___/_| \_\_| |_/ \____/  \___||_| |_|',
        '===============================================================',
        '==============================================================='
    )

    Write-Host ""
    foreach ($line in $bannerLines) {
        Write-Host $line -ForegroundColor Cyan
    }
    Write-Host "                         HausRAGen v3.0" -ForegroundColor Green
    Write-Host ""
}

# =========================================================
#  Check Dependencies
# =========================================================
function Test-Dependencies {
    Write-Step "Checking system dependencies..."

    # Check Node.js
    try {
        $nodeVersion = node --version 2>$null
        if ($nodeVersion) {
            Write-Success "Node.js: $nodeVersion"
        }
    } catch {
        Write-Warn "Node.js not found in PATH"
    }

    # Check Python
    try {
        $pythonVersion = python --version 2>$null
        if ($pythonVersion) {
            Write-Success "Python: $pythonVersion"
        }
    } catch {
        Write-Warn "Python not found in PATH"
    }

    # Check Conda
    try {
        $condaVersion = conda --version 2>$null
        if ($condaVersion) {
            Write-Success "Conda: $condaVersion"
        }
    } catch {
        Write-Warn "Conda not found in PATH"
    }

    # Check PM2
    try {
        $pm2Version = pm2 --version 2>$null
        if ($pm2Version) {
            Write-Success "PM2: v$pm2Version"
        }
    } catch {
        Write-Warn "PM2 not installed"
        Write-Info "Install: npm install -g pm2"
    }

    Write-Host ""
}

function Initialize-Environment {
    # Add npm global to PATH if needed
    $npmGlobal = "$env:APPDATA\npm"
    if ($env:PATH -notlike "*$npmGlobal*") {
        $env:PATH = "$npmGlobal;$env:PATH"
    }

    # Check and install PM2 if needed
    $pm2Path = "$npmGlobal\node_modules\pm2"
    if (-not (Test-Path $pm2Path)) {
        Write-Warn "PM2 not found, installing..."
        npm install -g pm2
        if ($LASTEXITCODE -ne 0) {
            Write-Fail "PM2 installation failed"
            return $false
        }
        Write-Success "PM2 installed successfully"
    }
    return $true
}

# =========================================================
#  Start All Services (Using PM2)
# =========================================================
function Start-All {
    Show-Banner

    # Setup environment
    if (-not (Initialize-Environment)) {
        return
    }

    Test-Dependencies
    Write-Step "Starting HausRAGen services..."

    # Check PM2 config
    $ecosystemFile = Join-Path $PROJECT_ROOT "ecosystem.config.js"
    if (-not (Test-Path $ecosystemFile)) {
        Write-Fail "ecosystem.config.js not found"
        return
    }
    Write-Success "Config file: ecosystem.config.js"

    # Start ML service (Python)
    Write-Step "Starting ML service (port 5001)..."
    conda activate used_pytorch
    & "$env:APPDATA\npm\pm2.cmd" start $ecosystemFile --only hausragen-ml
    if ($LASTEXITCODE -ne 0) {
        Write-Fail "ML service failed to start"
        return
    }
    Write-Success "ML service started"

    # Wait for ML service to start
    Write-Info "Waiting for ML model to load (30-60 seconds)..."
    Start-Sleep -Seconds 5

    # Start API service (Node.js)
    Write-Step "Starting API service (port 3003)..."
    & "$env:APPDATA\npm\pm2.cmd" start $ecosystemFile --only hausragen-backend
    if ($LASTEXITCODE -ne 0) {
        Write-Fail "API service failed to start"
        return
    }
    Write-Success "API service started"

    Write-Host ""
    Write-Host ("=" * 56)
    Write-Success "All services started!"
    Write-Host ""
    Write-Info "ML service:  http://localhost:5001"
        Write-Info "API service: http://localhost:3003"
        Write-Info "Frontend:    http://localhost:3003"
    Write-Host ""
    Write-Info "View logs:   .\deploy.ps1 -Action logs"
    Write-Info "View status: .\deploy.ps1 -Action status"
    Write-Host ""
}

# =========================================================
#  Stop All Services
# =========================================================
function Stop-All {
    Show-Banner
    if (-not (Initialize-Environment)) { return }
    Write-Step "Stopping HausRAGen services..."

    & "$env:APPDATA\npm\pm2.cmd" stop all
    Write-Success "All services stopped"
}

# =========================================================
#  Restart All Services
# =========================================================
function Restart-All {
    Show-Banner
    if (-not (Initialize-Environment)) { return }
    Write-Step "Restarting HausRAGen services..."

    & "$env:APPDATA\npm\pm2.cmd" restart all
    Write-Success "All services restarted"
}

# =========================================================
#  Show Service Status
# =========================================================
function Show-Status {
    Show-Banner
    if (-not (Initialize-Environment)) { return }
    Write-Step "Checking service status..."
    Write-Host ""

    & "$env:APPDATA\npm\pm2.cmd" status
    Write-Host ""
}

# =========================================================
#  Show Logs
# =========================================================
function Show-Logs {
    Show-Banner
    if (-not (Initialize-Environment)) { return }
    Write-Step "Viewing logs..."
    Write-Host ""

    $logChoice = Read-Host "View all logs (1), ML logs (2), API logs (3)?"
    switch ($logChoice) {
        "2" { & "$env:APPDATA\npm\pm2.cmd" logs hausragen-ml --lines 50 --nostream }
        "3" { & "$env:APPDATA\npm\pm2.cmd" logs hausragen-backend --lines 50 --nostream }
        default { & "$env:APPDATA\npm\pm2.cmd" logs --lines 50 --nostream }
    }
}

# =========================================================
#  ML Service Management
# =========================================================
function Manage-ML {
    Show-Banner
    if (-not (Initialize-Environment)) { return }
    Write-Step "ML Service Management..."
    Write-Host ""
    Write-Host "  1. Start ML service" -ForegroundColor Yellow
    Write-Host "  2. Stop ML service" -ForegroundColor Yellow
    Write-Host "  3. Restart ML service" -ForegroundColor Yellow
    Write-Host "  4. View ML logs" -ForegroundColor Yellow
    Write-Host ""

    $choice = Read-Host "Select action (1-4)"
    switch ($choice) {
        "1" {
            conda activate used_pytorch
            & "$env:APPDATA\npm\pm2.cmd" start ecosystem.config.js --only hausragen-ml
            Write-Success "ML service started"
        }
        "2" {
            & "$env:APPDATA\npm\pm2.cmd" stop hausragen-ml
            Write-Success "ML service stopped"
        }
        "3" {
            & "$env:APPDATA\npm\pm2.cmd" restart hausragen-ml
            Write-Success "ML service restarted"
        }
        "4" {
            & "$env:APPDATA\npm\pm2.cmd" logs hausragen-ml --lines 100 --nostream
        }
    }
}

# =========================================================
#  API Service Management
# =========================================================
function Manage-API {
    Show-Banner
    if (-not (Initialize-Environment)) { return }
    Write-Step "API Service Management..."
    Write-Host ""
    Write-Host "  1. Start API service" -ForegroundColor Yellow
    Write-Host "  2. Stop API service" -ForegroundColor Yellow
    Write-Host "  3. Restart API service" -ForegroundColor Yellow
    Write-Host "  4. View API logs" -ForegroundColor Yellow
    Write-Host ""

    $choice = Read-Host "Select action (1-4)"
    switch ($choice) {
        "1" {
            & "$env:APPDATA\npm\pm2.cmd" start ecosystem.config.js --only hausragen-backend
            Write-Success "API service started"
        }
        "2" {
            & "$env:APPDATA\npm\pm2.cmd" stop hausragen-backend
            Write-Success "API service stopped"
        }
        "3" {
            & "$env:APPDATA\npm\pm2.cmd" start $ecosystemFile --only hausragen-backend
            Write-Success "API service restarted"
        }
        "4" {
            & "$env:APPDATA\npm\pm2.cmd" logs hausragen-backend --lines 100 --nostream
        }
    }
}

# =========================================================
#  Main Entry
# =========================================================
Show-Banner

switch ($Action.ToLower()) {
    "start"   { Start-All }
    "stop"    { Stop-All }
    "restart" { Restart-All }
    "status"  { Show-Status }
    "logs"    { Show-Logs }
    "ml"      { Manage-ML }
    "api"     { Manage-API }
    "all"     { Start-All }
    "help"    {
        Write-Host "  Usage: .\deploy.ps1 -Action <mode>" -ForegroundColor White
        Write-Host ""
        Write-Host "  Supported modes:" -ForegroundColor Yellow
        Write-Host "    all     - Start all services (default)" -ForegroundColor Gray
        Write-Host "    start   - Start all services" -ForegroundColor Gray
        Write-Host "    stop    - Stop all services" -ForegroundColor Gray
        Write-Host "    restart - Restart all services" -ForegroundColor Gray
        Write-Host "    status  - View service status" -ForegroundColor Gray
        Write-Host "    logs    - View service logs" -ForegroundColor Gray
        Write-Host "    ml      - Manage ML service" -ForegroundColor Gray
        Write-Host "    api     - Manage API service" -ForegroundColor Gray
        Write-Host ""
        Write-Host "  Examples:" -ForegroundColor Yellow
        Write-Host "    .\deploy.ps1 -Action all" -ForegroundColor Gray
        Write-Host "    .\deploy.ps1 -Action status" -ForegroundColor Gray
        Write-Host "    .\deploy.ps1 -Action logs" -ForegroundColor Gray
        Write-Host ""
    }
}
