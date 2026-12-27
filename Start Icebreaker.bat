@echo off
title Icebreaker
if not exist "%~dp0app\start.ps1" (
  echo.
  echo   Unpack the zip first: right-click it, choose "Extract All", then start this file from the new folder.
  echo.
  pause
  exit /b 1
)
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0app\start.ps1" %*
if "%errorlevel%"=="0" exit /b 0
rem 3 means the message was already shown and read.
if "%errorlevel%"=="3" exit /b 3
pause
exit /b 1
