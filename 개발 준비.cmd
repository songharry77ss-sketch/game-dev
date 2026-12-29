@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
where.exe node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js 24 버전을 설치한 뒤 이 창을 닫고 다시 실행하세요. https://nodejs.org/
  popd
  pause
  exit /b 1
)
node.exe "setup.mjs"
set "result=%errorlevel%"
popd
if not "%~1"=="--no-pause" pause
exit /b %result%
