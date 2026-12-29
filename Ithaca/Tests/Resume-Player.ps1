# Read an isolated save through freshly started copies of the Windows player.
param([string]$Player)
$ErrorActionPreference='Stop'
if(!$Player){$Player=Join-Path $PSScriptRoot '../Windows/Ithaca.exe'}
$exe=(Resolve-Path -LiteralPath $Player).Path
$token=[guid]::NewGuid().ToString('N')
$folder=Join-Path ([IO.Path]::GetTempPath()) ('Ithaca-resume-'+$token)
if(Test-Path -LiteralPath $folder){throw 'Slot already exists'}
[void][IO.Directory]::CreateDirectory($folder)
Write-Output "Temporary slot $folder"
foreach($stage in 0..5){
    if(Get-Process -Name 'Ithaca' -ErrorAction SilentlyContinue){throw 'Another player is running'}
    $log=Join-Path $folder ("boot-$stage.log")
    $argsForPlayer='-ithacaSmoke -ithacaJourney '+$token+' '+$stage+' -screen-fullscreen 0 -screen-width 1280 -screen-height 720 -logFile "'+$log+'"'
    $job=Start-Process -FilePath $exe -ArgumentList $argsForPlayer -WindowStyle Hidden -PassThru
    if(!$job.WaitForExit(240000)){
        $job.Kill()
        throw "Journey test timed out. See $log"
    }
    $results=Select-String -LiteralPath $log -Pattern 'Ithaca SAVE |Exception:|Shader error|Failed to create graphics device'
    $results|ForEach-Object {$_.Line}
    $target=[Math]::Min(5,$stage+1)
    if($job.ExitCode -ne 0 -or !($results.Line -match "Ithaca SAVE PASS . $stage -> $target ") -or ($results.Line -match 'Exception:|Shader error|Ithaca SAVE FAIL|Failed to create graphics device')){
        throw "Journey test failed. See $log"
    }
}
Write-Output 'Six launches verified, including replay after completion.'
