@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-windows.ps1" -InstallShortcut
if errorlevel 1 (
  pause
  exit /b 1
)
echo Desktop shortcut created. Double-click Start Dences on the desktop to open inventory.
pause
