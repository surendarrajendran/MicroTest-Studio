@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 24 LTS first. & pause & exit /b 1)
if not exist package-lock.json (echo Missing package-lock.json. Extract the entire ZIP. & pause & exit /b 1)
if not exist node_modules\playwright\cli.js (
 call npm ci --ignore-scripts --no-audit --no-fund
 if errorlevel 1 goto failed
)
echo Close other ShopMesh processes and do not run dashboard jobs during validation.
call npm run studio:test
if errorlevel 1 goto failed
call npm run studio:external
if errorlevel 1 goto failed
call npm run studio:external-evolution
if errorlevel 1 goto failed
call npm run studio:release-validation
if errorlevel 1 goto failed
call npm run studio:evaluate
if errorlevel 1 goto failed
call npm run studio:control
if errorlevel 1 goto failed
call npm run studio:release
if errorlevel 1 goto failed
echo All configured validation checks passed. Raw reports are in studio-results.
pause
exit /b 0
:failed
echo Validation stopped. Keep all existing reports and send the terminal output.
pause
exit /b 1
