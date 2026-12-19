@echo off
setlocal
title Dences Inventory
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-windows.ps1"
if errorlevel 1 (
  echo.
  echo Dences could not start. Keep this window open and share the error above.
  pause
  exit /b 1
)
