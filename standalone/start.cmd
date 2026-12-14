@echo off
cd /d "%~dp0"
"node_modules\electron\dist\electron.exe" "main.cjs"
exit /b %errorlevel%
