# A half-speed single exchange, followed by the same clean duel at game speed.
# Every slow frame comes from a rendered frame. The sound follows the same cut.
param([Parameter(Mandatory)][string]$Frames)
$ErrorActionPreference='Stop'
if(Get-Process -Name ffmpeg,Unity,obs64,Ithaca -ErrorAction SilentlyContinue){throw 'Waiting for other capture'}
$dir=(Resolve-Path -LiteralPath $Frames).Path
$events=@(Get-Content -LiteralPath (Join-Path $dir 'contacts.txt'))
if($events.Count -ne 4){throw 'Four contact markers required'}
for($i=0;$i -lt 4;$i++){
    $row=$events[$i].Split(' ')
    if($row[1] -ne @('parry','riposte','parry','riposte')[$i] -or
        [Math]::Abs([int]$row[0]-@(117,175,255,312)[$i]) -gt 2 -or
        [int]$row[2] -lt 690 -or [int]$row[3] -gt 1198){throw "Recheck the timing or framing of $($events[$i])"}
}
$first=[int]($events[0].Split(' ')[0])-30
$live=[int]($events[3].Split(' ')[0])-294
foreach($i in $first,($first+119),$live,($live+359)){
    if(!(Test-Path -LiteralPath (Join-Path $dir ('duel-{0:D4}.jpg' -f $i)))){throw "Missing frame $i"}
}
$shortAudio=[int][Math]::Round($first*32000/60)
$liveAudio=[int][Math]::Round($live*32000/60)
$press=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../Press'))
[void][IO.Directory]::CreateDirectory($press)
$file=Join-Path $press ('Render-'+[guid]::NewGuid().ToString('N')+'.mp4')
Push-Location -LiteralPath $PSScriptRoot
try{
    $graph=@"
[0:v]trim=end_frame=120,setpts=PTS-STARTPTS,crop=608:1080:x='637+7*sin(n/19)':y=0[a];
[1:v]trim=end_frame=360,setpts=PTS-STARTPTS,crop=608:1080:x='635+142*(1-cos(PI*clip((n-30)/-31,0,1)))-67*(1-cos(PI*clip((n-322)/33,0,1)))':y=0,fps=30[b];
[a][b]concat=n=2:v=1:a=0,scale=720:1280:flags=lanczos:in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p,setsar=1,ass=Parry-Short.ass,fade=t=out:st=9.81:d=0.18[video];
[2:a]asplit=2[slow][fast];
[slow]atrim=start_sample=$($shortAudio):end_sample=$($shortAudio+64000),asetpts=PTS-STARTPTS,asetrate=16000,aresample=48000,afade=t=in:d=0.035,afade=t=out:st=3.93:d=0.07[sa];
[fast]atrim=start_sample=$($liveAudio):end_sample=$($liveAudio+192000),asetpts=PTS-STARTPTS,aresample=48000,afade=t=in:d=0.035,afade=t=out:st=5.72:d=0.28[fa];
[sa][fa]concat=n=2:v=0:a=1,acompressor=threshold=0.028:ratio=2.6:attack=4:release=180:makeup=2,loudnorm=I=-16:LRA=9:TP=-2,aresample=48000[sound]
"@
    $seq=Join-Path $dir 'duel-%04d.jpg'
    & ffmpeg.exe -hide_banner -loglevel error -filter_complex_threads 2 -threads 2 -framerate 30 -start_number $first -t 4 -i $seq -threads 2 -framerate 60 -start_number $live -t 6 -i $seq -f s16le -ar 32000 -ac 2 -i (Join-Path $dir 'duel.pcm') -filter_complex $graph -map '[video]' -map '[sound]' -r 30 -threads 2 -c:v libx264 -preset veryfast -crf 16 -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:a aac -b:a 160k -ar 48000 -movflags +faststart $file
    if($LASTEXITCODE){throw 'Encoding failed'}
    $data=(& ffprobe.exe -v error -show_entries stream=codec_name,width,height,channels,duration,nb_frames -of json $file|ConvertFrom-Json)
    $v=$data.streams[0]
    $a=$data.streams[1]
    if($LASTEXITCODE -or $v.width -ne 720 -or $v.height -ne 1280 -or [int]$v.nb_frames -ne 300 -or $a.channels -ne 2 -or [Math]::Abs([double]$a.duration-10) -gt .04){throw 'Review encoded file'}
    $data.streams|Format-Table
    [IO.File]::Move($file,(Join-Path $press 'Ithaca-Parry.mp4'),$true)
}finally{Pop-Location}
