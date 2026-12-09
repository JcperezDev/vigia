using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace Vigia;

/// <summary>Cuándo se usó por última vez cada programa o app, con lo que Windows y Steam ya guardan en este PC.
/// Solo lee; nada sale del PC. Si ninguna fuente tiene dato, se dice «sin dato»: nunca se inventa una fecha.
/// Fuentes: lo que abres desde Inicio y el Explorador (UserAssist), la caché de arranque de programas (Prefetch: la
/// fecha del archivo es la última vez que arrancó ese ejecutable), lo que Windows anota de la última semana (BAM)
/// y «LastPlayed» de los juegos de Steam.
/// Con varias fuentes manda la fecha más reciente: si una se equivoca, el programa parece usado, nunca abandonado.
/// Una fuente congelada (Windows dejó de anotarla: «no anotar qué programas abres», SysMain apagado) daría fechas
/// viejas de programas que sí usas; por eso solo cuenta si tiene algo de los últimos 14 días.</summary>
public static partial class AppUsage
{
    public sealed record Seen(DateTime At, string Source);

    /// <summary>Lo leído una vez por análisis. Exes: nombre del ejecutable en mayúsculas. Paths: ruta completa de
    /// un ejecutable. Aumids: «Familia!App» de las apps de la Store. Dirs: carpeta de un juego (Steam).</summary>
    public sealed class Sources
    {
        public Dictionary<string, Seen> Exes { get; } = new(StringComparer.OrdinalIgnoreCase);
        public Dictionary<string, Seen> Paths { get; } = new(StringComparer.OrdinalIgnoreCase);
        public Dictionary<string, Seen> Aumids { get; } = new(StringComparer.OrdinalIgnoreCase);
        public Dictionary<string, Seen> Dirs { get; } = new(StringComparer.OrdinalIgnoreCase);
        /// <summary>¿La fuente está viva (anotó algo en los últimos 14 días)? Si no, no se usa.</summary>
        public bool StartLive { get; set; }
        public bool PrefetchLive { get; set; }
        public bool BamOk { get; set; }
        public bool SteamOk { get; set; }

        internal static void Keep(Dictionary<string, Seen> d, string k, Seen s)
        {
            if (!d.TryGetValue(k, out var old) || s.At > old.At) d[k] = s;
        }
    }

    public const string FromStart = "inicio", FromPrefetch = "arranque", FromSteam = "steam", FromBam = "semana";
    internal static readonly TimeSpan LiveWindow = TimeSpan.FromDays(14);

    /// <summary>Copia lo de una fuente solo si está viva: lo más nuevo que anotó es de los últimos 14 días.</summary>
    internal static bool MergeIfLive(Sources into, Sources from, DateTime nowUtc, bool enabled = true)
    {
        var newest = from.Exes.Values.Concat(from.Paths.Values).Concat(from.Aumids.Values).Select(x => x.At).DefaultIfEmpty(DateTime.MinValue).Max();
        if (!enabled || newest < nowUtc - LiveWindow) return false;
        foreach (var (k, v) in from.Exes) Sources.Keep(into.Exes, k, v);
        foreach (var (k, v) in from.Paths) Sources.Keep(into.Paths, k, v);
        foreach (var (k, v) in from.Aumids) Sources.Keep(into.Aumids, k, v);
        return true;
    }

    // ---- lectura real (solo lectura) -------------------------------------------------------------------------------

    public static Sources Read()
    {
        var s = new Sources();
        var now = DateTime.UtcNow;
        try { var ua = new Sources(); ReadUserAssist(ua); s.StartLive = MergeIfLive(s, ua, now, TrackProgsOn()); } catch { }
        try { var pf = new Sources(); ReadPrefetch(pf); s.PrefetchLive = MergeIfLive(s, pf, now); } catch { }
        try { s.BamOk = ReadBam(s); } catch { }
        try { s.SteamOk = ReadSteam(s); } catch { }
        return s;
    }

    /// <summary>«Windows no anota qué programas abres» (Start_TrackProgs = 0): UserAssist deja de actualizarse.</summary>
    static bool TrackProgsOn()
    {
        using var k = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced");
        return k?.GetValue("Start_TrackProgs") is not int v || v != 0;
    }

    [System.Runtime.InteropServices.DllImport("kernel32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode, SetLastError = true)]
    static extern uint QueryDosDeviceW(string lpDeviceName, StringBuilder lpTargetPath, int ucchMax);

    /// <summary>BAM: Windows anota la última vez que arrancó cada ejecutable de este usuario (solo la última semana más
    /// o menos; lo viejo lo borra). Pide administrador para leerlo: Vigia lo es. Las rutas vienen como
    /// \Device\HarddiskVolumeN\…; se pasan a letra de unidad.</summary>
    static bool ReadBam(Sources s)
    {
        var sid = System.Security.Principal.WindowsIdentity.GetCurrent().User?.Value;
        if (sid is null) return false;
        using var k = Registry.LocalMachine.OpenSubKey($@"SYSTEM\CurrentControlSet\Services\bam\State\UserSettings\{sid}");
        if (k is null) return false;
        var dev = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var d in DriveInfo.GetDrives())
        {
            var letter = d.Name.TrimEnd('\\');
            var sb = new StringBuilder(512);
            if (QueryDosDeviceW(letter, sb, sb.Capacity) > 0) dev[sb.ToString()] = letter;
        }
        foreach (var n in k.GetValueNames())
            if (k.GetValue(n) is byte[] b) AddBam(s, n, b, dev);
        return true;
    }

    internal static void AddBam(Sources s, string name, byte[] b, IReadOnlyDictionary<string, string> devices)
    {
        if (b.Length < 8) return;
        var ft = BitConverter.ToInt64(b, 0);
        if (ft <= 0) return;
        DateTime at;
        try { at = DateTime.FromFileTimeUtc(ft); } catch { return; }
        if (at.Year < 2000 || at > DateTime.UtcNow.AddDays(1)) return;
        var seen = new Seen(at, FromBam);
        var m = Regex.Match(name, @"^(\\Device\\[^\\]+)(\\.+\.exe)$", RegexOptions.IgnoreCase);
        if (m.Success)
        {
            if (!devices.TryGetValue(m.Groups[1].Value, out var letter)) return;
            var full = letter + m.Groups[2].Value;
            Sources.Keep(s.Paths, Norm(full), seen);
            Sources.Keep(s.Exes, Path.GetFileName(full), seen);
        }
        else if (Regex.IsMatch(name, @"^[A-Za-z0-9.\-]+_[a-z0-9]{13}$")) Sources.Keep(s.Aumids, name + "!", seen);
    }

    const string UaKey = @"Software\Microsoft\Windows\CurrentVersion\Explorer\UserAssist";

    static void ReadUserAssist(Sources s)
    {
        using var root = Registry.CurrentUser.OpenSubKey(UaKey);
        if (root is null) return;
        foreach (var g in root.GetSubKeyNames())
        {
            using var c = root.OpenSubKey(g + @"\Count");
            if (c is null) continue;
            foreach (var n in c.GetValueNames())
                if (c.GetValue(n) is byte[] b) AddUserAssist(s, Rot13(n), b);
        }
    }

    static void ReadPrefetch(Sources s)
    {
        var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "Prefetch");
        foreach (var f in Directory.EnumerateFiles(dir, "*.pf"))
            AddPrefetch(s, Path.GetFileName(f), File.GetLastWriteTimeUtc(f));
    }

    static bool ReadSteam(Sources s)
    {
        string? root = null;
        using (var k = Registry.CurrentUser.OpenSubKey(@"Software\Valve\Steam")) root = (k?.GetValue("SteamPath") as string)?.Replace('/', '\\');
        if (root is null || !Directory.Exists(root)) return false;
        var libs = new List<string> { root };
        var vdf = Path.Combine(root, "steamapps", "libraryfolders.vdf");
        if (File.Exists(vdf))
            foreach (Match m in Regex.Matches(File.ReadAllText(vdf), "\"path\"\\s+\"([^\"]+)\"")) libs.Add(m.Groups[1].Value.Replace(@"\\", @"\"));
        foreach (var lib in libs.Distinct(StringComparer.OrdinalIgnoreCase))
        {
            var apps = Path.Combine(lib, "steamapps");
            if (!Directory.Exists(apps)) continue;
            foreach (var f in Directory.EnumerateFiles(apps, "appmanifest_*.acf"))
            {
                string t; try { t = File.ReadAllText(f); } catch { continue; }
                if (SteamLastPlayed(t) is { } lp) Sources.Keep(s.Dirs, Norm(Path.Combine(apps, "common", lp.Dir)), new Seen(lp.At, FromSteam));
            }
        }
        return true;
    }

    // ---- interpretación (probada en el autotest) -------------------------------------------------------------------

    internal static string Rot13(string v)
    {
        var a = v.ToCharArray();
        for (var i = 0; i < a.Length; i++)
        {
            var c = a[i];
            if (c is >= 'a' and <= 'z') a[i] = (char)('a' + (c - 'a' + 13) % 26);
            else if (c is >= 'A' and <= 'Z') a[i] = (char)('A' + (c - 'A' + 13) % 26);
        }
        return new string(a);
    }

    // carpetas conocidas con las que Windows abrevia las rutas de UserAssist
    static readonly Dictionary<string, Func<string>> Known = new(StringComparer.OrdinalIgnoreCase)
    {
        ["{6D809377-6AF0-444B-8957-A3773F02200E}"] = () => Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
        ["{7C5A40EF-A0FB-4BFC-874A-C0F2E0B9FA8E}"] = () => Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
        ["{F38BF404-1D43-42F2-9305-67DE0B28FC23}"] = () => Environment.GetFolderPath(Environment.SpecialFolder.Windows),
        ["{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}"] = () => Environment.GetFolderPath(Environment.SpecialFolder.System),
        ["{D65231B0-B2F1-4857-A4CE-A8E7C6EA7D27}"] = () => Environment.GetFolderPath(Environment.SpecialFolder.SystemX86),
        ["{F1B32785-6FBA-4FCF-9D55-7B8E7F157091}"] = () => Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        ["{3EB685DB-65F9-4CF6-A03A-E3EF65729F3D}"] = () => Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
        ["{5E6C858F-0E22-4760-9AFE-EA3317B67173}"] = () => Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),
    };
    internal static Func<string, string?> KnownFolder = g => Known.TryGetValue(g, out var f) ? f() : null;

    /// <summary>Una entrada de UserAssist ya descifrada. Formato de Windows 7 en adelante: 72 bytes, la última vez
    /// que se abrió es un FILETIME en el byte 60. Sin fecha (0) no cuenta. Los accesos directos (.lnk) se ignoran: su
    /// destino no está aquí, y el ejecutable al que apuntan sale en su propia entrada.</summary>
    internal static void AddUserAssist(Sources s, string name, byte[] b)
    {
        if (b.Length < 68) return;
        var ft = BitConverter.ToInt64(b, 60);
        if (ft <= 0) return;
        DateTime at;
        try { at = DateTime.FromFileTimeUtc(ft); } catch { return; }
        if (at.Year < 2000 || at > DateTime.UtcNow.AddDays(1)) return;
        var seen = new Seen(at, FromStart);
        if (name.EndsWith(".lnk", StringComparison.OrdinalIgnoreCase) || name.StartsWith("UEME_", StringComparison.Ordinal)) return;
        if (Regex.Match(name, @"^(\{[0-9A-Fa-f-]{36}\})\\(.+)$") is { Success: true } m)
        {
            if (KnownFolder(m.Groups[1].Value) is not { Length: > 0 } baseDir) return;
            name = Path.Combine(baseDir, m.Groups[2].Value);
        }
        if (Regex.IsMatch(name, @"^[A-Za-z]:\\") && name.EndsWith(".exe", StringComparison.OrdinalIgnoreCase))
        {
            Sources.Keep(s.Paths, Norm(name), seen);
            Sources.Keep(s.Exes, Path.GetFileName(name), seen);
        }
        else if (Regex.IsMatch(name, @"^[A-Za-z0-9.\-]+_[a-z0-9]{13}![A-Za-z0-9.\-_]+$")) Sources.Keep(s.Aumids, name, seen);
    }

    /// <summary>«STEAM.EXE-1A2B3C4D.pf»: la fecha del archivo es la última vez que arrancó STEAM.EXE.</summary>
    internal static void AddPrefetch(Sources s, string file, DateTime writeUtc)
    {
        var m = Regex.Match(file, @"^(.+\.EXE)-[0-9A-F]{8}\.pf$", RegexOptions.IgnoreCase);
        if (!m.Success || writeUtc.Year < 2000 || writeUtc > DateTime.UtcNow.AddDays(1)) return;
        Sources.Keep(s.Exes, m.Groups[1].Value, new Seen(writeUtc, FromPrefetch));
    }

    /// <summary>Carpeta y «LastPlayed» (segundos Unix) de un appmanifest de Steam. 0 = nunca jugado: sin dato.</summary>
    internal static (string Dir, DateTime At)? SteamLastPlayed(string acf)
    {
        string? V(string k) => Regex.Match(acf, $"\"{k}\"\\s+\"([^\"]*)\"", RegexOptions.IgnoreCase) is { Success: true } m ? m.Groups[1].Value : null;
        if (V("installdir") is not { Length: > 0 } dir || !long.TryParse(V("LastPlayed"), out var sec) || sec <= 946684800) return null;
        var at = DateTimeOffset.FromUnixTimeSeconds(sec).UtcDateTime;
        return at > DateTime.UtcNow.AddDays(1) ? null : (dir, at);
    }

    internal static string Norm(string p) => p.Replace('/', '\\').TrimEnd('\\');

    // ejecutables que corren solos (actualizar, desinstalar, informar de fallos): no dicen que la persona usó el programa
    [GeneratedRegex(@"^(unins\d*|.*uninst.*|.*setup.*|.*install.*|.*update.*|.*updater.*|.*crash.*|.*report.*|.*elevat.*|.*helper.*|.*service.*|.*svc|.*broker.*|.*notif.*|.*telemetry.*)\.exe$", RegexOptions.IgnoreCase)]
    private static partial Regex BackgroundExe();

    /// <summary>¿Puede ser la carpeta de un programa? Fuera: la de Windows, la raíz de un disco y las carpetas
    /// compartidas (Archivos de programa, Common Files, AppData), que son de muchos programas a la vez.</summary>
    internal static bool UsableDir(string? dir)
    {
        if (dir is not { Length: > 3 }) return false;
        var d = Norm(dir);
        if (Regex.IsMatch(d, @"^[A-Za-z]:$")) return false;
        var win = Norm(Environment.GetFolderPath(Environment.SpecialFolder.Windows));
        if (win.Length > 0 && (d.Equals(win, StringComparison.OrdinalIgnoreCase) || d.StartsWith(win + "\\", StringComparison.OrdinalIgnoreCase))) return false;
        string[] shared = [Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
            Environment.GetFolderPath(Environment.SpecialFolder.CommonProgramFiles), Environment.GetFolderPath(Environment.SpecialFolder.CommonProgramFilesX86),
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs"),
            Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), Environment.GetFolderPath(Environment.SpecialFolder.UserProfile)];
        return !shared.Any(x => x.Length > 0 && Norm(x).Equals(d, StringComparison.OrdinalIgnoreCase));
    }

    /// <summary>Carpeta de un programa: la de instalación; si no la registró, la de su icono.</summary>
    internal static string? DirOf(Win32App w)
    {
        if (UsableDir(w.Location)) return Norm(w.Location!);
        if (w.Icon is { Length: > 0 } ic)
        {
            var p = Regex.Replace(ic.Trim(), @",\s*-?\d+$", "").Trim('"');
            if (p.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) && Path.GetDirectoryName(p) is { } d && UsableDir(d)) return Norm(d);
        }
        return null;
    }

    /// <summary>Ejecutables de una carpeta (hasta dos niveles, con tope), sin los que corren solos.</summary>
    internal static Func<string, IEnumerable<string>> ExesIn = dir =>
    {
        var res = new List<string>();
        void Walk(string d, int depth)
        {
            if (res.Count >= 300) return;
            try { foreach (var f in Directory.EnumerateFiles(d, "*.exe")) { res.Add(f); if (res.Count >= 300) return; } } catch { return; }
            if (depth == 0) return;
            try { foreach (var sub in Directory.EnumerateDirectories(d).Take(40)) Walk(sub, depth - 1); } catch { }
        }
        Walk(dir, 2);
        return res;
    };

    static Seen? Max(Seen? a, Seen? b) => a is null ? b : b is null ? a : b.At > a.At ? b : a;

    /// <summary>Última vez que se usó un programa clásico, o null si no hay dato.</summary>
    public static Seen? ForWin32(Win32App w, Sources s)
    {
        if (DirOf(w) is not { } dir) return null;
        Seen? best = null;
        if (s.Dirs.TryGetValue(dir, out var game)) best = game;
        foreach (var exe in ExesIn(dir))
        {
            var name = Path.GetFileName(exe);
            if (BackgroundExe().IsMatch(name)) continue;
            if (s.Paths.TryGetValue(Norm(exe), out var p)) best = Max(best, p);
            if (s.Exes.TryGetValue(name, out var e)) best = Max(best, e);
        }
        return best;
    }

    /// <summary>Última vez que se usó una app de la Store: por su «Familia!App» o por los ejecutables de su manifiesto.</summary>
    public static Seen? ForAppx(AppPkg p, Sources s, Func<string, string?>? readManifest = null)
    {
        Seen? best = null;
        var prefix = p.Family + "!";
        foreach (var (k, v) in s.Aumids) if (k.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) best = Max(best, v);
        if (p.Location is { Length: > 0 } loc)
        {
            readManifest ??= f => { try { return File.Exists(f) ? File.ReadAllText(f) : null; } catch { return null; } };
            if (readManifest(Path.Combine(loc, "AppxManifest.xml")) is { } xml)
                foreach (Match m in Regex.Matches(xml, "Executable=\"([^\"]+\\.exe)\"", RegexOptions.IgnoreCase))
                {
                    var name = Path.GetFileName(m.Groups[1].Value);
                    if (BackgroundExe().IsMatch(name)) continue;
                    if (s.Paths.TryGetValue(Norm(Path.Combine(loc, m.Groups[1].Value)), out var pp)) best = Max(best, pp);
                    if (s.Exes.TryGetValue(name, out var e)) best = Max(best, e);
                }
        }
        return best;
    }

    /// <summary>Fecha local AAAA-MM-DD para la vista.</summary>
    public static string? Day(Seen? s) => s?.At.ToLocalTime().ToString("yyyy-MM-dd");

    public static string SelfTest()
    {
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        var prevKnown = KnownFolder; var prevExes = ExesIn;
        try
        {
            static byte[] Ua(DateTime at) { var b = new byte[72]; BitConverter.GetBytes(7).CopyTo(b, 4); BitConverter.GetBytes(at.ToFileTimeUtc()).CopyTo(b, 60); return b; }
            Check(Rot13("P:\\Cebtenz Svyrf\\Nccf\\ncc.rkr") == @"C:\Program Files\Apps\app.exe" && Rot13(Rot13("Vigia 9!")) == "Vigia 9!", "UserAssist: nombres en ROT13 se descifran");

            KnownFolder = g => g == "{6D809377-6AF0-444B-8957-A3773F02200E}" ? @"C:\PF" : null;
            var s = new Sources();
            var d1 = new DateTime(2026, 3, 1, 10, 0, 0, DateTimeKind.Utc);
            AddUserAssist(s, @"{6D809377-6AF0-444B-8957-A3773F02200E}\Edit\edit.exe", Ua(d1));
            Check(s.Paths.TryGetValue(@"C:\PF\Edit\edit.exe", out var e1) && e1.At == d1 && s.Exes.ContainsKey("EDIT.EXE"), "UserAssist: carpeta conocida + ruta, con la fecha del byte 60");
            AddUserAssist(s, @"{00000000-0000-0000-0000-000000000000}\X\x.exe", Ua(d1));
            Check(!s.Exes.ContainsKey("x.exe"), "UserAssist: carpeta desconocida no se adivina");
            AddUserAssist(s, @"C:\Juego\cero.exe", new byte[72]);
            AddUserAssist(s, @"C:\Juego\corto.exe", new byte[16]);
            Check(!s.Exes.ContainsKey("cero.exe") && !s.Exes.ContainsKey("corto.exe"), "UserAssist: sin fecha o con formato viejo = sin dato");
            AddUserAssist(s, @"{A77F5D77-2E2B-44C3-A6A2-ABA601054A51}\Acceso.lnk", Ua(d1));
            Check(s.Paths.Count == 1, "UserAssist: accesos directos (.lnk) no cuentan");
            AddUserAssist(s, "Microsoft.WindowsCalculator_8wekyb3d8bbwe!App", Ua(d1));
            Check(s.Aumids.ContainsKey("Microsoft.WindowsCalculator_8wekyb3d8bbwe!App"), "UserAssist: app de la Store por su Familia!App");

            var d2 = new DateTime(2026, 10, 20, 8, 0, 0, DateTimeKind.Utc);
            AddPrefetch(s, "EDIT.EXE-1A2B3C4D.pf", d2);
            AddPrefetch(s, "NTOSBOOT-B00DFAAD.pf", d2);
            AddPrefetch(s, "EDIT.EXE-99999999.pf", d1);
            Check(s.Exes["edit.exe"].At == d2 && s.Exes["edit.exe"].Source == FromPrefetch && !s.Exes.ContainsKey("NTOSBOOT"), "Prefetch: nombre del ejecutable y la fecha más reciente");

            var acf = "\"AppState\"\n{\n\t\"appid\"\t\t\"7\"\n\t\"installdir\"\t\t\"Juego Siete\"\n\t\"LastPlayed\"\t\t\"1761000000\"\n}";
            Check(SteamLastPlayed(acf) is { } st && st.Dir == "Juego Siete" && st.At == DateTimeOffset.FromUnixTimeSeconds(1761000000).UtcDateTime, "Steam: LastPlayed de appmanifest");
            Check(SteamLastPlayed(acf.Replace("1761000000", "0")) is null && SteamLastPlayed("\"installdir\" \"x\"") is null, "Steam: nunca jugado (0) o sin LastPlayed = sin dato");

            var win = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
            Check(!UsableDir(win) && !UsableDir(Path.Combine(win, "System32")) && !UsableDir(@"D:\") && !UsableDir(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles))
                  && !UsableDir(null) && UsableDir(@"C:\PF\Edit"), "carpetas: Windows, raíz y carpetas compartidas no identifican un programa");

            ExesIn = d => d == @"C:\PF\Edit" ? [@"C:\PF\Edit\edit.exe", @"C:\PF\Edit\unins000.exe", @"C:\PF\Edit\EditUpdater.exe"] : [];
            var w = new Win32App("k", "Edit", null, "1", "machine", "x64", null, true, @"C:\PF\Edit\", 0);
            var w1 = ForWin32(w, s);
            Check(w1 is { } x1 && x1.At == d2, "programa: la fecha más reciente de sus fuentes (arranque gana al inicio)");
            AddPrefetch(s, "UNINS000.EXE-11111111.pf", DateTime.UtcNow);
            AddPrefetch(s, "EDITUPDATER.EXE-22222222.pf", DateTime.UtcNow);
            Check(ForWin32(w, s)?.At == d2, "programa: desinstalador y actualizador (corren solos) no cuentan como uso");
            Check(ForWin32(w with { Location = null }, s) is null, "programa sin carpeta: sin dato (no se inventa)");
            Check(ForWin32(w with { Location = null, Icon = "\"C:\\PF\\Edit\\edit.exe\",0" }, s)?.At == d2, "programa sin carpeta: se usa la de su icono");
            Check(ForWin32(w with { Location = win }, s) is null, "programa en la carpeta de Windows: sin dato");
            s.Dirs[@"C:\PF\Edit"] = new Seen(d2.AddDays(5), FromSteam);
            Check(ForWin32(w, s) is { Source: FromSteam } gs && gs.At == d2.AddDays(5), "juego de Steam: su LastPlayed cuenta");

            var pkg = new AppPkg("Microsoft.WindowsCalculator", "Microsoft.WindowsCalculator_1_x64__8wekyb3d8bbwe", "Microsoft.WindowsCalculator_8wekyb3d8bbwe", "1", "X64", "CN=Microsoft",
                "Store", false, false, false, false, "Ok", @"C:\WA\Calc", [], true, 0, false, null);
            Check(ForAppx(pkg, s, _ => null)?.At == d1, "app de la Store: por su Familia!App");
            AddPrefetch(s, "CALCULATORAPP.EXE-33333333.pf", d2);
            Check(ForAppx(pkg, s, f => f.EndsWith("AppxManifest.xml") ? "<Application Executable=\"CalculatorApp.exe\" EntryPoint=\"x\"/>" : null)?.At == d2,
                "app de la Store: por el ejecutable de su manifiesto");
            Check(ForAppx(pkg with { Family = "Otra_8wekyb3d8bbwe", Location = null }, s, _ => null) is null, "app de la Store sin fuentes: sin dato");

            // fuentes congeladas: en este PC UserAssist se quedó en el 16 de octubre y SysMain está apagado
            var now = new DateTime(2026, 11, 4, 12, 0, 0, DateTimeKind.Utc);
            var frozen = new Sources(); AddUserAssist(frozen, @"C:\Juego\viejo.exe", Ua(new DateTime(2026, 10, 16, 0, 0, 0, DateTimeKind.Utc)));
            var into = new Sources();
            Check(!MergeIfLive(into, frozen, now) && into.Exes.Count == 0, "fuente congelada (nada en 14 días): no se usa, no da fechas viejas falsas");
            var live = new Sources(); AddUserAssist(live, @"C:\Juego\viejo.exe", Ua(new DateTime(2026, 6, 1, 0, 0, 0, DateTimeKind.Utc))); AddUserAssist(live, @"C:\Otro\nuevo.exe", Ua(now.AddDays(-2)));
            Check(MergeIfLive(into, live, now) && into.Exes["viejo.exe"].At.Month == 6, "fuente viva: sus fechas viejas sí cuentan");
            var off = new Sources();
            Check(!MergeIfLive(off, live, now, enabled: false) && off.Exes.Count == 0, "«no anotar qué programas abres» activo: Inicio no cuenta aunque tenga fechas");

            var dev = new Dictionary<string, string> { [@"\Device\HarddiskVolume3"] = "C:" };
            var bam = new Sources(); var bb = new byte[24]; BitConverter.GetBytes(now.AddDays(-1).ToFileTimeUtc()).CopyTo(bb, 0);
            AddBam(bam, @"\Device\HarddiskVolume3\PF\Edit\edit.exe", bb, dev);
            AddBam(bam, @"\Device\HarddiskVolume9\X\x.exe", bb, dev);
            AddBam(bam, "Microsoft.WindowsCalculator_8wekyb3d8bbwe", bb, dev);
            AddBam(bam, "Version", new byte[4], dev);
            Check(bam.Paths.ContainsKey(@"C:\PF\Edit\edit.exe") && bam.Paths.Count == 1 && bam.Exes["edit.exe"].Source == FromBam, "BAM: \\Device\\HarddiskVolumeN se pasa a su letra; volumen desconocido no se adivina");
            Check(ForAppx(pkg, bam, _ => null) is { Source: FromBam }, "BAM: apps de la Store por su familia");
        }
        catch (Exception ex) { log.Add($"FAIL excepción: {ex.Message}"); }
        finally { KnownFolder = prevKnown; ExesIn = prevExes; }
        return string.Join(Environment.NewLine, log);
    }
}
