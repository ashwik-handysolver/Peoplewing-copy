@echo off
title PeopleWing demo
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js is not installed.
  echo Download the LTS version from https://nodejs.org , install it, then run this file again.
  echo.
  start https://nodejs.org
  pause
  exit /b 1
)

if not exist node_modules (
  echo Installing the app for the first time. This takes a few minutes...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo.
    echo Install failed. Check your internet connection and run this file again.
    pause
    exit /b 1
  )
)

echo.
echo Starting PeopleWing demo. Your browser will open in a moment.
echo Keep this window open while you use the demo. Close it to stop.
echo.
call npm run dev -- --open
pause
