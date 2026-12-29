using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Threading;
using Drawing = System.Drawing;

namespace Glassroom
{
    internal sealed partial class Companion
    {
        private readonly bool checkGame = Array.IndexOf(Environment.GetCommandLineArgs(), "--game") >= 0;

        [DllImport("user32.dll")] private static extern IntPtr WindowFromPoint(Drawing.Point point);
        [DllImport("user32.dll")] private static extern IntPtr GetAncestor(IntPtr hwnd, uint flags);
        [DllImport("user32.dll")] private static extern IntPtr GetCapture();

        private void StartWatchdog()
        {
            var timer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(18) };
            timer.Tick += delegate { timer.Stop(); Fail(new TimeoutException("No response from WebView2")); };
            timer.Start();
        }

        private string CreateProbe()
        {
            string path = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, ".build", "테스트 화면.html");
            File.WriteAllText(path, @"<!doctype html><style>
                body {margin:0;background:transparent}
                div {width:40px; height:40px; background:#bb92ec; border-radius:50%}
                </style><div></div>
                <script>
                  window.addEventListener('desktopgaze',e=>{if(e.detail.x===852)window.received=e.detail.x});
                </script>");
            return path;
        }

        private bool Hits(double x, double y)
        {
            Point local = view.PointToScreen(new Point(x, y));
            IntPtr h = WindowFromPoint(new Drawing.Point((int)local.X, (int)local.Y));
            return GetAncestor(h, 2) == new WindowInteropHelper(this).Handle;
        }

        private async void CheckWindow()
        {
            try
            {
                await Task.Delay(checkGame ? 2500 : 900);
                if (closed) return;
                Console.WriteLine(await view.ExecuteScriptAsync(
                    @"[innerWidth,innerHeight,devicePixelRatio,document.title,location.search,
                      getComputedStyle(document.body).backgroundColor,document.querySelectorAll('canvas').length]"));
                if (checkGame)
                {
                    int solid = 0;
                    for (int x = 0; x < 40; x++)
                        for (int y = 0; y < 25; y++)
                            if (Hits((x + .5) * view.ActualWidth / 40, (y + .5) * view.ActualHeight / 25))
                                solid++;
                    Console.WriteLine("Interactive pixels: " + solid + "/1000 samples");
                    if (solid == 0 || solid > 900)
                        throw new Exception("Check desktop transparency and character rendering");
                    string metrics = await view.ExecuteScriptAsync(@"(() => {
                      const quit = document.querySelector('#quit').getBoundingClientRect();
                      return [Math.round(quit.left + quit.width/2), Math.round(quit.top + quit.height/2)];
                    })()");
                    string[] button = metrics.Trim('[', ']').Split(',');
                    if (!Hits(Int32.Parse(button[0]), Int32.Parse(button[1])))
                        throw new Exception("Quit button has no native hit area");
                    string gl = await view.ExecuteScriptAsync(@"!!document.querySelector('#model').getContext('webgl')");
                    Console.WriteLine("WebGL active: " + gl);
                    const string value = "Number(document.querySelector('#amount').textContent)";
                    string before = await view.ExecuteScriptAsync(value);
                    await view.ExecuteScriptAsync("document.querySelector('[data-act=poke]').click()");
                    await Task.Delay(400);
                    string after = await view.ExecuteScriptAsync(value);
                    Console.WriteLine("Poke: " + before + " -> " + after);
                    if (before == after) throw new Exception("Poke had no effect");
                    await view.ExecuteScriptAsync("document.querySelector('#minimize').click()");
                    await Task.Delay(300);
                    if (await view.ExecuteScriptAsync("document.querySelector('#dock').offsetHeight") != "0")
                        throw new Exception("Dock failed to collapse");
                    await view.ExecuteScriptAsync("document.querySelector('#minimize').click()");
                    await Task.Delay(300);
                    if (await view.ExecuteScriptAsync("document.querySelector('#dock').offsetHeight") == "0")
                        throw new Exception("Dock failed to reopen");
                    Console.WriteLine("Dock collapse & restore OK.");
                    string errors = await view.ExecuteScriptAsync("window.probeErrors");
                    if (errors != "[]") throw new Exception("Page errors: " + errors);
                }
                else
                {
                    bool solid = Hits(20, 20), clear = Hits(110, 75);
                    Console.WriteLine("Direct window hit: drawn=" + solid + ", clear=" + clear);
                    if (!solid || clear) throw new Exception("Incorrect native alpha hit testing");
                    view.RaiseEvent(new MouseButtonEventArgs(Mouse.PrimaryDevice, Environment.TickCount, MouseButton.Left)
                        { RoutedEvent = PreviewMouseDownEvent });
                    bool captured = GetCapture() == new WindowInteropHelper(this).Handle;
                    view.RaiseEvent(new MouseButtonEventArgs(Mouse.PrimaryDevice, Environment.TickCount, MouseButton.Left)
                        { RoutedEvent = MouseUpEvent, Handled = true });
                    bool released = GetCapture() != new WindowInteropHelper(this).Handle;
                    Console.WriteLine("WPF mouse: capture=" + captured + ", release=" + released);
                    if (!captured || !released) throw new Exception("Mouse capture check failed");
                    view.CoreWebView2.PostWebMessageAsJson("{\"x\":852,\"y\":402}");
                    await Task.Delay(120);
                    if (await view.ExecuteScriptAsync("window.received") != "852")
                        throw new Exception("desktopgaze bridge did not deliver");
                }
                Console.WriteLine("Window check OK. Testing " + (checkGame ? "quit button." : "Escape key handler."));
                await view.ExecuteScriptAsync(checkGame ? "document.querySelector('#quit').click()"
                    : "window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
            }
            catch (Exception ex) { Fail(ex); }
        }
    }
}
