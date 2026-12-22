@echo off
setlocal
set "NODE_EXE="
where node >nul 2>&1
if not errorlevel 1 (
  set "NODE_EXE=node"
  set "ELECTRON_RUN_AS_NODE="
)
if not defined NODE_EXE if exist "%LOCALAPPDATA%\Programs\antigravity\Antigravity.exe" (
  set "NODE_EXE=%LOCALAPPDATA%\Programs\antigravity\Antigravity.exe"
  set "ELECTRON_RUN_AS_NODE=1"
)
if not defined NODE_EXE if exist "%ProgramFiles%\Antigravity\Antigravity.exe" (
  set "NODE_EXE=%ProgramFiles%\Antigravity\Antigravity.exe"
  set "ELECTRON_RUN_AS_NODE=1"
)
if not defined NODE_EXE exit /b 1
"%NODE_EXE%" "%~dp0server.cjs" %*
