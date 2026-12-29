# Validate the offline kit before replacing the local press archive.
# Start with the complete Press/ folder. The source zip omits compiled media.
$ErrorActionPreference='Stop'
Push-Location -LiteralPath (Join-Path $PSScriptRoot '..')
try {
    & node .\Press\Studio\Copy.cjs
    if($LASTEXITCODE){throw 'Failed to regenerate Copy.html from Copy-KO.md'}
    & node .\Tests\press-gallery.cjs
    if($LASTEXITCODE){throw 'Media page failed'}
    $source=(Resolve-Path -LiteralPath '.\Press').Path
    $docs=@('index.html','Ithaca-Voyage.mp4','Ithaca-Voyage.ko.srt','Ithaca-Voyage.en.srt','Copy.html','Ithaca-YouTube.png','Ithaca-Feed.png','Ithaca-Parry-Guide.png','Copy-KO.md','FleetMark.svg','Ithaca-Beach-Short.mp4','Ithaca-Signal-Short.mp4','Ithaca-Parry.mp4','Ithaca-Duel.mp4','Stills/Ithaca-01-Duel.png','Stills/Ithaca-02-Combat.png','Stills/Ithaca-03-Escort.png','Stills/Ithaca-04-Sail.png','Stills/Ithaca-05-Rescue.png','Stills/Ithaca-06-Cast.png','Stills/Ithaca-07-Parry.jpg','Stills/Ithaca-08-Riposte.jpg','Stills/Ithaca-09-Arrival.png','Stills/Ithaca-10-Counter.png')
    $docs+='Ithaca-Helm.mp4'
    $docs+='Ithaca-Chain-Guide.png'
    $docs+='Ithaca-Parry.gif'
    $partial=Join-Path $PWD.Path ('Press-Candidate-'+[guid]::NewGuid().ToString('N')+'.zip')
    $dest=Join-Path $PWD.Path 'Ithaca-Press-KO.zip'
    $target=[IO.Compression.ZipFile]::Open($partial,'Create')
    try{
    foreach($entry in $docs){
     $file=Get-Item -LiteralPath (Join-Path $source $entry)
     if($file.Length -le 0 -or ($file.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw $entry}
     [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($target,$file.FullName,'Ithaca-Press/'+$entry,'Fastest')
    }
    }finally{$target.Dispose()}
    $zip=[IO.Compression.ZipFile]::OpenRead($partial)
    try{
    foreach($entry in $docs){
     $local=Get-FileHash -LiteralPath (Join-Path $source $entry)
     $stream=$zip.GetEntry('Ithaca-Press/'+$entry).Open()
     try{if((Get-FileHash -InputStream $stream).Hash -ne $local.Hash){throw $entry}}finally{$stream.Dispose()}
    }
    Write-Output "Press kit verified $($docs.Count)"
    }finally{$zip.Dispose()}
    [IO.File]::Move($partial,$dest,$true)
    Get-Item -LiteralPath $dest |Select-Object Name,Length
    Get-Date -Format HH:mm:ss
} finally {
    Pop-Location
}
