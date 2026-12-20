@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 24 LTS first. & pause & exit /b 1)
if not exist package-lock.json (echo Missing package-lock.json. Extract the entire ZIP. & pause & exit /b 1)
if not exist node_modules\playwright\cli.js (
  call npm ci --ignore-scripts --no-audit --no-fund
  if errorlevel 1 (echo Install failed. Send the terminal output. & pause & exit /b 1)
)
echo Open http://127.0.0.1:8787 in your browser.
call npm run studio
pause
