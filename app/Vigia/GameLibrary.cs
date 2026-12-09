using System.Diagnostics;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace Vigia;

/// <summary>
/// «Tus juegos»: los juegos instalados con Steam, Epic, la app Xbox, EA app/Origin, GOG Galaxy, Ubisoft Connect y Battle.net, y dos opciones de Windows por juego, las mismas
/// de Configuración › Pantalla › Gráficos y de Propiedades › Compatibilidad:
///  - gráfica potente: HKCU\Software\Microsoft\DirectX\UserGpuPreferences, valor = ruta del .exe, "GpuPreference=2;"
///  - pantalla completa clásica: HKCU\…\AppCompatFlags\Layers, valor = ruta del .exe, "~ DISABLEDXMAXIMIZEDWINDOWEDMODE"
/// Solo tu registro de usuario (sin administrador), con copia antes de cada cambio. Nunca se toca un archivo del juego
/// ni su antitrampas. Los juegos de Riot (Valorant, League of Legends) llevan estas dos opciones como cualquier otro:
/// son del propio Windows, van por ruta de .exe y no tocan el juego ni Vanguard (Windows mismo las ofrece en
/// Configuración › Pantalla › Gráficos). Lo que no se les ofrece es la prioridad alta, que se escribe en una parte del
/// sistema que los antitrampas vigilan. El detector de tirones sigue sin medirlos.
/// También: Minecraft (Java y Bedrock), Rockstar y osu!. El logo es el icono del propio .exe (o el que la tienda registró),
/// sacado del equipo; nada se descarga.
/// </summary>
public static class GameLibrary
{
    /// <summary>Cpu: prioridad alta puesta (CpuPriorityClass = 3). CpuNo: por qué no se ofrece para este .exe (null = se puede).</summary>
    public record Game(string Id, string Name, string Store, string Exe, bool Gpu, bool Fso, bool Manual = false, string? Icon = null, bool Cpu = false, string? CpuNo = null);
    public record View(List<Game> Games, bool MultiGpu);
    public record Done(bool Ok, string Message);

    // se pueden cambiar en las pruebas (siempre bajo HKCU\Software\Vigia\SelfTest)
    internal static string GpuKey = @"Software\Microsoft\DirectX\UserGpuPreferences";
    internal static string LayersKey = @"Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers";
    internal static Func<List<(string Name, string Store, string Dir, string? Exe)>>? SourceOverride;
    const string FsoFlag = "DISABLEDXMAXIMIZEDWINDOWEDMODE";

    // carpetas de usuario y de programas; en las pruebas apuntan a carpetas falsas
    internal static Func<string, string?>? FolderOverride;
    static string? Folder(string what) => FolderOverride is { } f ? f(what) : what switch
    {
        "appdata" => Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
        "local" => Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "pf" => Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
        "pf86" => Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
        _ => null,
    };
    // logo de un juego cuando no es el de su .exe (el .ico que registró la tienda, el del lanzador…)
    static readonly System.Collections.Concurrent.ConcurrentDictionary<string, string> IconHint = new(StringComparer.OrdinalIgnoreCase);

    static readonly Regex Riot = new(@"riot games|valorant|league of legends|legends of runeterra|2xko", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    // lo que no es el juego: instaladores, informes de errores, lanzadores, antitrampas, navegadores integrados…
    static readonly Regex NotGame = new(@"unins|setup|install|redist|vc_?redist|dxsetup|crash|report|launcher|helper|updater|prereq|easyanticheat|^eac|battleye|^be_|cefprocess|webhelper|uploader|dotnet|ue4prereq|gamelaunchhelper|bootstrap|benchmark|editor|server|7za|touchup|cleanup|activation|overlay|registry",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    static readonly Regex NotGameDir = new(@"\\(_?commonredist|redist|redistributables?|directx|dotnet|vcredist|support|installers?|easyanticheat|battleye|__installer|engine\\extras|engine\\binaries\\thirdparty)(\\|$)",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    // herramientas de Steam que no son juegos
    static readonly HashSet<string> SteamTools = ["228980", "1070560", "1391110", "1628350", "1493710", "250820", "431960", "1826330", "2180100"];

    /// <summary>Un valor de registro de estas dos claves cuyo nombre es la ruta completa de un .exe (las copias lo aceptan).</summary>
    internal static bool ExeValue(string path, string name) =>
        (Eq(path, @"HKCU\" + GpuKey) || Eq(path, @"HKCU\" + LayersKey)) && Regex.IsMatch(name, @"^[A-Za-z]:\\[^\x00-\x1f""<>|*?]{1,250}\.exe$", RegexOptions.IgnoreCase);

    static bool Eq(string a, string b) => string.Equals(a, b, StringComparison.OrdinalIgnoreCase);

    static readonly object Gate = new();
    static readonly Dictionary<string, (DateTime At, string? Exe)> ExeCache = new(StringComparer.OrdinalIgnoreCase);

    public static View List()
    {
        var found = new List<Game>();
        try
        {
            foreach (var (name, store, dir, exe0) in SourceOverride?.Invoke() ?? AllSources())
            {
                if (Riot.IsMatch(name) || Riot.IsMatch(dir))
                {
                    // Riot (Valorant, League…): las dos opciones de Windows sí se le pueden poner, porque son del
                    // sistema y no tocan el juego ni su antitrampas (Windows mismo las ofrece en Configuración ›
                    // Pantalla › Gráficos).  Lo que no se le ofrece es la prioridad alta: esa se escribe en una
                    // parte del sistema que los antitrampas vigilan, y no vale arriesgar una cuenta por eso.
                    // El .exe tiene que ser el del juego (…-Win64-Shipping.exe), no el lanzador: el ajuste va por
                    // ruta de .exe y puesto en el lanzador no haría nada.
                    var rx = PreferShipping(dir) ?? (exe0 is { } re && File.Exists(re) ? re : null) ?? RiotExe(dir);
                    if (rx is not null && !found.Any(g => Eq(g.Exe, rx))) found.Add(new(IdOf(rx), name, "Riot", rx, HasGpu(rx), HasFso(rx)));
                    if (rx is not null && IconHint.TryGetValue(dir, out var ri)) IconHint[rx] = ri;
                    continue;
                }
                var exe = exe0 is { } e && File.Exists(e) && !NotGame.IsMatch(Path.GetFileNameWithoutExtension(e)) ? e : null;
                exe = PreferShipping(dir) ?? exe ?? PickExe(dir);
                if (exe is null || Riot.IsMatch(exe)) continue;
                if (found.Any(g => Eq(g.Exe, exe))) continue;
                if (IconHint.TryGetValue(dir, out var hint)) IconHint[exe] = hint;
                found.Add(new(IdOf(exe), name, store, exe, HasGpu(exe), HasFso(exe)));
            }
            // los que agregaste tú (el .exe que elegiste en el explorador)
            foreach (var exe in LoadManual())
            {
                if (!File.Exists(exe) || Riot.IsMatch(exe) || found.Any(g => Eq(g.Exe, exe))) continue;
                found.Add(new(IdOf(exe), NameOf(exe), "Agregado por ti", exe, HasGpu(exe), HasFso(exe), true));
            }
        }
        catch (Exception e) { UiMessage.Note($"juegos instalados: {e.Message}"); }
        return new(found.Select(g => g with { Cpu = HasCpu(g.Exe), CpuNo = PrioBlock(Path.GetFileName(g.Exe)) })
            .OrderBy(g => g.Name, StringComparer.CurrentCultureIgnoreCase).ToList(), Tweaks.Gpus().Count >= 2 || SourceOverride is not null);
    }

    /// <summary>La lista con el logo de cada juego (PNG 32×32 en memoria). Lo que no llegue a tiempo sale sin logo y la
    /// interfaz pone la inicial; la próxima vez ya está.</summary>
    public static View WithIcons(View v)
    {
        string Src(Game g) => IconHint.TryGetValue(g.Exe, out var h) && File.Exists(h) ? h : g.Exe;
        try { ToolIcons.Warm(v.Games.Select(Src), 3000); } catch { }
        return v with { Games = v.Games.Select(g => g with { Icon = ToolIcons.Cached(Src(g)) }).ToList() };
    }

    /// <summary>El .exe de arriba de un juego de Riot (VALORANT.exe, LeagueClient.exe…), sin entrar en subcarpetas.</summary>
    static string? RiotExe(string dir)
    {
        try
        {
            if (!Directory.Exists(dir)) return null;
            // la carpeta de Riot Games\VALORANT tiene el juego en «live»: mirar ahí si arriba no hay .exe
            if (Directory.GetFiles(dir, "*.exe", SearchOption.TopDirectoryOnly).Length == 0 && Directory.Exists(Path.Combine(dir, "live")))
                return RiotExe(Path.Combine(dir, "live")) is { } live && Eq(Path.GetFileName(Path.GetDirectoryName(live)!), "live") ? live : null;
            var top = Directory.GetFiles(dir, "*.exe", SearchOption.TopDirectoryOnly);
            return top.FirstOrDefault(f => Eq(Path.GetFileNameWithoutExtension(f), Path.GetFileName(dir)))
                ?? top.FirstOrDefault(f => Riot.IsMatch(Path.GetFileName(f)) || Regex.IsMatch(Path.GetFileName(f), "^(LeagueClient|LoR|League of Legends)", RegexOptions.IgnoreCase))
                ?? top.Where(f => !NotGame.IsMatch(Path.GetFileNameWithoutExtension(f))).OrderBy(f => f.Length).FirstOrDefault();
        }
        catch { return null; }
    }

    static string IdOf(string exe) => Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(exe.ToLowerInvariant())))[..16];

    /// <summary>Cambia una opción de un juego de la lista (se busca por id: la interfaz nunca manda rutas).</summary>
    public static Done Set(string id, string what, bool on)
    {
        lock (Gate)
        {
            var g = List().Games.FirstOrDefault(x => x.Id == id);
            if (g is null) return new(false, "Ese juego ya no está en la lista.");
            var (key, label, title) = (what, on) switch
            {
                ("gpu", true) => (GpuKey, $"{g.Name}: gráfica potente", $"Activar {g.Name}: gráfica potente"),
                ("gpu", false) => (GpuKey, $"{g.Name}: gráfica potente", $"Quitar {g.Name}: gráfica potente"),
                ("fso", true) => (LayersKey, $"{g.Name}: pantalla completa clásica", $"Activar {g.Name}: pantalla completa clásica"),
                ("fso", false) => (LayersKey, $"{g.Name}: pantalla completa clásica", $"Quitar {g.Name}: pantalla completa clásica"),
                _ => (null, null, null),
            };
            if (key is null) return new(false, "Opción desconocida.");
            if ((what == "gpu" ? g.Gpu : g.Fso) == on) return new(true, "Ya estaba así.");
            if (Backups.Save("juegos", title!, [Backups.Item.Reg(@"HKCU\" + key, g.Exe, label!)]) is null)
                return new(false, "No pude guardar la copia de seguridad; no cambié nada.");
            try
            {
                using var k = Registry.CurrentUser.CreateSubKey(key, true);
                var cur = k.GetValue(g.Exe) as string ?? "";
                var next = what == "gpu" ? GpuValue(cur, on) : LayersValue(cur, on);
                if (next is null) k.DeleteValue(g.Exe, false); else k.SetValue(g.Exe, next, RegistryValueKind.String);
            }
            catch (Exception e) { return new(false, $"No pude cambiarlo: {e.Message}"); }
            var processes = Process.GetProcessesByName(Path.GetFileNameWithoutExtension(g.Exe));
            var running = processes.Length > 0;
            foreach (var process in processes) process.Dispose();
            return new(true, running ? $"{g.Name}: listo. Se nota la próxima vez que abras el juego." : $"{g.Name}: listo. Se puede deshacer en Copias de seguridad.");
        }
    }

    // ---------- prioridad alta ----------
    // HKLM\…\Image File Execution Options\<nombre.exe>\PerfOptions, CpuPriorityClass (DWORD): 1 baja, 2 normal, 3 alta, 5 debajo de lo normal,
    // 6 encima de lo normal. Windows la aplica al arrancar el .exe; Vigia no abre el proceso del juego ni le cambia nada mientras corre.
    // Va por NOMBRE de archivo, no por ruta: por eso se niega con nombres de Windows, de Java o demasiado comunes.
    internal static string IfeoRoot = @"HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options";
    const string IfeoReal = @"HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options";
    const int PrioHigh = 3;
    static readonly Regex ExeName = new(@"^[\p{L}\p{N} ._()+!&'\-]{1,120}\.exe$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    static readonly HashSet<string> CommonNames = new(StringComparer.OrdinalIgnoreCase)
    {
        "game.exe", "game64.exe", "launcher.exe", "start.exe", "client.exe", "main.exe", "app.exe", "play.exe", "run.exe", "setup.exe", "update.exe",
        "win64.exe", "x64.exe", "bin.exe", "program.exe", "application.exe", "unityplayer.exe", "python.exe", "pythonw.exe", "node.exe", "electron.exe",
    };

    /// <summary>Por qué no se ofrece la prioridad alta a un .exe con este nombre; null = se puede.</summary>
    internal static string? PrioBlock(string name)
    {
        if (!ExeName.IsMatch(name)) return "Ese nombre de archivo no se acepta.";
        if (Riot.IsMatch(name))
            return "Las dos opciones de Windows sí, pero la prioridad no: esa se escribe donde el antitrampas de Riot vigila, y no vale arriesgar tu cuenta por un poco de CPU.";
        if (Eq(name, "java.exe") || Eq(name, "javaw.exe"))
            return "Este juego corre en Java (javaw.exe), igual que cualquier otro programa de Java: la prioridad alta se les pondría a todos. Por eso Vigia no la ofrece.";
        if (CommonNames.Contains(name)) return "Ese nombre de .exe es demasiado común: la prioridad alta se le pondría a cualquier programa que se llame igual.";
        var win = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
        foreach (var d in new[] { win, Environment.SystemDirectory, Path.Combine(win, "SysWOW64") })
            try { if (File.Exists(Path.Combine(d, name))) return "Ese nombre de .exe también es de un programa de Windows: Vigia no le cambia la prioridad."; } catch { }
        return null;
    }

    static (RegistryKey Hive, string Sub) Split(string full) =>
        (full.StartsWith(@"HKCU\", StringComparison.OrdinalIgnoreCase) ? Registry.CurrentUser : Registry.LocalMachine, full[5..]);
    static string PrioPath(string exe) => $@"{IfeoRoot}\{Path.GetFileName(exe)}\PerfOptions";

    static int? ReadPrio(string exe)
    {
        try { var (h, s) = Split(PrioPath(exe)); using var k = h.OpenSubKey(s); return k?.GetValue("CpuPriorityClass") is int i ? i : null; } catch { return null; }
    }
    static bool HasCpu(string exe) => ReadPrio(exe) == PrioHigh;

    /// <summary>Pone o quita la prioridad alta de un juego de la lista (por id). Necesita administrador: va por el ayudante.</summary>
    public static Done SetPrio(string id, bool on)
    {
        lock (Gate)
        {
            var g = List().Games.FirstOrDefault(x => x.Id == id);
            if (g is null) return new(false, "Ese juego ya no está en la lista.");
            if (g.CpuNo is { } no) return new(false, no);
            if (g.Cpu == on) return new(true, "Ya estaba así.");
            var name = Path.GetFileName(g.Exe);
            var path = PrioPath(g.Exe);
            if (Backups.Save("juegos", on ? $"Activar {g.Name}: prioridad alta" : $"Quitar {g.Name}: prioridad alta", [Backups.Item.Reg(path, "CpuPriorityClass", $"{g.Name}: prioridad alta")]) is null)
                return new(false, "No pude guardar la copia de seguridad; no cambié nada.");
            try
            {
                var (h, s) = Split(path);
                if (on) { using var k = h.CreateSubKey(s, true); k.SetValue("CpuPriorityClass", PrioHigh, RegistryValueKind.DWord); }
                else
                {
                    using (var k = h.OpenSubKey(s, true)) k?.DeleteValue("CpuPriorityClass", false);
                    DropIfEmpty(h, s);                          // PerfOptions vacío
                    DropIfEmpty(h, s[..s.LastIndexOf('\\')]);   // y la clave del .exe, solo si también quedó vacía
                }
            }
            catch (Exception e) { return new(false, $"No pude cambiarlo: {e.Message}"); }
            var processes = Process.GetProcessesByName(Path.GetFileNameWithoutExtension(g.Exe));
            var running = processes.Length > 0;
            foreach (var process in processes) process.Dispose();
            return new(true, running ? $"{g.Name}: listo. Se nota la próxima vez que abras el juego." : $"{g.Name}: listo. Se puede deshacer en Copias de seguridad.");
        }
    }

    static void DropIfEmpty(RegistryKey hive, string sub)
    {
        try
        {
            using var k = hive.OpenSubKey(sub);
            if (k is null || k.ValueCount > 0 || k.SubKeyCount > 0) return;
        }
        catch { return; }
        try { hive.DeleteSubKey(sub, false); } catch { }
    }

    /// <summary>Regla de las copias: en HKLM solo CpuPriorityClass de PerfOptions de un .exe permitido, sin tiempo real (4).
    /// "no" = no es esta clave (que mire la siguiente regla).</summary>
    internal static string? PrioRestore(string path, string name, System.Text.Json.Nodes.JsonObject snap)
    {
        const string tail = @"\PerfOptions";
        if (!path.StartsWith(IfeoReal + @"\", StringComparison.OrdinalIgnoreCase) || !path.EndsWith(tail, StringComparison.OrdinalIgnoreCase)) return "no";
        var exe = path[(IfeoReal.Length + 1)..^tail.Length];
        if (!Eq(name, "CpuPriorityClass") || exe.Contains('\\') || PrioBlock(exe) is not null) return "valor de prioridad no permitido";
        var gone = (bool?)snap["existed"] != true;
        return gone || ((string?)snap["type"] == "dword" && (string?)snap["value"] is "1" or "2" or "3" or "5" or "6") ? null : "valor de prioridad no permitido";
    }

    /// <summary>Pone o quita GpuPreference=2; sin tocar el resto del valor. null = el valor queda vacío (se borra).</summary>
    internal static string? GpuValue(string cur, bool on)
    {
        var parts = cur.Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Where(p => !p.StartsWith("GpuPreference=", StringComparison.OrdinalIgnoreCase)).ToList();
        if (on) parts.Insert(0, "GpuPreference=2");
        return parts.Count == 0 ? null : string.Join(";", parts) + ";";
    }

    /// <summary>Pone o quita la marca de pantalla completa clásica sin tocar otras de compatibilidad. null = vacío.</summary>
    internal static string? LayersValue(string cur, bool on)
    {
        var flags = cur.Split(' ', StringSplitOptions.RemoveEmptyEntries).Where(f => f != "~" && !Eq(f, FsoFlag)).ToList();
        if (on) flags.Add(FsoFlag);
        return flags.Count == 0 ? null : "~ " + string.Join(" ", flags);
    }

    static string? Read(string key, string exe)
    {
        try { using var k = Registry.CurrentUser.OpenSubKey(key); return k?.GetValue(exe) as string; } catch { return null; }
    }
    static bool HasGpu(string exe) => Read(GpuKey, exe) is { } v && Regex.IsMatch(v, @"(^|;)\s*GpuPreference=2\s*(;|$)", RegexOptions.IgnoreCase);
    static bool HasFso(string exe) => Read(LayersKey, exe) is { } v && v.Split(' ').Any(f => Eq(f, FsoFlag));

    // ---------- dónde están los juegos ----------
    static IEnumerable<(string Name, string Store, string Dir, string? Exe)> Sources()
    {
        foreach (var x in Steam()) yield return x;
        foreach (var x in Epic()) yield return x;
        foreach (var x in Xbox()) yield return x;
        foreach (var x in Ea()) yield return x;
        foreach (var x in Gog()) yield return x;
        foreach (var x in Ubisoft()) yield return x;
        foreach (var x in BattleNet()) yield return x;
        foreach (var x in RiotGames()) yield return x;
        foreach (var x in Minecraft()) yield return x;
        foreach (var x in Rockstar()) yield return x;
        foreach (var x in Osu()) yield return x;
    }

    /// <summary>Todas las fuentes y, al final, el barrido de discos: lo que el barrido encuentra en una carpeta que ya dio
    /// una tienda no se repite.</summary>
    static IEnumerable<(string Name, string Store, string Dir, string? Exe)> AllSources()
    {
        var seen = new List<string>();
        foreach (var x in Sources()) { seen.Add(Norm(x.Dir)); yield return x; }
        foreach (var x in DriveGames(DriveOverride?.Invoke() ?? FixedDrives()))
        {
            var d = Norm(x.Item3);
            if (seen.Any(o => d.StartsWith(o, StringComparison.OrdinalIgnoreCase) || o.StartsWith(d, StringComparison.OrdinalIgnoreCase))) continue;
            seen.Add(d);
            yield return x;
        }
    }

    static string Norm(string d) { try { return Path.GetFullPath(d).TrimEnd('\\') + "\\"; } catch { return d.TrimEnd('\\') + "\\"; } }

    internal static Func<IEnumerable<string>>? DriveOverride;
    internal const string OnDisk = "Encontrado en tu disco";

    /// <summary>Los discos fijos que están listos (C:, D:, E:…). Sin USB ni unidades de red.</summary>
    static IEnumerable<string> FixedDrives()
    {
        DriveInfo[] all; try { all = DriveInfo.GetDrives(); } catch { yield break; }
        foreach (var d in all)
        {
            string? r = null;
            try { if (d.DriveType == DriveType.Fixed && d.IsReady) r = d.RootDirectory.FullName; } catch { }
            if (r is not null) yield return r;
        }
    }

    // carpetas de juegos que dejan las tiendas en cualquier disco, aunque la tienda no las tenga registradas
    static readonly string[] SteamRoots = ["SteamLibrary", "Steam", @"Program Files (x86)\Steam", @"Program Files\Steam", @"Games\Steam", @"Games\SteamLibrary", @"Juegos\Steam", @"Juegos\SteamLibrary"];
    static readonly (string Sub, string Store)[] StoreRoots = [
        ("Epic Games", "Epic"), (@"Program Files\Epic Games", "Epic"), (@"Games\Epic Games", "Epic"), (@"Juegos\Epic Games", "Epic"),
        ("Riot Games", "Riot"), (@"Program Files\Riot Games", "Riot"), (@"Games\Riot Games", "Riot"), (@"Juegos\Riot Games", "Riot"),
        ("EA Games", "EA"), (@"Program Files\EA Games", "EA"), (@"Program Files (x86)\EA Games", "EA"), (@"Program Files\Electronic Arts", "EA"),
        ("GOG Games", "GOG"), (@"Program Files (x86)\GOG Galaxy\Games", "GOG"),
        (@"Program Files (x86)\Ubisoft\Ubisoft Game Launcher\games", "Ubisoft"), (@"Ubisoft\Ubisoft Game Launcher\games", "Ubisoft"), ("Ubisoft Games", "Ubisoft"),
        (@"Program Files\Rockstar Games", "Rockstar"), ("Rockstar Games", "Rockstar"),
        ("Games", OnDisk), ("Juegos", OnDisk)];
    // carpetas de esas raíces que son tiendas, lanzadores o herramientas, no juegos
    static readonly Regex NotGameFolder = new(@"^(steam|steamlibrary|epic games|launcher|directxredist|riot client|vanguard|riot vanguard|ea app|ea desktop|origin|gog galaxy|ubisoft|ubisoft game launcher|rockstar games|social club|battle\.net|xboxgames|juegos|games|riot games|ea games|gog games|epic online services)$",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    /// <summary>Barre las carpetas típicas de juegos de cada disco: bibliotecas de Steam (con sus manifiestos) y una carpeta por
    /// juego en las de Epic, Riot, EA, GOG, Ubisoft, Rockstar y «Games»/«Juegos». Solo lista carpetas y mira el tamaño de
    /// los .exe; no abre ni ejecuta nada.</summary>
    internal static IEnumerable<(string, string, string, string?)> DriveGames(IEnumerable<string> drives)
    {
        foreach (var root in drives)
        {
            foreach (var sub in SteamRoots)
                foreach (var g in SteamLibrary(Path.Combine(root, sub))) yield return g;
            // carpetas sueltas en la raíz del disco con la huella de su tienda: Battle.net (.build.info) y Epic (.egstore)
            string[] top; try { top = Directory.GetDirectories(root); } catch { top = []; }
            foreach (var g in top)
            {
                var name = Path.GetFileName(g);
                if (NotGameFolder.IsMatch(name) || name.StartsWith('.') || name.StartsWith('$')) continue;
                string? store = null;
                try { store = File.Exists(Path.Combine(g, ".build.info")) ? "Battle.net" : Directory.Exists(Path.Combine(g, ".egstore")) ? "Epic" : null; } catch { }
                if (store is not null) yield return (name, store, g, null);
            }
            foreach (var (sub, store) in StoreRoots)
            {
                var dir = Path.Combine(root, sub);
                string[] games; try { games = Directory.Exists(dir) ? Directory.GetDirectories(dir) : []; } catch { continue; }
                foreach (var g in games)
                {
                    var name = Path.GetFileName(g);
                    if (NotGameFolder.IsMatch(name) || name.StartsWith('.') || name.StartsWith('$')) continue;
                    if (Directory.Exists(Path.Combine(g, "steamapps"))) continue;   // otra biblioteca de Steam: ya la miró SteamRoots
                    yield return (name, store, g, null);
                }
            }
        }
    }

    /// <summary>Riot (VALORANT, League of Legends…): las entradas de desinstalar que el Riot Client deja en tu usuario.
    /// Solo para mostrarlos; el logo es el .ico que Riot registró.</summary>
    static IEnumerable<(string, string, string, string?)> RiotGames()
    {
        foreach (var k in RegSubs(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall", user: true))
        {
            if (Str(k, "Publisher") is not { } pub || !pub.StartsWith("Riot Games", StringComparison.OrdinalIgnoreCase)) continue;
            if (Str(k, "DisplayName") is not { } name || Regex.IsMatch(name, @"^Riot (Client|Vanguard)\b", RegexOptions.IgnoreCase)) continue;
            if (Str(k, "InstallLocation")?.Replace('/', '\\') is not { } dir || !Directory.Exists(dir)) continue;
            if (Str(k, "DisplayIcon")?.Replace('/', '\\').Trim('"') is { } ico && ico.EndsWith(".ico", StringComparison.OrdinalIgnoreCase) && File.Exists(ico)) IconHint[dir] = ico;
            yield return (name, "Riot", dir, null);
        }
    }

    /// <summary>Minecraft: Java Edition. El juego corre en el javaw.exe que trae el lanzador oficial (no el lanzador):
    /// ese es el que usa la gráfica. Bedrock (Minecraft for Windows) ya sale con Xbox.</summary>
    static IEnumerable<(string, string, string, string?)> Minecraft()
    {
        var roots = new List<string>();
        if (Folder("appdata") is { } ad) roots.Add(Path.Combine(ad, ".minecraft"));
        if (Folder("local") is { } la) roots.Add(Path.Combine(la, @"Packages\Microsoft.4297127D64EC6_8wekyb3d8bbwe\LocalCache\Local"));
        foreach (var pf in new[] { Folder("pf86"), Folder("pf") }) if (pf is not null) roots.Add(Path.Combine(pf, "Minecraft Launcher"));
        string? best = null; var at = DateTime.MinValue;
        foreach (var r in roots)
        {
            var rt = Path.Combine(r, "runtime");
            if (!Directory.Exists(rt)) continue;
            string[] files; try { files = Directory.GetFiles(rt, "javaw.exe", SearchOption.AllDirectories); } catch { continue; }
            foreach (var f in files)
            {
                DateTime w; try { w = File.GetLastWriteTimeUtc(f); } catch { continue; }
                if (w > at) (best, at) = (f, w);
            }
        }
        if (best is null) yield break;
        var launcher = roots.Select(r => Path.Combine(r, "MinecraftLauncher.exe")).FirstOrDefault(File.Exists);
        var dir = Path.GetDirectoryName(best)!;
        if (launcher is not null) IconHint[dir] = launcher;
        yield return ("Minecraft: Java Edition", "Minecraft", dir, best);
    }

    /// <summary>Rockstar Games Launcher (GTA V, Red Dead Redemption 2…): HKLM\SOFTWARE\Rockstar Games\&lt;juego&gt; «InstallFolder».</summary>
    static IEnumerable<(string, string, string, string?)> Rockstar()
    {
        foreach (var k in RegSubs(@"SOFTWARE\Rockstar Games"))
        {
            var name = Leaf(k);
            if (Regex.IsMatch(name, @"launcher|social club", RegexOptions.IgnoreCase)) continue;
            if (Str(k, "InstallFolder")?.Replace('/', '\\') is { } dir && Directory.Exists(dir)) yield return (name, "Rockstar", dir, null);
        }
    }

    /// <summary>osu! (el clásico en %LOCALAPPDATA%\osu! y lazer en %LOCALAPPDATA%\osulazer\current).</summary>
    static IEnumerable<(string, string, string, string?)> Osu()
    {
        if (Folder("local") is not { } la) yield break;
        foreach (var (name, sub) in new[] { ("osu!", "osu!"), ("osu!lazer", @"osulazer\current") })
        {
            var exe = Path.Combine(la, sub, "osu!.exe");
            if (File.Exists(exe)) yield return (name, "osu!", Path.GetDirectoryName(exe)!, exe);
        }
    }

    // Las tiendas que guardan sus juegos en HKLM (lectura; 64 y 32 bits). En las pruebas, bajo HKCU\Software\Vigia\SelfTest.
    internal static string? RegTestRoot;
    static IEnumerable<RegistryKey> RegSubs(string path, bool user = false)
    {
        var bases = new List<RegistryKey>();
        if (RegTestRoot is not null) { try { if (Registry.CurrentUser.OpenSubKey($@"{RegTestRoot}\{(user ? "HKCU\\" : "")}{path}") is { } t) bases.Add(t); } catch { } }
        else if (user) { try { if (Registry.CurrentUser.OpenSubKey(path) is { } u) bases.Add(u); } catch { } }
        else
            foreach (var view in new[] { RegistryView.Registry64, RegistryView.Registry32 })
                try { if (RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, view).OpenSubKey(path) is { } b) bases.Add(b); } catch { }
        foreach (var b in bases)
            using (b)
            {
                string[] names; try { names = b.GetSubKeyNames(); } catch { continue; }
                foreach (var n in names)
                {
                    RegistryKey? k = null; try { k = b.OpenSubKey(n); } catch { }
                    if (k is not null) using (k) yield return k;
                }
            }
    }
    static string? Str(RegistryKey k, string name) { try { return (k.GetValue(name) as string)?.Trim().TrimEnd('\\', '/') is { Length: > 0 } v ? v : null; } catch { return null; } }
    static string Leaf(RegistryKey k) => k.Name[(k.Name.LastIndexOf('\\') + 1)..];

    /// <summary>EA app y Origin: HKLM\SOFTWARE\EA Games\&lt;juego&gt; («Install Dir») y los .mfst viejos de Origin («dipinstallpath»).</summary>
    static IEnumerable<(string, string, string, string?)> Ea()
    {
        foreach (var k in RegSubs(@"SOFTWARE\EA Games"))
            if (Str(k, "Install Dir") is { } dir && Directory.Exists(dir)) yield return (Str(k, "DisplayName") ?? Leaf(k), "EA", dir, null);
        var lc = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), @"Origin\LocalContent");
        if (RegTestRoot is not null || !Directory.Exists(lc)) yield break;
        string[] dirs; try { dirs = Directory.GetDirectories(lc); } catch { yield break; }
        foreach (var d in dirs)
        {
            string[] mf; try { mf = Directory.GetFiles(d, "*.mfst"); } catch { continue; }
            var p = mf.Select(f => OriginPath(SafeRead(f))).FirstOrDefault(x => x is not null && Directory.Exists(x));
            if (p is not null) yield return (Path.GetFileName(d), "EA", p, null);
        }
    }

    /// <summary>La carpeta de un .mfst de Origin (texto tipo URL: …&amp;dipinstallpath=C%3a%5cJuegos%5cX&amp;…).</summary>
    internal static string? OriginPath(string mfst)
    {
        var m = Regex.Match(mfst, @"(?:^|[&?])dipinstallpath=([^&\r\n]+)", RegexOptions.IgnoreCase);
        if (!m.Success) return null;
        try { return Uri.UnescapeDataString(m.Groups[1].Value.Replace('+', ' ')).Trim().TrimEnd('\\') is { Length: > 2 } p && Path.IsPathFullyQualified(p) ? p : null; }
        catch { return null; }
    }

    /// <summary>GOG Galaxy: HKLM\SOFTWARE\GOG.com\Games\&lt;id&gt; con gameName, path y exe.</summary>
    static IEnumerable<(string, string, string, string?)> Gog()
    {
        foreach (var k in RegSubs(@"SOFTWARE\GOG.com\Games"))
            if (Str(k, "path") is { } dir && Directory.Exists(dir))
                yield return (Str(k, "gameName") ?? Leaf(k), "GOG", dir, Str(k, "exe") is { } e && e.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) ? (Path.IsPathFullyQualified(e) ? e : Path.Combine(dir, e)) : null);
    }

    /// <summary>Ubisoft Connect: HKLM\SOFTWARE\Ubisoft\Launcher\Installs\&lt;id&gt; («InstallDir»); el nombre es el de la carpeta.</summary>
    static IEnumerable<(string, string, string, string?)> Ubisoft()
    {
        foreach (var k in RegSubs(@"SOFTWARE\Ubisoft\Launcher\Installs"))
            if (Str(k, "InstallDir")?.Replace('/', '\\') is { } dir && Directory.Exists(dir)) yield return (Path.GetFileName(dir), "Ubisoft", dir, null);
    }

    /// <summary>Battle.net (Call of Duty, Diablo, Overwatch…): los programas instalados de Blizzard o Activision, sin la propia app.</summary>
    static IEnumerable<(string, string, string, string?)> BattleNet()
    {
        foreach (var k in RegSubs(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"))
        {
            if (Str(k, "Publisher") is not { } pub || !Regex.IsMatch(pub, @"^(Blizzard Entertainment|Activision)", RegexOptions.IgnoreCase)) continue;
            if (Str(k, "DisplayName") is not { } name || Regex.IsMatch(name, @"^(Battle\.net|Blizzard (App|Battle\.net))\b", RegexOptions.IgnoreCase)) continue;
            if (Str(k, "InstallLocation")?.Replace('/', '\\') is { } dir && Directory.Exists(dir)) yield return (name, "Battle.net", dir, null);
        }
    }

    static IEnumerable<(string, string, string, string?)> Steam()
    {
        string? root = null;
        try { using var k = Registry.CurrentUser.OpenSubKey(@"Software\Valve\Steam"); root = (k?.GetValue("SteamPath") as string)?.Replace('/', '\\'); } catch { }
        if (root is null || !Directory.Exists(root)) yield break;
        var libs = new List<string> { root };
        var vdf = Path.Combine(root, "steamapps", "libraryfolders.vdf");
        if (File.Exists(vdf))
            foreach (Match m in Regex.Matches(SafeRead(vdf), @"""path""\s+""([^""]+)""")) libs.Add(m.Groups[1].Value.Replace(@"\\", @"\"));
        foreach (var lib in libs.Distinct(StringComparer.OrdinalIgnoreCase))
            foreach (var g in SteamLibrary(lib)) yield return g;
    }

    /// <summary>Los juegos de una biblioteca de Steam (carpeta que contiene steamapps).</summary>
    internal static IEnumerable<(string, string, string, string?)> SteamLibrary(string lib)
    {
        var apps = Path.Combine(lib, "steamapps");
        if (!Directory.Exists(apps)) yield break;
        string[] files; try { files = Directory.GetFiles(apps, "appmanifest_*.acf"); } catch { yield break; }
        foreach (var f in files)
        {
            var t = SafeRead(f);
            string? V(string k) => Regex.Match(t, $@"""{k}""\s+""([^""]*)""", RegexOptions.IgnoreCase) is { Success: true } m ? m.Groups[1].Value : null;
            var (id, name, dir) = (V("appid"), V("name"), V("installdir"));
            if (id is null || name is null || dir is null || SteamTools.Contains(id) || Regex.IsMatch(name, @"redistributable|proton|steamvr|soundtrack|dedicated server|\bsdk\b", RegexOptions.IgnoreCase)) continue;
            var full = Path.Combine(apps, "common", dir);
            if (Directory.Exists(full)) yield return (name, "Steam", full, null);
        }
    }

    static IEnumerable<(string, string, string, string?)> Epic()
    {
        var man = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), @"Epic\EpicGamesLauncher\Data\Manifests");
        if (!Directory.Exists(man)) yield break;
        string[] files; try { files = Directory.GetFiles(man, "*.item"); } catch { yield break; }
        foreach (var f in files)
        {
            JsonObject? o = null;
            try { o = JsonNode.Parse(SafeRead(f)) as JsonObject; } catch { }
            if (o is null) continue;
            var name = (string?)o["DisplayName"]; var dir = (string?)o["InstallLocation"]; var exe = (string?)o["LaunchExecutable"];
            if (name is null || dir is null || !Directory.Exists(dir)) continue;
            if (o["AppCategories"] is JsonArray cats && cats.Count > 0 && !cats.Any(c => (string?)c == "games")) continue;
            yield return (name, "Epic", dir, exe is { Length: > 0 } ? Path.Combine(dir, exe) : null);
        }
    }

    static IEnumerable<(string, string, string, string?)> Xbox()
    {
        foreach (var d in DriveInfo.GetDrives())
        {
            string? root = null;
            try { if (d.DriveType == DriveType.Fixed && d.IsReady) root = Path.Combine(d.RootDirectory.FullName, "XboxGames"); } catch { }
            if (root is null || !Directory.Exists(root)) continue;
            string[] dirs; try { dirs = Directory.GetDirectories(root); } catch { continue; }
            foreach (var g in dirs)
            {
                var content = Path.Combine(g, "Content");
                if (Eq(Path.GetFileName(g), "Minecraft Launcher")) continue;   // el lanzador; Java sale aparte con su javaw.exe
                if (Directory.Exists(content)) yield return (Path.GetFileName(g), "Xbox", content, null);
            }
        }
    }

    static string SafeRead(string f) { try { return new FileInfo(f).Length < 4 << 20 ? File.ReadAllText(f) : ""; } catch { return ""; } }

    /// <summary>Unreal Engine: el juego de verdad es el …-Win64-Shipping.exe (el de arriba solo lo abre).</summary>
    static string? PreferShipping(string dir) =>
        Exes(dir).Where(f => Path.GetFileName(f).EndsWith("-Win64-Shipping.exe", StringComparison.OrdinalIgnoreCase)
                             && !NotGame.IsMatch(Path.GetFileNameWithoutExtension(f).Replace("-Win64-Shipping", "", StringComparison.OrdinalIgnoreCase)))
            .OrderBy(f => f.Length).FirstOrDefault();

    /// <summary>El .exe más grande que no sea instalador, informe de errores, lanzador ni antitrampas.</summary>
    internal static string? PickExe(string dir)
    {
        lock (ExeCache)
        {
            DateTime at; try { at = Directory.GetLastWriteTimeUtc(dir); } catch { return null; }
            if (ExeCache.TryGetValue(dir, out var c) && c.At == at) return c.Exe;
            var best = Exes(dir).Where(f => !NotGame.IsMatch(Path.GetFileNameWithoutExtension(f)))
                .Select(f => { try { return (f, new FileInfo(f).Length); } catch { return (f, 0L); } })
                .OrderByDescending(x => x.Item2).Select(x => x.f).FirstOrDefault();
            ExeCache[dir] = (at, best);
            return best;
        }
    }

    /// <summary>Los .exe hasta 4 carpetas de hondo, sin las de instaladores ni antitrampas, y como mucho 4000 archivos mirados.</summary>
    static List<string> Exes(string dir)
    {
        var o = new List<string>(); int seen = 0;
        void Walk(string d, int depth)
        {
            if (depth > 4 || seen > 4000 || NotGameDir.IsMatch(d)) return;
            try
            {
                var di = new DirectoryInfo(d);
                if ((di.Attributes & FileAttributes.ReparsePoint) != 0 && depth > 0) return;
                foreach (var f in Directory.EnumerateFiles(d, "*.exe")) { seen++; o.Add(f); }
                foreach (var s in Directory.EnumerateDirectories(d)) Walk(s, depth + 1);
            }
            catch { }
        }
        Walk(dir, 0);
        return o;
    }

    // ---------- juegos que agregas tú ----------
    // Solo se guarda la ruta del .exe en la carpeta de datos de tu cuenta; no se copia ni se abre el juego.
    internal static string? ManualFileOverride;
    static string ManualFile => ManualFileOverride ?? Path.Combine(Settings.Dir, "juegos-agregados.json");

    static List<string> LoadManual()
    {
        try { return File.Exists(ManualFile) ? System.Text.Json.JsonSerializer.Deserialize<List<string>>(File.ReadAllText(ManualFile)) ?? [] : []; }
        catch { return []; }
    }

    static bool SaveManual(List<string> list)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(ManualFile)!);
            var tmp = ManualFile + ".tmp";
            File.WriteAllText(tmp, System.Text.Json.JsonSerializer.Serialize(list));
            File.Move(tmp, ManualFile, true);
            return true;
        }
        catch { return false; }
    }

    /// <summary>Nombre para mostrar: la descripción del .exe si la trae; si no, el nombre del archivo.</summary>
    static string NameOf(string exe)
    {
        try
        {
            var vi = FileVersionInfo.GetVersionInfo(exe);
            foreach (var n in new[] { vi.FileDescription, vi.ProductName })
                if (n is { Length: > 1 and < 80 } s && !Regex.IsMatch(s, @"^(game|launcher|application|unreal|unity)$", RegexOptions.IgnoreCase)) return s.Trim();
        }
        catch { }
        return Path.GetFileNameWithoutExtension(exe);
    }

    /// <summary>Agrega un juego que elegiste tú (el .exe). Lo de Riot y lo de Windows no se acepta.</summary>
    public static Done AddManual(string path)
    {
        lock (Gate)
        {
            string exe;
            try { exe = Path.GetFullPath(path); } catch { return new(false, "Esa ruta no es válida."); }
            if (!Eq(Path.GetExtension(exe), ".exe") || !File.Exists(exe)) return new(false, "Elige el archivo .exe del juego.");
            if (Riot.IsMatch(exe)) return new(false, "Los juegos de Riot no se tocan: su antitrampas no lo permite.");
            var win = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
            if (exe.StartsWith(win.TrimEnd('\\') + "\\", StringComparison.OrdinalIgnoreCase)) return new(false, "Ese programa es de Windows, no un juego.");
            if (exe.StartsWith(AppContext.BaseDirectory, StringComparison.OrdinalIgnoreCase)) return new(false, "Ese es Vigia, no un juego.");
            var cur = List().Games.FirstOrDefault(g => Eq(g.Exe, exe));
            if (cur is not null) return new(true, $"{cur.Name} ya estaba en la lista.");
            var list = LoadManual();
            list.RemoveAll(e => Eq(e, exe));
            list.Add(exe);
            if (!SaveManual(list)) return new(false, "No pude guardar la lista de juegos.");
            return new(true, $"{NameOf(exe)}: agregado. Ya puedes aplicarle los ajustes.");
        }
    }

    /// <summary>Quita de la lista un juego agregado a mano. Si tiene ajustes puestos, primero hay que quitarlos.</summary>
    public static Done RemoveManual(string id)
    {
        lock (Gate)
        {
            var g = List().Games.FirstOrDefault(x => x.Id == id && x.Manual);
            if (g is null) return new(false, "Ese juego ya no está en la lista.");
            if (g.Gpu || g.Fso || g.Cpu) return new(false, $"{g.Name}: desmarca primero sus ajustes, así no se queda nada puesto.");
            var list = LoadManual();
            list.RemoveAll(e => Eq(e, g.Exe));
            return SaveManual(list) ? new(true, $"{g.Name}: quitado de la lista.") : new(false, "No pude guardar la lista de juegos.");
        }
    }

    /// <summary>Ruta del .exe de un juego de la lista (para abrir su carpeta). Se busca por id.</summary>
    public static string? ExeOf(string id) => List().Games.FirstOrDefault(x => x.Id == id)?.Exe;

    // ---------- pruebas (registro en HKCU\Software\Vigia\SelfTest y carpetas falsas en %TEMP%) ----------
    public static string SelfTest()
    {
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} tus juegos: {what}");
        var (gk, lk) = (GpuKey, LayersKey);
        var tmp = Path.Combine(Path.GetTempPath(), "vigia-lib-" + Guid.NewGuid().ToString("N")[..8]);
        try
        {
            Check(GpuValue("", true) == "GpuPreference=2;" && GpuValue("SwapEffectUpgradeEnable=1;", true) == "GpuPreference=2;SwapEffectUpgradeEnable=1;"
                  && GpuValue("GpuPreference=2;SwapEffectUpgradeEnable=1;", false) == "SwapEffectUpgradeEnable=1;" && GpuValue("GpuPreference=2;", false) is null,
                "gráfica potente: solo cambia GpuPreference y deja lo demás");
            Check(LayersValue("", true) == "~ " + FsoFlag && LayersValue("~ RUNASADMIN", true) == "~ RUNASADMIN " + FsoFlag
                  && LayersValue("~ RUNASADMIN " + FsoFlag, false) == "~ RUNASADMIN" && LayersValue("~ " + FsoFlag, false) is null,
                "pantalla completa clásica: solo su marca, las otras de compatibilidad se quedan");

            // bibliotecas falsas: Steam con su manifiesto, un juego de Unreal, uno de Riot y herramientas que no son juegos
            var lib = Path.Combine(tmp, "Steam");
            var common = Path.Combine(lib, "steamapps", "common");
            void Exe(string p, int kb) { Directory.CreateDirectory(Path.GetDirectoryName(p)!); File.WriteAllBytes(p, new byte[kb * 1024]); }
            Directory.CreateDirectory(common);
            File.WriteAllText(Path.Combine(lib, "steamapps", "appmanifest_1.acf"), "\"AppState\"\n{\n\t\"appid\"\t\t\"1\"\n\t\"name\"\t\t\"Juego Uno\"\n\t\"installdir\"\t\t\"Uno\"\n}");
            File.WriteAllText(Path.Combine(lib, "steamapps", "appmanifest_228980.acf"), "\"AppState\"\n{\n\t\"appid\"\t\t\"228980\"\n\t\"name\"\t\t\"Steamworks Common Redistributables\"\n\t\"installdir\"\t\t\"Steamworks Shared\"\n}");
            Directory.CreateDirectory(Path.Combine(common, "Steamworks Shared"));
            Exe(Path.Combine(common, "Uno", "Uno.exe"), 8);
            Exe(Path.Combine(common, "Uno", "UnityCrashHandler64.exe"), 64);
            Exe(Path.Combine(common, "Uno", "unins000.exe"), 64);
            Exe(Path.Combine(common, "Uno", "_CommonRedist", "vcredist_x64.exe"), 128);
            Exe(Path.Combine(common, "Uno", "Engine", "Big.exe"), 4);
            var steam = SteamLibrary(lib).ToList();
            Check(steam.Count == 1 && steam[0].Item1 == "Juego Uno", $"Steam: lee el manifiesto y salta las herramientas ({steam.Count})");
            Check(PickExe(Path.Combine(common, "Uno")) is { } pe && Path.GetFileName(pe) == "Uno.exe", "elige el .exe del juego, no el de errores ni el desinstalador");
            var dos = Path.Combine(tmp, "Epic", "Dos");
            Exe(Path.Combine(dos, "DosLauncher.exe"), 64);
            Exe(Path.Combine(dos, "Dos", "Binaries", "Win64", "Dos-Win64-Shipping.exe"), 8);
            Exe(Path.Combine(dos, "EasyAntiCheat", "EasyAntiCheat_EOS_Setup.exe"), 256);
            var riot = Path.Combine(tmp, "Riot Games", "VALORANT");
            Exe(Path.Combine(riot, "VALORANT.exe"), 64);                                                  // el lanzador
            Exe(Path.Combine(riot, "live", "ShooterGame", "Binaries", "Win64", "VALORANT-Win64-Shipping.exe"), 8);  // el juego

            SourceOverride = () => [("Juego Uno", "Steam", Path.Combine(common, "Uno"), null), ("Juego Dos", "Epic", dos, Path.Combine(dos, "DosLauncher.exe")),
                                    ("VALORANT", "Riot", riot, null)];
            GpuKey = @"Software\Vigia\SelfTest\Gpu"; LayersKey = @"Software\Vigia\SelfTest\Layers";
            var v = List();
            var val = v.Games.FirstOrDefault(g => g.Name == "VALORANT");
            Check(v.Games.Count == 3 && val is { Gpu: false, Fso: false } && val.Exe.EndsWith(@"\VALORANT-Win64-Shipping.exe"),
                $"Valorant: el .exe del juego, no el lanzador ({v.Games.Count} juegos, {Path.GetFileName(val?.Exe ?? "")})");
            var vGpu = Set(val!.Id, "gpu", true);
            var vFso = Set(val.Id, "fso", true);
            var valAfter = List().Games.First(g => g.Id == val.Id);
            Check(vGpu.Ok && vFso.Ok && valAfter is { Gpu: true, Fso: true } && Read(GpuKey, val.Exe) == "GpuPreference=2;" && Read(LayersKey, val.Exe)!.Contains(FsoFlag),
                $"Valorant: gráfica potente y pantalla completa clásica sí (son de Windows) -> {vGpu.Message} / {vFso.Message}");
            var vPrio = SetPrio(val.Id, true);
            Check(!vPrio.Ok && vPrio.Message.Contains("prioridad no") && valAfter.CpuNo is not null && !valAfter.Cpu,
                $"Valorant: la prioridad alta no se le ofrece y dice por qué -> {vPrio.Message}");
            Check(Set(val.Id, "gpu", false).Ok && Set(val.Id, "fso", false).Ok, "Valorant: y se pueden quitar igual que se pusieron");
            var d2 = v.Games.FirstOrDefault(g => g.Name == "Juego Dos");
            Check(d2 is not null && d2.Exe.EndsWith("Dos-Win64-Shipping.exe"), "Unreal: el …-Shipping.exe, no el lanzador");
            Check(ExeValue(@"HKCU\" + GpuKey, d2!.Exe) && !ExeValue(@"HKCU\Software\Otra", d2.Exe) && !ExeValue(@"HKCU\" + GpuKey, @"C:\x\..\y.dll"),
                "las copias solo aceptan rutas de .exe en estas dos claves");

            using (var k = Registry.CurrentUser.CreateSubKey(GpuKey)) k.SetValue(d2.Exe, "SwapEffectUpgradeEnable=1;");
            var r1 = Set(d2.Id, "gpu", true);
            var r2 = Set(d2.Id, "fso", true);
            var after = List().Games.First(g => g.Id == d2.Id);
            Check(r1.Ok && r2.Ok && after.Gpu && after.Fso && Read(GpuKey, d2.Exe) == "GpuPreference=2;SwapEffectUpgradeEnable=1;", $"activar las dos -> {r1.Message} / {r2.Message}");
            Check(Set(d2.Id, "gpu", true).Message == "Ya estaba así." && !Set("no-existe", "gpu", true).Ok && !Set(d2.Id, "otra", true).Ok, "repetir no cambia nada; id u opción raros, rechazados");
            // volver atrás con las copias (de la más nueva a la más vieja)
            foreach (var bk in Backups.List().Where(b => b.Kind == "juegos").Take(2).ToList())
            {
                var rs = Backups.Restore(bk.Id);
                Check(rs.Ok, $"restaurar «{bk.Title}» -> {rs.Message}");
            }
            Check(Read(GpuKey, d2.Exe) == "SwapEffectUpgradeEnable=1;" && Read(LayersKey, d2.Exe) is null, "con las copias queda como estaba");

            // prioridad alta: en las pruebas, en HKCU\Software\Vigia\SelfTest\Ifeo (la de verdad está en HKLM)
            IfeoRoot = @"HKCU\Software\Vigia\SelfTest\Ifeo";
            var dexe = Path.GetFileName(d2.Exe);
            var p1 = SetPrio(d2.Id, true);
            using (var k = Registry.CurrentUser.OpenSubKey($@"Software\Vigia\SelfTest\Ifeo\{dexe}\PerfOptions"))
                Check(p1.Ok && k?.GetValue("CpuPriorityClass") is 3 && k.GetValueKind("CpuPriorityClass") == RegistryValueKind.DWord && List().Games.First(g => g.Id == d2.Id).Cpu,
                    $"prioridad alta: CpuPriorityClass = 3 (DWORD) en PerfOptions de su .exe -> {p1.Message}");
            Check(SetPrio(d2.Id, true).Message == "Ya estaba así." && !SetPrio(val!.Id, true).Ok && !SetPrio("no-existe", true).Ok
                  && Registry.CurrentUser.OpenSubKey($@"Software\Vigia\SelfTest\Ifeo\{Path.GetFileName(val.Exe)}") is null,
                "prioridad alta: repetir no cambia nada; Valorant y un id raro, rechazados sin escribir nada");
            var p2 = SetPrio(d2.Id, false);
            Check(p2.Ok && Registry.CurrentUser.OpenSubKey($@"Software\Vigia\SelfTest\Ifeo\{dexe}") is null && !List().Games.First(g => g.Id == d2.Id).Cpu,
                "prioridad normal: quita el valor y no deja claves vacías");
            using (var k = Registry.CurrentUser.CreateSubKey($@"Software\Vigia\SelfTest\Ifeo\{dexe}\PerfOptions")) { k.SetValue("IoPriority", 2, RegistryValueKind.DWord); }
            SetPrio(d2.Id, true); SetPrio(d2.Id, false);
            using (var k = Registry.CurrentUser.OpenSubKey($@"Software\Vigia\SelfTest\Ifeo\{dexe}\PerfOptions"))
                Check(k?.GetValue("IoPriority") is 2 && k.GetValue("CpuPriorityClass") is null, "prioridad normal: lo que ya había en PerfOptions (IoPriority) se queda");
            Registry.CurrentUser.DeleteSubKeyTree($@"Software\Vigia\SelfTest\Ifeo\{dexe}", false);
            SetPrio(d2.Id, true);
            var bkp = Backups.List().FirstOrDefault(b => b.Kind == "juegos" && b.Title.EndsWith("prioridad alta") && b.Title.StartsWith("Activar"));
            var rsp = bkp is null ? null : Backups.Restore(bkp.Id);
            Check(rsp is { Ok: true } && ReadPrio(d2.Exe) is null, $"prioridad: la copia la deja como estaba -> {rsp?.Message}");
            DropIfEmpty(Registry.CurrentUser, $@"Software\Vigia\SelfTest\Ifeo\{dexe}\PerfOptions"); DropIfEmpty(Registry.CurrentUser, $@"Software\Vigia\SelfTest\Ifeo\{dexe}");
            Check(PrioBlock("javaw.exe") is { } jb && jb.Contains("Java") && PrioBlock("notepad.exe") is not null && PrioBlock("svchost.exe") is not null
                  && PrioBlock("Launcher.exe") is not null && PrioBlock(@"..\x.exe") is not null && PrioBlock("FortniteClient-Win64-Shipping.exe") is null && PrioBlock("cs2.exe") is null,
                "prioridad: no a Java, a nombres de Windows ni a nombres comunes; sí a los .exe de juegos");
            var snapHi = new System.Text.Json.Nodes.JsonObject { ["existed"] = true, ["type"] = "dword", ["value"] = "3" };
            var snapRt = new System.Text.Json.Nodes.JsonObject { ["existed"] = true, ["type"] = "dword", ["value"] = "4" };
            Check(PrioRestore(IfeoReal + @"\cs2.exe\PerfOptions", "CpuPriorityClass", snapHi) is null && PrioRestore(IfeoReal + @"\cs2.exe\PerfOptions", "CpuPriorityClass", snapRt) is not null
                  && PrioRestore(IfeoReal + @"\cs2.exe\PerfOptions", "Debugger", snapHi) is not null && PrioRestore(IfeoReal + @"\svchost.exe\PerfOptions", "CpuPriorityClass", snapHi) is not null
                  && PrioRestore(IfeoReal + @"\cs2.exe", "Debugger", snapHi) == "no",
                "copias de prioridad: solo CpuPriorityClass de un .exe permitido y nunca tiempo real; Debugger no es de esta regla");

            // agregar un juego a mano: el .exe que elijas, fuera de Steam/Epic/Xbox
            ManualFileOverride = Path.Combine(tmp, "juegos-agregados.json");
            var tres = Path.Combine(tmp, "Otros", "Tres", "Tres.exe");
            Exe(tres, 8);
            File.WriteAllText(Path.Combine(tmp, "Otros", "Tres", "leeme.txt"), "x");
            var a1 = AddManual(tres);
            var t3 = List().Games.FirstOrDefault(g => g.Manual && Eq(g.Exe, tres));
            Check(a1.Ok && t3 is not null && t3.Name == "Tres" && t3.Store == "Agregado por ti", $"agregar a mano -> {a1.Message}");
            Check(AddManual(tres).Message.Contains("ya estaba") && List().Games.Count(g => g.Manual) == 1, "agregarlo dos veces no lo repite");
            Check(!AddManual(Path.Combine(riot, "VALORANT.exe")).Ok && !AddManual(Path.Combine(tmp, "Otros", "Tres", "leeme.txt")).Ok
                  && !AddManual(Path.Combine(tmp, "no-existe.exe")).Ok && !AddManual(Path.Combine(Environment.SystemDirectory, "notepad.exe")).Ok
                  && !AddManual(Path.Combine(common, "Uno", "Uno.exe")).Message.Contains("agregado"),
                "rechaza Riot, lo que no es .exe, lo que no existe, lo de Windows y lo que ya estaba");
            var s3 = Set(t3!.Id, "fso", true);
            var rm1 = RemoveManual(t3.Id);
            Check(s3.Ok && !rm1.Ok && List().Games.Any(g => g.Id == t3.Id), $"con ajustes puestos no se quita -> {rm1.Message}");
            var u3 = Set(t3.Id, "fso", false);
            var rm2 = RemoveManual(t3.Id);
            Check(u3.Ok && rm2.Ok && !List().Games.Any(g => g.Id == t3.Id) && Read(LayersKey, tres) is null && !RemoveManual(d2.Id).Ok,
                $"sin ajustes se quita y no deja nada; los de Steam/Epic no se quitan -> {rm2.Message}");
            Check(ExeOf(d2.Id) == d2.Exe && ExeOf("no-existe") is null, "abrir carpeta: solo por id de la lista");

            // otras tiendas: EA, GOG, Ubisoft y Battle.net leídas del registro (aquí, una copia falsa en HKCU)
            RegTestRoot = @"Software\Vigia\SelfTest\Stores";
            string Dir(string n) { var p = Path.Combine(tmp, "Tiendas", n); Exe(Path.Combine(p, n + ".exe"), 8); return p; }
            void Key(string path, params (string, string)[] vals) { using var k = Registry.CurrentUser.CreateSubKey($@"{RegTestRoot}\{path}"); foreach (var (n, v) in vals) k.SetValue(n, v); }
            Key(@"SOFTWARE\EA Games\Battlefield X", ("Install Dir", Dir("BfX") + "\\"));
            Key(@"SOFTWARE\EA Games\Sin Carpeta", ("Install Dir", Path.Combine(tmp, "no-existe")));
            Key(@"SOFTWARE\GOG.com\Games\123", ("gameName", "Juego GOG"), ("path", Dir("Gog")), ("exe", Path.Combine(tmp, "Tiendas", "Gog", "Gog.exe")));
            Key(@"SOFTWARE\Ubisoft\Launcher\Installs\4", ("InstallDir", Dir("Ubi").Replace('\\', '/') + "/"));
            Key(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\CoD", ("DisplayName", "Call of Duty"), ("Publisher", "Blizzard Entertainment"), ("InstallLocation", Dir("CoD")));
            Key(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\Bnet", ("DisplayName", "Battle.net"), ("Publisher", "Blizzard Entertainment"), ("InstallLocation", Dir("Bnet")));
            Key(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\Otro", ("DisplayName", "Editor de fotos"), ("Publisher", "Otra empresa"), ("InstallLocation", Dir("Foto")));
            var st = Ea().Concat(Gog()).Concat(Ubisoft()).Concat(BattleNet()).ToList();
            string Got(string store) => string.Join(",", st.Where(x => x.Item2 == store).Select(x => x.Item1));
            Check(Got("EA") == "Battlefield X" && Got("GOG") == "Juego GOG" && Got("Ubisoft") == "Ubi" && Got("Battle.net") == "Call of Duty" && st.Count == 4,
                $"EA, GOG, Ubisoft y Battle.net: sus juegos, sin la app de Battle.net, sin carpetas que no existen ni programas de otros ({string.Join(" | ", st.Select(x => x.Item2 + ":" + x.Item1))})");
            Check(st.First(x => x.Item2 == "GOG").Item4 is { } ge && File.Exists(ge) && st.First(x => x.Item2 == "Ubisoft").Item3.EndsWith(@"\Ubi"),
                "GOG trae su .exe; Ubisoft con barras «/» queda como ruta de Windows");
            Check(OriginPath("id=Origin.OFR.50.0001&dipinstallpath=C%3a%5cJuegos%5cBattlefield%201%5c&dipInstallCanceled=false") == @"C:\Juegos\Battlefield 1"
                  && OriginPath("id=x&previousstate=kReadyToStart") is null && OriginPath("dipinstallpath=..%5cx") is null,
                "Origin: la carpeta del .mfst; sin ruta o con ruta relativa, nada");

            // Riot (entradas de tu usuario), Minecraft Java, Rockstar y osu!, con carpetas falsas
            var rv = Path.Combine(tmp, "Riot Games", "VALORANT", "live");
            Exe(Path.Combine(rv, "VALORANT.exe"), 8);
            Exe(Path.Combine(rv, "ShooterGame", "Binaries", "Win64", "VALORANT-Win64-Shipping.exe"), 64);
            File.WriteAllBytes(Path.Combine(tmp, "valorant.ico"), [0]);
            Key(@"HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\Riot Game valorant.live", ("DisplayName", "VALORANT"), ("Publisher", "Riot Games, Inc"),
                ("InstallLocation", rv.Replace('\\', '/')), ("DisplayIcon", Path.Combine(tmp, "valorant.ico").Replace('\\', '/')));
            Key(@"HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\Riot Game Riot_Client.", ("DisplayName", "Riot Client"), ("Publisher", "Riot Games, Inc"), ("InstallLocation", Dir("RC")));
            var rg = RiotGames().ToList();
            Check(rg.Count == 1 && rg[0].Item1 == "VALORANT" && rg[0].Item3 == rv && IconHint.TryGetValue(rv, out var rvi) && rvi.EndsWith("valorant.ico"),
                $"Riot: VALORANT con su .ico, sin el Riot Client ({rg.Count})");
            Check(RiotExe(rv) is { } rx && Path.GetFileName(rx) == "VALORANT.exe", "Riot: si no hay .exe de juego, vale el VALORANT.exe de arriba");
            Key(@"SOFTWARE\Rockstar Games\Grand Theft Auto V", ("InstallFolder", Dir("GTAV")));
            Key(@"SOFTWARE\Rockstar Games\Launcher", ("InstallFolder", Dir("RL")));
            var rk = Rockstar().ToList();
            Check(rk.Count == 1 && rk[0].Item1 == "Grand Theft Auto V", $"Rockstar: sus juegos, sin el lanzador ({rk.Count})");
            var home = Path.Combine(tmp, "home");
            FolderOverride = w => w switch { "appdata" => Path.Combine(home, "Roaming"), "local" => Path.Combine(home, "Local"), _ => Path.Combine(home, "PF") };
            Exe(Path.Combine(home, "Roaming", ".minecraft", "runtime", "java-runtime-gamma", "windows-x64", "java-runtime-gamma", "bin", "javaw.exe"), 8);
            Exe(Path.Combine(home, "Local", "osu!", "osu!.exe"), 8);
            var mc = Minecraft().ToList(); var os = Osu().ToList();
            Check(mc.Count == 1 && mc[0].Item4 is { } jw && jw.EndsWith(@"bin\javaw.exe") && os.Count == 1 && os[0].Item1 == "osu!",
                $"Minecraft Java: el javaw.exe del lanzador; osu!: su .exe ({mc.Count}, {os.Count})");
            FolderOverride = w => null;
            Check(!Minecraft().Any() && !Osu().Any(), "sin esas carpetas, nada");

            // barrido de discos: juegos que ninguna tienda registró, en cualquier disco
            var disk = Path.Combine(tmp, "disco");
            File.WriteAllText(Path.Combine(Directory.CreateDirectory(Path.Combine(disk, "SteamLibrary", "steamapps")).FullName, "appmanifest_7.acf"), "\"AppState\"\n{\n\t\"appid\"\t\t\"7\"\n\t\"name\"\t\t\"Juego Siete\"\n\t\"installdir\"\t\t\"Siete\"\n}");
            Exe(Path.Combine(disk, "SteamLibrary", "steamapps", "common", "Siete", "Siete.exe"), 8);
            Exe(Path.Combine(disk, "Epic Games", "Ocho", "Ocho.exe"), 8);
            Exe(Path.Combine(disk, "Epic Games", "Launcher", "Portal", "EpicGamesLauncher.exe"), 8);
            Exe(Path.Combine(disk, "Riot Games", "VALORANT", "live", "VALORANT.exe"), 8);
            Exe(Path.Combine(disk, "Riot Games", "Riot Client", "RiotClientServices.exe"), 8);
            Exe(Path.Combine(disk, "Games", "Nueve", "Nueve.exe"), 8);
            Directory.CreateDirectory(Path.Combine(disk, "Games", "Steam"));
            Exe(Path.Combine(disk, "Call of Duty", "_retail_", "cod.exe"), 8);
            Exe(Path.Combine(disk, "Call of Duty", "Call of Duty Launcher.exe"), 16);
            File.WriteAllText(Path.Combine(disk, "Call of Duty", ".build.info"), "x");
            Directory.CreateDirectory(Path.Combine(disk, "Fotos"));
            var dg = DriveGames([disk]).ToList();
            var dn = string.Join(", ", dg.Select(x => $"{x.Item1}/{x.Item2}").OrderBy(x => x, StringComparer.Ordinal));
            Check(dn == "Call of Duty/Battle.net, Juego Siete/Steam, Nueve/" + OnDisk + ", Ocho/Epic, VALORANT/Riot", $"discos: Steam sin registrar, Battle.net suelto, Epic, Riot y «Games»; sin lanzadores ni otras carpetas ({dn})");
            Check(PickExe(Path.Combine(disk, "Call of Duty")) is { } cod && cod.EndsWith(@"_retail_\cod.exe"), "Battle.net: el juego, no su lanzador");
            DriveOverride = () => [disk];
            Check(AllSources().Count(x => x.Item1 == "Ocho") == 1, "discos: un juego no sale dos veces");
            DriveOverride = () => [];
            Check(!AllSources().Any(x => x.Item1 == "Nueve"), "discos: sin discos que mirar, nada inventado");
            Check(RiotExe(Path.Combine(disk, "Riot Games", "VALORANT")) is { } rlive && rlive.EndsWith(@"live\VALORANT.exe"), "discos: Valorant se encuentra en su carpeta live");
        }
        catch (Exception e) { Check(false, "excepción " + e.Message); }
        finally
        {
            SourceOverride = null; ManualFileOverride = null; RegTestRoot = null; FolderOverride = null; DriveOverride = null; (GpuKey, LayersKey) = (gk, lk); IfeoRoot = IfeoReal;
            try { Registry.CurrentUser.DeleteSubKeyTree(@"Software\Vigia\SelfTest\Ifeo", false); } catch { }
            try { Registry.CurrentUser.DeleteSubKeyTree(@"Software\Vigia\SelfTest\Stores", false); } catch { }
            try { Registry.CurrentUser.DeleteSubKeyTree(@"Software\Vigia\SelfTest\Gpu", false); Registry.CurrentUser.DeleteSubKeyTree(@"Software\Vigia\SelfTest\Layers", false); } catch { }
            try { Directory.Delete(tmp, true); } catch { }
        }
        return string.Join(Environment.NewLine, log);
    }
}
