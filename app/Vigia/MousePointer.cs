using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Text.Json.Nodes;
using Microsoft.Win32;

namespace Vigia;

public record PointerInfo(bool Ours, bool Hand, bool Windows, string? Current, string? BackupId);
public record PointerDone(bool Ok, string Message);

/// <summary>
/// Puntero del ratón (desde Configuración). Los diseños se dibujan en la interfaz y llegan como un PNG cuadrado;
/// aquí se convierte en un .cur propio con varios tamaños (Windows elige el que toca según el tamaño de puntero
/// que tengas en Configuración) y se pone en «Arrow» —y si quieres en «Hand»— de HKCU\Control Panel\Cursors,
/// los mismos valores que escribe el panel del ratón (formato .theme de Microsoft Learn). Después se recarga
/// con SPI_SETCURSORS. Sin permisos de administrador, con copia previa y «Volver al de antes».
/// </summary>
public static class MousePointer
{
    const string Key = @"HKCU\Control Panel\Cursors";
    const string Sub = @"Control Panel\Cursors";
    internal static string Dir => Path.Combine(Settings.Dir, "puntero");
    internal static readonly int[] Sizes = [32, 48, 64, 96, 128];
    internal const string WinArrow = @"%SystemRoot%\cursors\aero_arrow.cur", WinHand = @"%SystemRoot%\cursors\aero_link.cur";
    const int MaxPng = 60_000;

    [DllImport("user32.dll", SetLastError = true)]
    static extern bool SystemParametersInfo(int action, int param, IntPtr value, int flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern IntPtr LoadImage(IntPtr hinst, string name, int type, int cx, int cy, int load);
    [DllImport("user32.dll")] static extern bool DestroyCursor(IntPtr h);
    [DllImport("user32.dll")] static extern bool GetIconInfo(IntPtr h, out IconInfo info);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h);
    [StructLayout(LayoutKind.Sequential)] struct IconInfo { public bool fIcon; public int xHotspot, yHotspot; public IntPtr hbmMask, hbmColor; }
    const int SPI_SETCURSORS = 0x57, SPIF_UPDATEINIFILE = 1, SPIF_SENDCHANGE = 2, IMAGE_CURSOR = 2, LR_LOADFROMFILE = 0x10;

    /// <summary>En la autoprueba: no se toca el registro ni se recargan los punteros de verdad.</summary>
    internal static Func<string, string?>? GetOverride;
    internal static Action<string, string>? SetOverride;
    internal static Func<bool>? ReloadOverride;

    static string? Get(string name)
    {
        if (GetOverride is not null) return GetOverride(name);
        using var k = Registry.CurrentUser.OpenSubKey(Sub);
        return k?.GetValue(name, null, RegistryValueOptions.DoNotExpandEnvironmentNames) as string;
    }

    static void Set(string name, string value)
    {
        if (SetOverride is not null) { SetOverride(name, value); return; }
        using var k = Registry.CurrentUser.CreateSubKey(Sub);
        k.SetValue(name, value, RegistryValueKind.ExpandString);
    }

    /// <summary>Le dice a Windows que vuelva a leer los punteros del registro (lo usa también la restauración de copias).</summary>
    public static bool Reload() => ReloadOverride?.Invoke() ?? SystemParametersInfo(SPI_SETCURSORS, 0, IntPtr.Zero, SPIF_UPDATEINIFILE | SPIF_SENDCHANGE);

    static string Full(string p) { try { return Path.GetFullPath(Environment.ExpandEnvironmentVariables(p)); } catch { return p; } }
    static bool IsOurs(string? p) => !string.IsNullOrEmpty(p) && Full(p).StartsWith(Path.GetFullPath(Dir).TrimEnd('\\') + "\\", StringComparison.OrdinalIgnoreCase);
    static bool Same(string? p, string win) => string.IsNullOrEmpty(p) || string.Equals(Full(p), Full(win), StringComparison.OrdinalIgnoreCase);

    public static PointerInfo Status()
    {
        var a = Get("Arrow"); var h = Get("Hand");
        return new(IsOurs(a), IsOurs(h), Same(a, WinArrow) && Same(h, WinHand),
                   string.IsNullOrEmpty(a) ? null : Path.GetFileName(Full(a)),
                   IsOurs(a) || IsOurs(h) ? Backups.List().FirstOrDefault(b => b.Kind == "puntero" && b.RestoredAt is null)?.Id : null);
    }

    static List<JsonObject> BackupItems() =>
    [
        // va primero: al restaurar se deshace en orden inverso y la recarga tiene que ir después de los valores
        new() { ["t"] = "cursors", ["label"] = "Recargar el puntero" },
        Backups.Item.Reg(Key, "Arrow", "Puntero normal"),
        Backups.Item.Reg(Key, "Hand", "Puntero de enlaces y botones"),
    ];

    /// <summary>Pone el puntero dibujado en la interfaz. png: data:image/png;base64 cuadrado de 32 a 256 px; hx/hy: punta (0 a 1).</summary>
    public static PointerDone Apply(string? png, double hx, double hy, bool pixel, bool hand)
    {
        byte[] file;
        try { file = Build(png, hx, hy, pixel); }
        catch (ArgumentException e) { return new(false, e.Message); }

        string path;
        try
        {
            Directory.CreateDirectory(Dir);
            path = Path.Combine(Dir, $"vigia-{DateTime.Now:yyyyMMdd-HHmmss-fff}.cur");
            File.WriteAllBytes(path, file);
            if (Check(path) is not null) { File.Delete(path); return new(false, "Windows no pudo leer el puntero que hice; no cambié nada."); }
        }
        catch (Exception e) { return new(false, e.Message); }

        if (Backups.Save("puntero", "Cambiar el puntero del ratón", BackupItems()) is null)
            return new(false, "No pude guardar la copia de seguridad; no cambié el puntero.");
        try
        {
            Set("Arrow", path);
            if (hand) Set("Hand", path);
            else if (IsOurs(Get("Hand"))) Set("Hand", WinHand);   // lo quitaste de enlaces: vuelve la mano de Windows
            if (!Reload()) return new(false, $"Windows no recargó el puntero (código {Marshal.GetLastWin32Error()}). Desde Copias puedes volver al de antes.");
        }
        catch (Exception e) { return new(false, e.Message); }
        Prune(path);
        return new(true, hand ? "Puntero puesto en todo Windows, también en enlaces y botones." : "Puntero puesto en todo Windows.");
    }

    /// <summary>La flecha y la mano de Windows (las de siempre). El resto de punteros no se toca.</summary>
    public static PointerDone UseWindows()
    {
        if (Status().Windows) return new(true, "Ya tienes el puntero de Windows.");
        if (!File.Exists(Full(WinArrow))) return new(false, "No encuentro el puntero de Windows en la carpeta Cursors; no cambié nada.");
        if (Backups.Save("puntero", "Volver al puntero de Windows", BackupItems()) is null)
            return new(false, "No pude guardar la copia de seguridad; no cambié el puntero.");
        try
        {
            Set("Arrow", WinArrow);
            Set("Hand", WinHand);
            if (!Reload()) return new(false, $"Windows no recargó el puntero (código {Marshal.GetLastWin32Error()}).");
        }
        catch (Exception e) { return new(false, e.Message); }
        return new(true, "Puntero de Windows puesto. El que tenías queda en Copias.");
    }

    /// <summary>De un PNG cuadrado a un .cur con todos los tamaños de Sizes (32 bits con transparencia).</summary>
    internal static byte[] Build(string? png, double hx, double hy, bool pixel)
    {
        const string head = "data:image/png;base64,";
        if (png is null || !png.StartsWith(head, StringComparison.Ordinal) || png.Length > MaxPng + head.Length)
            throw new ArgumentException("La imagen del puntero no es válida o es demasiado grande.");
        if (!double.IsFinite(hx) || !double.IsFinite(hy) || hx < 0 || hx > 1 || hy < 0 || hy > 1)
            throw new ArgumentException("La punta del puntero no es válida.");
        byte[] raw;
        try { raw = Convert.FromBase64String(png[head.Length..]); }
        catch (FormatException) { throw new ArgumentException("La imagen del puntero no es válida."); }
        if (raw.Length < 8 || raw[0] != 0x89 || raw[1] != (byte)'P' || raw[2] != (byte)'N' || raw[3] != (byte)'G')
            throw new ArgumentException("La imagen del puntero no es un PNG.");

        using var ms = new MemoryStream(raw);
        Bitmap src;
        try { src = new Bitmap(ms); }
        catch (ArgumentException) { throw new ArgumentException("La imagen del puntero está dañada."); }
        using (src)
        {
            if (src.Width != src.Height || src.Width < 16 || src.Width > 256)
                throw new ArgumentException("La imagen del puntero tiene que ser cuadrada, de 16 a 256 px.");
            var frames = Sizes.Select(s => Frame(src, s, pixel)).ToList();
            if (frames.All(f => f.All(px => (px >>> 24) == 0)))
                throw new ArgumentException("El puntero está vacío: dibuja algo primero.");
            return Cur(frames, Sizes, hx, hy);
        }
    }

    /// <summary>Píxeles ARGB de una imagen a s × s (de arriba abajo).</summary>
    static uint[] Frame(Bitmap src, int s, bool pixel)
    {
        using var bmp = new Bitmap(s, s, PixelFormat.Format32bppArgb);
        using (var g = Graphics.FromImage(bmp))
        {
            g.Clear(Color.Transparent);
            g.CompositingMode = CompositingMode.SourceOver;
            g.PixelOffsetMode = PixelOffsetMode.Half;
            g.InterpolationMode = pixel ? InterpolationMode.NearestNeighbor : InterpolationMode.HighQualityBicubic;
            using var at = new ImageAttributes();
            at.SetWrapMode(WrapMode.TileFlipXY);   // sin bordes grises al escalar
            g.DrawImage(src, new Rectangle(0, 0, s, s), 0, 0, src.Width, src.Height, GraphicsUnit.Pixel, at);
        }
        var data = bmp.LockBits(new Rectangle(0, 0, s, s), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
        try
        {
            var px = new uint[s * s];
            for (int y = 0; y < s; y++)
            {
                var row = new int[s];
                Marshal.Copy(data.Scan0 + y * data.Stride, row, 0, s);
                for (int x = 0; x < s; x++) px[y * s + x] = (uint)row[x];
            }
            return px;
        }
        finally { bmp.UnlockBits(data); }
    }

    /// <summary>Contenedor .cur: cabecera, una entrada por tamaño (con su punta) y cada imagen como DIB de 32 bits + máscara.</summary>
    internal static byte[] Cur(IReadOnlyList<uint[]> frames, IReadOnlyList<int> sizes, double hx, double hy)
    {
        using var ms = new MemoryStream();
        using var w = new BinaryWriter(ms);
        w.Write((ushort)0); w.Write((ushort)2); w.Write((ushort)frames.Count);
        var blobs = frames.Select((f, i) => Dib(f, sizes[i])).ToList();
        var offset = 6 + 16 * frames.Count;
        for (int i = 0; i < frames.Count; i++)
        {
            var s = sizes[i];
            w.Write((byte)(s >= 256 ? 0 : s)); w.Write((byte)(s >= 256 ? 0 : s)); w.Write((byte)0); w.Write((byte)0);
            w.Write((ushort)Math.Clamp((int)Math.Round(hx * (s - 1)), 0, s - 1));
            w.Write((ushort)Math.Clamp((int)Math.Round(hy * (s - 1)), 0, s - 1));
            w.Write(blobs[i].Length); w.Write(offset);
            offset += blobs[i].Length;
        }
        foreach (var b in blobs) w.Write(b);
        w.Flush();
        return ms.ToArray();
    }

    static byte[] Dib(uint[] px, int s)
    {
        var maskRow = (s + 31) / 32 * 4;
        using var ms = new MemoryStream();
        using var w = new BinaryWriter(ms);
        w.Write(40); w.Write(s); w.Write(s * 2); w.Write((ushort)1); w.Write((ushort)32);
        w.Write(0); w.Write(s * s * 4 + maskRow * s); w.Write(0); w.Write(0); w.Write(0); w.Write(0);
        for (int y = s - 1; y >= 0; y--)          // de abajo arriba
            for (int x = 0; x < s; x++) w.Write(px[y * s + x]);   // BGRA en memoria = ARGB en uint
        for (int y = s - 1; y >= 0; y--)
        {
            var row = new byte[maskRow];
            for (int x = 0; x < s; x++) if ((px[y * s + x] >>> 24) == 0) row[x / 8] |= (byte)(0x80 >> (x % 8));
            w.Write(row);
        }
        w.Flush();
        return ms.ToArray();
    }

    /// <summary>null si Windows carga el archivo como puntero; si no, el motivo.</summary>
    internal static string? Check(string path) => Check(path, out _, out _);

    internal static string? Check(string path, out int hotX, out int hotY)
    {
        hotX = hotY = -1;
        var h = LoadImage(IntPtr.Zero, path, IMAGE_CURSOR, 32, 32, LR_LOADFROMFILE);
        if (h == IntPtr.Zero) return $"LoadImage {Marshal.GetLastWin32Error()}";
        try
        {
            if (!GetIconInfo(h, out var ii)) return "GetIconInfo";
            hotX = ii.xHotspot; hotY = ii.yHotspot;
            if (ii.hbmMask != IntPtr.Zero) DeleteObject(ii.hbmMask);
            if (ii.hbmColor != IntPtr.Zero) DeleteObject(ii.hbmColor);
            return ii.fIcon ? "no es un puntero" : null;
        }
        finally { DestroyCursor(h); }
    }

    /// <summary>Guarda los 40 últimos punteros (y siempre los que están puestos); pesan unos 100 KB cada uno.</summary>
    static void Prune(string keep)
    {
        try
        {
            var inUse = new[] { keep, Get("Arrow"), Get("Hand") }.Where(p => !string.IsNullOrEmpty(p)).Select(p => Full(p!)).ToHashSet(StringComparer.OrdinalIgnoreCase);
            foreach (var old in Directory.GetFiles(Dir, "vigia-*.cur").OrderByDescending(f => f).Skip(40))
                if (!inUse.Contains(Path.GetFullPath(old))) File.Delete(old);
        }
        catch { }
    }

    public static string SelfTest()
    {
        var log = new List<string>();
        void Ok(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        var reg = new Dictionary<string, string?>(StringComparer.OrdinalIgnoreCase) { ["Arrow"] = @"C:\Otra\flecha.cur", ["Hand"] = WinHand };
        int reloads = 0;
        GetOverride = n => reg.TryGetValue(n, out var v) ? v : null;
        SetOverride = (n, v) => reg[n] = v;
        ReloadOverride = () => { reloads++; return true; };
        try
        {
            // PNG de prueba: 128 px, una flecha blanca opaca en la esquina
            string Png(int size, bool empty = false)
            {
                using var b = new Bitmap(size, size, PixelFormat.Format32bppArgb);
                using (var g = Graphics.FromImage(b)) { g.Clear(Color.Transparent); if (!empty) g.FillPolygon(Brushes.White, [new(0, 0), new(0, size * 3 / 4), new(size / 2, size / 2)]); }
                using var m = new MemoryStream(); b.Save(m, ImageFormat.Png);
                return "data:image/png;base64," + Convert.ToBase64String(m.ToArray());
            }
            var cur = Build(Png(128), 0, 0, false);
            Ok(BitConverter.ToUInt16(cur, 2) == 2 && BitConverter.ToUInt16(cur, 4) == Sizes.Length, $".cur: tipo puntero con {Sizes.Length} tamaños");
            Ok(Sizes.Select((s, i) => cur[6 + 16 * i] == s).All(x => x), "cada entrada lleva su tamaño (32 a 128)");
            var c2 = Build(Png(64), 0.5, 0.5, true);
            Ok(Sizes.Select((s, i) => BitConverter.ToUInt16(c2, 6 + 16 * i + 4) == (int)Math.Round(0.5 * (s - 1))).All(x => x), "la punta al centro se escala con cada tamaño");

            var tmp = Path.Combine(Path.GetTempPath(), $"vigia-ptr-{Environment.ProcessId}.cur");
            File.WriteAllBytes(tmp, cur);
            Ok(Check(tmp, out var hx0, out var hy0) is null && hx0 == 0 && hy0 == 0, "Windows lo carga como puntero (LoadImage) con la punta arriba a la izquierda");
            File.WriteAllBytes(tmp, c2);
            Ok(Check(tmp, out var hx1, out var hy1) is null && hx1 is 15 or 16 && hy1 is 15 or 16, $"con la punta al centro Windows la lee en el centro ({hx1},{hy1})");
            File.Delete(tmp);

            bool Rejects(Action a) { try { a(); return false; } catch (ArgumentException) { return true; } }
            Ok(Rejects(() => Build(null, 0, 0, false)) && Rejects(() => Build("data:image/jpeg;base64,AAAA", 0, 0, false)) && Rejects(() => Build("data:image/png;base64,%%%", 0, 0, false)),
               "rechaza lo que no es un PNG en base64");
            Ok(Rejects(() => Build("data:image/png;base64," + Convert.ToBase64String(new byte[8]), 0, 0, false)), "rechaza bytes que no empiezan como PNG");
            Ok(Rejects(() => Build(Png(128), -0.1, 0, false)) && Rejects(() => Build(Png(128), 0, 1.5, false)) && Rejects(() => Build(Png(128), double.NaN, 0, false)), "rechaza una punta fuera de la imagen");
            Ok(Rejects(() => Build(Png(128, empty: true), 0, 0, false)), "rechaza un puntero vacío");
            Ok(Rejects(() => Build(Png(8), 0, 0, false)) && Rejects(() => Build(Png(300), 0, 0, false)), "rechaza imágenes de menos de 16 o más de 256 px");
            Ok(Rejects(() => Build("data:image/png;base64," + new string('A', MaxPng + 4), 0, 0, false)), "rechaza una imagen demasiado grande");
            using (var wide = new Bitmap(64, 32)) using (var m = new MemoryStream())
            { wide.Save(m, ImageFormat.Png); Ok(Rejects(() => Build("data:image/png;base64," + Convert.ToBase64String(m.ToArray()), 0, 0, false)), "rechaza una imagen que no es cuadrada"); }

            var before = Backups.List().Count;
            var r = Apply(Png(128), 0, 0, false, hand: false);
            Ok(r.Ok && IsOurs(reg["Arrow"]) && reg["Hand"] == WinHand && reloads == 1 && Backups.List().Count == before + 1, $"poner: flecha nueva, la mano igual, copia y una recarga ({r.Message})");
            Ok(File.Exists(Full(reg["Arrow"]!)) && Check(Full(reg["Arrow"]!)) is null, "el archivo puesto existe y Windows lo carga");
            var st = Status();
            Ok(st.Ours && !st.Hand && !st.Windows && st.BackupId is not null, "estado: tuyo, con copia para volver");
            var bk = Backups.List().First(b => b.Kind == "puntero");
            Ok(bk.Lines.Any(l => l.Contains("Puntero normal")) && bk.Lines.Any(l => l.Contains("enlaces")), "la copia guarda la flecha y la mano");

            r = Apply(Png(64), 0.5, 0.5, true, hand: true);
            Ok(r.Ok && IsOurs(reg["Hand"]) && reg["Hand"] == reg["Arrow"], "con «enlaces y botones» también cambia la mano");
            r = Apply(Png(64), 0, 0, false, hand: false);
            Ok(r.Ok && reg["Hand"] == WinHand, "al quitar «enlaces y botones» vuelve la mano de Windows");
            var n = Backups.List().Count; var rl = reloads;
            Ok(!Apply("data:image/png;base64,xx", 0, 0, false, false).Ok && Backups.List().Count == n && reloads == rl, "una imagen mala no guarda copia ni toca nada");

            static bool Valid(JsonObject it) => BackupGuard.Check(new JsonObject { ["items"] = new JsonArray(it) }, false).Count == 0;
            Ok(Valid(new JsonObject { ["t"] = "cursors", ["label"] = "x" }) && BackupItems().All(i => Valid(i.DeepClone().AsObject())), "copias: la recarga y los dos valores se pueden restaurar");
            reg["Arrow"] = @"C:\Antes\flecha.cur"; reg["Hand"] = WinHand;
            Backups.RestoreItem(new JsonObject { ["t"] = "cursors", ["label"] = "x" });
            Ok(reloads == rl + 1, "restaurar la copia recarga el puntero");

            var w = UseWindows();
            Ok(w.Ok && reg["Arrow"] == WinArrow && reg["Hand"] == WinHand && Status().Windows, $"«Poner el de Windows»: flecha y mano de Windows ({w.Message})");
            Ok(UseWindows() is { Ok: true } again && again.Message.StartsWith("Ya tienes"), "si ya está el de Windows no guarda otra copia");
            Ok(File.Exists(Full(WinArrow)) && File.Exists(Full(WinHand)), "la flecha y la mano de Windows existen en este PC");
        }
        catch (Exception e) { Ok(false, $"excepción: {e.GetType().Name}: {e.Message}"); }
        finally { GetOverride = null; SetOverride = null; ReloadOverride = null; }
        return string.Join(Environment.NewLine, log);
    }
}
