# Exercise Unity virtual devices without touching a foreground window or user save.
param([string]$Player,[int]$Width=1280,[int]$Height=720,[switch]$Helm)
$ErrorActionPreference='Stop'
if(!$Player){$Player=Join-Path $PSScriptRoot '../Windows/Ithaca.exe'}
$exe=(Resolve-Path -LiteralPath $Player).Path
if(Get-Process -Name Ithaca,Unity,ffmpeg,obs64 -ErrorAction SilentlyContinue){throw "Another capture is running"}
$log=Join-Path $env:TEMP ('Ithaca-Controls-'+[guid]::NewGuid().ToString('N')+'.log')
Write-Output "Controls log $log"
$opts="-ithacaSmoke -ithacaControls -screen-fullscreen 0 -screen-width $Width -screen-height $Height -logFile "+'"'+$log+'"'
if($Helm){$opts+=' -ithacaHelm'}
$job=Start-Process -FilePath $exe -ArgumentList $opts -WindowStyle Hidden -PassThru
if(!$job.WaitForExit(180000)){
    $job.Kill()
    throw "Control test timed out. See $log"
}
$events=@(Select-String -LiteralPath $log -Pattern 'Ithaca (TEST|INPUT|HUD)|Exception:|Shader error|Failed to create graphics device'|ForEach-Object Line)
$events
if($job.ExitCode -ne 0 -or !($events -match 'Ithaca INPUT PASS') -or ($events -match 'Exception:|Shader error|Ithaca INPUT FAIL|Failed to create graphics device')){throw "Controls test failed. See $log"}
$review=($events -match 'Ithaca INPUT PASS')[0].Split('|')[-1].Trim()
foreach($frame in 'Title','Arrival','Reach','Chain','Reverse','Finisher','Leave','KeysMenu','PadMenu','Guard','PadParry','MouseParry','Chapters','Sail','TurnBack','OneKnock'){
    if((Get-Item -LiteralPath (Join-Path $review ($frame+'.png'))).Length -lt 8000){throw "Review empty HUD $frame"}
}
if(!($events -match 'Light chain 3/3 . 100 ms apart')){throw "Three quick taps failed. See $log"}
if($Helm -and !($events -match 'Helm 7/7 . no assists')){throw "Incomplete passage. See $log"}
if($Helm){
    foreach($name in 'LastReef','Clear','OpenSea','Home'){
        if((Get-Item -LiteralPath (Join-Path $review ($name+'.png'))).Length -lt 8000){throw "Review final passage $name"}
    }
}
Write-Output 'Menu and gameplay checks finished.'
