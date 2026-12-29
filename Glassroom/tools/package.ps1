$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$archive = Join-Path $root 'MIRA-Windows.zip'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$files = @('MIRA.html','README.md','desktop/MIRA Desktop.exe','desktop/WebView2Loader.dll','desktop/Microsoft.Web.WebView2.Core.dll','desktop/Microsoft.Web.WebView2.Wpf.dll','desktop/WebView2-LICENSE.txt','desktop/WebView2-NOTICE.txt','desktop/README.md','assets/font-license.txt')
$stream = [IO.File]::Open($archive, [IO.FileMode]::Create)
$zip = [IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($relative in $files) {
        $source = Join-Path $root $relative
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$source,"MIRA/$relative",[IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
} finally {
    $zip.Dispose()
    $stream.Dispose()
}
$test = [IO.Compression.ZipFile]::OpenRead($archive)
try {
    foreach ($relative in $files) {
        $entry = $test.GetEntry("MIRA/$relative")
        $source = Join-Path $root $relative
        $inputFile = $entry.Open()
        try {
            if ((Get-FileHash -InputStream $inputFile).Hash -ne (Get-FileHash -LiteralPath $source).Hash) {
                throw "Archive verification failed for $relative"
            }
        } finally { $inputFile.Dispose() }
    }
    Write-Output "Verified $($test.Entries.Count) files in $archive"
} finally { $test.Dispose() }
