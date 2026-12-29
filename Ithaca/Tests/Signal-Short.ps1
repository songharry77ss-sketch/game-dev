# A 15-second version made only from the game's live 3D camera and sound events.
param([Parameter(Mandatory)][string]$Frames)
$ErrorActionPreference='Stop'
$raw=(Resolve-Path -LiteralPath $Frames).Path
$mark=@{}
foreach($cue in Get-Content -LiteralPath (Join-Path $raw 'markers.txt')){
    if($cue -match '^(\d+) ([a-zA-Z]+)$'){$mark[$Matches[2]]=[int]$Matches[1]}
}
if($mark.Beach -lt 154 -or $mark.Promise-$mark.Reply -lt 106 -or $mark.Cast-$mark.Escort -lt 72 -or $mark.Sail-$mark.Cast -lt 28 -or $mark.Son-$mark.Sail -lt 189){throw "Unexpected take, check shot boundaries"}
if(Get-Process -Name ffmpeg,obs64,Unity,Ithaca -ErrorAction SilentlyContinue){throw 'Another recording is active'}
Push-Location -LiteralPath $PSScriptRoot
try{
    $press=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../Press'))
    [void][IO.Directory]::CreateDirectory($press)
    $file=Join-Path $press ('Render-'+[guid]::NewGuid().ToString('N')+'.mp4')
    $begin=@(48,($mark.Promise-106),$mark.Escort,($mark.Sail-28),($mark.Sail+49))
    $duration=@(104,106,72,28,140)
    $pan=@('511-17*cos(PI*clip(n/28,0,1))+14*sin(PI*clip((n-40)/52,0,1))',
           '84+126.5*(1-cos(PI*clip(n/17,0,1)))+164*(1-cos(PI*clip((n-31)/26,0,1)))-118*(1-cos(PI*clip((n-64)/24,0,1)))',
           '695-134*cos(PI*clip((n-10)/44,0,1))',
           '248+35*(1-cos(PI*clip(n/27,0,1)))',
           '543-34*sin(n*.039)')
    $feed=@('-hide_banner','-loglevel','error','-filter_complex_threads','2')
    $graph='[5:a]asplit=5[p0][p1][p2][p3][p4];'
    $inputs=''
    $culture=[Globalization.CultureInfo]::InvariantCulture
    for($i=0;$i -lt 5;$i++){
        $start=[int][Math]::Round($begin[$i]*(32000.0/30.0))
        $end=$start+[int]($duration[$i]*(32000.0/30.0))
        $length=($duration[$i]/30.0).ToString('F3',$culture)
        $fade=($duration[$i]/30.0-.04).ToString('F3',$culture)
        $feed+=@('-threads','1','-framerate','30','-start_number',"$($begin[$i])",'-t',$length,'-i',(Join-Path $raw 'play-%04d.jpg'))
        $graph+="[$i"+":v]trim=end_frame=$($duration[$i]),setpts=PTS-STARTPTS,crop=506:900:x='$($pan[$i])':y=0[v$i];"
        $graph+="[p$i]atrim=start_sample=$start"+":end_sample=$end,asetpts=PTS-STARTPTS,afade=t=in:d=0.018,afade=t=out:st=$fade"+":d=0.04[a$i];"
        $inputs+="[v$i][a$i]"
    }
    $graph+=$inputs+"concat=n=5:v=1:a=1[montage][mix];"
    $graph+="[montage]scale=720:1280:flags=lanczos:in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p,setsar=1,ass=Signal-Short.ass,fade=t=out:st=14.82:d=0.18[clip];"
    $graph+="[mix]acompressor=threshold=0.035:ratio=2.4:attack=5:release=200:makeup=2,loudnorm=I=-16:LRA=10:TP=-2.5,aresample=48000,afade=t=out:st=14.78:d=0.22[sound]"
    & ffmpeg.exe @feed -f s16le -ar 32000 -ac 2 -i (Join-Path $raw 'play.pcm') -filter_complex $graph -map '[clip]' -map '[sound]' -r 30 -threads 2 -c:v libx264 -preset veryfast -crf 16 -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:a aac -b:a 160k -ar 48000 -movflags +faststart $file
    if($LASTEXITCODE){throw 'Encoding failed'}
    $meta=(& ffprobe.exe -v error -show_entries stream=width,height,channels,duration,codec_name,nb_frames -of json $file|ConvertFrom-Json)
    $v=$meta.streams[0]
    $a=$meta.streams[1]
    if($LASTEXITCODE -or $v.width -ne 720 -or $v.height -ne 1280 -or [int]$v.nb_frames -ne 450 -or $a.channels -ne 2 -or [Math]::Abs(15-[double]$a.duration) -gt .03){throw 'Review clip'}
    $meta.streams|Format-Table
    [IO.File]::Move($file,(Join-Path $press 'Ithaca-Signal-Short.mp4'),$true)
}finally{Pop-Location}
