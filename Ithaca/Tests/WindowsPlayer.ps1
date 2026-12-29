param(
    [string]$Editor = "$env:ProgramFiles\Unity\Hub\Editor\6000.7.1f1\Editor\Unity.exe",
    [string]$Player,
    [switch]$VerifyOnly,
    [switch]$BuildOnly,
    [switch]$NormalCompilerPriority,
    [switch]$Portraits,
    [switch]$Hud,
    [int]$Width=1600,
    [int]$Height=900
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$project = Join-Path $root 'Unity'
$logHome = Join-Path $env:TEMP ('Ithaca-check-' + [guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($logHome)
Write-Output "Logs $logHome"
if (!$Player) {
    $Editor = (Resolve-Path -LiteralPath $Editor).Path
    $log = Join-Path $logHome 'Editor.log'
    $method = if ($VerifyOnly) {'Verify'} else {'Windows'}
    $switches = '-batchmode -quit -job-worker-count 4 -projectPath "' + $project + '" -executeMethod IthacaBuild.' + $method + ' -logFile "' + $log + '"'
    $job = Start-Process -FilePath $Editor -ArgumentList $switches -WindowStyle Hidden -PassThru
    # The editor can leave its service clients alive after a successful build.
    # Wait for this editor alone. Never signal a shared Hub or licensing client.
    if ($NormalCompilerPriority) {
        # An idle compiler under a busy machine can spend minutes waiting on
        # the first domain reload. Only normalize our editor's own helpers.
        $editorRoot=(Split-Path -Parent $Editor)+'\'
        while(!$job.WaitForExit(4500)) {
            $workers=Get-CimInstance Win32_Process -Filter "ParentProcessId=$($job.Id)" -ErrorAction SilentlyContinue
            foreach($worker in $workers) {
                if($worker.Name -notin 'dotnet.exe','Unity.ILPP.Runner.exe','bee_backend.exe','UnityShaderCompiler.exe'){continue}
                if(!$worker.ExecutablePath -or !$worker.ExecutablePath.StartsWith($editorRoot,[StringComparison]::OrdinalIgnoreCase)){continue}
                $child=Get-Process -Id $worker.ProcessId -ErrorAction SilentlyContinue
                if(!$child -or $job.HasExited){continue}
                try {
                    if($child.PriorityClass -eq 'BelowNormal' -and $child.Path -eq $worker.ExecutablePath){
                        $child.PriorityClass='Normal'
                    }
                }catch [System.InvalidOperationException] {}catch [System.ComponentModel.Win32Exception] {}
            }
        }
    }else{$job.WaitForExit()}
    if ($job.ExitCode -ne 0) {throw "Editor failed ($($job.ExitCode)). See $log"}
    if (!(Select-String -SimpleMatch 'combat and sailing validated.' -LiteralPath $log -Quiet)) {throw "Verification did not finish. See $log"}
    if ($VerifyOnly) {Write-Output 'Verification passed';return}
    $result = Select-String -Pattern 'Ithaca \| Build complete: (.+\.exe)' -LiteralPath $log | Select-Object -Last 1
    if (!$result) {throw "Missing build path. See $log"}
    $Player = $result.Matches[0].Groups[1].Value
}
$Player = (Resolve-Path -LiteralPath $Player).Path
Write-Output "Windows player $Player"
if ($BuildOnly) {return}
$log = Join-Path $logHome 'Player.log'
$switches = "-ithacaSmoke -screen-fullscreen 0 -screen-width $Width -screen-height $Height -logFile " + '"' + $log + '"'
if($Portraits){$switches+=' -ithacaFaces'}
if($Hud){$switches+=' -ithacaHUD'}
$job = Start-Process -FilePath $Player -ArgumentList $switches -WindowStyle Hidden -PassThru
if (!$job.WaitForExit(300000)) {
    # Limit termination to this script's own automated playback.
    $job.Kill()
    throw "Playback timeout. See $log"
}
Select-String -Pattern 'Ithaca (TEST|PASS|FAIL)' -LiteralPath $log | ForEach-Object { $_.Line }
if ($job.ExitCode -ne 0 -or !(Select-String -SimpleMatch 'Ithaca PASS' -LiteralPath $log -Quiet)) {throw "Playback failed. See $log"}
if($Hud -and !(Select-String -SimpleMatch 'Ithaca TEST | HUD frames' -LiteralPath $log -Quiet)){throw "Missing HUD pass"}
if (Select-String -Pattern 'Exception:|Shader error|Failed to create graphics device|not supported on this GPU' -LiteralPath $log -Quiet) {throw "Player runtime errors. See $log"}
