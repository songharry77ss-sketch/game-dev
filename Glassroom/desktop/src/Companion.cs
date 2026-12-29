using System;
using System.IO;
using System.Threading;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Forms = System.Windows.Forms;
using Drawing = System.Drawing;

namespace Glassroom
{
    // Layered WPF windows route zero-alpha pixels to the windows underneath.
    // The composition control draws in that same surface, without a child HWND
    // covering the entire work area and intercepting input.
    internal sealed partial class Companion : Window
    {
        private readonly WebView2CompositionControl view = new WebView2CompositionControl();
        private readonly DispatcherTimer gaze = new DispatcherTimer();
        private readonly string game = Path.GetFullPath(
            Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "..", "MIRA.html"));
        private Forms.NotifyIcon tray;
        private Drawing.Icon icon;
        private bool closed;
        private Drawing.Point lastPoint = new Drawing.Point(int.MinValue, int.MinValue);

        [STAThread]
        private static int Main()
        {
            bool first;
#if CHECK
            const string instance = @"Local\Glassroom.Mira.Check";
#else
            const string instance = @"Local\Glassroom.Mira.Desktop";
#endif
            using (var lockFile = new Mutex(true, instance, out first))
            using (var reopen = new EventWaitHandle(false, EventResetMode.AutoReset, instance + ".Show"))
            {
                if (!first)
                {
                    reopen.Set();
                    return 0;
                }
                try
                {
                    var app = new Application();
                    var window = new Companion();
                    RegisteredWaitHandle listener = ThreadPool.RegisterWaitForSingleObject(reopen,
                        delegate { window.Dispatcher.BeginInvoke((Action)window.ShowGame); }, null, -1, false);
                    try { return app.Run(window); }
                    finally { listener.Unregister(null); }
                }
                catch (Exception ex)
                {
                    ReportError(ex);
                    return 1;
                }
            }
        }

        private Companion()
        {
            Title = "미라 · MIRA";
            WindowStyle = WindowStyle.None;
            ResizeMode = ResizeMode.NoResize;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            Topmost = true;
            ShowInTaskbar = false;
            ShowActivated = false;
            Position();
            view.DefaultBackgroundColor = Drawing.Color.FromArgb(0, 0, 0, 0);
            view.AllowExternalDrop = false;
            // Browser pointer capture alone cannot keep a fast drag on this
            // window once the cursor crosses into a transparent pixel.
            view.PreviewMouseDown += (s, args) => {
                if (args.ChangedButton == MouseButton.Left && args.StylusDevice == null)
                    Mouse.Capture(view, CaptureMode.SubTree);
            };
            view.AddHandler(MouseUpEvent, new MouseButtonEventHandler((s, args) => {
                if (args.ChangedButton == MouseButton.Left && view.IsMouseCaptured)
                    view.ReleaseMouseCapture();
            }), true);
            Content = view;
            Loaded += Initialize;
            Closed += Cleanup;
            SystemParameters.StaticPropertyChanged += ParametersChanged;
        }

        private void Position()
        {
            Rect area = SystemParameters.WorkArea;
#if CHECK
            if (!checkGame)
                area = new Rect(area.Right - 240, area.Bottom - 160, 240, 160);
#endif
            Left = area.Left;
            Top = area.Top;
            Width = area.Width;
            Height = area.Height;
        }

        private void ParametersChanged(object sender, System.ComponentModel.PropertyChangedEventArgs e)
        {
            if (e.PropertyName == "WorkArea")
                Dispatcher.BeginInvoke((Action)Position);
        }

        private void ShowGame()
        {
            if (closed) return;
            Show();
            Activate();
            if (view.CoreWebView2 != null)
            {
                view.CoreWebView2.IsMuted = false;
                gaze.Start();
            }
        }

        private void ToggleGame()
        {
            if (!IsVisible) { ShowGame(); return; }
            gaze.Stop();
            if (view.CoreWebView2 != null)
                view.CoreWebView2.IsMuted = true;
            Hide();
        }

        private void CreateTray()
        {
            icon = Drawing.Icon.ExtractAssociatedIcon(Forms.Application.ExecutablePath);
            var menu = new Forms.ContextMenuStrip();
            var toggle = menu.Items.Add("미라 숨기기", null, delegate { ToggleGame(); });
            menu.Opening += delegate { toggle.Text = IsVisible ? "미라 숨기기" : "미라 보이기"; };
            var pin = new Forms.ToolStripMenuItem("항상 위에 표시") { Checked = true, CheckOnClick = true };
            pin.CheckedChanged += delegate { Topmost = pin.Checked; };
            menu.Items.Add(pin);
            menu.Items.Add(new Forms.ToolStripSeparator());
            menu.Items.Add("종료", null, delegate { Close(); });
            tray = new Forms.NotifyIcon {
                Icon = icon, Text = "미라 · 더블클릭으로 숨기거나 보이기",
                ContextMenuStrip = menu, Visible = true
            };
            tray.DoubleClick += delegate { ToggleGame(); };
        }

        private async void Initialize(object sender, RoutedEventArgs e)
        {
            Loaded -= Initialize;
            try
            {
                CreateTray();
#if CHECK
                StartWatchdog();
                string data = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, ".build", "CheckData");
                string document = checkGame ? game : CreateProbe();
#else
                string data = Path.Combine(Environment.GetFolderPath(
                    Environment.SpecialFolder.LocalApplicationData), "Glassroom", "MIRA", "WebView2");
                string document = game;
#endif
                if (!File.Exists(document))
                    throw new FileNotFoundException("desktop 폴더 바로 위에 MIRA.html이 필요해요.", game);
                var environment = await CoreWebView2Environment.CreateAsync(null, data);
                if (closed) return;
                await view.EnsureCoreWebView2Async(environment);
                if (closed) return;
                CoreWebView2 browser = view.CoreWebView2;
                browser.Settings.AreDefaultContextMenusEnabled = false;
                browser.Settings.AreDevToolsEnabled = false;
                browser.Settings.AreBrowserAcceleratorKeysEnabled = false;
                browser.Settings.IsStatusBarEnabled = false;
                browser.Settings.IsZoomControlEnabled = false;
                browser.Settings.IsPinchZoomEnabled = false;
                browser.Settings.IsGeneralAutofillEnabled = false;
                browser.Settings.IsPasswordAutosaveEnabled = false;
                browser.Settings.AreHostObjectsAllowed = false;
                browser.NewWindowRequested += (s, args) => args.Handled = true;
                browser.PermissionRequested += (s, args) => args.State = CoreWebView2PermissionState.Deny;
                browser.DownloadStarting += (s, args) => args.Cancel = true;
                string target = new Uri(document).AbsoluteUri + "?desktop=1";
                browser.NavigationStarting += (s, args) => {
                    // Legacy .NET Framework includes the query in file:// LocalPath.
                    args.Cancel = !String.Equals(args.Uri, target, StringComparison.Ordinal);
                };
                browser.WebMessageReceived += (s, args) => {
                    if (args.WebMessageAsJson == "\"close\"")
                        Dispatcher.BeginInvoke((Action)Close);
                };
                browser.NavigationCompleted += NavigationFinished;
                browser.ProcessFailed += (s, args) => {
                    if (args.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited ||
                        args.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited)
                        Dispatcher.BeginInvoke((Action)delegate { Fail(new Exception("게임 화면이 종료됐어요. 다시 실행해 주세요.")); });
                };
#if CHECK
                browser.IsMuted = true;
                await browser.AddScriptToExecuteOnDocumentCreatedAsync(@"
                    window.probeErrors=[];
                    window.addEventListener('error', e => window.probeErrors.push(e.message));
                    window.addEventListener('unhandledrejection', e => window.probeErrors.push(String(e.reason)));
                ");
#endif
                await browser.AddScriptToExecuteOnDocumentCreatedAsync(@"
                    if (window === window.top) {
                      chrome.webview.addEventListener('message', e => {
                        window.dispatchEvent(new CustomEvent('desktopgaze', {detail: e.data}));
                      });
                      window.addEventListener('keydown', e => {
                        if (e.key !== 'Escape' || e.repeat || e.isComposing || document.querySelector('dialog[open]')) return;
                        if (e.target.matches?.('input, textarea, [contenteditable=true]')) {
                          e.target.blur();
                          return;
                        }
                        setTimeout(() => {
                          if (!e.defaultPrevented) chrome.webview.postMessage('close');
                        }, 0);
                      });
                    }
                ");
                if (closed) return;
                browser.Navigate(target);
            }
            catch (Exception ex) { Fail(ex); }
        }

        private void NavigationFinished(object sender, CoreWebView2NavigationCompletedEventArgs e)
        {
            if (closed) return;
            if (!e.IsSuccess) { Fail(new Exception(e.WebErrorStatus.ToString())); return; }
            gaze.Interval = TimeSpan.FromMilliseconds(33);
            gaze.Tick += TrackCursor;
            if (IsVisible) gaze.Start();
#if CHECK
            CheckWindow();
#endif
        }

        private void TrackCursor(object sender, EventArgs e)
        {
            // The transparent areas intentionally receive no browser mouse events.
            Drawing.Point point = Forms.Cursor.Position;
            if (point == lastPoint || closed) return;
            lastPoint = point;
            Point local = view.PointFromScreen(new Point(point.X, point.Y));
            if (local.X < 0 || local.X >= view.ActualWidth || local.Y < 0 || local.Y >= view.ActualHeight)
                return;
            view.CoreWebView2.PostWebMessageAsJson("{\"x\":" + (int)local.X + ",\"y\":" + (int)local.Y + "}");
        }

        private void Cleanup(object sender, EventArgs e)
        {
            closed = true;
            SystemParameters.StaticPropertyChanged -= ParametersChanged;
            gaze.Stop();
            if (tray != null)
            {
                tray.Visible = false;
                tray.ContextMenuStrip.Dispose();
                tray.Dispose();
                icon.Dispose();
            }
            view.Dispose();
        }

        private static void ReportError(Exception ex)
        {
#if CHECK
            Console.Error.WriteLine(ex);
#else
            string detail = ex is WebView2RuntimeNotFoundException
                ? "Microsoft Edge WebView2 런타임이 필요해요." : ex.Message;
            MessageBox.Show(detail + "\n\n브라우저에서도 MIRA.html을 열어 플레이할 수 있어요.",
                "미라 · 바탕화면 모드", MessageBoxButton.OK, MessageBoxImage.Information);
#endif
        }

        private void Fail(Exception ex)
        {
            if (closed) return;
            Hide();
            ReportError(ex);
            Application.Current.Shutdown(1);
        }
    }
}
