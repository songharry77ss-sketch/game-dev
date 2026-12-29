# Read-only comparison after Package, Promote and Press-Kit. Use the same
# candidate directory supplied to Package.ps1 to also compare the player.
param([string]$Game,[switch]$SkipPress)
$ErrorActionPreference='Stop'
$root=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$candidate=if($Game){(Resolve-Path -LiteralPath $Game).Path}
& (Join-Path $PSScriptRoot 'Asset-Check.ps1')
function Test-IthacaZip {
    param([string]$Archive,[string]$Prefix,[string]$Disk,[string[]]$Required,[switch]$Player)
    $zipPath=Join-Path $root $Archive
    $zip=[IO.Compression.ZipFile]::OpenRead($zipPath)
    $seen=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    $bytes=[long]0
    try{
        foreach($entry in $zip.Entries){
            $name=$entry.FullName
            if(!$name.StartsWith($Prefix,[StringComparison]::Ordinal)){throw "Unexpected root in $name"}
            $rel=$name.Substring($Prefix.Length)
            if(!$rel -or $rel -match '[:\\]|(^|/)\.{1,2}(/|$)|^/|//|/$' -or !$seen.Add($rel)){
                throw "Invalid or duplicate archive entry $name"
            }
            $path=Join-Path $Disk $rel
            $item=Get-Item -LiteralPath $path -Force
            if($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
                $item.Length -ne $entry.Length){throw "Unexpected file or length $path"}
            $stream=$entry.Open()
            try{$hash=(Get-FileHash -InputStream $stream -Algorithm SHA256).Hash}
            finally{$stream.Dispose()}
            if((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $hash){throw "Content changed $path"}
            if($Player){
                $guide=$rel -match '^(Guide/|Play-Guide\.html$|Play-KO\.txt$|Unity-Package-Notices\.txt$)'
                $origin=if($guide){Join-Path $root 'Design'}else{$candidate}
                if($origin -and (Get-FileHash -LiteralPath (Join-Path $origin $rel) -Algorithm SHA256).Hash -ne $hash){
                    throw "Windows file does not match input $rel"
                }
            }
            $bytes+=$entry.Length
        }
        foreach($name in $Required){
            if(!$seen.Contains($name)){throw "$Archive is missing $name"}
        }
        if($Player){
            foreach($file in Get-ChildItem -LiteralPath $Disk -File -Recurse -Force){
                $rel=[IO.Path]::GetRelativePath($Disk,$file.FullName).Replace('\','/')
                if(!$seen.Contains($rel)){throw "Unpackaged player file $rel"}
            }
        }
    }finally{$zip.Dispose()}
    $digest=(Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash
    Write-Output "$Archive | $($seen.Count) files | $bytes extracted bytes | SHA256 $digest"
}
Test-IthacaZip 'Ithaca-Windows-x64.zip' 'Ithaca/' (Join-Path $root 'Windows') @(
 'Ithaca.exe','UnityPlayer.dll','Ithaca_Data/Managed/Assembly-CSharp.dll','Ithaca_Data/level0',
 'Play-Guide.html','Guide/MouseParry.png','Guide/Leave.png','Guide/Chain.png','Guide/OneKnock.png','Guide/TurnBack.png','Unity-Package-Notices.txt') -Player
Test-IthacaZip 'Ithaca-3D-Source.zip' 'Ithaca/' $root @(
 'Design/QA.md','Design/Asset-Register.md','Design/Asset-SHA256.csv','Tests/Asset-Check.ps1','Unity/Assets/Scripts/Prologue.cs',
 'Unity/Assets/Scenes/Prologue.unity','Tests/Verify-Release.ps1','Troy-3D.html','Press/index.html')
if(!$SkipPress){
    Test-IthacaZip 'Ithaca-Press-KO.zip' 'Ithaca-Press/' (Join-Path $root 'Press') @(
     'index.html','Copy.html','Ithaca-Voyage.mp4','Ithaca-Voyage.ko.srt','Ithaca-Voyage.en.srt',
     'Ithaca-Parry.mp4','Ithaca-Signal-Short.mp4','Ithaca-Duel.mp4','Ithaca-Beach-Short.mp4','Ithaca-Helm.mp4',
     'Ithaca-Parry.gif','Ithaca-Parry-Guide.png','Ithaca-Chain-Guide.png','Ithaca-YouTube.png','Stills/Ithaca-10-Counter.png')
}
