# Cut only the verified in-engine rehearsal. Source frames and timebase
# stay intact, including the game's captured stereo layers.
param([string]$InputVideo='Design/Duel-preview.mp4')
$ErrorActionPreference='Stop'
Push-Location -LiteralPath (Join-Path $PSScriptRoot '..')
try {
    $source=(Resolve-Path -LiteralPath $InputVideo).Path
    $probe=(& ffprobe.exe -v error -show_entries stream=width,height,codec_type,nb_frames -of json $source|ConvertFrom-Json)
    if($LASTEXITCODE -or $probe.streams[0].width -ne 1280 -or $probe.streams[0].height -ne 720 -or [int]$probe.streams[0].nb_frames -ne 300 -or $probe.streams[1].codec_type -ne 'audio'){throw "Unexpected reel format"}
    if(Get-Process -Name ffmpeg,obs64,Ithaca -ErrorAction SilentlyContinue){throw "Check concurrent recording before continuing"}
    [void][IO.Directory]::CreateDirectory((Join-Path $PWD.Path 'Press'))
    $temp=Join-Path $PWD.Path ('Press/Render-'+[guid]::NewGuid().ToString('N')+'.mp4')
    # Follow the move across the shoulder with a single continuous pan.
    $pan="428+78*(1+cos(PI*clip((n-15)/26,0,1)))+16*sin(PI*clip((n-175)/85,0,1))-40*(1-cos(PI*clip((n-270)/27,0,1)))"
    $filter="crop=404:720:x='$pan':y=0,scale=720:1280:flags=lanczos,setsar=1,ass=Tests/Beach-Short.ass,fade=t=out:st=9.83:d=0.17"
    & ffmpeg.exe -hide_banner -loglevel warning -filter_threads 2 -i $source -vf $filter -af 'loudnorm=I=-16:LRA=10:TP=-2,aresample=48000,afade=t=in:d=0.055,afade=t=out:st=9.7:d=0.3' -map 0:v:0 -map 0:a:0 -map_metadata -1 -threads 2 -c:v libx264 -preset veryfast -crf 17 -pix_fmt yuv420p -c:a aac -b:a 160k -ar 48000 -movflags +faststart $temp
    if($LASTEXITCODE){throw 'Encoding failed'}
    $clip=(& ffprobe.exe -v error -show_entries stream=codec_type,width,height,channels,duration,nb_frames -of json $temp|ConvertFrom-Json)
    if($LASTEXITCODE -or $clip.streams[0].width -ne 720 -or $clip.streams[0].height -ne 1280 -or [int]$clip.streams[0].nb_frames -ne 300 -or $clip.streams[1].channels -ne 2){throw "Unexpected encoded result"}
    [IO.File]::Move($temp,(Join-Path $PWD.Path 'Press/Ithaca-Beach-Short.mp4'),$true)
    $clip.streams|Format-Table
}finally {Pop-Location}
