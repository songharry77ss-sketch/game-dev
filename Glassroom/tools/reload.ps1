# With no flags, only report the running project's window and HTML revision.
# After building and checking MIRA.html, use -Restart -ExpectedPid <reported ID>.
[CmdletBinding()]
param([switch]$Restart, [int]$ExpectedPid)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$launcher = Get-Item -LiteralPath (Join-Path $root 'desktop\MIRA Desktop.exe')
$game = Get-Item -LiteralPath (Join-Path $root 'MIRA.html')
$revision = (Get-FileHash -LiteralPath $game.FullName -Algorithm SHA256).Hash
$session = [System.Diagnostics.Process]::GetCurrentProcess().SessionId

# ShowInTaskbar=false means Process.MainWindowHandle can be zero. Inspect only
# windows belonging to threads of the selected process, including tray-hidden ones.
if (-not ('Glassroom.ReloadWindow' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
namespace Glassroom {
    public static class ReloadWindow {
        private delegate bool Visitor(IntPtr hwnd, IntPtr data);
        [DllImport("user32.dll")] private static extern bool EnumThreadWindows(int id, Visitor visit, IntPtr data);
        [DllImport("user32.dll")] private static extern int GetWindowThreadProcessId(IntPtr hwnd, out int pid);
        [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetClassName(IntPtr hwnd, StringBuilder text, int limit);
        [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetWindowText(IntPtr hwnd, StringBuilder text, int limit);
        [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hwnd);
        [DllImport("user32.dll", CharSet=CharSet.Unicode, SetLastError=true)] private static extern bool PostMessage(IntPtr hwnd, int msg, IntPtr wp, IntPtr lp);

        private static bool Matches(IntPtr hwnd, int target) {
            int pid;
            if (GetWindowThreadProcessId(hwnd, out pid) == 0 || pid != target) return false;
            var text = new StringBuilder(200);
            GetClassName(hwnd, text, text.Capacity);
            if (!text.ToString().StartsWith("HwndWrapper[MIRA Desktop.exe;;", StringComparison.Ordinal)) return false;
            GetWindowText(hwnd, text, text.Capacity);
            return text.ToString() == "\uBBF8\uB77C \u00B7 MIRA";
        }

        public static IntPtr[] Find(Process app) {
            var matches = new List<IntPtr>();
            foreach (ProcessThread thread in app.Threads) {
                EnumThreadWindows(thread.Id, delegate(IntPtr hwnd, IntPtr data) {
                    if (Matches(hwnd, app.Id)) matches.Add(hwnd);
                    return true;
                }, IntPtr.Zero);
            }
            return matches.ToArray();
        }

        public static void RequestClose(Process app, string path, IntPtr hwnd) {
            if (app.HasExited || !String.Equals(app.MainModule.FileName, path, StringComparison.OrdinalIgnoreCase)
                || !Matches(hwnd, app.Id)) throw new InvalidOperationException("MIRA instance changed.");
            const int WM_CLOSE = 0x0010;
            if (!PostMessage(hwnd, WM_CLOSE, IntPtr.Zero, IntPtr.Zero))
                throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
        }
    }
}
'@
}

$instances = @(Get-Process -Name 'MIRA Desktop' -ErrorAction SilentlyContinue |
    Where-Object { $_.SessionId -eq $session -and $_.Path -eq $launcher.FullName })
if ($instances.Count -ne 1) { throw 'Expected exactly one running MIRA Desktop from this project.' }
$app = $instances[0]
if ($ExpectedPid -and $app.Id -ne $ExpectedPid) { throw 'The active instance changed. Inspect it first.' }
$windows = [Glassroom.ReloadWindow]::Find($app)
if ($windows.Length -ne 1) { throw 'Could not identify a unique MIRA window.' }
[pscustomobject]@{
    Executable = $app.Path
    ProcessId = $app.Id
    Started = $app.StartTime
    Window = $windows[0]
    Visible = [Glassroom.ReloadWindow]::IsWindowVisible($windows[0])
    HtmlModified = $game.LastWriteTime
    HtmlSha256 = $revision
}
if (-not $Restart) { return }

# Allow the running game's periodic memory save to complete. Never manipulate
# the WebView2 data directory, kill the process, or close other applications.
Start-Sleep -Milliseconds 2500
if ((Get-FileHash -LiteralPath $game.FullName -Algorithm SHA256).Hash -ne $revision) {
    throw 'MIRA.html changed while preparing to reload. Finish the build first.'
}
[Glassroom.ReloadWindow]::RequestClose($app, $launcher.FullName, $windows[0])
if (-not $app.WaitForExit(15000)) { throw 'MIRA did not close within 15 seconds. No forced termination was attempted.' }

# Launch the interactive companion itself, with its usual profile and UI.
$next = Start-Process -FilePath $launcher.FullName -WorkingDirectory $launcher.DirectoryName -WindowStyle Normal -PassThru
$timer = [System.Diagnostics.Stopwatch]::StartNew()
while ($timer.Elapsed.TotalSeconds -lt 20) {
    if ($next.WaitForExit(300)) { throw "MIRA exited during startup. Exit code $($next.ExitCode)." }
    $next.Refresh()
    $opened = [Glassroom.ReloadWindow]::Find($next)
    if ($opened.Length -eq 1 -and [Glassroom.ReloadWindow]::IsWindowVisible($opened[0])) {
        if ($next.WaitForExit(2500)) { throw "MIRA exited while loading the game. Exit code $($next.ExitCode)." }
        if ([Glassroom.ReloadWindow]::IsWindowVisible($opened[0])) {
            Write-Output "MIRA Desktop reopened. PID $($next.Id), window $($opened[0])."
            return
        }
    }
}
throw 'MIRA started but its visible game window could not be verified.'
