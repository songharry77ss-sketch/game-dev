# Mirrors the notices provided with the Unity packages used by this build.
# Generate only from the versions selected by the project's lock file.
param([switch]$Verify)
$ErrorActionPreference='Stop'
$base=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$cache=Join-Path $base 'Unity/Library/PackageCache'
$manifest=Get-Content -Raw -LiteralPath (Join-Path $base 'Unity/Packages/packages-lock.json') | ConvertFrom-Json
$dest=Join-Path $base 'Design/Unity-Package-Notices.txt'
$packages=@('com.unity.collections','com.unity.inputsystem','com.unity.profiling.core','com.unity.render-pipelines.core','com.unity.render-pipelines.universal','com.unity.render-pipelines.universal-config','com.unity.shadergraph','com.unity.ugui')
$body=[Text.StringBuilder]::new()
[void]$body.AppendLine('RETURN TO ITHACA   /   Unity package notices')
[void]$body.AppendLine('The following notices apply to their respective components.')
$found=0
foreach($package in $packages){
    $version=$manifest.dependencies.$package.version
    if(!$version){throw "Unknown package $package"}
    $matched=@(Get-ChildItem -LiteralPath $cache -Directory -Filter ($package+'@*') |Where-Object {
        $meta=Get-Content -Raw -LiteralPath (Join-Path $_.FullName 'package.json')|ConvertFrom-Json
        $meta.name -eq $package -and $meta.version -eq $version
    })
    if($matched.Count -ne 1){throw "Run Unity's package import for $package $version"}
    $files=@(Get-ChildItem -LiteralPath $matched[0].FullName -File |Where-Object {$_.Name -match '^(LICEN[CS]E|THIRD[ _-]PARTY[ _-]NOTICES)\.(md|txt)$'}|Sort-Object Name)
    if(!$files.Count){throw "Check package notices for $package"}
    foreach($notice in $files){
        $original=[IO.File]::ReadAllText($notice.FullName)
        if([string]::IsNullOrWhiteSpace($original)){throw "Empty $package $($notice.Name)"}
        [void]$body.AppendLine()
        [void]$body.AppendLine("---- $package $version / $($notice.Name) ----")
        [void]$body.AppendLine()
        [void]$body.AppendLine($original)
        $found++
    }
}
if($Verify){
    if([IO.File]::ReadAllText($dest) -cne $body.ToString()){throw "Package notices are stale"}
}else{ [IO.File]::WriteAllText($dest,$body.ToString(),[Text.UTF8Encoding]::new($false)) }
Write-Output "$found notices in $($packages.Count) projects verified against packages-lock.json"
