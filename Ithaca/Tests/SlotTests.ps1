# PowerShell 7. Use an isolated temporary directory, never a player save path.
$ErrorActionPreference = 'Stop'
Add-Type -Path (Join-Path $PSScriptRoot '../Unity/Assets/Scripts/JourneySlot.cs')
$scratch = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$name = 'ithaca-slot-' + [Guid]::NewGuid().ToString('N')
$root = [IO.Path]::Combine($scratch, $name)
$checks = 0
function Confirm-JourneySlot([bool]$Condition, [string]$Label) {
    if (!$Condition) { throw "JourneySlot failed: $Label" }
    $script:checks++
}
function Read-JourneyBytes([string]$Path) {
    [Convert]::ToBase64String([IO.File]::ReadAllBytes($Path))
}

if (Test-Path -LiteralPath $root) { throw 'Temporary folder collision' }
[void][IO.Directory]::CreateDirectory($root)
try {
    $dir = Join-Path $root 'slot'
    $file = Join-Path $dir 'journey.sav'
    $bak = "$file.bak"
    $slot = [JourneySlot]::new($dir)
    Confirm-JourneySlot ($slot.Available -and !$slot.Reload() -and $slot.Stage -eq 0 -and !$slot.Veteran) 'empty'
    Confirm-JourneySlot (!$slot.Save(0,$true) -and !$slot.Save(6,$false) -and !(Test-Path -LiteralPath $file)) 'stage range'
    foreach ($level in 1..5) {
        $hard = ($level % 2) -eq 0
        Confirm-JourneySlot ($slot.Save($level,$hard) -and $slot.Stage -eq $level -and $slot.Veteran -eq $hard) "save $level"
        $copy = [JourneySlot]::new($dir)
        Confirm-JourneySlot ($copy.Available -and $copy.Stage -eq $level -and $copy.Veteran -eq $hard) "load $level"
        if ($level -gt 1) {
            Confirm-JourneySlot ((Read-JourneyBytes $bak) -eq $prior) "previous checkpoint $level"
        }
        $prior = Read-JourneyBytes $file
    }
    Confirm-JourneySlot (!$slot.Save(-1,$true) -and (Read-JourneyBytes $file) -eq $prior -and $slot.Stage -eq 5) 'invalid save does not touch progress'
    $older=[JourneySlot]::new($dir)
    Confirm-JourneySlot ($older.Advance(1,$true) -and $older.Stage -eq 5 -and !$older.Veteran) 'replay never erases completion'
    Confirm-JourneySlot ((Read-JourneyBytes $file) -eq $prior) 'replay keeps file intact'
    $secondDir=Join-Path $root 'parallel'
    $early=[JourneySlot]::new($secondDir)
    $late=[JourneySlot]::new($secondDir)
    Confirm-JourneySlot ($late.Advance(3,$true) -and $early.Advance(2,$false)) 'two profiles loaded before write'
    Confirm-JourneySlot ($early.Stage -eq 3 -and $early.Veteran -and $late.Reload() -and $late.Stage -eq 3) 'other launch cannot regress'
    $good = Read-JourneyBytes $bak
    $broken = [IO.File]::ReadAllBytes($file)
    $broken[5] = 3
    [IO.File]::WriteAllBytes($file,$broken)
    Confirm-JourneySlot ($slot.Reload() -and $slot.Stage -eq 4 -and $slot.Veteran) 'checksum fallback'
    Confirm-JourneySlot ($slot.Save(2,$false) -and (Read-JourneyBytes $bak) -eq $good) 'rewind and preserve valid backup'
    [IO.File]::Delete($file)
    Confirm-JourneySlot ($slot.Reload() -and $slot.Stage -eq 4 -and $slot.Save(3,$true)) 'recover missing primary'
    [IO.File]::WriteAllBytes($file,[byte[]](1,2))
    [IO.File]::WriteAllBytes($bak,[byte[]]::new(0))
    Confirm-JourneySlot (!$slot.Reload() -and $slot.Available -and $slot.Stage -eq 0 -and !$slot.Veteran) 'both damaged'
    Confirm-JourneySlot ($slot.Save(1,$false) -and $slot.Save(3,$true)) 'restart after corruption'

    foreach ($path in @($file,$bak)) {
        $old = [IO.File]::ReadAllBytes($path)
        $future = [byte[]]::new(32)
        $old.CopyTo($future,0)
        $future[4] = 2
        [IO.File]::WriteAllBytes($path,$future)
        $before = Read-JourneyBytes $file
        $previous = Read-JourneyBytes $bak
        Confirm-JourneySlot (!$slot.Save(1,$false) -and !$slot.Available) 'future format inserted after load'
        Confirm-JourneySlot (!$slot.Reload() -and !$slot.Available -and $slot.Stage -eq 0) 'future format detected'
        Confirm-JourneySlot ((Read-JourneyBytes $file) -eq $before -and (Read-JourneyBytes $bak) -eq $previous) 'future files untouched'
        [IO.File]::WriteAllBytes($path,$old)
        Confirm-JourneySlot ($slot.Reload() -and $slot.Available -and $slot.Stage -eq 3) 'retry after format restored'
    }

    $before = Read-JourneyBytes $file
    $previous = Read-JourneyBytes $bak
    $busy = [IO.File]::Open("$file.lock",'OpenOrCreate','ReadWrite','None')
    try {
        Confirm-JourneySlot (!$slot.Save(5,$false) -and !$slot.Available -and $slot.Stage -eq 3) 'busy slot'
    } finally { $busy.Dispose() }
    [void][IO.Directory]::CreateDirectory("$file.tmp")
    Confirm-JourneySlot (!$slot.Save(2,$false) -and !$slot.Available) 'cannot create staging file'
    [IO.Directory]::Delete("$file.tmp")
    Confirm-JourneySlot ((Read-JourneyBytes $file) -eq $before -and (Read-JourneyBytes $bak) -eq $previous) 'I/O failures leave both files intact'
    [IO.File]::WriteAllText("$file.tmp",'interrupted')
    Confirm-JourneySlot ($slot.Save(5,$true) -and $slot.Available -and !(Test-Path -LiteralPath "$file.tmp")) 'retry and clean stale write'
    $unusable = [JourneySlot]::new($file)
    Confirm-JourneySlot (!$unusable.Available -and !$unusable.Reload() -and !$unusable.Save(1,$false)) 'file as directory'
    Confirm-JourneySlot (![JourneySlot]::new('').Available) 'empty path'
    Write-Output "JourneySlot passed $checks checks."
}
finally {
    $resolved = (Resolve-Path -LiteralPath $root).Path
    if ($resolved -ne [IO.Path]::Combine($scratch,$name) -or $name -notmatch '^ithaca-slot-[a-f0-9]{32}$') {
        throw 'Unexpected temporary test path'
    }
    Remove-Item -LiteralPath $resolved -Recurse -Force
}
