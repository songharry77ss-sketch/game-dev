# Use a completed RecordShield.ps1 take. The second exchange leaves both
# fighters in profile, with the first guard already down. No retiming or audio.
param([Parameter(Mandatory)][string]$Frames)
$ErrorActionPreference='Stop'
$dir=(Resolve-Path -LiteralPath $Frames).Path
$marker=Get-Item -LiteralPath (Join-Path $dir 'contacts.txt')
$events=@(Get-Content -LiteralPath $marker.FullName)
$expected=@(117,175,255,312)
$names=@('parry','riposte','parry','riposte')
if($events.Count -ne 4){throw 'Expected four contacts from RecordShield.ps1'}
$ticks=for($i=0;$i -lt 4;$i++){
    if(!($events[$i] -cmatch '^(\d+) (parry|riposte) (\d+) (\d+)$')){throw "Invalid contact $i"}
    if($Matches[2] -ne $names[$i] -or [Math]::Abs([int]$Matches[1]-$expected[$i]) -gt 2 -or
       [int]$Matches[3] -lt 690 -or [int]$Matches[4] -gt 1198){
        throw "Recheck contact, timing and framing of $($events[$i])"
    }
    [int]$Matches[1]
}

# Normally ticks 198..371, with contacts at 255 and 312. Keep every third
# original frame beginning at 198 so both impacts land on the 20 Hz grid.
$first=$ticks[2]-57
$count=174
$last=$first+$count-1
$files=@(Get-ChildItem -LiteralPath $dir -File -Filter 'duel-*.jpg' | Sort-Object Name)
if($files.Count -le $last -or $files.Count -gt 600){throw 'Incomplete or mixed shield take'}
for($i=0;$i -lt $files.Count;$i++){
    $frame=$files[$i]
    if($frame.Name -cne ('duel-{0:D4}.jpg' -f $i) -or $frame.Length -eq 0 -or
       ($frame.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
       ($i -gt 0 -and $frame.LastWriteTimeUtc -lt $files[$i-1].LastWriteTimeUtc) -or
       $frame.LastWriteTimeUtc -gt $marker.LastWriteTimeUtc){
        throw "Missing, replaced or out-of-sequence frame $i in $dir"
    }
}

$encoder=(Get-Command ffmpeg.exe -CommandType Application | Select-Object -First 1).Source
$probe=(Get-Command ffprobe.exe -CommandType Application | Select-Object -First 1).Source
$press=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../Press'))
[void][IO.Directory]::CreateDirectory($press)
$output=Join-Path $press 'Ithaca-Parry.gif'
$base=Join-Path $press ('Render-'+[guid]::NewGuid().ToString('N'))
$candidate=$base+'.gif'
$report=$base+'.json'
$errors=$base+'.log'
function Invoke-IthacaLoopTool([string]$Program,[string]$Options){
    if(Get-Process -Name Ithaca,Unity,obs64,ffmpeg,ffprobe -ErrorAction SilentlyContinue){
        throw 'Another game, editor, capture or media job is active.'
    }
    $job=Start-Process -FilePath $Program -ArgumentList $Options -WorkingDirectory $dir -WindowStyle Hidden -PassThru -Wait -RedirectStandardOutput $report -RedirectStandardError $errors
    if($job.ExitCode -ne 0){throw "$Program failed. $(Get-Content -LiteralPath $errors -Raw)"}
}

try{
    # Ordered dithering holds still on the background. If a busy take exceeds
    # the byte budget, reduce the palette first, preserving every output tick.
    foreach($colors in 256,160,112,80,48,32){
        $dither=if($colors -ge 160){'bayer:bayer_scale=4'}elseif($colors -ge 80){'bayer:bayer_scale=5'}else{'none'}
        $graph="[0:v]trim=end_frame=$count,select='not(mod(n,3))',fps=20:round=up,scale=640:-1:flags=lanczos:in_range=full:in_color_matrix=bt601,format=bgra,setsar=1,split[colors][frames];"
        $graph+="[colors]palettegen=max_colors=$($colors):stats_mode=full:reserve_transparent=1[map];"
        $graph+="[frames][map]paletteuse=dither=$($dither):diff_mode=rectangle[loop]"
        $options="-hide_banner -loglevel error -xerror -nostdin -y -threads 2 -filter_complex_threads 2 -f image2 -pattern_type sequence -framerate 60 -start_number $first -start_number_range 1 -t 2.9 -i duel-%04d.jpg"
        $options+=' -filter_complex "'+$graph+'" -map [loop] -an -frames:v 58 -threads 2 -loop 0 -final_delay 5 -gifflags +offsetting+transdiff "'+$candidate+'"'
        Invoke-IthacaLoopTool $encoder $options
        $bytes=(Get-Item -LiteralPath $candidate).Length
        if($bytes -le 5MB){break}
    }
    if($bytes -gt 5MB){throw "GIF exceeds 5 MiB ($bytes bytes)"}

    # Probe exactly one cycle and inspect the GIF loop extension separately.
    Invoke-IthacaLoopTool $probe ('-v error -ignore_loop 1 -show_frames -show_entries stream=codec_type,codec_name,width,height:frame=pts_time:format=duration -of json "'+$candidate+'"')
    $meta=Get-Content -LiteralPath $report -Raw | ConvertFrom-Json
    $video=$meta.streams[0]
    if($meta.streams.Count -ne 1 -or $video.codec_type -ne 'video' -or $video.codec_name -ne 'gif' -or
       $video.width -ne 640 -or $video.height -ne 360 -or $meta.frames.Count -ne 58 -or
       [Math]::Abs([double]$meta.format.duration-2.9) -gt .005){
        throw 'Expected 58 silent frames at 640x360 over 2.90 seconds'
    }
    for($i=0;$i -lt 58;$i++){
        if([Math]::Abs([double]$meta.frames[$i].pts_time-$i*.05) -gt .001){throw "Unexpected GIF timing at frame $i"}
    }
    $gif=[IO.File]::ReadAllBytes($candidate)
    $head=[Text.Encoding]::ASCII.GetString($gif,0,[Math]::Min(4096,$gif.Length))
    if(!$head.StartsWith('GIF89a') -or $gif[-1] -ne 0x3b -or
       $head -cnotmatch 'NETSCAPE2\.0\x03\x01\x00\x00\x00'){
        throw 'Missing GIF trailer or infinite playback extension'
    }
    foreach($source in (@($marker)+$files[$first..$last])){
        $current=Get-Item -LiteralPath $source.FullName
        if($source.Length -ne $current.Length -or $source.LastWriteTimeUtc -ne $current.LastWriteTimeUtc){
            throw "Source changed during encoding: $($source.Name)"
        }
    }
    if([IO.File]::Exists($output)){[IO.File]::Replace($candidate,$output,[NullString]::Value)}
    else{[IO.File]::Move($candidate,$output)}
    Write-Output "Verified $output | 60 Hz frames $first..$last | 640x360 | 20 fps | 2.90 s | infinite loop | $colors colors | $bytes bytes"
}finally{
    foreach($temp in $candidate,$report,$errors){
        if(Test-Path -LiteralPath $temp -PathType Leaf){Remove-Item -LiteralPath $temp -Force}
    }
}
