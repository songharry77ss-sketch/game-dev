# Local, interactive setup following Unity's official Windows CLI installation.
# Uses a previously downloaded, signed Editor installer. No policy changes.
param([switch]$CheckOnly)
$ErrorActionPreference='Stop'
$folder=Join-Path $env:ProgramFiles 'Unity\Hub\Editor\6000.7.1f1'
$editor=Join-Path $folder 'Editor\Unity.exe'
$installer=Join-Path $env:LOCALAPPDATA 'IthacaBuild\UnitySetup64-6000.7.1f1.exe'
if (!(Test-Path -LiteralPath $editor -PathType Leaf)) {
    if (!(Test-Path -LiteralPath $installer -PathType Leaf)) {
        throw 'Install Unity 6000.7.1f1 in Unity Hub first. The verified standalone installer was not found on this PC.'
    }
    Write-Host '[1/3] Checking Unity 6000.7.1f1 installer size, integrity and publisher...'
    if ((Get-Item -LiteralPath $installer).Length -ne 3878950480 -or
        (Get-FileHash -LiteralPath $installer -Algorithm MD5).Hash -ne '051829AD87DB4F208D7F07225248FD72') {
        throw 'Installer does not match the Unity release.'
    }
    $signature=Get-AuthenticodeSignature -LiteralPath $installer
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch '^CN=Unity Technologies SF,') {
        throw 'Installer publisher verification failed.'
    }
    if ($CheckOnly) {Write-Output 'Setup verification passed.';return}
    Write-Host '[2/3] Windows will ask for your approval for Unity Technologies SF.'
    $setup=Start-Process -FilePath $installer -ArgumentList ('/S /D='+$folder) -WindowStyle Hidden -PassThru
    $setup.WaitForExit()
    if ($setup.ExitCode -ne 0 -or !(Test-Path -LiteralPath $editor -PathType Leaf)) {
        throw 'Unity setup did not complete. Check that installation was approved.'
    }
}
if ($CheckOnly) {Write-Output 'Editor present.';return}
Write-Host '[3/3] Importing the project, building the game and playing the test route. This can take several minutes.'
& (Join-Path $PSScriptRoot 'WindowsPlayer.ps1') -Editor $editor
Write-Host 'Finished. Run Ithaca.exe inside the newest Builds\Windows-* folder.'
