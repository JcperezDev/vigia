using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace Vigia;

/// <summary>
/// «Reiniciar para actualizar»: la misma ventana que enseña Bitwarden al iniciar Windows cuando tiene versión nueva
/// (cuadro de diálogo de Windows con el icono «i», título azul, texto y «Reiniciar» / «Más tarde»). Vigia la enseña
/// desde la bandeja; no baja nada hasta que se pulsa «Reiniciar».
/// </summary>
static class UpdateDialog
{
    /// <summary>Enseña la ventana y espera. true = «Reiniciar»; false = «Más tarde» o la cerró con la X.</summary>
    public static bool Ask(string version, string lang) => Show(version, lang, null, silent: false);

    static bool Show(string version, string lang, Action<IntPtr, TaskDialogPage>? onShown, bool silent)
    {
        var restart = new TaskDialogButton(Tr.T("updRestart", lang));
        var later = new TaskDialogButton(Tr.T("updLater", lang));
        var page = new TaskDialogPage
        {
            Caption = $"{Canal.Nombre} - {Tr.T("updRestartTitle", lang)}",
            Heading = Tr.T("updRestartTitle", lang),
            Text = string.Format(Tr.T("updRestartText", lang), version),
            // el icono de Windows suena al abrirse (como Bitwarden); la prueba usa el mismo dibujo, que no suena
            Icon = silent ? new TaskDialogIcon(SystemIcons.Information) : TaskDialogIcon.Information,
            Buttons = { restart, later },
            DefaultButton = restart,
            AllowCancel = true,   // la X y Esc cuentan como «Más tarde»
            SizeToContent = true,   // ancha y baja, como la de Bitwarden (sin esto sale estrecha, en tres líneas)
        };
        page.Created += (_, _) =>
        {
            var h = FindDialog();
            if (h == IntPtr.Zero) return;
            // Arrancó con Windows y está en la bandeja: sin esto la ventana puede quedar detrás de lo que esté abierto.
            SetWindowPos(h, HwndTopmost, 0, 0, 0, 0, SwpNoMove | SwpNoSize);
            SetWindowPos(h, HwndNoTopmost, 0, 0, 0, 0, SwpNoMove | SwpNoSize);
            SetForegroundWindow(h);
            onShown?.Invoke(h, page);
        };
        return TaskDialog.ShowDialog(page, TaskDialogStartupLocation.CenterScreen) == restart;
    }

    /// <summary>
    /// Prueba sin tocar tu pantalla: pinta la ventana en cada idioma dentro de un escritorio de Windows aparte (como el
    /// de UAC, invisible), guarda una imagen por idioma en <paramref name="dir"/> y la cierra con «Más tarde».
    /// </summary>
    public static int RenderSelfTest(string dir)   // «SelfTest»: i18n-extract no la toma como texto de pantalla
    {
        Directory.CreateDirectory(dir);
        var desk = CreateDesktop("VigiaPrueba-" + Guid.NewGuid().ToString("N")[..8], IntPtr.Zero, IntPtr.Zero, 0, DesktopAll, IntPtr.Zero);
        if (desk == IntPtr.Zero) { Console.Error.WriteLine("No pude crear el escritorio aparte."); return 1; }
        var rc = 0;
        try
        {
            var t = new Thread(() =>
            {
                if (!SetThreadDesktop(desk)) { rc = 1; return; }
                string[] codes = ["es", "en", "pt", "fr", "de"];
                for (var l = 0; l < codes.Length; l++)
                {
                    var file = Path.Combine(dir, $"reiniciar-{codes[l]}.png");
                    var saved = false;
                    var answer = Show("2026.11.0", codes[l], (h, page) =>
                    {
                        var timer = new System.Windows.Forms.Timer { Interval = 700 };
                        timer.Tick += (_, _) =>
                        {
                            timer.Dispose();
                            saved = Snap(h, file);
                            page.Buttons[1].PerformClick();   // «Más tarde»
                        };
                        timer.Start();
                    }, silent: true);
                    Console.WriteLine($"{codes[l]}: {(saved ? file : "SIN IMAGEN")} (respuesta: {(answer ? "Reiniciar" : "Más tarde")})");
                    if (!saved || answer) rc = 1;
                }
            });
            t.SetApartmentState(ApartmentState.STA);
            t.Start();
            if (!t.Join(TimeSpan.FromSeconds(60))) { Console.Error.WriteLine("La ventana no se cerró sola."); return 1; }
        }
        finally { CloseDesktop(desk); }
        return rc;
    }

    static bool Snap(IntPtr h, string file)
    {
        if (!GetWindowRect(h, out var r) || r.Right <= r.Left || r.Bottom <= r.Top) return false;
        using var bmp = new Bitmap(r.Right - r.Left, r.Bottom - r.Top, PixelFormat.Format32bppArgb);
        using (var g = Graphics.FromImage(bmp))
        {
            var dc = g.GetHdc();
            try { if (!PrintWindow(h, dc, 2)) return false; }   // PW_RENDERFULLCONTENT
            finally { g.ReleaseHdc(dc); }
        }
        bmp.Save(file, ImageFormat.Png);
        return true;
    }

    // La ventana del cuadro de diálogo es la única ventana visible de clase #32770 de este hilo.
    static IntPtr FindDialog()
    {
        var found = IntPtr.Zero;
        EnumThreadWindows(GetCurrentThreadId(), (h, _) =>
        {
            var cls = new System.Text.StringBuilder(32);
            GetClassName(h, cls, cls.Capacity);
            if (cls.ToString() == "#32770") { found = h; return false; }
            return true;
        }, IntPtr.Zero);
        return found;
    }

    static readonly IntPtr HwndTopmost = new(-1), HwndNoTopmost = new(-2);
    const uint SwpNoSize = 0x1, SwpNoMove = 0x2;
    const uint DesktopAll = 0x01FF;   // lo justo para crear y usar ventanas en el escritorio aparte
    [StructLayout(LayoutKind.Sequential)] struct Rect { public int Left, Top, Right, Bottom; }
    delegate bool EnumProc(IntPtr h, IntPtr p);
    [DllImport("user32.dll")] static extern bool EnumThreadWindows(uint tid, EnumProc cb, IntPtr p);
    [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, System.Text.StringBuilder s, int n);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out Rect r);
    [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern IntPtr CreateDesktop(string name, IntPtr device, IntPtr devmode, uint flags, uint access, IntPtr sa);
    [DllImport("user32.dll", SetLastError = true)] static extern bool SetThreadDesktop(IntPtr desk);
    [DllImport("user32.dll")] static extern bool CloseDesktop(IntPtr desk);
}
