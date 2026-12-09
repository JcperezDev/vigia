using VigiaStartup;

namespace Vigia;

/// <summary>Inicio elevado solo desde la instalación pública protegida. --tray nunca abre una ventana.</summary>
public static class AutoStart
{
    const string Folder = @"\Vigia", Name = "Iniciar Vigia";
    public const string Arg = "--tray";
    static string KnownFile => Path.Combine(Settings.Dir, "startup-known.json");
    internal static string Command(string exe) => $"\"{exe}\" {Arg}";
    static string Exe => Path.Combine(AppContext.BaseDirectory, "Vigia.exe");
    static bool Dev => Canal.Dev;
    public static bool Enabled() => !Canal.Dev && SecureStartup.Enabled(Exe);
    public const string Refusal = "No se pudo confirmar el inicio como administrador. Usa Vigia instalada en Archivos de programa con permisos protegidos y tu misma sesión de Windows.";
    public static (bool Ok, string? Message) Set(bool on)
    {
        if (Dev) return (false, Refusal);
        try
        {
            SecureStartup.Set(Exe, on);
            var cfg = Settings.Load(); cfg.AutoStartDefaultDone = true; cfg.Save(); // explicit on/off, including CLI, never resets
            if (on && !File.Exists(KnownFile)) Remember();
            return (true, null);
        }
        catch (Exception e) { UiMessage.Note("inicio: " + e.Message); return (false, Refusal); }
    }
    internal static bool DefaultNeeded(bool done, bool installed, bool dev) => !done && installed && !dev;
    public static bool ApplyDefault(Settings cfg) => ApplyDefault(cfg, () => SecureStartup.Configured(Exe), () => Set(true).Ok);
    internal static bool ApplyDefault(Settings cfg, Func<bool> enabled, Func<bool> turnOn)
    {
        if (cfg.AutoStartDefaultDone) return false;
        if (!enabled() && !turnOn()) return false;
        cfg.AutoStartDefaultDone = true;
        cfg.Save();
        return true;
    }
    public record LegacyInfo(bool Enabled, string Path, int RunLevel);
    public static LegacyInfo? LegacyTask()
    {
        if (Dev) return null;
        try
        {
            using var s = StartupStore.Open(Exe);
            var xml = s.ReadLegacy();
            return StartupPolicy.LegacyOwned(xml, s.Sid, s.ProgramFiles, s.LegacyDir, s.AccountName)
                ? new(StartupPolicy.Enabled(xml!), StartupPolicy.Command(xml!), 1) : null;
        }
        catch { return null; }
    }
    public record RepairDone(bool Ok, bool Removed, bool Migrated, string? Message);
    public static RepairDone Repair()
    {
        if (Dev) return new(true, false, false, null);
        try { var old = LegacyTask(); SecureStartup.Migrate(Exe); return new(true, old is not null, Enabled(), null); }
        catch (Exception e) { UiMessage.Note("inicio: " + e.Message); return new(false, false, false, Refusal); }
    }

    /// <summary>
    /// ¿Esta entrada de inicio es de Vigia? Se mira el nombre exacto o el .exe que arranca, no el texto completo:
    /// una ruta como C:\Users\vigia\…\OneDrive.exe no es nuestra aunque el usuario se llame así.
    /// </summary>
    public static bool IsOurs(StartItem s) => IsOursName(s.Name) || IsOursExe(s.Command);

    static bool IsOursName(string? n)
    {
        var t = n?.Trim() ?? "";
        return t.Equals("Vigia", StringComparison.OrdinalIgnoreCase) || t.Equals("Vig\u00eda", StringComparison.OrdinalIgnoreCase)
            || t.Equals(Name, StringComparison.OrdinalIgnoreCase) || t.Equals(Folder.TrimStart('\\') + "\\" + Name, StringComparison.OrdinalIgnoreCase);
    }

    internal static bool IsOursExe(string? cmd)
    {
        if (string.IsNullOrWhiteSpace(cmd)) return false;
        var c = cmd.Trim();
        string exe;
        if (c.StartsWith('"')) { var end = c.IndexOf('"', 1); exe = end > 0 ? c[1..end] : c[1..]; }
        else { var i = c.IndexOf(".exe", StringComparison.OrdinalIgnoreCase); exe = i > 0 ? c[..(i + 4)] : c.Split(' ')[0]; }
        var file = System.IO.Path.GetFileName(exe);
        return file.Equals("Vigia.exe", StringComparison.OrdinalIgnoreCase) || file.Equals("Vig\u00eda.exe", StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>Guarda lo que arranca ahora como «conocido» para avisar solo de lo nuevo.</summary>
    public static void Remember(IEnumerable<StartItem>? items = null)
    {
        try
        {
            var ids = (items ?? Startup.List()).Where(s => s.Enabled).Select(s => s.Id).Distinct().OrderBy(x => x).ToList();
            Directory.CreateDirectory(Settings.Dir);
            File.WriteAllText(KnownFile, System.Text.Json.JsonSerializer.Serialize(ids));
        }
        catch { }
    }

    public record Check(List<StartItem> NewItems, List<TweakView> Undone);

    /// <summary>El repaso único tras iniciar sesión. Lee el registro y las tareas; no toca discos ni la BIOS.</summary>
    public static Check Review()
    {
        var now = Startup.List();
        var known = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        try { known.UnionWith(System.Text.Json.JsonSerializer.Deserialize<List<string>>(File.ReadAllText(KnownFile)) ?? []); } catch { }
        var fresh = known.Count == 0 ? [] : now.Where(s => s.Enabled && !known.Contains(s.Id) && !IsOurs(s)).ToList();
        List<TweakView> undone = [];
        try { undone = Tweaks.Undone(); } catch { }
        Remember(now);   // cada cosa nueva se avisa una sola vez
        return new(fresh, undone);
    }

    // Algo a pantalla completa (juego, vídeo, presentación): no molestar.
    [System.Runtime.InteropServices.DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int state);
    public static bool Busy()
    {
        // Sin escritorio (sesión 0: servicio o instalación desatendida) Windows contesta «ocupado» siempre y no hay
        // ventana delante que mirar: ahí cuenta si corre un juego conocido. Antes eso aplazaba siempre los sensores.
        if (System.Diagnostics.Process.GetCurrentProcess().SessionId == 0) return KnownGameRunning();
        if (SHQueryUserNotificationState(out var s) == 0 && s is 2 /* busy: pantalla completa */ or 3 /* D3D a pantalla completa */ or 4 /* presentación */ or 7 /* app UWP a pantalla completa */)
            return true;
        return Borderless();
    }

    internal static bool KnownGameRunning()
    {
        // Una sola lista de procesos en vez de una por juego conocido (cada búsqueda por nombre la pide entera).
        // Un proceso que se cierra o no deja leer su nombre se salta; un fallo de la lista entera cuenta como «sin juego»
        // para que el bucle del servicio no se caiga.
        System.Diagnostics.Process[] ps;
        try { ps = System.Diagnostics.Process.GetProcesses(); } catch { return false; }
        try { return ps.Any(p => { try { return Fps.Known.ContainsKey(p.ProcessName); } catch { return false; } }); }
        finally { foreach (var p in ps) p.Dispose(); }
    }

    // «Ventana a pantalla completa» (Fortnite, Valorant, CS2…): Windows no la cuenta como pantalla completa,
    // así que se mira si la ventana de delante tapa su monitor entero y no es el escritorio ni Vigia.
    [System.Runtime.InteropServices.StructLayout(System.Runtime.InteropServices.LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
    [System.Runtime.InteropServices.StructLayout(System.Runtime.InteropServices.LayoutKind.Sequential)] struct MONITORINFO { public int Size; public RECT Monitor, Work; public uint Flags; }
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool GetMonitorInfoW(IntPtr m, ref MONITORINFO mi);
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [System.Runtime.InteropServices.DllImport("user32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, System.Text.StringBuilder sb, int n);
    static bool Borderless()
    {
        var h = GetForegroundWindow();
        if (h == IntPtr.Zero || !GetWindowRect(h, out var r)) return false;
        GetWindowThreadProcessId(h, out var pid);
        if (pid == Environment.ProcessId) return false;
        var cls = new System.Text.StringBuilder(64); GetClassNameW(h, cls, 64);
        if (cls.ToString() is "Progman" or "WorkerW" or "Shell_TrayWnd" or "Shell_SecondaryTrayWnd") return false;
        var mi = new MONITORINFO { Size = System.Runtime.InteropServices.Marshal.SizeOf<MONITORINFO>() };
        if (!GetMonitorInfoW(MonitorFromWindow(h, 2 /* NEAREST */), ref mi)) return false;
        return r.L <= mi.Monitor.L && r.T <= mi.Monitor.T && r.R >= mi.Monitor.R && r.B >= mi.Monitor.B;
    }

    public static string SelfTest()
    {
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        var exe = @"C:\Program Files\Vigia\Vigia.exe";
        Check(Command(exe) == "\"C:\\Program Files\\Vigia\\Vigia.exe\" --tray", "inicio: ruta entre comillas y --tray");
        Check(IsOursExe(Command(exe)), "inicio: reconoce su propia entrada");
        Check(!IsOursExe("\"C:\\Tools\\otro.exe\" --tray") && !IsOursExe(""), "inicio: no toma como suya una entrada de otro programa");
        Check(Command(exe).IndexOf("--broker", StringComparison.Ordinal) < 0, "inicio: nunca arranca el ayudante con permisos");
        Check(DefaultNeeded(false, true, false), "inicio: la versión instalada lo enciende de fábrica la primera vez");
        Check(!DefaultNeeded(true, true, false), "inicio: si ya se encendió una vez (y quizá lo apagaste), no se repite");
        Check(!DefaultNeeded(false, false, false) && !DefaultNeeded(false, true, true), "inicio: sin instalar o en la versión de pruebas no se enciende solo");
        // con ajustes en una carpeta temporal: el registro real no se toca
        var keep = Environment.GetEnvironmentVariable("VIGIA_DATA");
        try
        {
            if (keep is { Length: > 0 } && string.Equals(Path.GetFullPath(Settings.Dir), Path.GetFullPath(keep), StringComparison.OrdinalIgnoreCase))
            {
                int writes = 0; bool on = false;
                var cfg = new Settings();
                Check(ApplyDefault(cfg, () => on, () => { writes++; return on = true; }) && on && writes == 1 && cfg.AutoStartDefaultDone,
                    "inicio: la primera apertura lo enciende y lo apunta");
                on = false;   // el usuario lo apaga en Configuración
                Check(!ApplyDefault(cfg, () => on, () => { writes++; return on = true; }) && !on && writes == 1,
                    "inicio: apagado por el usuario se queda apagado");
                var ya = new Settings();
                Check(ApplyDefault(ya, () => true, () => { writes++; return true; }) && writes == 1 && ya.AutoStartDefaultDone,
                    "inicio: si ya estaba encendido no lo reescribe, solo lo apunta");
                var falla = new Settings();
                Check(!ApplyDefault(falla, () => false, () => false) && !falla.AutoStartDefaultDone,
                    "inicio: si no se pudo escribir no se apunta (se reintenta al abrir)");
                Check(Settings.Load().AutoStartDefaultDone, "inicio: queda guardado en settings.json");
            }
            else Check(true, "inicio: prueba de encendido de fábrica omitida (sin VIGIA_DATA aislado no se escriben ajustes)");
        }
        catch (Exception e) { Check(false, "inicio: encendido de fábrica: " + e.Message); }
        return string.Join(Environment.NewLine, log);
    }
}
