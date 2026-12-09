using System.Collections.Concurrent;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

namespace Vigia;

/// <summary>
/// Logo de cada herramienta, sacado del archivo que ya está en el equipo (programa, consola .msc, panel .cpl o carpeta)
/// tal como lo muestra el Explorador, en PNG de 32×32 como «data:image/png;base64,…».
/// - Sin archivo (páginas de Configuración, órdenes, acciones de Vigia, programas no instalados) o si algo falla: null,
///   y la interfaz dibuja un glifo propio.
/// - Se extrae una vez por sesión y queda en memoria. Nada se descarga ni se guarda en disco.
/// </summary>
public static class ToolIcons
{
    public const int Size = 32;
    const string Prefix = "data:image/png;base64,";
    static readonly ConcurrentDictionary<string, string?> Cache = new(StringComparer.OrdinalIgnoreCase);

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct SHFILEINFO
    {
        public IntPtr hIcon; public int iIcon; public uint dwAttributes;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string szDisplayName;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 80)] public string szTypeName;
    }
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SHGetFileInfo(string path, uint attrs, ref SHFILEINFO fi, uint cb, uint flags);
    [DllImport("user32.dll")] static extern bool DestroyIcon(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern uint PrivateExtractIcons(string file, int index, int cx, int cy, IntPtr[] icons, uint[] ids, uint n, uint flags);
    const uint SHGFI_ICON = 0x100, SHGFI_LARGEICON = 0x0;

    /// <summary>Archivo de una herramienta de Windows: la ruta tal cual si existe, o el nombre suelto buscado en System32 y
    /// en la carpeta de Windows. Lo que no es un archivo (ms-settings:, windowsdefender:, órdenes con argumentos) da null.</summary>
    public static string? Resolve(string? target)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(target)) return null;
            if (Path.IsPathRooted(target)) return File.Exists(target) || Directory.Exists(target) ? target : null;
            if (target.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0) return null;
            foreach (var dir in new[] { Environment.SystemDirectory, Environment.GetFolderPath(Environment.SpecialFolder.Windows) })
            {
                var p = Path.Combine(dir, target);
                if (File.Exists(p)) return p;
            }
        }
        catch { }
        return null;
    }

    /// <summary>Logo ya extraído en esta sesión, o null si aún no se extrajo o no hay.</summary>
    public static string? Cached(string? path) => path is not null && Cache.TryGetValue(path, out var v) ? v : null;

    /// <summary>Extrae (una sola vez) el logo de un archivo. Sin archivo o con error: null.</summary>
    public static string? Get(string? path) => string.IsNullOrEmpty(path) ? null : Cache.GetOrAdd(path, Extract);

    /// <summary>Extrae los que falten en un hilo STA aparte (los manejadores de iconos del Explorador lo prefieren) y
    /// espera como mucho <paramref name="waitMs"/>. Lo que no llegue a tiempo queda para la siguiente vez.</summary>
    public static void Warm(IEnumerable<string> paths, int waitMs = 4000)
    {
        var todo = paths.Where(p => !string.IsNullOrEmpty(p) && !Cache.ContainsKey(p)).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (todo.Count == 0) return;
        try
        {
            var t = new Thread(() => { foreach (var p in todo) Get(p); }) { IsBackground = true, Name = "Vigia.ToolIcons" };
            t.SetApartmentState(ApartmentState.STA);
            t.Start();
            t.Join(waitMs);
        }
        catch { }
    }

    static string? Extract(string path)
    {
        try
        {
            if (!File.Exists(path) && !Directory.Exists(path)) return null;
            // programas y paneles: su primer icono, ya a 32×32 (el Explorador pone a los .cpl uno genérico).
            // Consolas .msc y carpetas: el que muestra el Explorador.
            var h = IntPtr.Zero;
            if (File.Exists(path) && Path.GetExtension(path).ToLowerInvariant() is ".exe" or ".cpl" or ".ico")
            {
                var one = new IntPtr[1];
                if (PrivateExtractIcons(path, 0, Size, Size, one, new uint[1], 1, 0) == 1) h = one[0];
            }
            if (h == IntPtr.Zero)
            {
                var fi = new SHFILEINFO();
                if (SHGetFileInfo(path, 0, ref fi, (uint)Marshal.SizeOf<SHFILEINFO>(), SHGFI_ICON | SHGFI_LARGEICON) != IntPtr.Zero) h = fi.hIcon;
            }
            if (h == IntPtr.Zero) return null;
            try
            {
                using var icon = Icon.FromHandle(h);
                using var src = icon.ToBitmap();
                using var bmp = new Bitmap(Size, Size, PixelFormat.Format32bppArgb);
                using (var g = Graphics.FromImage(bmp))
                {
                    g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                    g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                    g.DrawImage(src, new Rectangle(0, 0, Size, Size));
                }
                using var ms = new MemoryStream();
                bmp.Save(ms, ImageFormat.Png);
                return Prefix + Convert.ToBase64String(ms.ToArray());
            }
            finally { DestroyIcon(h); }
        }
        catch { return null; }
    }

    /// <summary>Para las pruebas: ¿es un PNG de <see cref="Size"/>×<see cref="Size"/>?</summary>
    public static bool IsPng(string? uri)
    {
        try
        {
            if (uri is null || !uri.StartsWith(Prefix)) return false;
            var b = Convert.FromBase64String(uri[Prefix.Length..]);
            if (b.Length < 24 || b[0] != 0x89 || b[1] != (byte)'P' || b[2] != (byte)'N' || b[3] != (byte)'G') return false;
            int W(int o) => (b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3];
            return W(16) == Size && W(20) == Size;
        }
        catch { return false; }
    }
}
