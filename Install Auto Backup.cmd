@echo off
setlocal
title Dences Automatic Backup
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install-backup-schedule.ps1"
if errorlevel 1 (
  echo.
  echo Automatic backup setup failed. Keep this window open and share the error above.
  pause
  exit /b 1
)
echo.
echo Setup completed. You can close this window.
pause
