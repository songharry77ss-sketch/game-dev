# Record a real veteran duel for the vertical parry tutorial. Separate from
# frame timing checks. A failed, blocked or damaged run cannot be exported.
param([string]$Player)
$ErrorActionPreference='Stop'
if(!$Player){$Player=Join-Path $PSScriptRoot '../Windows/Ithaca.exe'}
$exe=(Resolve-Path -LiteralPath $Player).Path
if(Get-Process -Name Ithaca,Unity,ffmpeg,obs64 -ErrorAction SilentlyContinue){throw 'Another game, capture, or editor is running.'}
$log=Join-Path ([IO.Path]::GetTempPath()) ('Ithaca-Shield-'+[guid]::NewGuid().ToString('N')+'.log')
Write-Output "Shield log $log"
$opt='-ithacaSmoke -ithacaReel -ithacaShield -screen-fullscreen 0 -screen-width 1920 -screen-height 1080 -logFile "'+$log+'"'
$job=Start-Process -FilePath $exe -ArgumentList $opt -WindowStyle Hidden -PassThru
if(!$job.WaitForExit(300000)){
    $job.Kill()
    throw "Recording timeout. See $log"
}
$rows=Select-String -LiteralPath $log -Pattern 'Ithaca (SHIELD|REEL)|Exception:|Shader error'
$rows|Select-Object -First 12|ForEach-Object Line
$ok=Select-String -LiteralPath $log -Pattern 'Ithaca SHIELD PASS \| (\d+) frames \| 2 parries \| 2 ripostes \| (.+)$'|Select-Object -Last 1
if(!$ok -or $job.ExitCode -ne 0 -or ($rows.Line -match 'Exception:|Shader error|SHIELD FAIL')){throw "Shield check failed. See $log"}
$dir=$ok.Matches[0].Groups[2].Value.Trim()
$count=[int]$ok.Matches[0].Groups[1].Value
$marks=@(Get-Content -LiteralPath (Join-Path $dir 'contacts.txt'))
if($marks.Count -ne 4 -or (($marks|ForEach-Object {($_ -split ' ')[1]}) -join ',') -ne 'parry,riposte,parry,riposte'){throw 'Unexpected contacts'}
if((Get-ChildItem -LiteralPath $dir -Filter 'duel-*.jpg').Count -ne $count -or (Get-Item -LiteralPath (Join-Path $dir 'duel.pcm')).Length -lt [Math]::Floor(128000*$count/60)){throw 'Incomplete recording'}
Write-Output "Verified $count frames and two clean veteran counters at 60 Hz."
