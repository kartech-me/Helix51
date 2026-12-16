@echo off
title Package Helix51 for Transfer
echo =======================================================
echo 📦 Packaging Helix51 for Transfer
echo =======================================================
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0package-project.ps1"
echo.
pause
