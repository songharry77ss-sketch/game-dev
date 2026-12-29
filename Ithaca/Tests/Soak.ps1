param([string]$Player,[int]$Width=1600,[int]$Height=900,[switch]$Hud)
$ErrorActionPreference='Stop'
if(!$Player){$Player=Join-Path $PSScriptRoot '../Windows/Ithaca.exe'}
$exe=(Resolve-Path -LiteralPath $Player).Path
$log=Join-Path $env:TEMP ('Ithaca-soak-'+[guid]::NewGuid().ToString('N')+'.log')
Write-Output "Testing $exe"
Write-Output "Log $log"
$options="-ithacaSmoke -ithacaSoak -screen-fullscreen 0 -screen-width $Width -screen-height $Height -logFile "+'"'+$log+'"'
if($Hud){$options+=' -ithacaHUD'}
$job=Start-Process -FilePath $exe -ArgumentList $options -WindowStyle Hidden -PassThru
if(!$job.WaitForExit(660000)){
    $job.Kill()
    throw "Repeated playback timed out. See $log"
}
$lines=Select-String -LiteralPath $log -Pattern 'Ithaca (TEST|ROUND|SOAK|PACE)|Exception:|Shader error'
$lines|ForEach-Object {$_.Line}
if($Hud -and !($lines.Line -match 'Ithaca TEST . HUD frames [1-9]')){throw "Missing HUD. See $log"}
if($job.ExitCode -ne 0 -or !($lines.Line -match 'Ithaca SOAK PASS') -or ($lines.Line -match 'Exception:|Shader error')){throw "Soak check failed. See $log"}
