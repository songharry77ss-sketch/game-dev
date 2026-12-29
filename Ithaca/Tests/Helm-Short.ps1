# Continuous 30-second vertical edit, from cast-off to clear water. Only the
# verified take with all seven openings clear can carry the zero-help caption.
param([Parameter(Mandatory)][string]$Frames)
$ErrorActionPreference='Stop'
$raw=(Resolve-Path -LiteralPath $Frames).Path
$marks=Get-Content -LiteralPath (Join-Path $raw 'markers.txt')
$start=$end=-1
foreach($mark in $marks){
    if($mark -match '^(\d+) Sail$'){$start=[int]$Matches[1]}
    if($mark -match '^(\d+) Son$'){$end=[int]$Matches[1]}
}
if($start -lt 0 -or $end-$start -ne 900 -or ($marks -match 'Assist-')){throw 'Continuous unassisted take required'}
if(Get-Process -Name ffmpeg,obs64,Unity,Ithaca -ErrorAction SilentlyContinue){throw 'Another recording is active'}
Push-Location -LiteralPath $PSScriptRoot
try{
    $out=Join-Path $raw 'helm.mp4'
    $first=[int][Math]::Round(32000.0*$start/30)
    $last=$first+960000
    $video="trim=end_frame=900,setpts=PTS-STARTPTS,crop=506:900:547:0,scale=720:1280:flags=lanczos:in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p,setsar=1,ass=Helm-Short.ass,fade=t=out:st=29.80:d=0.20"
    $audio="atrim=start_sample=$first"+":end_sample=$last,asetpts=PTS-STARTPTS,acompressor=threshold=0.036:ratio=2.2:attack=8:release=180:makeup=2,loudnorm=I=-17:LRA=9:TP=-2.5,aresample=48000,afade=t=in:d=0.075,afade=t=out:st=29.58:d=0.42"
    $feed=@('-hide_banner','-loglevel','error','-y','-filter_threads','2','-threads','1','-framerate','30','-start_number',"$start",'-t','30','-i',(Join-Path $raw 'play-%04d.jpg'))
    & ffmpeg.exe @feed -f s16le -ar 32000 -ac 2 -i (Join-Path $raw 'play.pcm') -map 0:v -map 1:a -vf $video -af $audio -threads 2 -c:v libx264 -preset veryfast -crf 16 -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:a aac -b:a 160k -movflags +faststart $out
    if($LASTEXITCODE){throw 'Helm encoding failed'}
    $streams=(& ffprobe.exe -v error -show_entries stream=width,height,channels,duration,codec_name,nb_frames -of json $out|ConvertFrom-Json).streams
    $v=$streams[0]
    $a=$streams[1]
    if($LASTEXITCODE -or $v.width -ne 720 -or $v.height -ne 1280 -or [int]$v.nb_frames -ne 900 -or $a.channels -ne 2 -or [Math]::Abs(30-[double]$a.duration) -gt .03){throw 'Review clip'}
    $streams|Format-Table
    & ffmpeg.exe -v error -threads 1 -filter_threads 1 -i $out -vf 'fps=1,scale=168:298,tile=6x5:padding=2' -frames:v 1 -q:v 2 -y (Join-Path $raw 'helm-frames.jpg')
    if($LASTEXITCODE){throw 'Review sheet failed'}
    Copy-Item -LiteralPath $out -Destination '../Press/Ithaca-Helm.mp4'
}finally{Pop-Location}
