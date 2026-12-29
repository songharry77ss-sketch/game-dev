$ErrorActionPreference = 'Stop'
$simulation = Join-Path $PSScriptRoot '../Unity/Assets/Scripts/Duel.cs'
$tests = Join-Path $PSScriptRoot 'DuelTests.cs'
Add-Type -Path @($simulation, $tests)
[DuelTests]::Run()
