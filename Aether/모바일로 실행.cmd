@echo off
chcp 65001 >nul
setlocal
title 에테르 섬 - 모바일 QR 코드
pushd "%~dp0" || exit /b 1
where.exe node.exe >nul 2>&1
if errorlevel 1 (
  echo 서버 실행에 Node.js가 필요합니다. https://nodejs.org/
  pause
  popd
  exit /b 1
)
if not exist ".\node_modules\qrcode\package.json" (
  echo QR 코드 패키지를 찾을 수 없습니다. 프로젝트 폴더에서 npm ci를 실행해 주세요.
  pause
  popd
  exit /b 1
)
node.exe ".\tools\open-island.mjs" --open --join
if errorlevel 1 pause
popd
endlocal
