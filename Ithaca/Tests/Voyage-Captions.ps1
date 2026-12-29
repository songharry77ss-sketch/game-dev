# Build optional closed-caption tracks from the exact edit used by Voyage.ps1.
param([Parameter(Mandatory)][string]$Frames)
$ErrorActionPreference='Stop'
$source=Join-Path $Frames 'voyage.ass'
$press=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../Press'))
$lines=[Collections.Generic.List[object]]::new()
$gates=@()
foreach($line in Get-Content -LiteralPath $source){
    if($line -match '^Dialogue: 0,([0-9:.]+),([0-9:.]+),(\w+),.*?\}(.+)$'){
        $cue=[pscustomobject]@{
            begin=[int][TimeSpan]::Parse($Matches[1],[cultureinfo]::InvariantCulture).TotalMilliseconds
            end=[int][TimeSpan]::Parse($Matches[2],[cultureinfo]::InvariantCulture).TotalMilliseconds
            label=$Matches[3]
            body=$Matches[4]
        }
        if($cue.label -eq 'Gate'){$gates+=$cue}
        elseif($cue.label -in 'Spoken','Title'){$lines.Add($cue)}
    }
}
if($lines.Count -ne 9 -or $gates.Count -ne 7){throw 'Unexpected edit. Check the translation.'}
$en=@(
    'One oar left on the bench.',
    "Damon, our bow oarsman,|is still on the beach.",
    "There! A glint from Damon's shield.",
    "Two knocks. He's alive.",
    '[Damon] Do you still have my oar?',
    'You promised me the first stroke|on the way home.',
    '[Odysseus] Damon,|the bow seat is yours.',
    'Seven narrow passages.|Keep between the torches.',
    'Return to Ithaca|Prologue · The Last to Board'
)
$ko=@($lines|ForEach-Object body)
$ko[4]='[다몬] '+$ko[4]
$ko[6]='[오디세우스] '+$ko[6]
$ko[8]+='|프롤로그 · 마지막 승선자'
function Get-SubTime([int]$ms){
    return [TimeSpan]::FromMilliseconds($ms).ToString('hh\:mm\:ss\,fff')
}
foreach($lang in 'ko','en'){
    $track=[Text.StringBuilder]::new()
    $script:ordinal=0
    $script:prior=-1
    function Add-Cue([int]$start,[int]$finish,[string]$text){
        if($start -le $script:prior -or $finish-$start -lt 1000 -or !$text){throw "Invalid caption $text"}
        $script:ordinal++
        $script:prior=$finish
        [void]$track.AppendLine($script:ordinal.ToString())
        [void]$track.AppendLine("$(Get-SubTime $start) --> $(Get-SubTime $finish)")
        [void]$track.AppendLine($text.Replace('|',[Environment]::NewLine))
        [void]$track.AppendLine()
    }
    $copy=if($lang -eq 'en'){$en}else{$ko}
    for($i=0;$i -lt $lines.Count;$i++){
        if($i -eq 2 -and $lines[2].begin-$lines[1].end -gt 1900){
            $sfx=if($lang -eq 'en'){'[Steel clashes over the surf]'}else{'[파도 소리 사이로 칼이 부딪친다]'}
            Add-Cue ($lines[1].end+130) ($lines[2].begin-130) $sfx
        }
        if($i -eq 8){
            $sfx=if($lang -eq 'en'){'[Oars dip in unison]'}else{'[노가 일제히 물살을 가른다]'}
            Add-Cue $gates[2].begin $gates[2].end $sfx
        }
        Add-Cue $lines[$i].begin $lines[$i].end $copy[$i]
    }
    $dest=Join-Path $press "Ithaca-Voyage.$lang.srt"
    [IO.File]::WriteAllText($dest,$track.ToString(),[Text.UTF8Encoding]::new($false))
    Write-Output "$lang $script:ordinal captions to $script:prior ms"
}
