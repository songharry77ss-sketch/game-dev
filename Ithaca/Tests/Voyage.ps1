# Build a Korean subtitled, continuous in-game take from RecordJourney.ps1.
# This playthrough should cross all seven gates without Damon intervening.
param([Parameter(Mandatory)][string]$Frames)
$ErrorActionPreference='Stop'
$press=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../Press'))
[void][IO.Directory]::CreateDirectory($press)
if(Get-Process -Name ffmpeg,Ithaca,Unity,obs64 -ErrorAction SilentlyContinue){throw 'Another recording or editor is active'}
$names=@('Duel','Beach','Reply','Rescue','Promise','Escort','Cast','Sail','Son')
Push-Location -LiteralPath $Frames
try{
    $mark=@{}
    $line=0
    foreach($cue in Get-Content -LiteralPath markers.txt) {
        if($cue -notmatch '^([0-9]+) ([a-zA-Z]+)$' -or $names[$line] -ne $Matches[2]){throw "Unexpected scene $cue"}
        $mark[$Matches[2]]=[int]$Matches[1]
        $line++
    }
    if($line -ne $names.Count -or $mark.Duel -ne 0){throw 'Incomplete scenes'}
    $n=$mark.Son
    if((Get-ChildItem -Filter 'play-*.jpg').Count -ne $n -or [Math]::Abs($n-$mark.Sail-900) -gt 2){throw 'Invalid recording duration'}
    $cult=[Globalization.CultureInfo]::InvariantCulture
    function ConvertTo-CueTime([int]$frame){
        $cs=[int][Math]::Round($frame*(100/30))
        return ('0:{0:D2}:{1:D2}.{2:D2}' -f [int][Math]::Floor($cs/6000),[int][Math]::Floor(($cs%6000)/100),[int]($cs%100))
    }
    $subs=[Text.StringBuilder]::new()
    [void]$subs.AppendLine(@'
[Script Info]
Title: Ithaca - The Last to Board
ScriptType: v4.00+
PlayResX: 1600
PlayResY: 900
ScaledBorderAndShadow: yes
WrapStyle: 2
YCbCr Matrix: TV.709

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Spoken,Malgun Gothic,45,&H00F5FEFF,&H00F5FEFF,&HA0180D06,&H64100803,-1,0,0,0,100,100,0,0,1,2.8,3.5,2,36,36,66,1
Style: Name,Malgun Gothic,28,&H0096CEFF,&H0096CEFF,&HA0180D06,&H64100803,-1,0,0,0,100,100,5,0,1,2,2,2,36,36,122,1
Style: Gate,Malgun Gothic,29,&H00B7DDFF,&H00B7DDFF,&HA0180D06,&H64100803,-1,0,0,0,100,100,3,0,1,1.8,2,7,55,40,47,1
Style: Deck,Malgun Gothic,36,&H00A6D7FF,&H00A6D7FF,&HA0180D06,&H64100803,-1,0,0,0,100,100,6,0,1,2.3,3,8,36,36,221,1
Style: Title,Malgun Gothic,86,&H00F5FEFF,&H00F5FEFF,&HA0180D06,&H64100803,-1,0,0,0,100,100,3,0,1,2.8,4,8,36,36,111,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
'@)
    function Add-VoyageLine([int]$From,[int]$To,[string]$Style,[string]$Text){
        if($From -lt 0 -or $To -gt $n -or $To-$From -lt 25){throw "Unexpected cue time, $From to $To"}
        $begin=ConvertTo-CueTime $From
        $end=ConvertTo-CueTime $To
        [void]$subs.AppendLine("Dialogue: 0,$begin,$end,$Style,,0,0,0,,{\fad(150,180)}$Text")
    }
    Add-VoyageLine 4 94 Spoken '배에 노가 하나 남았다.'
    Add-VoyageLine 103 202 Spoken '맨 앞자리의 다몬이 아직 해변에 있다.'
    Add-VoyageLine ($mark.Beach+2) ($mark.Reply+2) Spoken '저기, 다몬의 방패가 반짝인다.'
    Add-VoyageLine ($mark.Reply+4) ($mark.Promise-1) Spoken '두 번. 살아 있다는 신호다.'
    Add-VoyageLine ($mark.Promise+2) ($mark.Escort-2) Name '다몬'
    Add-VoyageLine ($mark.Promise+2) ($mark.Escort-2) Spoken '“제 노는 아직 있습니까?”'
    Add-VoyageLine ($mark.Escort+2) ($mark.Sail-2) Spoken '“집에 갈 때는 제가 첫 노를 젓기로 했잖아요.”'
    $sea=$mark.Sail
    Add-VoyageLine ($sea+4) ($sea+107) Name '오디세우스'
    Add-VoyageLine ($sea+4) ($sea+107) Spoken '“다몬, 맨 앞자리는 네 거다.”'
    Add-VoyageLine ($sea+130) ($sea+242) Spoken '두 횃불 사이로, 일곱 물길을 지난다.'
    for($k=0;$k -lt 7;$k++){
        $start=$sea+120*($k+1)-65
        Add-VoyageLine $start ($start+77) Gate ('물길   {0:D2}  /  07' -f [int]($k+1))
    }
    Add-VoyageLine ($n-91) ($n-5) Title '이타카로의 귀환'
    Add-VoyageLine ($n-86) ($n-5) Deck '프롤로그   ·   마지막 승선자'
    [IO.File]::WriteAllText((Join-Path $PWD.Path 'voyage.ass'),$subs.ToString(),[Text.UTF8Encoding]::new($false))
    $file=Join-Path $press ('Render-'+[guid]::NewGuid().ToString('N')+'.mp4')
    $end=($n/30.0).ToString('F6',$cult)
    $fade=(($n-15)/30.0).ToString('F6',$cult)
    $filter="scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p,setsar=1,ass=voyage.ass,fade=t=out:st=$fade"+':d=0.5'
    # Keep the quieter oars intelligible after the louder melee.
    $audio="atrim=end=$end,acompressor=threshold=0.028:ratio=2.8:attack=5:release=200:makeup=2,loudnorm=I=-16:LRA=10:TP=-2,aresample=48000,afade=t=in:d=0.09,afade=t=out:st=$fade"+':d=0.5'
    & ffmpeg.exe -hide_banner -loglevel error -filter_threads 2 -threads 2 -framerate 30 -start_number 0 -i 'play-%04d.jpg' -f s16le -ar 32000 -ac 2 -i play.pcm -t $end -map 0:v:0 -map 1:a:0 -vf $filter -af $audio -c:v libx264 -threads 3 -preset veryfast -crf 17 -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:a aac -b:a 192k -ar 48000 -movflags +faststart $file
    if($LASTEXITCODE){throw 'Voyage encoding failed'}
    $meta=(& ffprobe.exe -v error -show_entries stream=codec_name,width,height,duration,nb_frames,channels,sample_rate -of json $file|ConvertFrom-Json)
    $v=$meta.streams[0]
    $a=$meta.streams[1]
    if($LASTEXITCODE -or [int]$v.nb_frames -ne $n -or $v.width -ne 1600 -or $v.height -ne 900 -or $a.channels -ne 2 -or [Math]::Abs([double]$a.duration-[double]$v.duration) -gt .05){throw 'Review video before publication'}
    $meta.streams|Format-Table
    [IO.File]::Move($file,(Join-Path $press 'Ithaca-Voyage.mp4'),$true)
    & (Join-Path $PSScriptRoot 'Voyage-Captions.ps1') -Frames $PWD.Path
}finally{Pop-Location}
