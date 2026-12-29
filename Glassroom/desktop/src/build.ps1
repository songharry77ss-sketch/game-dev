param([switch]$Check, [switch]$CheckGame)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$temp = Join-Path $root ".build"
$sdk = Join-Path $temp "WebView2"
$archive = Join-Path $temp "WebView2.zip"
$version = "1.0.4402.50"
$digest = "CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B"
$framework = Join-Path $env:WINDIR "Microsoft.NET\Framework64\v4.0.30319"
$compiler = Join-Path $framework "csc.exe"
if (-not (Test-Path -LiteralPath $temp)) {
    New-Item -Path $temp -ItemType Directory | Out-Null
}
if (-not (Test-Path -LiteralPath $archive)) {
    Invoke-WebRequest -UseBasicParsing -Uri "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile $archive
}
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $digest) {
    throw "WebView2 SDK digest mismatch"
}
if (-not (Test-Path -LiteralPath "$sdk/lib/net462/Microsoft.Web.WebView2.Wpf.dll")) {
    Expand-Archive -LiteralPath $archive -DestinationPath $sdk -Force
}
$runtime = @("Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.Wpf.dll")
foreach ($lib in $runtime) {
    Copy-Item -LiteralPath "$sdk/lib/net462/$lib" -Destination $root -Force
}
Copy-Item -LiteralPath "$sdk/runtimes/win-x64/native/WebView2Loader.dll" -Destination $root -Force
Copy-Item -LiteralPath "$sdk/LICENSE.txt" -Destination "$root\WebView2-LICENSE.txt" -Force
Copy-Item -LiteralPath "$sdk/NOTICE.txt" -Destination "$root\WebView2-NOTICE.txt" -Force

& $compiler /nologo /target:exe /reference:System.Drawing.dll "/out:$temp\IconBuilder.exe" "$PSScriptRoot\IconBuilder.cs"
if ($LASTEXITCODE -ne 0) { throw "Icon builder failed to compile" }
& "$temp\IconBuilder.exe" "$temp\MIRA.ico"
if ($LASTEXITCODE -ne 0) { throw "Icon builder failed" }
$refs = @(
    "/reference:$framework\WPF\WindowsBase.dll", "/reference:$framework\WPF\PresentationFramework.dll",
    "/reference:$framework\WPF\PresentationCore.dll", "/reference:System.Drawing.dll",
    "/reference:System.Windows.Forms.dll", "/reference:System.Xaml.dll"
)
foreach ($lib in $runtime) { $refs += "/reference:$root\$lib" }
$options = @("/nologo","/optimize+","/platform:x64","/codepage:65001","/win32icon:$temp\MIRA.ico")
& $compiler $options $refs /target:winexe "/out:$root\MIRA Desktop.exe" "$PSScriptRoot\Companion.cs"
if ($LASTEXITCODE -ne 0) { throw "Desktop build failed" }
if ($Check -or $CheckGame) {
    & $compiler $options $refs /target:exe /define:CHECK "/out:$root\Verify.exe" "$PSScriptRoot\Companion.cs" "$PSScriptRoot\Checks.cs"
    if ($LASTEXITCODE -ne 0) { throw "Check build failed" }
    try {
        if ($Check) {
            & "$root\Verify.exe"
            if ($LASTEXITCODE -ne 0) { throw "Desktop check failed" }
        }
        if ($CheckGame) {
            & "$root\Verify.exe" --game
            if ($LASTEXITCODE -ne 0) { throw "Game integration check failed" }
        }
    } finally {
        Remove-Item -LiteralPath "$root\Verify.exe" -Force
    }
}
