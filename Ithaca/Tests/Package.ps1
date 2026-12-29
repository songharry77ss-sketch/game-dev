# Run after WindowsPlayer.ps1 from PowerShell 7. Keep caches and backup
# symbols outside both archives. Only ship the player files named below.
param([Parameter(Mandatory=$true)][string]$Game)
$ErrorActionPreference='Stop'
$base=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$gameRoot=(Resolve-Path -LiteralPath $Game).Path
function Write-IthacaArchive {
    param([string]$Root,[string]$FileName,[string[]]$Include,[string[]]$Expected)
    $partial=Join-Path $base ([guid]::NewGuid().ToString('N')+'.zip')
    $zip=[IO.Compression.ZipFile]::Open($partial,'Create')
    try {
        foreach($name in $Include) {
            $items=Get-ChildItem -LiteralPath (Join-Path $Root $name) -Recurse -File -Force
            foreach($item in $items) {
                $relative=[IO.Path]::GetRelativePath($Root,$item.FullName).Replace('\','/')
                if($relative.Contains('..') -or $relative -match '(?i)(\.env|\.pfx|\.pem|secrets|\.log$|\.keystore|\.privatekey|dontship|^library/|^usersettings/)'){throw $relative}
                [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$item.FullName,"Ithaca/"+$relative,'Optimal')
            }
        }
        if($FileName -eq 'Ithaca-Windows-x64.zip'){
            $guide=Join-Path $base 'Design/Guide'
            $screens=@(Get-ChildItem -LiteralPath $guide -File -Filter '*.png')
            if($screens.Count -ne 16){throw 'Incomplete play guide'}
            foreach($frame in $screens){
                [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$frame.FullName,('Ithaca/Guide/'+$frame.Name),'Fastest')
            }
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,(Join-Path $base 'Design/Play-Guide.html'),'Ithaca/Play-Guide.html','Optimal')
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,(Join-Path $base 'Design/Play-KO.txt'),'Ithaca/Play-KO.txt','Optimal')
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,(Join-Path $base 'Design/Unity-Package-Notices.txt'),'Ithaca/Unity-Package-Notices.txt','Optimal')
        }
    } finally {$zip.Dispose()}
    $check=[IO.Compression.ZipFile]::OpenRead($partial)
    try {
        foreach($k in $Expected) {
            $entry=$check.GetEntry('Ithaca/'+$k)
            if(!$entry -or $entry.Length -le 0){throw "Missing $k"}
            $stream=$entry.Open()
            try {$stream.CopyTo([IO.Stream]::Null)} finally {$stream.Dispose()}
        }
        Write-Output "Included $($check.Entries.Count) files"
    } finally {$check.Dispose()}
    $dest=Join-Path $base $FileName
    [IO.File]::Move($partial,$dest,$true)
    Get-Item -LiteralPath $dest | Format-Table Name,Length
}
$runtime=Get-ChildItem -LiteralPath $gameRoot -File | Where-Object {$_.Extension -in '.exe','.dll'} | ForEach-Object {$_.Name}
$dirs=Get-ChildItem -LiteralPath $gameRoot -Directory | Where-Object {$_.Name -in 'D3D12','MonoBleedingEdge','Ithaca_Data'} | ForEach-Object {$_.Name}
if(Test-Path -LiteralPath (Join-Path $base 'Unity/Library/PackageCache')){
    & (Join-Path $PSScriptRoot 'Package-Notices.ps1') -Verify
}
Write-IthacaArchive $gameRoot 'Ithaca-Windows-x64.zip' (@($dirs)+@($runtime)) @('Ithaca.exe','UnityPlayer.dll','Ithaca_Data/Managed/Assembly-CSharp.dll','Ithaca_Data/globalgamemanagers','Ithaca_Data/level0','Play-Guide.html','Guide/Title.png','Guide/MouseParry.png')
$src=@('Arena','Art','Design','Preview','Tests','Unity\Assets','Unity\ProjectSettings','Unity\Packages','Unity\README.md','Unity\.gitignore','README.md','Troy-3D.html','Ithaca.html','package.json','Install-Unity-and-Build.cmd')
# Finished videos and stills live in the separate press kit. Include the
# hand-authored gallery and its templates with the source for future shoots.
$src+=@('Press\Studio','Press\Copy-KO.md','Press\FleetMark.svg','Press\index.html')
Write-IthacaArchive $base 'Ithaca-3D-Source.zip' $src @('Unity/Assets/Scripts/Prologue.cs','Unity/Assets/Scenes/Prologue.unity','Unity/Assets/Settings/IthacaURP.asset','Unity/Assets/Resources/IthacaBronze.mat','Unity/Assets/Resources/Mariner.bytes','Unity/Packages/packages-lock.json','Tests/MarinerSurface.cs','Tests/Voyage-Captions.ps1','Press/Studio/Copy.cjs','Press/Copy-KO.md','Troy-3D.html','package.json','README.md')
