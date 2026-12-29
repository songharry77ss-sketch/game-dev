# PowerShell 7. Compare the project's original art and imported media with the
# recorded set. Run with -WriteInventory only after reviewing the new sources.
param([switch]$WriteInventory)
$ErrorActionPreference='Stop'
$root=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$file=Join-Path $root 'Design/Asset-SHA256.csv'
$records=foreach($dir in 'Art','Unity/Assets'){
    foreach($asset in Get-ChildItem -LiteralPath (Join-Path $root $dir) -Recurse -File){
        if($asset.Extension -notmatch '^\.(png|jpe?g|svg|webp|tga|bmp|gif|hdr|exr|psd|tiff?|dds|bytes|ttf|otf|woff2?|mp3|ogg|wav|flac|aiff?|m4a|mp4|mov|webm|avi|fbx|glb|gltf|obj|blend|dae|3ds|unitypackage)$'){continue}
        if(($asset.Attributes -band [IO.FileAttributes]::ReparsePoint) -or !$asset.Length){throw "Review asset $($asset.Name)"}
        [pscustomobject]@{
            Path=[IO.Path]::GetRelativePath($root,$asset.FullName).Replace('\','/')
            Bytes=$asset.Length
            SHA256=(Get-FileHash -LiteralPath $asset.FullName -Algorithm SHA256).Hash
        }
    }
}
$records=@($records|Sort-Object Path -CaseSensitive -Culture 'en-US')
$digests=@{}
foreach($asset in $records){$digests[$asset.Path]=$asset.SHA256}
foreach($name in 'Shore.png','Wreck.png','Voyage.png'){
    if(!$digests["Art/$name"] -or $digests["Art/$name"] -ne $digests["Unity/Assets/Resources/Stills/$name"]){
        throw "Check source and Unity still $name"
    }
}
if($WriteInventory){$records | Export-Csv -LiteralPath $file -NoTypeInformation -Encoding utf8}
$reference=Import-Csv -LiteralPath $file
$changes=Compare-Object -ReferenceObject $reference -DifferenceObject $records -Property Path,Bytes,SHA256 -CaseSensitive
if($changes){
    $changes|Select-Object Path,Bytes,SideIndicator|Format-Table
    throw 'Source media changed. Review Design/Asset-Register.md before refreshing the inventory.'
}
$unique=@($records.SHA256|Sort-Object -Unique).Count
Write-Output "Source media verified | $($records.Count) files | $unique unique contents | 3 matching Unity stills"
