@echo off
REM RISKWISE launcher — uses the portable Node.js toolchain when available.
setlocal
if exist "%~dp0.tools\node-v22.14.0-win-x64\node.exe" (
  set "PATH=%~dp0.tools\node-v22.14.0-win-x64;%PATH%"
)
if not exist "%~dp0node_modules" (
  echo Installing dependencies...
  call npm.cmd install --no-audit --no-fund || goto :error
)
echo Starting RISKWISE on http://localhost:5173 ...
call npm.cmd run dev
goto :eof

:error
echo Failed to start RISKWISE.
exit /b 1
