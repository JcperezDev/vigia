using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace Vigia;

/// <summary>Un resto de un programa: una carpeta o una clave del registro. Where es lo que ve el usuario (la ruta tal cual,
/// solo en tu PC). CanRemove: Vigia lo puede quitar sin permisos de administrador; si no, solo se enseña.</summary>
public sealed record Leftover(string Id, string Kind, string Where, string Scope, long Bytes, int Files, bool CanRemove, string? Why);
public sealed record LeftoverScan(string Token, string Key, string Program, string Mode, List<Leftover> Items);
/// <summary>Gone: lo que ya no estaba al ir a quitarlo (casi siempre lo borró el propio desinstalador después de la búsqueda).
/// Cuenta como limpio, no como fallo.</summary>
public sealed record LeftoverDone(string Token, string Program, int Removed, int Failed, long Bytes, string[] Errors, string? BackupId, bool Recycled, int Gone = 0);

/// <summary>
/// Restos de un programa ya desinstalado (o con el desinstalador roto). Solo busca en sitios conocidos y solo con el nombre
/// exacto del programa: carpetas en AppData, Archivos de programa y ProgramData, y claves en Software del registro.
/// Nada se quita sin que lo marques: las carpetas van a la Papelera (de ahí las recuperas) y las claves del registro se
/// guardan antes en una copia de Vigia que se puede restaurar. Lo de todo el equipo (Archivos de programa, ProgramData, HKLM)
/// solo se quita si Vigia corre como administrador (lo normal desde 0.21.12); si no, se enseña y se abre en el Explorador.
/// La copia de HKLM sale sellada por Vigia y solo se restaura con ese sello.
/// La interfaz solo manda el token y los ids; las rutas salen de la búsqueda que se hizo aquí y se vuelven a comprobar.
/// </summary>
public static class Leftovers
{
    /// <summary>Nombres de carpeta o clave que nunca son «el programa»: los comparten muchos.</summary>
    static readonly HashSet<string> Generic = new(StringComparer.OrdinalIgnoreCase)
    {
        "microsoft", "windows", "program files", "program files (x86)", "common files", "programs", "programdata", "temp", "tmp",
        "packages", "apps", "app", "games", "game", "tools", "tool", "software", "update", "updater", "launcher", "setup", "installer",
        "install", "data", "cache", "users", "public", "system", "drivers", "driver", "classes", "policies", "wow6432node", "clients",
        "registeredapplications", "appdatalow", "local", "roaming", "locallow", "start menu", "startup", "desktop", "documents",
        "downloads", "music", "pictures", "videos", "intel", "amd", "nvidia", "realtek", "google", "mozilla", "apple", "adobe",
        "oracle", "java", "python", "node", "nodejs", "steam", "steamapps", "vigia", "puente", "default", "service", "services",
        "helper", "runtime", "redistributable", "sdk", "client", "server", "settings", "config", "logs", "log", "plugins", "bin",
    };

    /// <summary>Segmentos de ruta por los que Vigia nunca entra a quitar nada.</summary>
    static readonly HashSet<string> NoGo = new(StringComparer.OrdinalIgnoreCase)
    {
        "windows", "microsoft", "windowsapps", "common files", "system32", "syswow64", "winsxs", "packages", "$recycle.bin",
        "system volume information", "windows defender", "windows nt", "windowspowershell", "internet explorer",
        // juegos con anticheat: Vigia no toca nada suyo (ni restos)
        "riot games", "riot vanguard", "valorant", "easyanticheat", "easyanticheat_eos", "battleye", "faceit", "vanguard",
    };

    /// <summary>Programas de los que Vigia nunca busca restos: anticheat y lo que lo arranca.</summary>
    static readonly Regex AntiCheat = new(@"vanguard|valorant|riot client|easy ?anti ?cheat|battl ?eye|faceit|ricochet|\bvac\b|punkbuster|xigncode|nprotect|gameguard",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    internal static bool Untouchable(Win32App app) => AntiCheat.IsMatch(app.Name) || (app.Publisher is { } p && Regex.IsMatch(p, "riot games|easy anti-cheat|battleye", RegexOptions.IgnoreCase));

    static readonly string[] RegNoGo = ["Microsoft", "Classes", "Policies", "Wow6432Node", "Clients", "RegisteredApplications", "Windows", "Vigia"];

    // ---------------------------------------------------------------- dónde se busca (las pruebas lo cambian)
    internal sealed record Places(string[] User, string[] Machine, string UserReg, bool MachineReg, string[] Protect);
    internal static Places? PlacesOverride;
    /// <summary>¿Puede Vigia quitar lo de todo el equipo? Solo con permisos de administrador (las pruebas lo fijan).</summary>
    internal static bool? AdminOverride;
    static bool Admin => AdminOverride ?? Elevation.IsAdmin;
    const string NeedAdminFolder = "Está en una carpeta de todo el equipo: necesita administrador. Ábrela y bórrala tú si quieres.";
    const string NeedAdminReg = "Es del registro de todo el equipo: necesita administrador. Vigia no lo borra.";
    static Places Default()
    {
        string F(Environment.SpecialFolder f) => Environment.GetFolderPath(f);
        var local = F(Environment.SpecialFolder.LocalApplicationData);
        var low = Path.Combine(Path.GetDirectoryName(local) ?? local, "LocalLow");
        string[] user = [F(Environment.SpecialFolder.ApplicationData), local, Path.Combine(local, "Programs"), low, F(Environment.SpecialFolder.Programs)];
        string[] machine = [F(Environment.SpecialFolder.ProgramFiles), F(Environment.SpecialFolder.ProgramFilesX86), F(Environment.SpecialFolder.CommonApplicationData),
            F(Environment.SpecialFolder.CommonPrograms)];
        string[] protect = [Settings.Dir, AppContext.BaseDirectory, F(Environment.SpecialFolder.UserProfile), F(Environment.SpecialFolder.Windows),
            F(Environment.SpecialFolder.Desktop), F(Environment.SpecialFolder.MyDocuments)];
        return new(user.Where(s => s.Length > 0).ToArray(), machine.Where(s => s.Length > 0).ToArray(), "Software", true, protect.Where(s => s.Length > 0).ToArray());
    }

    // ---------------------------------------------------------------- nombres
    static readonly Regex Tail = new(@"\s*(\((?:x64|x86|arm64|64-bit|32-bit|64 bits|32 bits|[^)]*\d[^)]*)\)|\[[^\]]*\]|[-–]?\s*v?\d+(?:\.\d+)+[\w.\-]*|\b(?:x64|x86|arm64|64-bit|32-bit)\b)\s*$",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    /// <summary>Nombres con los que se busca: el nombre tal cual y sin versión ni arquitectura al final. Ninguno genérico.</summary>
    internal static List<string> Names(string display)
    {
        var res = new List<string>();
        void Add(string s)
        {
            s = s.Trim(' ', '-', '–', '.', '_');
            if (s.Length >= 3 && s.Length <= 120 && !Generic.Contains(s) && s.IndexOfAny(Path.GetInvalidFileNameChars()) < 0
                && !res.Contains(s, StringComparer.OrdinalIgnoreCase)) res.Add(s);
        }
        Add(display);
        var n = display;
        for (var i = 0; i < 5; i++)
        {
            var m = Tail.Replace(n, "");
            if (m == n) break;
            n = m; Add(n);
        }
        return res;
    }

    /// <summary>El editor como carpeta: sin «Inc.», «LLC», «GmbH»… Solo se usa como carpeta de arriba, nunca se quita.</summary>
    internal static string? Publisher(string? p)
    {
        if (string.IsNullOrWhiteSpace(p)) return null;
        var s = Regex.Replace(p.Trim(), @"[,.]?\s*(Inc\.?|LLC|Ltd\.?|Limited|GmbH|Corp\.?|Corporation|Co\.?|S\.?A\.?|AG|B\.?V\.?|Pty|s\.r\.o\.?)\s*$", "", RegexOptions.IgnoreCase).Trim(' ', ',', '.');
        return s.Length >= 2 && s.Length <= 80 && s.IndexOfAny(Path.GetInvalidFileNameChars()) < 0 ? s : null;
    }

    // ---------------------------------------------------------------- búsqueda
    sealed record Cand(Leftover View, string Full, RegistryHive Hive, RegistryView RView);
    sealed record Found(string Key, string Program, string Mode, List<Cand> Items, DateTime At);
    static readonly Dictionary<string, Found> Cache = new(StringComparer.Ordinal);
    // carpetas que se quedaron tras quitar: solo para su botón «Abrir» (nunca para borrar); se vacía sola si crece
    static readonly Dictionary<string, List<Cand>> Opens = new(StringComparer.Ordinal);
    static void KeepOpen(string token, List<Cand> kept) { if (Opens.Count > 50) Opens.Clear(); Opens[token] = kept; }
    static readonly object Gate = new();

    static string Norm(string p) => Path.TrimEndingDirectorySeparator(Path.GetFullPath(p));
    static bool Inside(string child, string parent) =>
        child.StartsWith(Path.TrimEndingDirectorySeparator(parent) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase);
    static bool Same(string a, string b) => string.Equals(Norm(a), Norm(b), StringComparison.OrdinalIgnoreCase);

    /// <summary>¿Se puede proponer esta carpeta? null si sí; si no, el motivo (para las pruebas).</summary>
    internal static string? FolderProblem(string full, Win32App app, IReadOnlyList<Win32App> others, Places pl, Func<string, string?> runningUnder)
    {
        string f;
        try { f = Norm(full); } catch { return "ruta"; }
        if (!Path.IsPathFullyQualified(f) || f.StartsWith(@"\\", StringComparison.Ordinal)) return "ruta";
        var parts = f.Split(Path.DirectorySeparatorChar, StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length < 3) return "demasiado arriba";
        if (parts.Skip(1).Any(NoGo.Contains)) return "carpeta de Windows";
        foreach (var r in pl.User.Concat(pl.Machine).Concat(pl.Protect))
        {
            try { if (Same(f, r) || Inside(r, f)) return "carpeta del sistema"; } catch { }
        }
        foreach (var p in pl.Protect)
        {
            try { if (Inside(f, p) && !pl.User.Concat(pl.Machine).Any(r => Inside(f, r))) return "carpeta personal"; } catch { }
        }
        try { if (Settings.Dir.Length > 0 && (Same(f, Settings.Dir) || Inside(f, Settings.Dir) || Inside(Settings.Dir, f))) return "Vigia"; } catch { }
        try
        {
            var di = new DirectoryInfo(f);
            if (!di.Exists) return "no existe";
            if ((di.Attributes & FileAttributes.ReparsePoint) != 0) return "enlace";
        }
        catch { return "no se puede leer"; }
        var leaf = parts[^1];
        foreach (var o in others)
        {
            if (o.Key == app.Key) continue;
            if (Names(o.Name).Contains(leaf, StringComparer.OrdinalIgnoreCase)) return $"lo usa {o.Name}";
            if (o.Location is { Length: > 3 } loc)
            {
                try { var l = Norm(loc); if (Same(l, f) || Inside(l, f) || Inside(f, l)) return $"lo usa {o.Name}"; } catch { }
            }
        }
        if (runningUnder(f) is { } proc) return $"abierto: {proc}";
        return null;
    }

    static string Compact(string s) => new(s.ToLowerInvariant().Where(char.IsLetterOrDigit).ToArray());
    /// <summary>¿Es «leaf» la caché del actualizador de Electron de este programa? Nombre compacto igual o con poco más
    /// («tloptimizer» → «@tl-optimizerdesktop-updater»), nunca con nombres cortos, y no si otro programa instalado encaja mejor.</summary>
    internal static bool UpdaterOf(string leaf, string name, IEnumerable<string> otherNames)
    {
        if (!leaf.EndsWith("-updater", StringComparison.OrdinalIgnoreCase)) return false;
        var stem = Compact(leaf[..^"-updater".Length]); var c = Compact(name);
        if (c.Length < 6 || !stem.StartsWith(c, StringComparison.Ordinal) || stem.Length - c.Length > 10) return false;
        return !otherNames.Any(o => Compact(o) is { Length: >= 6 } oc && stem.StartsWith(oc, StringComparison.Ordinal) && oc.Length >= c.Length);
    }

    internal static bool LocationOk(string full, string name, string? pub, Places pl)
    {
        var leaf = Path.GetFileName(full);
        if (leaf.Length < 3 || Generic.Contains(leaf)) return false;
        if (pub is not null && (string.Equals(leaf, pub, StringComparison.OrdinalIgnoreCase)
            || Regex.IsMatch(pub, $@"^{Regex.Escape(leaf)}\b", RegexOptions.IgnoreCase))) return false;
        if (!pl.User.Concat(pl.Machine).Any(r => Inside(full, r) && Path.GetRelativePath(r, full).Split(Path.DirectorySeparatorChar).Length <= 2)) return false;
        return Names(name).Contains(leaf, StringComparer.OrdinalIgnoreCase)
            || Regex.IsMatch(name, $@"(^|[\s(]){Regex.Escape(leaf)}($|[\s)])", RegexOptions.IgnoreCase);
    }

    static string? RunningUnder(string folder)
    {
        foreach (var p in Process.GetProcesses())
        {
            try
            {
                using (p)
                {
                    var path = p.MainModule?.FileName;
                    if (path is not null && Inside(path, folder)) return p.ProcessName;
                }
            }
            catch { }
        }
        return null;
    }

    static (long Bytes, int Files) Size(string dir)
    {
        long b = 0; var n = 0; var sw = Stopwatch.StartNew();
        try
        {
            var opt = new EnumerationOptions { RecurseSubdirectories = true, IgnoreInaccessible = true, AttributesToSkip = FileAttributes.ReparsePoint };
            foreach (var fi in new DirectoryInfo(dir).EnumerateFiles("*", opt))
            {
                try { b += fi.Length; } catch { }
                if (++n >= 200_000 || sw.ElapsedMilliseconds > 4000) break;
            }
        }
        catch { }
        return (b, n);
    }

    /// <summary>Busca los restos de un programa. mode: «after» (ya desinstalado) o «force» (desinstalador roto: entra también
    /// su entrada en «Desinstalar programas»). installed: lo que sigue instalado (para no tocar lo que comparten).</summary>
    public static LeftoverScan Scan(Win32App app, IReadOnlyList<Win32App> installed, string mode = "after")
    {
        var pl = PlacesOverride ?? Default();
        var names = Names(app.Name);
        var pub = Publisher(app.Publisher);
        var cands = new List<Cand>();
        var admin = Admin;
        if (Untouchable(app)) names = [];   // anticheat: ni se busca
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        Func<string, string?> running = PlacesOverride is null ? RunningUnder : _ => null;

        void Folder(string path, bool userRoot)
        {
            string f;
            try { f = Norm(path); } catch { return; }
            if (!seen.Add("f|" + f)) return;
            if (FolderProblem(f, app, installed, pl, running) is not null) return;
            var (bytes, files) = Size(f);
            var user = userRoot || pl.User.Any(r => Inside(f, r));
            cands.Add(new(new($"f{cands.Count}", "folder", f, user ? "user" : "machine", bytes, files, user || admin,
                user || admin ? null : NeedAdminFolder), f, default, default));
        }

        foreach (var (roots, user) in new[] { (pl.User, true), (pl.Machine, false) })
            foreach (var r in roots)
                foreach (var nm in names)
                {
                    Folder(Path.Combine(r, nm), user);
                    if (pub is not null && !string.Equals(pub, nm, StringComparison.OrdinalIgnoreCase)) Folder(Path.Combine(r, pub, nm), user);
                }

        // apps hechas con Electron: su actualizador deja el instalador en caché en «<paquete>-updater» (p. ej. «@tl-optimizerdesktop-updater»)
        foreach (var nm in names)
            foreach (var r in pl.User)
            {
                IEnumerable<string> ds;
                try { ds = Directory.EnumerateDirectories(r, "*-updater"); } catch { continue; }
                foreach (var d in ds)
                    if (UpdaterOf(Path.GetFileName(d), nm, installed.Where(o => o.Key != app.Key).SelectMany(o => Names(o.Name)))) Folder(d, true);
            }

        // la carpeta donde dijo instalarse: solo si se llama como el programa (o es una palabra entera de su nombre) y no es la
        // del editor. Muchos registran la carpeta del editor (p. ej. donde están también los juegos): esa nunca.
        if (names.Count > 0 && app.Location is { Length: > 3 } loc)
        {
            try
            {
                var l = Norm(loc.Trim('"'));
                if (LocationOk(l, app.Name, pub, pl)) Folder(l, false);
            }
            catch { }
        }

        // registro: Software\<programa> y Software\<editor>\<programa>
        var otherNames = installed.Where(o => o.Key != app.Key).SelectMany(o => Names(o.Name)).ToHashSet(StringComparer.OrdinalIgnoreCase);
        void Reg(RegistryHive hive, RegistryView view, string sub)
        {
            var segs = sub.Split('\\');
            if (segs.Skip(1).Any(s => RegNoGo.Contains(s, StringComparer.OrdinalIgnoreCase))) return;
            if (otherNames.Contains(segs[^1])) return;
            var label = (hive == RegistryHive.CurrentUser ? @"HKCU\" : view == RegistryView.Registry32 ? @"HKLM\SOFTWARE\WOW6432Node\" : @"HKLM\")
                + (hive == RegistryHive.LocalMachine && view == RegistryView.Registry32 ? string.Join('\\', segs.Skip(1)) : sub);
            if (!seen.Add("r|" + label)) return;
            try
            {
                using var b = RegistryKey.OpenBaseKey(hive, view);
                using var k = b.OpenSubKey(sub);
                if (k is null) return;
                var user = hive == RegistryHive.CurrentUser;
                cands.Add(new(new($"r{cands.Count}", "regkey", label, user ? "user" : "machine", 0, k.ValueCount + k.SubKeyCount, user || admin,
                    user || admin ? null : NeedAdminReg), sub, hive, view));
            }
            catch { }
        }
        foreach (var nm in names)
        {
            Reg(RegistryHive.CurrentUser, RegistryView.Default, $@"{pl.UserReg}\{nm}");
            if (pub is not null && !string.Equals(pub, nm, StringComparison.OrdinalIgnoreCase)) Reg(RegistryHive.CurrentUser, RegistryView.Default, $@"{pl.UserReg}\{pub}\{nm}");
            if (!pl.MachineReg) continue;
            foreach (var v in new[] { RegistryView.Registry64, RegistryView.Registry32 })
            {
                Reg(RegistryHive.LocalMachine, v, $@"SOFTWARE\{nm}");
                if (pub is not null && !string.Equals(pub, nm, StringComparison.OrdinalIgnoreCase)) Reg(RegistryHive.LocalMachine, v, $@"SOFTWARE\{pub}\{nm}");
            }
        }

        // a la fuerza: su entrada en «Desinstalar programas» (la de tu usuario se puede quitar; la del equipo, no)
        if (mode == "force" && !Untouchable(app) && app.Key.Split(':', 3) is [var scope, var arch, var kn] && kn.Length > 0 && !kn.Contains('\\'))
        {
            var user = scope == "user";
            var label = user ? $@"HKCU\{Win32Reader.Sub}\{kn}" : arch == "x86" ? $@"HKLM\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\{kn}" : $@"HKLM\{Win32Reader.Sub}\{kn}";
            if (pl.MachineReg || user)
                cands.Add(new(new($"r{cands.Count}", "entry", label, user ? "user" : "machine", 0, 0, user || admin,
                    user || admin ? null : NeedAdminReg),
                    $@"{Win32Reader.Sub}\{kn}", user ? RegistryHive.CurrentUser : RegistryHive.LocalMachine,
                    user ? RegistryView.Default : arch == "x86" ? RegistryView.Registry32 : RegistryView.Registry64));
        }

        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(8)).ToLowerInvariant();
        lock (Gate)
        {
            foreach (var old in Cache.Where(kv => DateTime.UtcNow - kv.Value.At > TimeSpan.FromHours(2)).Select(kv => kv.Key).ToList()) Cache.Remove(old);
            Cache[token] = new(app.Key, app.Name, mode, cands, DateTime.UtcNow);
        }
        return new(token, app.Key, app.Name, mode, cands.Select(c => c.View).ToList());
    }

    // ---------------------------------------------------------------- quitar
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct SHFILEOPSTRUCT
    {
        public IntPtr hwnd; public uint wFunc; public string pFrom; public string? pTo; public ushort fFlags;
        [MarshalAs(UnmanagedType.Bool)] public bool fAnyOperationsAborted; public IntPtr hNameMappings; public string? lpszProgressTitle;
    }
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SHFileOperationW(ref SHFILEOPSTRUCT op);
    const uint FO_DELETE = 0x0003;
    // FOF_ALLOWUNDO: a la Papelera. FOF_WANTNUKEWARNING: si no cabe en la Papelera, Windows pregunta antes de borrarlo del todo.
    const ushort FOF_SILENT = 0x0004, FOF_NOCONFIRMATION = 0x0010, FOF_ALLOWUNDO = 0x0040, FOF_NOERRORUI = 0x0400, FOF_WANTNUKEWARNING = 0x4000;

    /// <summary>Manda una carpeta (o un archivo) a la Papelera. null si quedó fuera; si no, el problema.</summary>
    internal static string? Recycle(string dir)
    {
        var op = new SHFILEOPSTRUCT
        {
            wFunc = FO_DELETE, pFrom = dir + "\0\0",
            fFlags = FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_SILENT | FOF_NOERRORUI | FOF_WANTNUKEWARNING,
        };
        var rc = SHFileOperationW(ref op);
        if (op.fAnyOperationsAborted) return "Lo cancelaste.";
        if (rc != 0) return $"Windows no la pudo mover a la Papelera (código {rc}). ¿Hay algo abierto dentro?";
        return Directory.Exists(dir) || File.Exists(dir) ? "Sigue ahí: puede que algo dentro esté en uso." : null;
    }

    /// <summary>Quita lo marcado de una búsqueda. Lo de todo el equipo, solo si Vigia sigue siendo administrador ahora mismo.</summary>
    public static LeftoverDone Remove(string token, IReadOnlyCollection<string> ids, IReadOnlyList<Win32App>? installedNow = null)
    {
        Found? f;
        lock (Gate) Cache.TryGetValue(token, out f);
        if (f is null) return new(token, "", 0, 0, 0, ["Esta búsqueda ya caducó: vuelve a buscar los restos."], null, false);
        var installed = installedNow ?? Win32Reader.Read();
        // ya desinstalado: si vuelve a estar registrado (lo reinstalaste), no se toca nada
        if (f.Mode == "after" && installed.Any(w => w.Key == f.Key))
            return new(token, f.Program, 0, 0, 0, [$"{f.Program} vuelve a estar instalado: no se quitó nada."], null, false);
        var pl = PlacesOverride ?? Default();
        var app = new Win32App(f.Key, f.Program, null, null, "", "", null, false, null, 0);
        Func<string, string?> running = PlacesOverride is null ? RunningUnder : _ => null;
        var admin = Admin;
        var errors = new List<string>();
        var pick = new List<Cand>();
        foreach (var c in f.Items.Where(c => ids.Contains(c.View.Id) && c.View.CanRemove))
        {
            if (c.View.Scope == "machine" && !admin) { errors.Add($"{c.View.Where}: necesita administrador; no se tocó."); continue; }
            pick.Add(c);
        }
        int removed = 0, failed = errors.Count, gone = 0; long bytes = 0; string? backup = null; var recycled = false;

        var keys = pick.Where(c => c.View.Kind is "regkey" or "entry").ToList();
        if (keys.Count > 0)
        {
            var items = new List<JsonObject>();
            var copied = new List<string>();
            foreach (var k in keys)
            {
                // la ruta que ve el usuario es la ruta entera (HKCU\… o HKLM\SOFTWARE[\WOW6432Node]\…): se copia y se borra esa
                var path = k.View.Where;
                if (!RegTree.Exists(path)) { gone++; continue; }   // ya la quitó el desinstalador: nada que copiar ni borrar
                if (BackupGuard.RegTreeOk(new JsonObject { ["t"] = "regtree", ["path"] = path, ["tree"] = new JsonObject(), ["label"] = "x" }, machineAllowed: true) is { } bad)
                { failed++; errors.Add($"{path}: no se tocó ({bad})."); continue; }
                if (RegTree.CaptureAt(path) is { } tree) { items.Add(RegTree.ItemAt(path, tree, $"Registro: {path}")); copied.Add(path); }
                else { failed++; errors.Add($"{path}: no se pudo copiar antes de borrar; no se tocó."); }
            }
            backup = items.Count > 0 ? Backups.Save("restos", $"Restos de {f.Program}", items) : null;
            if (items.Count > 0 && backup is null) { errors.Add("No se pudo guardar la copia del registro: no se borró ninguna clave."); failed += items.Count; }
            else
                foreach (var path in copied)
                {
                    try { RegTree.DeleteAt(path); removed++; }
                    catch (Exception ex) { failed++; errors.Add($"{path}: {ex.Message}"); }
                }
        }

        foreach (var c in pick.Where(c => c.View.Kind == "folder"))
        {
            // ya no está (la borró el desinstalador después de la búsqueda): limpio, no es un fallo
            if (!Directory.Exists(c.Full) && !File.Exists(c.Full)) { gone++; continue; }
            // se vuelve a mirar todo justo antes: si algo cambió desde la búsqueda, no se toca
            if (FolderProblem(c.Full, app, installed, pl, running) is { } why) { failed++; errors.Add($"{c.Full}: no se tocó ({why})."); continue; }
            var (b, _) = Size(c.Full);
            if (Recycle(c.Full) is { } err) { failed++; errors.Add($"{c.Full}: {err}"); }
            else { removed++; bytes += b; recycled = true; }
        }
        lock (Gate)
        {
            Cache.Remove(token);
            // lo que se quedó sigue teniendo su botón «Abrir»: solo eso, la búsqueda ya no sirve para borrar
            var kept = f.Items.Where(c => c.View.Kind == "folder" && !pick.Contains(c)).ToList();
            if (kept.Count > 0) KeepOpen(token, kept);
        }
        return new(token, f.Program, removed, failed, bytes, errors.ToArray(), backup, recycled, gone);
    }

    /// <summary>Tras desinstalar: busca los restos y quita en el acto todo lo que se puede quitar (carpetas a la Papelera,
    /// claves con copia en Copias de seguridad), sin preguntar más. Lo que no se puede (otro programa vive ahí, está abierto,
    /// pide administrador) se queda y se cuenta. Mismo cuidado que el botón: Remove vuelve a mirar todo justo antes.</summary>
    public static (LeftoverScan Scan, LeftoverDone? Done) AfterUninstall(Win32App before, IReadOnlyList<Win32App> installedNow)
    {
        var scan = Scan(before, installedNow);
        var ids = scan.Items.Where(i => i.CanRemove).Select(i => i.Id).ToHashSet();
        if (ids.Count == 0)
        {
            lock (Gate) { if (Cache.Remove(scan.Token, out var fo) && fo.Items.Any(c => c.View.Kind == "folder")) KeepOpen(scan.Token, fo.Items.Where(c => c.View.Kind == "folder").ToList()); }
            return (scan, null);
        }
        return (scan, Remove(scan.Token, ids, installedNow));
    }

    /// <summary>¿Se quedó solo porque Vigia no tenía permisos de administrador?</summary>
    public static bool NeedsAdmin(Leftover i) => !i.CanRemove && i.Scope == "machine" && i.Why is NeedAdminFolder or NeedAdminReg;

    /// <summary>Lo de todo el equipo de un programa recién desinstalado (lo hace el ayudante con permisos). Lo de tu usuario no:
    /// eso lo quita la ventana, que es tu usuario de verdad. Si el programa sigue instalado, no se toca nada.</summary>
    public static (LeftoverScan Scan, LeftoverDone? Done) AfterUninstallMachine(Win32App before, IReadOnlyList<Win32App> installedNow)
    {
        if (installedNow.Any(w => w.Key == before.Key)) return (new("", before.Key, before.Name, "after", []), null);
        var scan = Scan(before, installedNow);
        var ids = scan.Items.Where(i => i.CanRemove && i.Scope == "machine").Select(i => i.Id).ToHashSet();
        if (ids.Count == 0) { lock (Gate) Cache.Remove(scan.Token); return (scan, null); }
        return (scan, Remove(scan.Token, ids, installedNow));
    }

    /// <summary>Junta lo que quitó la ventana (tu usuario) con lo que quitó el ayudante (todo el equipo) en un solo resultado.
    /// Lo que el ayudante quitó deja de salir como «se quedó»; lo que no pudo sigue saliendo, con su motivo.</summary>
    public static (LeftoverScan Scan, LeftoverDone? Done) Merge((LeftoverScan Scan, LeftoverDone? Done) local, (LeftoverScan Scan, LeftoverDone? Done) machine)
    {
        var (ls, ld) = local; var (ms, md) = machine;
        if (md is null) return local;
        bool Failed(string where) => md.Errors.Any(e => e.StartsWith(where + ":", StringComparison.OrdinalIgnoreCase));
        var done = ms.Items.Where(i => i.Scope == "machine" && i.CanRemove && !Failed(i.Where)).Select(i => i.Where).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var items = ls.Items.Select(i => i.Scope == "machine" && done.Contains(i.Where) ? i with { CanRemove = true, Why = null } : i).ToList();
        var d = new LeftoverDone(ld?.Token ?? ls.Token, ls.Program, (ld?.Removed ?? 0) + md.Removed, (ld?.Failed ?? 0) + md.Failed, (ld?.Bytes ?? 0) + md.Bytes,
            [.. ld?.Errors ?? [], .. md.Errors], ld?.BackupId ?? md.BackupId, (ld?.Recycled ?? false) || md.Recycled, (ld?.Gone ?? 0) + md.Gone);
        return (ls with { Items = items }, d);
    }

    /// <summary>El ayudante no pudo (dijiste que no al permiso, o falló): todo queda como estaba y se dice por qué.</summary>
    public static LeftoverDone WithNote(LeftoverScan scan, LeftoverDone? done, string note) =>
        done is null ? new(scan.Token, scan.Program, 0, 0, 0, [note], null, false) : done with { Errors = [.. done.Errors, note] };

    /// <summary>Abre una carpeta de la búsqueda en el Explorador (para lo que necesita administrador).</summary>
    public static bool Open(string token, string id)
    {
        Found? f;
        List<Cand>? kept = null;
        lock (Gate) { Cache.TryGetValue(token, out f); Opens.TryGetValue(token, out kept); }
        var c = (f?.Items ?? kept)?.FirstOrDefault(x => x.View.Id == id && x.View.Kind == "folder");
        if (c is null || !Directory.Exists(c.Full)) return false;
        try
        {
            var psi = new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe")) { UseShellExecute = false };
            psi.ArgumentList.Add(c.Full);
            Process.Start(psi)?.Dispose();
            return true;
        }
        catch { return false; }
    }

    // ---------------------------------------------------------------- pruebas
    public static string SelfTest()
    {
        var sb = new System.Text.StringBuilder();
        void Check(bool ok, string what) => sb.AppendLine($"{(ok ? "OK  " : "FAIL")} {what}");
        var n = Names("Foo Studio 2.4.1 (x64)");
        Check(n.Contains("Foo Studio 2.4.1 (x64)") && n.Contains("Foo Studio") && !n.Contains("Foo"), "restos: nombres sin versión ni arquitectura, sin recortar de más");
        Check(Names("Tools").Count == 0 && Names("Steam").Count == 0 && Names("Microsoft").Count == 0, "restos: nombres genéricos nunca se buscan");
        Check(Names("Foo v3.2").Contains("Foo"), "restos: «v3.2» al final se quita");
        Check(UpdaterOf("@tl-optimizerdesktop-updater", "TL Optimizer", []) && UpdaterOf("foo-studio-updater", "Foo Studio", [])
              && !UpdaterOf("tl-optimizer", "TL Optimizer", []) && !UpdaterOf("abc-updater", "ABC", [])
              && !UpdaterOf("foostudioproextra-plus-updater", "Foo Studio", []) && !UpdaterOf("foo-studio-pro-updater", "Foo Studio", ["Foo Studio Pro"]),
            "restos: la caché del actualizador de una app Electron («<paquete>-updater») es suya; corta u otra que encaja mejor, no");
        Check(Publisher("Foo Software, Inc.") == "Foo Software" && Publisher("Bar GmbH") == "Bar" && Publisher(null) is null, "restos: editor sin «Inc.» ni «GmbH»");

        var root = Path.Combine(Path.GetTempPath(), "vigia-prueba-restos-" + Environment.ProcessId);
        var regRoot = @"Software\VigiaPruebaRestos" + Environment.ProcessId;
        try
        {
            string D(params string[] p) { var d = Path.Combine([root, .. p]); Directory.CreateDirectory(d); return d; }
            var userR = D("u", "AppData"); var machR = D("m", "Program Files"); var prot = D("u");
            var a1 = D("u", "AppData", "Foo Studio"); File.WriteAllText(Path.Combine(a1, "x.txt"), "hola");
            var a2 = D("u", "AppData", "Foo Labs", "Foo Studio");
            var a3 = D("m", "Program Files", "Foo Studio");
            var a4 = D("u", "AppData", "@foo-studiodesktop-updater"); File.WriteAllText(Path.Combine(a4, "installer.exe"), "x");
            D("u", "AppData", "Microsoft", "Foo Studio");
            var shared = D("u", "AppData", "Bar Suite");
            D("u", "AppData", "Tools");
            PlacesOverride = new([userR], [machR], regRoot, false, [prot]);
            AdminOverride = false;
            using (var k = Registry.CurrentUser.CreateSubKey($@"{regRoot}\Foo Studio"))
            {
                k.SetValue("Tema", "oscuro"); k.SetValue("Veces", 7, RegistryValueKind.DWord);
                k.SetValue("Lista", new[] { "a", "b" }, RegistryValueKind.MultiString); k.SetValue("Bin", new byte[] { 1, 2, 3 }, RegistryValueKind.Binary);
                using var s = k.CreateSubKey("Ventana"); s.SetValue("Ancho", 800L, RegistryValueKind.QWord);
            }
            Registry.CurrentUser.CreateSubKey($@"{regRoot}\Bar Suite")?.Dispose();
            var app = new Win32App("user::foo", "Foo Studio 2.4.1 (x64)", "Foo Labs Inc.", "2.4.1", "user", "", null, true, a3, 0);
            var other = new Win32App("user::bar", "Bar Suite", "Bar", "1", "user", "", null, true, null, 0);
            var scan = Scan(app, [other]);
            var w = scan.Items.Select(i => i.Where).ToList();
            Check(w.Contains(a4) && scan.Items.First(i => i.Where == a4) is { CanRemove: true, Scope: "user" }, "restos: encuentra la caché de su actualizador («…-updater»)");
            Check(w.Contains(a1) && w.Contains(a2), "restos: encuentra AppData\\<programa> y AppData\\<editor>\\<programa>");
            Check(w.Contains(a3) && scan.Items.First(i => i.Where == a3) is { CanRemove: false, Scope: "machine" }, "restos: Archivos de programa se enseña pero no se quita sin administrador");
            Check(!w.Any(x => x.Contains(@"\Microsoft\", StringComparison.OrdinalIgnoreCase)), "restos: nunca dentro de una carpeta Microsoft");
            Check(!w.Contains(shared) && !w.Any(x => x.EndsWith(@"\Tools", StringComparison.OrdinalIgnoreCase)), "restos: lo de otro programa instalado y lo genérico no salen");
            var regItem = scan.Items.FirstOrDefault(i => i.Kind == "regkey" && i.Where.EndsWith(@"\Foo Studio"));
            Check(regItem is { CanRemove: true, Scope: "user" }, "restos: encuentra su clave en HKCU\\Software");
            Check(!scan.Items.Any(i => i.Where.EndsWith(@"\Bar Suite")), "restos: la clave de otro programa instalado no sale");
            Check(scan.Items.First(i => i.Where == a1).Bytes == 4, "restos: mide lo que ocupa");
            Check(FolderProblem(userR, app, [], PlacesOverride, _ => null) is not null && FolderProblem(root, app, [], PlacesOverride, _ => null) is not null,
                "restos: la carpeta raíz de AppData o de más arriba nunca se propone");
            Check(FolderProblem(a1, app, [], PlacesOverride, _ => "foo") is not null, "restos: si hay un programa abierto desde ahí, no se toca");
            Check(FolderProblem(a1, app, [new("user::x", "Otro", null, null, "user", "", null, true, Path.Combine(a1, "sub"), 0)], PlacesOverride, _ => null) is not null,
                "restos: si otro programa instalado vive dentro, no se toca");
            Check(FolderProblem(@"C:\Windows\System32\Foo Studio", app, [], PlacesOverride, _ => null) is not null, "restos: nada dentro de Windows");

            // reinstalado entre la búsqueda y el clic: no se quita nada
            var back = Remove(scan.Token, scan.Items.Select(i => i.Id).ToList(), [app, other]);
            Check(back.Removed == 0 && Directory.Exists(a1), "restos: si el programa vuelve a estar instalado, no se quita nada");
            scan = Scan(app, [other]);
            var tree = RegTree.Capture($@"{regRoot}\Foo Studio");
            Check(tree is not null && RegTree.Label($@"{regRoot}\Foo Studio") == $@"HKCU\{regRoot}\Foo Studio", "restos: copia del registro antes de borrar");
            var ids = scan.Items.Where(i => i.Where == a1 || i.Kind == "regkey" || i.Where == a3).Select(i => i.Id).ToList();
            var done = Remove(scan.Token, ids, [other]);
            Check(!Directory.Exists(a1), "restos: la carpeta marcada va a la Papelera");
            Check(Directory.Exists(a3), "restos: lo que necesita administrador no se toca aunque llegue marcado");
            Check(Directory.Exists(a2), "restos: lo no marcado no se toca");
            using (var gone = Registry.CurrentUser.OpenSubKey($@"{regRoot}\Foo Studio")) Check(gone is null, "restos: la clave marcada se borra");
            Check(done.BackupId is not null || done.Errors.Any(e => e.Contains("copia")), "restos: sin copia guardada no se borra el registro (o hay copia)");
            Check(Remove(scan.Token, ids, [other]).Errors.Length == 1, "restos: una búsqueda no se puede usar dos veces");
            if (tree is not null)
            {
                RegTree.Restore(RegTree.Item($@"{regRoot}\Foo Studio", tree, "x"));
                using var k = Registry.CurrentUser.OpenSubKey($@"{regRoot}\Foo Studio\Ventana");
                using var k0 = Registry.CurrentUser.OpenSubKey($@"{regRoot}\Foo Studio");
                Check(k is not null && (long)k.GetValue("Ancho")! == 800 && (int)k0!.GetValue("Veces")! == 7 && ((string[])k0.GetValue("Lista")!).Length == 2
                    && ((byte[])k0.GetValue("Bin")!).Length == 3, "restos: «Deshacer» vuelve a poner la clave con sus valores y tipos");
            }
            Check(BackupGuard.RegTreeOk(RegTree.Item(@"Software\Foo", new JsonObject(), "x")) is null, "restos: copia de HKCU\\Software\\<programa> válida");
            JsonObject M(string path) => RegTree.ItemAt(path, new JsonObject(), "x");
            Check(BackupGuard.RegTreeOk(M(@"HKLM\SOFTWARE\Foo"), machineAllowed: true) is null
                && BackupGuard.RegTreeOk(M(@"HKLM\SOFTWARE\Foo Labs\Foo Studio"), machineAllowed: true) is null
                && BackupGuard.RegTreeOk(M(@"HKLM\SOFTWARE\WOW6432Node\Foo"), machineAllowed: true) is null
                && BackupGuard.RegTreeOk(M(@"HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\{A1B2}"), machineAllowed: true) is null
                && BackupGuard.RegTreeOk(M(@"HKLM\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\Foo"), machineAllowed: true) is null,
                "restos: con sello, la copia de HKLM\\SOFTWARE\\<programa> y su entrada del equipo es válida");
            Check(BackupGuard.RegTreeOk(M(@"HKLM\SOFTWARE\Microsoft\Foo"), machineAllowed: true) is not null
                && BackupGuard.RegTreeOk(M(@"HKLM\SOFTWARE\WOW6432Node\Microsoft\Foo"), machineAllowed: true) is not null
                && BackupGuard.RegTreeOk(M(@"HKLM\SOFTWARE\Classes\exefile"), machineAllowed: true) is not null
                && BackupGuard.RegTreeOk(M(@"HKLM\SOFTWARE\Policies\Foo"), machineAllowed: true) is not null
                && BackupGuard.RegTreeOk(M(@"HKLM\SYSTEM\CurrentControlSet\Services\Foo"), machineAllowed: true) is not null
                && BackupGuard.RegTreeOk(M(@"HKLM\SOFTWARE\Foo\Bar\Baz"), machineAllowed: true) is not null
                && BackupGuard.RegTreeOk(M(@"HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Run"), machineAllowed: true) is not null
                && BackupGuard.RegTreeOk(M(@"HKCR\exefile"), machineAllowed: true) is not null,
                "restos: ni con sello se restaura Microsoft, Classes, Policies, SYSTEM ni nada fuera de SOFTWARE\\<programa>");
            Check(BackupGuard.RegTreeOk(RegTree.Item(@"Software\Microsoft\Windows", new JsonObject(), "x")) is not null
                && BackupGuard.RegTreeOk(new JsonObject { ["t"] = "regtree", ["path"] = @"HKLM\SOFTWARE\Foo", ["tree"] = new JsonObject(), ["label"] = "x" }) is not null
                && BackupGuard.RegTreeOk(RegTree.Item(@"Software\Classes\exefile", new JsonObject(), "x")) is not null,
                "restos: una copia que apunte a Microsoft, Classes o HKLM se rechaza");
            var pl2 = new Places([@"C:\U\AppData"], [@"C:\PF"], "Software", false, []);
            Check(!LocationOk(@"C:\PF\Epic Games", "Epic Games Launcher", "Epic Games", pl2) && LocationOk(@"C:\PF\CPUID\CPU-Z", "CPUID CPU-Z 3.01", "CPUID", pl2)
                && !LocationOk(@"C:\PF\Foo\Bar\Baz", "Baz", null, pl2) && !LocationOk(@"C:\Otro\Baz", "Baz", null, pl2),
                "restos: la carpeta de instalación solo cuenta si se llama como el programa, nunca la del editor");
            var vg = Scan(new("machine:x64:vg", "Riot Vanguard", "Riot Games, Inc.", "1", "machine", "x64", null, true, null, 0), []);
            var vl = Scan(new("user::val", "VALORANT", "Riot Games, Inc.", "1", "user", "", null, true, null, 0), []);
            var riot = D("u", "AppData", "Riot Games", "Foo Studio");
            Check(vg.Items.Count == 0 && vl.Items.Count == 0 && FolderProblem(riot, app, [], PlacesOverride!, _ => null) is not null,
                "restos: anticheat (Vanguard, VALORANT, Riot) nunca se busca ni se toca");
            Win32App W(string? u, string? msi = null) => new("user::x", "X", null, null, "user", "", msi, u is not null, null, 0, u);
            Check(ProgramUninstall.Broken(W(null)) && !ProgramUninstall.Broken(W(null, "{A}"))
                && ProgramUninstall.Broken(W(@"""C:\No\Existe\unins000.exe"" /x"), _ => false)
                && !ProgramUninstall.Broken(W(@"""C:\Prog\unins000.exe"""), _ => true)
                && !ProgramUninstall.Broken(W(@"rundll32.exe dfshim.dll,ShArpMaintain app.application"), _ => false),
                "restos: «desinstalador roto» solo si no hay ninguno o su .exe ya no existe");
            var force = Scan(new("user::VigiaNoExiste" + Environment.ProcessId, "Foo Studio", null, null, "user", "", null, false, null, 0), [], "force");
            Check(force.Items.Any(i => i.Kind == "entry" && i.CanRemove), "restos: a la fuerza incluye su entrada de «Desinstalar programas»");

            // Vigia como administrador: lo de todo el equipo también se puede quitar (a la Papelera), y se vuelve a mirar al quitar
            AdminOverride = true;
            var adm = Scan(app, [other]);
            Check(adm.Items.FirstOrDefault(i => i.Where == a3) is { CanRemove: true, Scope: "machine", Why: null },
                "restos: como administrador, Archivos de programa se puede marcar");
            AdminOverride = false;
            var lost = Remove(adm.Token, adm.Items.Where(i => i.Where == a3).Select(i => i.Id).ToList(), [other]);
            Check(Directory.Exists(a3) && lost.Removed == 0 && lost.Failed == 1, "restos: si al quitar ya no es administrador, lo del equipo no se toca");
            AdminOverride = true;
            adm = Scan(app, [other]);
            var okm = Remove(adm.Token, adm.Items.Where(i => i.Where == a3).Select(i => i.Id).ToList(), [other]);
            Check(!Directory.Exists(a3) && okm.Removed == 1 && okm.Recycled, "restos: como administrador, la carpeta del equipo marcada va a la Papelera");

            // al desinstalar: se quita todo lo que se puede sin preguntar; lo que no se puede, se queda y se cuenta
            AdminOverride = false;
            var b1 = D("u", "AppData", "Foo Studio"); File.WriteAllText(Path.Combine(b1, "y.txt"), "adios");
            var b3 = D("m", "Program Files", "Foo Studio");
            using (var k = Registry.CurrentUser.CreateSubKey($@"{regRoot}\Foo Studio")) k.SetValue("Tema", "claro");
            var (asc, adone) = AfterUninstall(app, [other]);
            using (var gone = Registry.CurrentUser.OpenSubKey($@"{regRoot}\Foo Studio"))
                Check(adone is not null && !Directory.Exists(b1) && !Directory.Exists(a2) && gone is null && adone.Recycled && adone.BackupId is not null,
                    "restos al desinstalar: carpetas a la Papelera y clave borrada con copia, sin marcar nada");
            Check(Directory.Exists(b3) && Directory.Exists(shared) && asc.Items.Any(i => i.Where == b3 && !i.CanRemove),
                "restos al desinstalar: lo que pide administrador y lo de otro programa se quedan");
            Check(Remove(asc.Token, asc.Items.Select(i => i.Id).ToList(), [other]).Errors.Length == 1, "restos al desinstalar: la búsqueda ya no sirve para otro borrado");
            {
                var b3id = asc.Items.First(i => i.Where == b3).Id;
                List<Cand>? ko; lock (Gate) Opens.TryGetValue(asc.Token, out ko);
                Check(ko?.Any(c => c.View.Id == b3id) == true, "restos al desinstalar: lo que se quedó conserva su botón «Abrir»");
            }
            Check(asc.Items.Where(i => i.Where == b3).All(NeedsAdmin) && !asc.Items.Where(i => i.Scope == "user").Any(NeedsAdmin),
                "restos al desinstalar: se sabe qué se quedó solo por falta de administrador");
            // la parte de todo el equipo la hace el ayudante con permisos: solo eso, y luego sale todo junto en un resultado
            var bu = D("u", "AppData", "Foo Studio");
            AdminOverride = true;
            var (msc, mdone) = AfterUninstallMachine(app, [other]);
            AdminOverride = false;
            Check(!Directory.Exists(b3) && Directory.Exists(bu) && mdone is { Removed: 1, Failed: 0, Recycled: true },
                "restos (ayudante): quita lo de todo el equipo y no toca lo de tu usuario");
            {
                // lo que manda el ayudante viaja como JSON: tiene que volver igual
                var wire = System.Text.Json.JsonSerializer.SerializeToElement(new { scan = msc, done = mdone }, new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web));
                var bs = System.Text.Json.JsonSerializer.Deserialize<LeftoverScan>(wire.GetProperty("scan"), Program.Json); var bd = System.Text.Json.JsonSerializer.Deserialize<LeftoverDone>(wire.GetProperty("done"), Program.Json);
                Check(bs is not null && bd is not null && bs.Items.Count == msc.Items.Count && bs.Items.Select(i => i.Where).SequenceEqual(msc.Items.Select(i => i.Where))
                    && bd.Removed == mdone!.Removed && bd.Recycled == mdone.Recycled && bd.Gone == mdone.Gone, "restos (ayudante): el resultado llega entero a la ventana");
            }
            var (jsc, jdone) = Merge((asc, adone), (msc, mdone));
            Check(!jsc.Items.Any(i => !i.CanRemove && i.Where == b3) && jsc.Items.Any(i => i.Where == shared) == asc.Items.Any(i => i.Where == shared)
                && jdone is not null && jdone.Removed == adone!.Removed + 1 && jdone.Failed == adone.Failed && jdone.BackupId == adone.BackupId,
                "restos: el resultado junto ya no enseña como «se quedó» lo que quitó el ayudante y suma lo quitado");
            var (fsc, fdone) = Merge((asc, adone), (msc, mdone with { Removed = 0, Failed = 1, Errors = [b3 + ": Sigue ahí: puede que algo dentro esté en uso."] }));
            Check(fsc.Items.Any(i => i.Where == b3 && !i.CanRemove) && fdone!.Failed == adone.Failed + 1, "restos: lo que el ayudante no pudo quitar sigue saliendo, con su motivo");
            var b4 = D("m", "Program Files", "Foo Studio");
            AdminOverride = true;
            var (_, still) = AfterUninstallMachine(app, [app, other]);
            AdminOverride = false;
            Check(still is null && Directory.Exists(b4), "restos (ayudante): si el programa sigue instalado, no toca nada");
            var noted = WithNote(asc, null, "Sin permiso: lo de todo el equipo se quedó.");
            Check(noted.Removed == 0 && noted.Failed == 0 && noted.Errors.Length == 1, "restos: si dices que no al permiso, todo queda como estaba y se dice");
            Directory.Delete(bu, true); Directory.Delete(b4, true);
            // el caso de la captura: el desinstalador borra sus carpetas unos segundos después de la búsqueda
            var g1 = D("u", "AppData", "Foo Studio"); File.WriteAllText(Path.Combine(g1, "z.txt"), "tarde");
            using (var k = Registry.CurrentUser.CreateSubKey($@"{regRoot}\Foo Studio")) k.SetValue("Tema", "oscuro");
            var gsc = Scan(app, [other]);
            var gids = gsc.Items.Where(i => i.CanRemove && (i.Where == g1 || i.Kind == "regkey")).Select(i => i.Id).ToList();
            Directory.Delete(g1, true); Registry.CurrentUser.DeleteSubKeyTree($@"{regRoot}\Foo Studio", false);
            var gdone = Remove(gsc.Token, gids, [other]);
            Check(gids.Count == 2 && gdone.Gone == 2 && gdone.Failed == 0 && gdone.Errors.Length == 0 && gdone.BackupId is null,
                "restos: lo que ya no está al quitar (lo borró el desinstalador) cuenta como limpio, no como fallo ni «no existe»");
            var bk = D("u", "AppData", "Foo Studio");
            var (_, again) = AfterUninstall(app, [app, other]);
            Check(again is not null && again.Removed == 0 && Directory.Exists(bk), "restos al desinstalar: si sigue instalado (canceló el desinstalador), no se toca nada");
            var (esc, edone) = AfterUninstall(new("user::nada", "Programa Que No Dejo Nada", null, null, "user", "", null, true, null, 0), []);
            Check(esc.Items.Count == 0 && edone is null, "restos al desinstalar: si no dejó nada, no se quita nada");
        }
        catch (Exception ex) { Check(false, "restos: excepción " + ex.Message); }
        finally
        {
            PlacesOverride = null;
            AdminOverride = null;
            try { Registry.CurrentUser.DeleteSubKeyTree(regRoot, false); } catch { }
            try { Directory.Delete(root, true); } catch { }
        }
        return sb.ToString();
    }
}

/// <summary>Una clave del registro con todo lo de dentro, como JSON, para poder volver a ponerla. La ruta va entera:
/// «HKCU\Software\…» (tu usuario) o «HKLM\SOFTWARE\…» (todo el equipo, vista de 64 bits: lo de 32 bits va por WOW6432Node).</summary>
public static class RegTree
{
    const int MaxValues = 5000;
    public static string Label(string sub) => @"HKCU\" + sub;

    /// <summary>La raíz y la subclave de una ruta «HKCU\…»/«HKLM\…». null si es de otra raíz.</summary>
    internal static (RegistryHive Hive, string Sub)? Split(string path)
    {
        if (path.StartsWith(@"HKCU\", StringComparison.OrdinalIgnoreCase) && path.Length > 5) return (RegistryHive.CurrentUser, path[5..]);
        if (path.StartsWith(@"HKLM\", StringComparison.OrdinalIgnoreCase) && path.Length > 5) return (RegistryHive.LocalMachine, path[5..]);
        return null;
    }

    static RegistryKey Base(RegistryHive hive) =>
        RegistryKey.OpenBaseKey(hive, hive == RegistryHive.LocalMachine ? RegistryView.Registry64 : RegistryView.Default);

    /// <summary>Clave de tu usuario (ruta sin «HKCU\»).</summary>
    public static JsonObject? Capture(string sub) => CaptureAt(Label(sub));

    /// <summary>Clave con su ruta entera («HKCU\…» o «HKLM\…»).</summary>
    public static JsonObject? CaptureAt(string path)
    {
        try
        {
            if (Split(path) is not var (hive, sub)) return null;
            using var b = Base(hive);
            using var k = b.OpenSubKey(sub);
            if (k is null) return null;
            var count = 0;
            return Node(k, 0, ref count);
        }
        catch { return null; }
    }

    /// <summary>¿Sigue la clave? Si no se puede saber (sin permiso), se da por que sí, para no saltársela.</summary>
    public static bool Exists(string path)
    {
        try
        {
            if (Split(path) is not var (hive, sub)) return true;
            using var b = Base(hive);
            using var k = b.OpenSubKey(sub);
            return k is not null;
        }
        catch { return true; }
    }

    /// <summary>Borra la clave entera (después de copiarla). Lanza si Windows no deja.</summary>
    public static void DeleteAt(string path)
    {
        if (Split(path) is not var (hive, sub)) throw new InvalidOperationException("clave no válida.");
        using var b = Base(hive);
        b.DeleteSubKeyTree(sub, false);
    }

    static JsonObject? Node(RegistryKey k, int depth, ref int count)
    {
        if (depth > 12) return null;
        var vals = new JsonArray();
        foreach (var n in k.GetValueNames())
        {
            if (++count > MaxValues) throw new InvalidOperationException("demasiado grande");
            var kind = k.GetValueKind(n);
            var v = k.GetValue(n, null, RegistryValueOptions.DoNotExpandEnvironmentNames);
            JsonNode? data = kind switch
            {
                RegistryValueKind.String or RegistryValueKind.ExpandString => (string?)v,
                RegistryValueKind.DWord => v is int i ? i : 0,
                RegistryValueKind.QWord => v is long l ? l : 0,
                RegistryValueKind.MultiString => new JsonArray(((string[]?)v ?? []).Select(s => (JsonNode?)s).ToArray()),
                RegistryValueKind.Binary => Convert.ToBase64String((byte[]?)v ?? []),
                _ => null,
            };
            if (data is null && kind is not (RegistryValueKind.String or RegistryValueKind.ExpandString)) continue;   // tipos raros: no se copian
            vals.Add(new JsonObject { ["n"] = n, ["k"] = kind.ToString(), ["v"] = data });
        }
        var subs = new JsonObject();
        foreach (var s in k.GetSubKeyNames())
        {
            using var c = k.OpenSubKey(s);
            if (c is not null && Node(c, depth + 1, ref count) is { } child) subs[s] = child;
        }
        return new JsonObject { ["values"] = vals, ["keys"] = subs };
    }

    public static JsonObject Item(string sub, JsonObject tree, string label) => ItemAt(Label(sub), tree, label);
    public static JsonObject ItemAt(string path, JsonObject tree, string label) =>
        new() { ["t"] = "regtree", ["path"] = path, ["tree"] = tree, ["label"] = label };

    /// <summary>Vuelve a crear la clave (lo que ya exista con el mismo nombre se sobrescribe; lo demás se deja).
    /// La copia ya pasó BackupGuard.Check (lo de todo el equipo, solo con sello); aquí se vuelve a mirar la forma.</summary>
    public static void Restore(JsonObject it)
    {
        var path = (string)it["path"]!;
        if (BackupGuard.RegTreeOk(it, machineAllowed: true) is { } bad) throw new InvalidOperationException(bad);
        if (Split(path) is not var (hive, sub)) throw new InvalidOperationException("clave no válida.");
        if (hive == RegistryHive.LocalMachine && !Elevation.IsAdmin) throw new InvalidOperationException("abre Vigia como administrador para volver a ponerla.");
        using var b = Base(hive);
        using var k = b.CreateSubKey(sub) ?? throw new InvalidOperationException("no se pudo crear la clave.");
        Write(k, it["tree"]!.AsObject(), 0);
    }

    static void Write(RegistryKey k, JsonObject node, int depth)
    {
        if (depth > 12) return;
        foreach (var v in node["values"] as JsonArray ?? [])
        {
            if (v is not JsonObject o || (string?)o["n"] is not { } n || !Enum.TryParse<RegistryValueKind>((string?)o["k"], out var kind)) continue;
            object? data = kind switch
            {
                RegistryValueKind.String or RegistryValueKind.ExpandString => (string?)o["v"] ?? "",
                RegistryValueKind.DWord => (int?)o["v"] ?? 0,
                RegistryValueKind.QWord => (long?)o["v"] ?? 0,
                RegistryValueKind.MultiString => (o["v"] as JsonArray ?? []).Select(x => (string?)x ?? "").ToArray(),
                RegistryValueKind.Binary => Convert.FromBase64String((string?)o["v"] ?? ""),
                _ => null,
            };
            if (data is not null) k.SetValue(n, data, kind);
        }
        foreach (var (name, child) in node["keys"] as JsonObject ?? [])
        {
            if (child is not JsonObject c || name.Contains('\\')) continue;
            using var s = k.CreateSubKey(name);
            if (s is not null) Write(s, c, depth + 1);
        }
    }
}
