# Unedited camera footage plus game audio and frame markers, for local editing.
param([string]$Player,[int]$Width=1600,[int]$Height=900)
$ErrorActionPreference='Stop'
if(!$Player){$Player=Join-Path $PSScriptRoot '../Windows/Ithaca.exe'}
$exe=(Resolve-Path -LiteralPath $Player).Path
if(Get-Process -Name Ithaca,Unity,ffmpeg,obs64 -ErrorAction SilentlyContinue){throw 'Another recording, game or editor is running'}
$log=Join-Path ([IO.Path]::GetTempPath()) ('Ithaca-Film-'+[guid]::NewGuid().ToString('N')+'.log')
Write-Output "Film log $log"
$opt="-ithacaSmoke -ithacaFilm -screen-fullscreen 0 -screen-width $Width -screen-height $Height -logFile "+'"'+$log+'"'
$job=Start-Process -FilePath $exe -ArgumentList $opt -WindowStyle Hidden -PassThru
if(!$job.WaitForExit(750000)){
    $job.Kill()
    throw "Recording timeout. See $log"
}
$shot=Select-String -Path $log -Pattern 'Ithaca FILM PASS \| (\d+) frames \| (\d+) sounds \| (.+)$'|Select-Object -First 1
if(!$shot -or $job.ExitCode -ne 0 -or (Select-String -LiteralPath $log -Pattern 'Exception:|Shader error|FILM FAIL' -Quiet)){throw "Film check failed. See $log"}
$dir=$shot.Matches[0].Groups[3].Value.Trim()
$count=[int]$shot.Matches[0].Groups[1].Value
$marks=Get-Content -LiteralPath (Join-Path $dir 'markers.txt')
$marks
foreach($name in 'Duel','Beach','Reply','Rescue','Promise','Escort','Cast','Sail','Son'){
    if(!($marks -match "^\d+ $name$")){throw "Missing $name"}
}
if((Get-ChildItem -LiteralPath $dir -Filter 'play-*.jpg').Count -ne $count -or (Get-Item -LiteralPath (Join-Path $dir 'play.pcm')).Length -lt [Math]::Floor(128000*$count/30)){throw 'Incomplete recording'}
Write-Output $shot.Line
