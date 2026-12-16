@echo off
title Helix51 Molecular Biology Suite
echo ========================================================
echo 🧬 Starting Helix51 (100%% Offline Molecular Biology)
echo ========================================================
echo.
echo Verifying Node.js installation...
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo Error: Node.js was not found in your PATH.
    echo Please install Node.js from https://nodejs.org or enable it in PATH.
    pause
    exit /b 1
)

echo Starting Helix51 local server...
start http://127.0.0.1:8080
node server.js
pause
