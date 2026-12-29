param(
    [string]$Player,
    [string]$Frames,
    [string]$Output = (Join-Path $PSScriptRoot '../Design/Duel-preview.mp4')
)
$ErrorActionPreference = 'Stop'
$ffmpeg = (Get-Command 'ffmpeg.exe' -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
if (-not $Frames) {
    if (-not $Player) {
        $build = Get-ChildItem -Path (Join-Path $PSScriptRoot '../Builds/Windows-*/Ithaca.exe') -File |
            Sort-Object FullName -Descending | Select-Object -First 1
        if (-not $build) { throw 'Specify -Player with a Windows build of Ithaca.exe.' }
        $Player = $build.FullName
    }
    $Player = (Resolve-Path -LiteralPath $Player).Path
    $log = Join-Path ([IO.Path]::GetTempPath()) ('Ithaca-Reel-' + [Guid]::NewGuid().ToString('N') + '.log')
    $playerArgs = '-ithacaSmoke -ithacaReel -screen-fullscreen 0 -screen-width 1280 -screen-height 720 -logFile "' + $log + '"'
    Write-Host "Capturing from $Player"
    Write-Host "Player log: $log"
    $process = Start-Process -FilePath $Player -ArgumentList $playerArgs -WindowStyle Hidden -PassThru -Wait
    $marker = Select-String -LiteralPath $log -Pattern 'Ithaca REEL PASS \| 300 frames \| \d+ contacts \| (.+)$' | Select-Object -Last 1
    if ($process.ExitCode -ne 0 -or -not $marker) { throw "Capture failed. Inspect $log" }
    $Frames = $marker.Matches[0].Groups[1].Value.Trim()
}
$Frames = (Resolve-Path -LiteralPath $Frames).Path
for ($i=0; $i -lt 300; $i++) {
    $path = Join-Path $Frames ('duel-{0:D4}.jpg' -f $i)
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "Missing frame $path" }
}
$Output = [IO.Path]::GetFullPath($Output)
[IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($Output)) | Out-Null
Write-Host "Encoding $Frames"
$pcm = Join-Path $Frames 'duel.pcm'
if ((Get-Item -LiteralPath $pcm).Length -ne 1280000) { throw "Expected a 10-second stereo PCM track: $pcm" }
& $ffmpeg -hide_banner -loglevel warning -y -framerate 30 -start_number 0 -i (Join-Path $Frames 'duel-%04d.jpg') -f s16le -ar 32000 -ac 2 -i $pcm -map 0:v:0 -map 1:a:0 -t 10 -c:v libx264 -preset veryfast -crf 16 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart $Output
if ($LASTEXITCODE -ne 0) { throw "FFmpeg exited with status $LASTEXITCODE" }
Get-Item -LiteralPath $Output
