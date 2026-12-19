@echo off
setlocal
title Update Dences Inventory
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-windows.ps1" -Rebuild
if errorlevel 1 (
  echo.
  echo Update failed. Keep this window open and share the error above.
  pause
  exit /b 1
)
