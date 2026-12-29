@echo off
setlocal
echo ITHACA - Unity 6.7 LTS setup and Windows x64 build
powershell.exe -NoLogo -NoProfile -File "%~dp0Tests\InstallAndBuild.ps1"
if errorlevel 1 echo Setup or build did not complete. Please review the message above.
pause
endlocal
