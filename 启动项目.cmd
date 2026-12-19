@echo off
cd /d "%~dp0"
if not exist node_modules\next\package.json call npm ci
if errorlevel 1 goto fail
call npm run build
if errorlevel 1 goto fail
call npm start
:fail
pause
