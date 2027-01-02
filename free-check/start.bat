@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node.js is not installed, or this window does not know it yet.
  echo   Install it from https://nodejs.org, restart the computer, and try again.
  echo.
  pause
  exit /b 1
)
title Free Check (leave this window open)
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:4330"
node server.mjs
echo.
echo   The app has stopped.
pause
