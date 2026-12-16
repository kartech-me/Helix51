# Helix51 Launcher for PowerShell
Write-Host "=======================================================" -ForegroundColor Cyan
Write-Host "🧬 Starting Helix51 (100% Offline Molecular Biology)" -ForegroundColor Green
Write-Host "=======================================================" -ForegroundColor Cyan
Write-Host ""

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "Error: Node.js was not found in your PATH." -ForegroundColor Red
    exit 1
}

Start-Process "http://127.0.0.1:8080"
node server.js
