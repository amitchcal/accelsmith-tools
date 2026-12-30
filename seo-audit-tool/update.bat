@echo off
cd /d "%~dp0"
echo.
echo   Getting the newest version. Your sites and results in the folder "data" are not touched.
echo   Please close the app first (the window of start.bat).
echo.
git pull --ff-only
if errorlevel 1 (
  echo.
  echo   The update did not work. Nothing has been changed. Send a picture of this window.
  echo.
  pause
  exit /b 1
)
call npm.cmd install --omit=dev
echo.
echo   Ready. Start the app again with start.bat.
pause
