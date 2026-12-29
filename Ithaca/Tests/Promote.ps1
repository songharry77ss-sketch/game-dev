# Run in PowerShell 7 after Tests/Package.ps1. Smoke-test the contents of the
# actual archive before changing the local shortcut. Preserve the previous game.
param([int]$Width=1280,[int]$Height=720)
$ErrorActionPreference='Stop'
$base=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$live=Join-Path $base 'Windows'
$previous=Join-Path $base 'Previous'
$stamp=Get-Date -Format 'yyyyMMdd-HHmmss'
$stage=Join-Path $base ('Staged-'+$stamp)
$archive=Join-Path $previous ('Windows-'+$stamp)
function Test-GameDirectory([string]$target,[string]$inside){
    $canonical=[IO.Path]::GetFullPath($target)
    if([IO.Path]::GetDirectoryName($canonical) -ne $inside){throw "Unexpected target $canonical"}
    if(Test-Path -LiteralPath $canonical){
        $item=Get-Item -LiteralPath $canonical -Force
        if(!$item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw "Invalid folder $target"}
        if($item.FullName -ne $canonical){throw 'Path mismatch'}
    }
}
Test-GameDirectory $live $base
Test-GameDirectory $stage $base
Test-GameDirectory $previous $base
Test-GameDirectory $archive $previous
if((Test-Path -LiteralPath $stage) -or (Test-Path -LiteralPath $archive)){throw 'Output already exists'}
[void][IO.Directory]::CreateDirectory($stage)
$zip=[IO.Compression.ZipFile]::OpenRead((Join-Path $base 'Ithaca-Windows-x64.zip'))
try{
    foreach($entry in $zip.Entries){
        if(!$entry.FullName.StartsWith('Ithaca/') -or $entry.FullName.Contains(':')){throw 'Invalid entry'}
        $file=[IO.Path]::GetFullPath((Join-Path $stage $entry.FullName.Substring(7)))
        if(!$file.StartsWith($stage+'\',[StringComparison]::OrdinalIgnoreCase)){throw 'Invalid output path'}
        [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($file))
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$file,$false)
        if((Get-Item -LiteralPath $file).Length -ne $entry.Length){throw 'Length mismatch'}
    }
    Write-Output ("Extracted {0} player files" -f $zip.Entries.Count)
}finally{$zip.Dispose()}
& (Join-Path $PSScriptRoot 'WindowsPlayer.ps1') -Player (Join-Path $stage 'Ithaca.exe') -Width $Width -Height $Height
if(Get-Process -Name Ithaca -ErrorAction SilentlyContinue){throw "Game running. Validated copy is in $stage"}
if(Test-Path -LiteralPath $live){
    if(!(Test-Path -LiteralPath (Join-Path $live 'Ithaca_Data/Managed/Assembly-CSharp.dll'))){throw 'Unexpected Windows folder'}
    [void][IO.Directory]::CreateDirectory($previous)
    Test-GameDirectory $live $base
    Test-GameDirectory $archive $previous
    Move-Item -LiteralPath $live -Destination $archive
}
try{
    Test-GameDirectory $stage $base
    Test-GameDirectory $live $base
    Move-Item -LiteralPath $stage -Destination $live
}catch{
    if(!(Test-Path -LiteralPath $live) -and (Test-Path -LiteralPath $archive)){
        Test-GameDirectory $live $base
        Test-GameDirectory $archive $previous
        Move-Item -LiteralPath $archive -Destination $live
    }
    throw
}
Write-Output (Join-Path $live 'Ithaca.exe')
