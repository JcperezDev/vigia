using System.Runtime.InteropServices;

namespace Vigia;

/// <param name="Care">«safe»: temporales que nadie usa; «care»: se puede borrar pero tiene un costo (shaders que se
/// recompilan, informes que sirven para diagnosticar, la Papelera). Lo «care» nunca va marcado ni lo borra el modo simple.</param>
/// <param name="Unread">La carpeta existe pero esta cuenta no la puede listar (p. ej. C:\Windows\Temp sin permisos):
/// el tamaño no es «0», es «no se sabe».</param>
/// <param name="Later">El tamaño no se puede saber antes (componentes viejos de Windows Update): se mide al limpiar.</param>
public sealed record CleanTarget(string Id, string Name, string Path, long Bytes, int Files, string Care = "safe", bool Unread = false, bool Later = false);
/// <param name="Recycled">Lo de Descargas que fue a la Papelera: no cuenta como liberado hasta que se vacíe.</param>
public sealed record CleanResult(long FreedBytes, int Deleted, int Skipped, long RecycledBytes = 0, int Recycled = 0);

/// <summary>
/// Limpieza conservadora: carpetas temporales (de tu usuario y de Windows), descargas viejas de Windows Update, cachés de shaders,
/// informes de errores y la Papelera. En carpetas solo borra archivos con más de 24 h y nunca sigue enlaces;
/// lo que esté en uso se salta.
/// </summary>
public static class Cleanup
{
    static readonly TimeSpan MinAge = TimeSpan.FromHours(24);

    /// <summary>Lo que se puede borrar pero tiene un costo: los shaders se recompilan (tirones la primera partida),
    /// los volcados e informes sirven para saber por qué se cerró algo. Ni se marca solo ni lo borra el modo simple.</summary>
    // Cachés de shaders de los drivers: se regeneran solas, así que borrarlas no da FPS; solo sirve si una
    // está corrupta o para recuperar espacio. Solo salen las que existen y nunca se borran con un juego abierto.
    static readonly string[] ShaderIds = ["d3d_cache", "nv_dx", "nv_gl", "amd_dx", "amd_dxc", "amd_vk"];
    // va después de ShaderIds: los campos estáticos se inicializan en orden
    static readonly HashSet<string> CareIds = ["d3d_cache", "crash_dumps", "wer", "wu_download", RecycleId, DownloadsId, .. ShaderIds];
    public static string CareOf(string id) => CareIds.Contains(id) ? "care" : "safe";

    static IEnumerable<(string id, string name, string path)> Roots()
    {
        var local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        yield return ("user_temp", "Temporales de usuario", Path.GetTempPath());
        yield return ("d3d_cache", "Caché de shaders DirectX", Path.Combine(local, "D3DSCache"));
        yield return ("nv_dx", "Caché de shaders NVIDIA (DirectX)", Path.Combine(local, "NVIDIA", "DXCache"));
        yield return ("nv_gl", "Caché de shaders NVIDIA (OpenGL y Vulkan)", Path.Combine(local, "NVIDIA", "GLCache"));
        yield return ("amd_dx", "Caché de shaders AMD (DirectX)", Path.Combine(local, "AMD", "DxCache"));
        yield return ("amd_dxc", "Caché de shaders AMD (DirectX 12)", Path.Combine(local, "AMD", "DxcCache"));
        yield return ("amd_vk", "Caché de shaders AMD (Vulkan)", Path.Combine(local, "AMD", "VkCache"));
        yield return ("crash_dumps", "Volcados de errores", Path.Combine(local, "CrashDumps"));
        var win = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
        var data = Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData);
        // de Windows: hace falta Vigia como administrador; si no, se ven en 0 y se saltan
        yield return ("win_temp", "Temporales de Windows", Path.Combine(win, "Temp"));
        yield return ("wu_download", "Descargas de Windows Update ya instaladas", Path.Combine(win, "SoftwareDistribution", "Download"));
        yield return ("wer", "Informes de errores de Windows", Path.Combine(data, "Microsoft", "Windows", "WER"));
    }

    // ---------- Papelera: la de todas las unidades, con la API de Windows (sin ventana ni sonido) ----------
    const string RecycleId = "recycle";
    // en x64 mide 24 bytes; con Pack=4 la API lo rechaza y la Papelera se veía vacía
    [StructLayout(LayoutKind.Sequential)] struct SHQUERYRBINFO { public int cbSize; public long i64Size; public long i64NumItems; }
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SHQueryRecycleBinW(string? root, ref SHQUERYRBINFO info);
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SHEmptyRecycleBinW(IntPtr hwnd, string? root, uint flags);
    static (long bytes, long items) Recycle()
    {
        var q = new SHQUERYRBINFO { cbSize = Marshal.SizeOf<SHQUERYRBINFO>() };
        return SHQueryRecycleBinW(null, ref q) == 0 ? (q.i64Size, q.i64NumItems) : (0, 0);
    }

    static IEnumerable<FileInfo> Files(string root)
    {
        var stack = new Stack<DirectoryInfo>();
        if (Directory.Exists(root)) stack.Push(new DirectoryInfo(root));
        var cutoff = DateTime.UtcNow - MinAge;
        while (stack.Count > 0)
        {
            var d = stack.Pop();
            FileSystemInfo[] items;
            try { items = d.GetFileSystemInfos(); } catch { continue; }
            foreach (var i in items)
            {
                if (i.Attributes.HasFlag(FileAttributes.ReparsePoint)) continue;
                if (i is DirectoryInfo sub) stack.Push(sub);
                else if (i is FileInfo f && f.LastWriteTimeUtc < cutoff) yield return f;
            }
        }
    }

    public static List<CleanTarget> Scan()
    {
        var list = Roots().Where(r => !ShaderIds.Contains(r.id) || r.id == "d3d_cache" || Directory.Exists(r.path)).Select(r =>
        {
            long b = 0; int n = 0;
            foreach (var f in Files(r.path)) { try { b += f.Length; n++; } catch { } }
            return new CleanTarget(r.id, r.name, r.path, b, n, CareOf(r.id), Unreadable(r.path));
        }).ToList();
        var doBytes = Size(DoCache);
        list.Add(new CleanTarget(DoId, "Caché de Optimización de distribución", DoCache, doBytes, 0, "safe", Unreadable(DoCache)));
        var (rb, ri) = Recycle();
        list.Insert(0, new CleanTarget(RecycleId, "Papelera de reciclaje", "Todas las unidades", rb, (int)Math.Min(ri, int.MaxValue), "care"));
        if (DownloadsDir() is { } dl)
        {
            var old = DownloadsOld(dl, DateTime.UtcNow);
            list.Insert(1, new CleanTarget(DownloadsId, "Descargas de hace más de 30 días", dl, old.Sum(o => o.Bytes), old.Count, "care"));
        }
        var left = 0;
        try { left = StartupLeft().Count; } catch { }
        list.Add(new CleanTarget(StartupId, "Restos de programas desinstalados", "Inicio de Windows", 0, left));
        return list;
    }

    static bool Unreadable(string dir, Func<string, IEnumerable<string>>? list = null)
    {
        if (!Directory.Exists(dir)) return false;
        try { using var e = (list ?? Directory.EnumerateFileSystemEntries)(dir).GetEnumerator(); e.MoveNext(); return false; }
        catch (UnauthorizedAccessException) { return true; }
        catch (IOException) { return false; }
    }

    // ---------- Descargas: solo lo viejo, y a la Papelera ----------
    // Son archivos de la persona, no temporales: nunca va marcada, nunca la toca el modo simple y nada se borra del todo.
    // Solo entra lo de primer nivel con más de 30 días (descargado y sin cambios desde entonces). Una carpeta entra entera
    // o no entra: si algo dentro es más nuevo, hay un enlace o no se puede leer, se queda.
    internal const string DownloadsId = "downloads";
    internal static readonly TimeSpan DownloadsAge = TimeSpan.FromDays(30);
    static readonly Guid FolderDownloads = new("374DE290-123F-4565-9164-39C4925E467B");
    [DllImport("shell32.dll")] static extern int SHGetKnownFolderPath([MarshalAs(UnmanagedType.LPStruct)] Guid id, uint flags, IntPtr token, out IntPtr path);
    internal sealed record OldEntry(string Path, string Name, long Bytes);

    static string? KnownDownloads()
    {
        var p = IntPtr.Zero;
        try { return SHGetKnownFolderPath(FolderDownloads, 0, IntPtr.Zero, out p) == 0 ? Marshal.PtrToStringUni(p) : null; }
        catch { return null; }
        finally { if (p != IntPtr.Zero) Marshal.FreeCoTaskMem(p); }
    }

    /// <summary>La Papelera está apagada en alguna unidad o por directiva: «mandar a la Papelera» borraría del todo.
    /// Si no se puede saber, se da por apagada.</summary>
    static bool RecycleOff()
    {
        try
        {
            foreach (var root in new[] { Microsoft.Win32.Registry.CurrentUser, Microsoft.Win32.Registry.LocalMachine })
                using (var k = root.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Policies\Explorer"))
                    if (k?.GetValue("NoRecycleFiles") is int n && n != 0) return true;
            using var vols = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Explorer\BitBucket\Volume");
            if (vols is null) return false;
            foreach (var name in vols.GetSubKeyNames())
                using (var v = vols.OpenSubKey(name))
                    if (v?.GetValue("NukeOnDelete") is int nuke && nuke != 0) return true;
            return false;
        }
        catch { return true; }
    }

    static bool FixedDrive(string dir)
    {
        try { return Path.GetPathRoot(dir) is { Length: 3 } r && r[1] == ':' && new DriveInfo(r).DriveType == DriveType.Fixed; }
        catch { return false; }
    }

    /// <summary>Si Descargas se puede ofrecer. No cuando Vigia corre con otra cuenta que la de la sesión (serían la carpeta
    /// y la Papelera de otro), ni fuera de un disco fijo (en red o USB no hay Papelera), ni con la Papelera apagada, ni si
    /// «Descargas» apunta a la raíz de un disco o a otra carpeta personal entera.</summary>
    internal static bool DownloadsAllowed(string? dir, string? me, string? session, bool binOff, bool fixedDrive, IEnumerable<string> never)
    {
        if (string.IsNullOrWhiteSpace(dir) || me is null || session is null || !me.Equals(session, StringComparison.OrdinalIgnoreCase)) return false;
        if (binOff || !fixedDrive) return false;
        string Norm(string p) => Path.TrimEndingDirectorySeparator(Path.GetFullPath(p));
        try
        {
            var full = Norm(dir);
            if (full.Length <= 3) return false;
            return !never.Where(n => !string.IsNullOrEmpty(n)).Any(n => Norm(n).Equals(full, StringComparison.OrdinalIgnoreCase));
        }
        catch { return false; }
    }

    static string? DownloadsDir()
    {
        try
        {
            var dir = KnownDownloads();
            if (dir is null || !Directory.Exists(dir) || new DirectoryInfo(dir).Attributes.HasFlag(FileAttributes.ReparsePoint)) return null;
            var never = new[] { Environment.SpecialFolder.UserProfile, Environment.SpecialFolder.DesktopDirectory, Environment.SpecialFolder.MyDocuments,
                Environment.SpecialFolder.MyPictures, Environment.SpecialFolder.MyVideos, Environment.SpecialFolder.MyMusic, Environment.SpecialFolder.Windows,
                Environment.SpecialFolder.ProgramFiles, Environment.SpecialFolder.ProgramFilesX86, Environment.SpecialFolder.CommonApplicationData,
                Environment.SpecialFolder.ApplicationData, Environment.SpecialFolder.LocalApplicationData }.Select(Environment.GetFolderPath);
            return DownloadsAllowed(dir, System.Security.Principal.WindowsIdentity.GetCurrent().User?.Value, Tweaks.SessionUserSid(), RecycleOff(), FixedDrive(dir), never) ? dir : null;
        }
        catch { return null; }
    }

    static DateTime Newest(FileSystemInfo f) => f.CreationTimeUtc > f.LastWriteTimeUtc ? f.CreationTimeUtc : f.LastWriteTimeUtc;

    /// <summary>Lo de primer nivel con más de 30 días. Ni ocultos, ni de sistema (desktop.ini), ni enlaces.</summary>
    internal static List<OldEntry> DownloadsOld(string dir, DateTime nowUtc)
    {
        var res = new List<OldEntry>();
        var cutoff = nowUtc - DownloadsAge;
        FileSystemInfo[] items;
        try { items = new DirectoryInfo(dir).GetFileSystemInfos(); } catch { return res; }
        foreach (var i in items)
        {
            try
            {
                if ((i.Attributes & (FileAttributes.ReparsePoint | FileAttributes.Hidden | FileAttributes.System)) != 0) continue;
                if (i is FileInfo f) { if (Newest(f) < cutoff) res.Add(new(f.FullName, f.Name, f.Length)); }
                else if (i is DirectoryInfo d && WholeOld(d, cutoff) is { } bytes) res.Add(new(d.FullName, d.Name, bytes));
            }
            catch { }
        }
        return res;
    }

    /// <summary>Tamaño de la carpeta si TODO dentro es viejo; null si algo es más nuevo, hay un enlace o no se puede leer.</summary>
    static long? WholeOld(DirectoryInfo top, DateTime cutoff)
    {
        if (top.CreationTimeUtc >= cutoff) return null;
        long bytes = 0;
        var stack = new Stack<DirectoryInfo>();
        stack.Push(top);
        while (stack.Count > 0)
        {
            FileSystemInfo[] items;
            try { items = stack.Pop().GetFileSystemInfos(); } catch { return null; }
            foreach (var i in items)
            {
                if (i.Attributes.HasFlag(FileAttributes.ReparsePoint)) return null;
                if (i is DirectoryInfo sub) { if (sub.CreationTimeUtc >= cutoff) return null; stack.Push(sub); }
                else if (i is FileInfo f) { if (Newest(f) >= cutoff) return null; bytes += f.Length; }
            }
        }
        return bytes;
    }

    /// <summary>Manda a la Papelera lo viejo de Descargas, vuelto a mirar en este momento (no lo que se vio al analizar).</summary>
    internal static CleanResult RecycleDownloads(CleanResult r, string dir, DateTime nowUtc, Func<string, string?>? recycle = null)
    {
        long bytes = 0; int done = 0, skip = 0;
        foreach (var o in DownloadsOld(dir, nowUtc))
        {
            string? err;
            try { err = (recycle ?? Leftovers.Recycle)(o.Path); } catch (Exception e) { err = e.Message; }
            if (err is null) { bytes += o.Bytes; done++; } else skip++;
        }
        return r with { Skipped = r.Skipped + skip, RecycledBytes = r.RecycledBytes + bytes, Recycled = r.Recycled + done };
    }

    // ---------- Windows Update: caché de Optimización de distribución ----------
    // Con la herramienta de Windows, no borrando a mano: el servicio de Optimización de distribución lleva la cuenta de
    // lo que tiene guardado. Los componentes viejos (WinSxS) no se ofrecen: Windows los limpia solo con su tarea
    // programada, y adelantarlo quitaba poder desinstalar una actualización reciente sin ganar nada que se note.
    const string DoId = "do_cache";
    static string DoCache => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),
        "ServiceProfiles", "NetworkService", "AppData", "Local", "Microsoft", "Windows", "DeliveryOptimization", "Cache");
    static long Size(string dir)
    {
        long b = 0;
        try { foreach (var f in new DirectoryInfo(dir).EnumerateFiles("*", new EnumerationOptions { RecurseSubdirectories = true, IgnoreInaccessible = true, AttributesToSkip = FileAttributes.ReparsePoint })) b += f.Length; }
        catch { }
        return b;
    }
    static long FreeOnWindows()
    {
        try { return new DriveInfo(Path.GetPathRoot(Environment.GetFolderPath(Environment.SpecialFolder.Windows))!).AvailableFreeSpace; } catch { return 0; }
    }
    static bool RunHidden(string exe, string args, TimeSpan max)
    {
        try
        {
            using var p = System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(exe, args) { CreateNoWindow = true, UseShellExecute = false })!;
            if (p.WaitForExit(max)) return p.ExitCode == 0;
            return false;   // se deja terminar sola: cortar al instalador de Windows a medias no es buena idea
        }
        catch { return false; }
    }

    // ---------- Inicio: entradas de programas que ya no están en el disco ----------
    const string StartupId = "startup_left";
    static List<StartItem> StartupLeft() => Startup.List().Where(x => x.Missing && x.Group == "Programas").ToList();

    /// <summary>Solo los temporales seguros: lo que borra el modo simple («¿Borrar archivos temporales?»).
    /// Ni la Papelera, ni la caché de shaders, ni volcados o informes de errores (sirven para diagnosticar).</summary>
    public static IEnumerable<string> TempIds => Roots().Select(r => r.id).Where(id => !CareIds.Contains(id));

    public static CleanResult Run(IEnumerable<string> ids)
    {
        var set = ids.ToHashSet();
        // con un juego abierto no se tocan sus shaders; con Windows Update trabajando no se tocan sus descargas
        if (AutoStart.Busy()) set.ExceptWith(ShaderIds);
        // lo que se aparta por eso cuenta como saltado: nunca un «0 liberado» callado
        int held = 0;
        if (UpdateBusy()) foreach (var id in new[] { "wu_download", DoId }) if (set.Remove(id)) held++;
        var r = RunPaths(Roots().Where(x => set.Contains(x.id)).Select(x => x.path));
        if (held > 0) r = new CleanResult(r.FreedBytes, r.Deleted, r.Skipped + held);
        if (set.Contains(DoId))
        {
            var doBefore = Size(DoCache);
            var doOk = DoCacheCleaner.Run(purge: true, TimeSpan.FromMinutes(5)).Ok;   // el limpiador de Windows por COM, sin PowerShell
            r = new CleanResult(r.FreedBytes + Math.Max(0, doBefore - Size(DoCache)), r.Deleted, r.Skipped + (doOk ? 0 : 1));
        }
        if (set.Contains(StartupId))
        {
            int gone = 0, bad = 0;
            foreach (var it in StartupLeft()) { if (Startup.Remove(it.Id).Ok) gone++; else bad++; }   // cada una con copia en Copias
            r = new CleanResult(r.FreedBytes, r.Deleted + gone, r.Skipped + bad);
        }
        if (set.Contains(RecycleId)) r = EmptyBin(r);
        // Descargas va lo último, con la Papelera ya vaciada: lo que se manda ahora se queda en ella y se puede recuperar
        if (set.Contains(DownloadsId) && DownloadsDir() is { } dl) r = RecycleDownloads(r, dl, DateTime.UtcNow);
        return r;
    }

    static CleanResult EmptyBin(CleanResult r)
    {
        var (rb, ri) = Recycle();
        if (ri == 0) return r;
        var ok = SHEmptyRecycleBinW(IntPtr.Zero, null, 0x7) == 0;   // sin confirmar, sin barra, sin sonido
        var (lb, li) = Recycle();
        var freed = ok ? rb : Math.Max(0, rb - lb);
        return r with { FreedBytes = r.FreedBytes + freed, Deleted = r.Deleted + (int)Math.Min(ri - li, int.MaxValue), Skipped = r.Skipped + (int)Math.Min(li, int.MaxValue) };
    }

    static bool CallbackOk()
    {
        try { var p = DoCacheCleaner.Callback(); Marshal.Release(p); return p != IntPtr.Zero; } catch { return false; }
    }

    /// <summary>Windows está instalando o descargando algo: el instalador de módulos o el orquestador de actualizaciones corren.</summary>
    static bool UpdateBusy()
    {
        foreach (var n in new[] { "TiWorker", "TrustedInstaller", "MoUsoCoreWorker", "wuauclt", "SetupHost" })
        {
            var ps = System.Diagnostics.Process.GetProcessesByName(n);
            var any = ps.Length > 0; foreach (var x in ps) x.Dispose();
            if (any) return true;
        }
        return false;
    }

    /// <summary>Borra solo archivos (nunca carpetas ni enlaces) con más de 24 h bajo las rutas dadas.</summary>
    internal static CleanResult RunPaths(IEnumerable<string> roots)
    {
        long freed = 0; int del = 0, skip = 0;
        foreach (var root in roots)
            foreach (var f in Files(root).ToList())
            {
                try { var len = f.Length; f.Delete(); freed += len; del++; }
                catch { skip++; }
            }
        return new CleanResult(freed, del, skip);
    }

    /// <summary>Prueba en una carpeta aislada: archivo viejo, archivo nuevo, archivo bloqueado y junction hacia fuera.</summary>
    internal static string SelfTest()
    {
        var root = Path.Combine(Path.GetTempPath(), "vigia-selftest-" + Guid.NewGuid().ToString("N"));
        var outside = root + "-outside";
        Directory.CreateDirectory(Path.Combine(root, "sub"));
        Directory.CreateDirectory(outside);
        var old = DateTime.UtcNow.AddDays(-3);
        void Mk(string p, bool aged) { File.WriteAllText(p, new string('x', 1000)); if (aged) File.SetLastWriteTimeUtc(p, old); }
        Mk(Path.Combine(root, "viejo.tmp"), true);
        Mk(Path.Combine(root, "sub", "viejo2.tmp"), true);
        Mk(Path.Combine(root, "nuevo.tmp"), false);
        Mk(Path.Combine(root, "bloqueado.tmp"), true);
        Mk(Path.Combine(outside, "protegido.txt"), true);
        var link = Path.Combine(root, "enlace");
        Junction.Create(link, outside);
        CleanResult r;
        using (File.Open(Path.Combine(root, "bloqueado.tmp"), FileMode.Open, FileAccess.Read, FileShare.None))
            r = RunPaths(new[] { root });
        // una carpeta que esta cuenta no puede listar se marca «sin permisos», no «0 bytes». El «acceso denegado» se
        // simula: con una cuenta de administrador Windows deja listar aunque haya una regla que lo niegue.
        bool unreadClosed = Unreadable(root, _ => throw new UnauthorizedAccessException());
        bool otherErr = Unreadable(root, _ => throw new IOException());

        // Descargas: carpeta aislada con cada caso; «ahora» es el de verdad y lo viejo se fecha 40 días atrás
        var dl = root + "-descargas";
        var dlOut = root + "-descargas-fuera";
        var dlAged = DateTime.UtcNow.AddDays(-40);
        void Dl(string rel, bool oldMade, bool oldWritten, FileAttributes extra = 0)
        {
            var p = Path.Combine(dl, rel);
            Directory.CreateDirectory(Path.GetDirectoryName(p)!);
            File.WriteAllText(p, new string('x', 1000));
            if (oldMade) File.SetCreationTimeUtc(p, dlAged);
            if (oldWritten) File.SetLastWriteTimeUtc(p, dlAged);
            if (extra != 0) File.SetAttributes(p, File.GetAttributes(p) | extra);
        }
        Dl("viejo.zip", true, true);
        Dl("nuevo.zip", false, false);
        Dl("cambiado-hace-poco.txt", true, false);
        Dl("bajado-hace-poco.iso", false, true);
        Dl("oculto.ini", true, true, FileAttributes.Hidden);
        Dl(Path.Combine("carpeta-vieja", "a.txt"), true, true);
        Dl(Path.Combine("carpeta-vieja", "sub", "b.txt"), true, true);
        Dl(Path.Combine("carpeta-mixta", "viejo.txt"), true, true);
        Dl(Path.Combine("carpeta-mixta", "nuevo.txt"), false, false);
        Dl(Path.Combine("carpeta-enlace", "viejo.txt"), true, true);
        Directory.CreateDirectory(dlOut);
        Mk(Path.Combine(dlOut, "protegido.txt"), true);
        Junction.Create(Path.Combine(dl, "carpeta-enlace", "enlace"), dlOut);
        foreach (var d in new[] { "carpeta-vieja", Path.Combine("carpeta-vieja", "sub"), "carpeta-mixta", "carpeta-enlace" })
            Directory.SetCreationTimeUtc(Path.Combine(dl, d), dlAged);
        var dlOld = DownloadsOld(dl, DateTime.UtcNow);
        var dlNames = dlOld.Select(o => o.Name).OrderBy(n => n, StringComparer.Ordinal).ToArray();
        // «mandar a la Papelera» de mentira: uno sale bien y el otro falla, para ver que el fallo se cuenta
        var dlRun = RecycleDownloads(new CleanResult(5, 1, 0), dl, DateTime.UtcNow, p =>
        {
            if (Directory.Exists(p)) return "en uso";
            File.Delete(p); return null;
        });
        // y uno de verdad: un archivo suelto (no una carpeta) acaba en la Papelera y deja de estar en su sitio
        var dlReal = Path.Combine(dl, "vigia-selftest-a-la-papelera.txt");
        File.WriteAllText(dlReal, "x");
        var dlRealErr = Leftovers.Recycle(dlReal);
        const string sidA = "S-1-5-21-1-2-3-1001", sidB = "S-1-5-21-1-2-3-500";
        var dlNever = new[] { @"C:\Users\x", @"C:\Users\x\Desktop" };
        bool Allowed(string? dir, string? me = sidA, string? session = sidA, bool binOff = false, bool fixedDrive = true) => DownloadsAllowed(dir, me, session, binOff, fixedDrive, dlNever);
        var checks = new (string what, bool ok)[]
        {
            ("viejo borrado", !File.Exists(Path.Combine(root, "viejo.tmp"))),
            ("viejo en subcarpeta borrado", !File.Exists(Path.Combine(root, "sub", "viejo2.tmp"))),
            ("nuevo (<24h) intacto", File.Exists(Path.Combine(root, "nuevo.tmp"))),
            ("bloqueado saltado", File.Exists(Path.Combine(root, "bloqueado.tmp")) && r.Skipped == 1),
            ("junction creada", Directory.Exists(link)),
            ("destino del junction intacto", File.Exists(Path.Combine(outside, "protegido.txt"))),
            ("conteo = 2 borrados / 2000 bytes", r.Deleted == 2 && r.FreedBytes == 2000),
            ("carpeta sin permiso para listar = «sin permisos», no 0 bytes", unreadClosed && !otherErr),
            ("carpeta normal o que no existe = se lee", !Unreadable(root) && !Unreadable(Path.Combine(root, "no-existe"))),
            // el modo simple usa TempIds: ni shaders, ni volcados, ni informes de errores, ni la Papelera
            ("modo simple sin cachés de shaders, volcados, informes ni Papelera",
                !TempIds.Any(id => id is "d3d_cache" or "crash_dumps" or "wer" or RecycleId) && CareOf("d3d_cache") == "care" && CareOf("user_temp") == "safe"),
            ("modo simple no toca Windows Update ni cachés de NVIDIA/AMD",
                !TempIds.Any(id => id == "wu_download" || ShaderIds.Contains(id)) && ShaderIds.All(id => CareOf(id) == "care")),
            ("modo simple no limpia Optimización de distribución", !TempIds.Any(id => id is DoId)),
            // los componentes viejos (WinSxS) los limpia Windows solo: Vigia no los ofrece ni llama a Dism para eso
            ("sin componentes viejos de Windows Update (WinSxS) en la lista ni Dism para limpiarlos", !Scan().Any(t => t.Id == "wu_components" || t.Path.Contains("WinSxS", StringComparison.OrdinalIgnoreCase))
                && typeof(Cleanup).GetField("DismArgs", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static) is null),
            ("Optimización de distribución con el limpiador que registra Windows (COM), sin PowerShell", DoCacheCleaner.Clsid() is not null && typeof(Cleanup).GetField("DoCmd", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static) is null),
            ("Optimización de distribución: el aviso de progreso se le puede pasar a Windows por COM", CallbackOk()),
            ("Descargas: solo entra lo de primer nivel con más de 30 días (un archivo y una carpeta entera)",
                dlNames.SequenceEqual(new[] { "carpeta-vieja", "viejo.zip" }) && dlOld.Sum(o => o.Bytes) == 3000),
            ("Descargas: lo nuevo, lo cambiado hace poco, lo bajado hace poco y lo oculto se quedan",
                !dlNames.Any(n => n is "nuevo.zip" or "cambiado-hace-poco.txt" or "bajado-hace-poco.iso" or "oculto.ini")),
            ("Descargas: una carpeta con algo nuevo dentro o con un enlace no se toca, ni el destino del enlace",
                !dlNames.Any(n => n is "carpeta-mixta" or "carpeta-enlace") && File.Exists(Path.Combine(dlOut, "protegido.txt"))),
            ("Descargas: va a la Papelera y no cuenta como liberado; lo que falla se cuenta como saltado",
                dlRun is { FreedBytes: 5, Deleted: 1, Skipped: 1, Recycled: 1, RecycledBytes: 1000 } && !File.Exists(Path.Combine(dl, "viejo.zip")) && Directory.Exists(Path.Combine(dl, "carpeta-vieja"))),
            ("Descargas: un archivo suelto se manda a la Papelera de verdad", dlRealErr is null && !File.Exists(dlReal)),
            ("Descargas: con precaución, nunca en el modo simple", CareOf(DownloadsId) == "care" && !TempIds.Contains(DownloadsId)),
            ("Descargas: se ofrece con tu cuenta, disco fijo y Papelera encendida", Allowed(@"C:\Users\x\Downloads") && Allowed(@"D:\Bajadas\")),
            ("Descargas: no se ofrece si Vigia corre con otra cuenta o no se sabe de quién es la sesión",
                !Allowed(@"C:\Users\x\Downloads", session: sidB) && !Allowed(@"C:\Users\x\Downloads", session: null) && !Allowed(@"C:\Users\x\Downloads", me: null)),
            ("Descargas: no se ofrece con la Papelera apagada ni fuera de un disco fijo",
                !Allowed(@"C:\Users\x\Downloads", binOff: true) && !Allowed(@"C:\Users\x\Downloads", fixedDrive: false)),
            ("Descargas: no se ofrece si apunta a la raíz de un disco, al perfil o al Escritorio",
                !Allowed(@"D:\") && !Allowed(@"C:\Users\x") && !Allowed(@"c:\users\X\desktop\") && !Allowed(null) && !Allowed("")),
        };
        try { Directory.Delete(Path.Combine(dl, "carpeta-enlace", "enlace")); } catch { }
        try { Directory.Delete(dl, true); Directory.Delete(dlOut, true); } catch { }
        try { Directory.Delete(link); } catch { }
        try { Directory.Delete(root, true); Directory.Delete(outside, true); } catch { }
        var lines = checks.Select(c => $"{(c.ok ? "OK  " : "FAIL")} {c.what}");
        return string.Join(Environment.NewLine, lines) + Environment.NewLine + (checks.All(c => c.ok) ? "SELFTEST PASS" : "SELFTEST FAIL");
    }
}
