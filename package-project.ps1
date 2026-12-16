# Package Helix51 for Transfer to Another Computer
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$zipPath = Join-Path (Split-Path -Parent $scriptDir) "Helix51-Transfer.zip"

Write-Host "=======================================================" -ForegroundColor Cyan
Write-Host "Packaging Helix51 for Transfer" -ForegroundColor Green
Write-Host "=======================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Compressing Helix51 project folder..." -ForegroundColor Yellow

Compress-Archive -Path "$scriptDir\*" -DestinationPath $zipPath -Force

Write-Host ""
Write-Host "Helix51 has been packaged successfully!" -ForegroundColor Green
Write-Host "Archive Location: $zipPath" -ForegroundColor Cyan
Write-Host ""
Write-Host "You can now copy this ZIP file to your USB drive, cloud storage, or AirDrop."
