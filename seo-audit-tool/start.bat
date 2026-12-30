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
if not exist "node_modules\pdf-lib" (
  echo.
  echo   First start: getting the parts of the app. This takes a few minutes and needs the internet.
  echo.
  call npm.cmd install --omit=dev
  if errorlevel 1 (
    echo.
    echo   The parts could not be loaded. Check the internet connection and try again.
    echo.
    pause
    exit /b 1
  )
)
title Site Check (leave this window open)
set HOST=127.0.0.1
start "" /b cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:4320"
node server.mjs
echo.
echo   The app has stopped.
pause
