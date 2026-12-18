@echo off
setlocal
cd /d "%~dp0"
where npm.cmd >nul 2>&1
if errorlevel 1 (
  echo Install Node.js LTS from https://nodejs.org and reopen this file.
  pause
  exit /b 1
)
set "FARM_URL=http://127.0.0.1:5173/"
call :checkServer
if not errorlevel 1 goto alreadyRunning
if not exist "node_modules\.bin\vite.cmd" (
  echo Installing dependencies. Internet access is required.
  call npm.cmd ci --no-fund --no-audit
  if errorlevel 1 goto failed
)
echo Keep this window open. Press Ctrl+C to stop.
call npm.cmd run dev -- --open
if not errorlevel 1 exit /b 0
call :checkServer
if errorlevel 1 goto failed
:alreadyRunning
echo The Farm Trainers is already running at %FARM_URL%
start "" "%FARM_URL%"
exit /b 0
:checkServer
node --input-type=module -e "try { const response = await fetch(process.env.FARM_URL, {redirect:'error',signal:AbortSignal.timeout(3000)}); const html = await response.text(); if (response.ok && html.includes('<title>The Farm Trainers</title>') && html.includes('/src/main.tsx')) process.exit(0) } catch {} process.exit(1)"
exit /b %errorlevel%
:failed
echo Check the error above. If port 5173 is busy, open http://127.0.0.1:5173 in your browser.
pause
exit /b 1
