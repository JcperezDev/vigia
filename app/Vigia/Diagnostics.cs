using System.Diagnostics.Eventing.Reader;
using System.Management;

namespace Vigia;

public sealed record DiagItem(string Level, string Title, string Detail, IReadOnlyList<string> Examples);
public sealed record SystemInfo(string Os, string Build, string Board, string Bios, double UptimeHours, DateTime? LastBoot);
public sealed record DiagReport(SystemInfo System, int Days, IReadOnlyList<DiagItem> Items, long Ts, IReadOnlyList<Crash> Crashes);

/// <summary>Diagnóstico de solo lectura: registro de eventos de Windows, volcados y estado del antivirus. No cambia nada.</summary>
public static partial class Diagnostics
{
    /// <summary>Qué significa un código de pantallazo azul común, dicho en simple.</summary>
    static string? BugWhat(string code)
    {
        if (!ulong.TryParse(code.Replace("0x", "", StringComparison.OrdinalIgnoreCase), System.Globalization.NumberStyles.HexNumber, null, out var c)) return null;
        return c switch
        {
            0x1a => "Problema con la memoria RAM (o su overclock/EXPO)",
            0x50 or 0x7e or 0x8e => "Un driver o la RAM leyó donde no debía",
            0x3b => "Un driver falló dentro de Windows; suele ser el de la gráfica",
            0x0a or 0xd1 => "Un driver falló; suele ser de red, sonido o gráfica",
            0x116 or 0x117 or 0x119 => "El driver de la gráfica dejó de responder",
            0x124 => "Error de hardware: overclock, temperatura o fuente de poder",
            0x101 => "Un núcleo del procesador dejó de responder: overclock o voltaje",
            0x133 => "Un driver tardó demasiado en responder",
            0x9f => "Un driver no supo despertar o dormir el PC",
            0xef => "Un proceso vital de Windows se cerró",
            0x7a or 0x77 => "No se pudo leer del disco: disco o cable",
            0xc2 or 0x19 => "Un driver dañó la memoria del sistema",
            0x139 => "Un driver hizo algo prohibido; suele ser antitrampas o antivirus",
            _ => null,
        };
    }

    /// <summary>Qué significa un aviso de disco común, dicho en simple.</summary>
    static string? DiskWhat(string provider, int id) => (provider, id) switch
    {
        ("disk", 7) => "Sector dañado: el disco no pudo leer una parte",
        ("disk", 11) => "Error de conexión con el disco: suele ser el cable o el puerto",
        ("disk", 51) => "Error al leer o escribir: cable, puerto o disco cansado",
        ("disk", 153) => "Windows tuvo que repetir una lectura: cable o disco lento",
        ("disk", 157) => "Se quitó un disco sin expulsarlo (USB o disco virtual)",
        ("stornvme", 11) or ("stornvme", 129) => "El disco NVMe se reinició: driver o el disco se calentó",
        ("storahci", 129) => "El disco SATA no respondió a tiempo: cable o disco",
        ("Ntfs", 55) or ("Microsoft-Windows-Ntfs", 55) => "El sistema de archivos tiene un error; Windows suele arreglarlo solo al reiniciar",
        ("Ntfs", 137) or ("Microsoft-Windows-Ntfs", 137) => "Windows no pudo deshacer un cambio en el disco; suele pasar tras un apagado de golpe",
        ("Ntfs", 140) or ("Microsoft-Windows-Ntfs", 140) => "Windows no pudo terminar una escritura; suele pasar tras un apagado de golpe",
        _ => null,
    };

    /// <summary>Qué es un servicio que falla a menudo y por qué casi nunca importa, dicho en simple.</summary>
    static string? SvcWhat(string name)
    {
        var n = name.ToLowerInvariant();
        if (n.Contains("luafv")) return "Ayuda a programas muy viejos a guardar archivos. No arranca cuando el control de cuentas de Windows está bajo; no afecta a nada.";
        if (n.Contains("easy anti-cheat") || n.Contains("easyanticheat")) return "Antitrampas de Fortnite y otros juegos. Solo corre con el juego abierto; un fallo al cerrarlo no afecta.";
        if (n == "vgc" || n == "vgk" || n.Contains("vanguard")) return "Antitrampas de Valorant. Si Valorant abre bien, no pasa nada; si no, reinicia el PC.";
        if (n.Contains("battleye") || n == "beservice") return "Antitrampas de algunos juegos. Solo corre con el juego abierto; no afecta.";
        if (n.Contains("hvhost") || n.Contains("hv host")) return "Parte de las máquinas virtuales de Windows. Si no usas máquinas virtuales, no afecta.";
        if (n.Contains("nested network virtualization")) return "Red de máquinas virtuales dentro de otras. Si no usas eso, no afecta.";
        if (n == "vmsp" || n.Contains("vmswitch")) return "Red de las máquinas virtuales de Windows. Si no usas máquinas virtuales, no afecta.";
        if (n.Contains("web threat defense") || n.StartsWith("webthreatdef") || n == "wtd") return "La protección de Windows que avisa si escribes tu contraseña en una web falsa. Casi siempre falla porque su driver (wtd) está desactivado; mientras tanto, ese aviso no funciona. No cambia el rendimiento.";
        if (n.Contains("hyper-v") || n.StartsWith("vmcompute") || n.StartsWith("vmms")) return "Parte de las máquinas virtuales de Windows. Si no usas máquinas virtuales, no afecta.";
        if (n.Contains("windows search") || n == "wsearch") return "La búsqueda de Windows. Se reinicia sola; no afecta.";
        if (n == "bits" || n.Contains("background intelligent")) return "Descargas de Windows Update en segundo plano. Se reintenta sola; no afecta.";
        if (n.Contains("edge") && n.Contains("update")) return "El actualizador de Edge. Se reintenta solo; no afecta.";
        if (n.Contains("google") && n.Contains("update")) return "El actualizador de Chrome. Se reintenta solo; no afecta.";
        if (n.Contains("xbox") || n.StartsWith("xbl")) return "Servicio de Xbox. Solo hace falta para juegos de Xbox o Game Pass.";
        if (n.Contains("nvidia") || n.Contains("nvcontainer")) return "Servicio de NVIDIA. Si la gráfica y sus juegos van bien, no afecta.";
        if (n.Contains("amd") && !n.Contains("chipset")) return "Servicio de AMD. Si todo va bien, no afecta.";
        if (n.Contains("bluetooth")) return "Bluetooth. Si tus aparatos Bluetooth conectan bien, no afecta.";
        if (n.Contains("print") || n.Contains("spooler") || n.Contains("cola de impresión")) return "La cola de impresión. Solo importa si imprimes.";
        if (n.Contains("diagtrack") || n.Contains("connected user experiences")) return "Telemetría de Windows. No hace falta para usar el PC.";
        return null;
    }

    /// <summary>
    /// Servicios conocidos cuyo fallo no cambia nada al usar o jugar: no se enseñan en «Servicios y drivers».
    /// Solo salen los desconocidos y los que sí tocan algo (la protección contra webs falsas).
    /// </summary>
    static bool SvcHarmless(string name)
    {
        var n = name.ToLowerInvariant();
        if (n.Contains("web threat defense") || n.StartsWith("webthreatdef") || n == "wtd") return false;
        return SvcWhat(name) is not null;
    }

    /// <summary>De los avisos de servicios, solo los que importan, del que más falla al que menos.</summary>
    internal static List<(string Name, int Count)> SvcThatMatter(IEnumerable<string> names) =>
        names.GroupBy(x => x).Where(g => !SvcHarmless(g.Key)).Select(g => (g.Key, g.Count()))
            .OrderByDescending(g => g.Item2).ToList();

    public static string SvcSelfTest()
    {
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        var now = new DateTime(2026, 11, 2, 12, 0, 0);
        Check(CrashDays(90) == 7 && CrashDays(0) == 1, "cierres: ventana acotada entre 1 y 7 días");
        Check(CrashRecent(now.AddDays(-7), now, 7) && !CrashRecent(now.AddDays(-7).AddTicks(-1), now, 7)
              && !CrashRecent(now.AddSeconds(1), now, 7), "cierres: al cumplir 7 días salen de la lista; sin fechas futuras");
        {
            // caso real (5 nov, 00:28): el driver de la gráfica se instaló a las 00:28:45 y FanControl y Vigia se cerraron a las 00:28:47–49
            var t0 = new DateTime(2026, 11, 5, 0, 28, 45);
            var drv = new List<(DateTime T, bool Gpu)> { (t0, GpuDriver("amduw23g-205305-f16b1d83", @"\SystemRoot\System32\DriverStore\FileRepository\u0205305.inf_amd64_0a\B0\x.sys")) };
            Check(drv[0].Gpu && GpuDriver("nvlddmkm", "") && !GpuDriver("usbser", @"\SystemRoot\system32\DRIVERS\usbser.sys"), "cierres: reconoce el driver de la gráfica (NVIDIA y AMD) y no confunde otros");
            var d1 = DuringDriver(t0.AddSeconds(2), drv); var d2 = DuringDriver(t0.AddMinutes(10), drv); var d3 = DuringDriver(t0.AddMinutes(-5), drv);
            Check(d1 is { Level: "info" } && d1.Why.Contains("driver de la gráfica") && !IsMem(d1.Why) && d2 is null && d3 is null,
                  "cierres: un programa que se cae justo al instalarse el driver de la gráfica se explica por el driver, no por la memoria");
            var ram = new Cause("info", "El programa intentó usar memoria que no era suya.", "");
            var mixed = new[] { "FanControl", "Vigia", "Citrix", "Powershell" }.Select(a => ($"app|{a}|x", a, (a is "FanControl" or "Citrix" ? d1! : ram).Why));
            var four = new[] { "A", "B", "C", "D" }.Select(a => ($"app|{a}|x", a, ram.Why));
            Check(MemApps(mixed).Count == 2 && MemApps(four).Count == 4, "cierres: el aviso «Varios programas» (RAM/EXPO) no cuenta los cierres explicados por un driver");
        }
        var seen = Enumerable.Repeat("luafv", 22).Concat(Enumerable.Repeat("Web Threat Defense Service", 12))
            .Concat(["vgc", "vgc", "Easy Anti-Cheat (Epic Online Services)", "HvHost", "Nested Network Virtualization", "VMSP"]).ToList();
        var m = SvcThatMatter(seen);
        Check(m.Count == 1 && m[0] == ("Web Threat Defense Service", 12), $"servicios: los inofensivos no salen; la protección contra webs falsas sí ({string.Join(", ", m)})");
        m = SvcThatMatter(seen.Append("MiServicioRaro").Append("MiServicioRaro"));
        Check(m.Count == 2 && m[1] == ("MiServicioRaro", 2), "servicios: uno desconocido sí sale");
        Check(SvcThatMatter(["luafv", "vgc", "HvHost"]).Count == 0, "servicios: solo inofensivos -> nada que enseñar");
        return string.Join(Environment.NewLine, log);
    }

    static string P(int n, string one, string many) => $"{n} {(n == 1 ? one : many)}";

    static List<ManagementBaseObject> Wmi(string scope, string q)
    {
        var list = new List<ManagementBaseObject>();
        try { using var s = new ManagementObjectSearcher(scope, q); foreach (var o in s.Get()) list.Add(o); } catch { }
        return list;
    }

    sealed record Ev(DateTime Time, string Provider, int Id, string? Message, IList<EventProperty> Props);

    static List<Ev> Query(string log, string xpath, int max = 400)
    {
        var res = new List<Ev>();
        try
        {
            using var r = new EventLogReader(new EventLogQuery(log, PathType.LogName, xpath) { ReverseDirection = true });
            for (EventRecord? e; res.Count < max && (e = r.ReadEvent()) is not null;)
                using (e)
                {
                    string? msg = null;
                    try { msg = e.FormatDescription(); } catch { }
                    res.Add(new Ev(e.TimeCreated ?? DateTime.MinValue, e.ProviderName ?? "", e.Id, msg, e.Properties));
                }
        }
        catch { }
        return res;
    }

    static string Since(int days) => $"TimeCreated[timediff(@SystemTime) <= {days * 86400000L}]";
    static string When(DateTime t) => t.ToString("ddd d MMM, HH:mm", new System.Globalization.CultureInfo("es-ES"));
    static string First(string? s) => (s ?? "").Split('\n')[0].Trim().TrimEnd('.');

    public static DiagReport Run(int days = 7)
    {
        var items = new List<DiagItem>();

        // --- Sistema ---
        string os = "Windows", build = "", board = "", bios = ""; DateTime? boot = null;
        foreach (var o in Wmi(@"root\cimv2", "SELECT Caption, Version, BuildNumber, LastBootUpTime FROM Win32_OperatingSystem"))
        {
            os = ((string)o["Caption"]).Replace("Microsoft ", "").Trim();
            build = (string)o["Version"];
            try { boot = ManagementDateTimeConverter.ToDateTime((string)o["LastBootUpTime"]); } catch { }
        }
        try
        {
            using var k = Microsoft.Win32.Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows NT\CurrentVersion");
            if (k?.GetValue("DisplayVersion") is string dv) build = $"{dv} · build {k.GetValue("CurrentBuild")}.{k.GetValue("UBR")}";
        }
        catch { }
        foreach (var o in Wmi(@"root\cimv2", "SELECT Manufacturer, Product FROM Win32_BaseBoard")) board = $"{o["Manufacturer"]} {o["Product"]}".Trim();
        foreach (var o in Wmi(@"root\cimv2", "SELECT SMBIOSBIOSVersion, ReleaseDate FROM Win32_BIOS"))
        {
            bios = (string?)o["SMBIOSBIOSVersion"] ?? "";
            try { bios += " · " + ManagementDateTimeConverter.ToDateTime((string)o["ReleaseDate"]).ToString("dd/MM/yyyy"); } catch { }
        }
        var uptime = Math.Round(TimeSpan.FromMilliseconds(Environment.TickCount64).TotalHours, 1);
        var sys = new SystemInfo(os, build, board, bios, uptime, boot);

        // --- Pantallazos azules ---
        var bsod = Query("System", $"*[System[Provider[@Name='Microsoft-Windows-WER-SystemErrorReporting'] and EventID=1001 and {Since(days)}]]");
        var dumps = new List<string>();
        try
        {
            var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "Minidump");
            if (Directory.Exists(dir))
                dumps = new DirectoryInfo(dir).GetFiles("*.dmp").Where(f => f.LastWriteTime > DateTime.Now.AddDays(-days))
                    .OrderByDescending(f => f.LastWriteTime).Select(f => $"{f.Name} · {When(f.LastWriteTime)}").ToList();
        }
        catch { }
        items.Add(bsod.Count == 0 && dumps.Count == 0
            ? new DiagItem("ok", "Pantallazos azules", $"Ninguno en los últimos {days} días.", Array.Empty<string>())
            : new DiagItem("bad", "Pantallazos azules", $"{Math.Max(bsod.Count, dumps.Count)} en los últimos {days} días. Casi siempre es un driver, la RAM o un overclock; más abajo, en «¿Por qué se cerró?», sale la causa con más detalle.",
                bsod.Take(5).Select(e => $"{When(e.Time)} · código {BugCode(e)}" + (BugWhat(BugCode(e)) is { } bw ? $"\n{bw}" : "")).Concat(dumps.Take(3)).ToList()));

        // --- Apagados inesperados (corte de luz, cuelgue total, botón de encendido) ---
        var kp = Query("System", $"*[System[Provider[@Name='Microsoft-Windows-Kernel-Power'] and EventID=41 and {Since(days)}]]");
        items.Add(kp.Count == 0
            ? new DiagItem("ok", "Apagados inesperados", $"Ninguno en los últimos {days} días.", Array.Empty<string>())
            : new DiagItem(kp.Count >= 3 ? "bad" : "warn", "Apagados inesperados",
                $"Se apagó {P(kp.Count, "vez", "veces")} sin cerrar Windows: corte de luz, cuelgue o el botón de encendido apretado. Si fue un corte de luz, no pasa nada; si se cuelga solo, revisa temperaturas y el overclock.",
                kp.Take(5).Select(e => When(e.Time)).ToList()));

        // --- Errores de hardware (WHEA): CPU, RAM, PCIe ---
        var whea = Query("System", $"*[System[Provider[@Name='Microsoft-Windows-WHEA-Logger'] and {Since(days)}]]");
        var wheaBad = whea.Where(e => e.Id is 1 or 18 or 19 or 20 or 46 or 47).ToList();
        items.Add(whea.Count == 0
            ? new DiagItem("ok", "Errores de hardware (WHEA)", "El procesador, la RAM y el PCIe no reportaron errores.", Array.Empty<string>())
            : new DiagItem(wheaBad.Any(e => e.Id is 1 or 18 or 46) ? "bad" : "warn", "Errores de hardware (WHEA)",
                $"{P(whea.Count, "aviso", "avisos")} en los últimos {days} días: el procesador, la RAM o una tarjeta avisaron de un error que Windows corrigió. Si el PC no se cuelga, solo hay que vigilarlo; si se cuelga, baja el overclock o el EXPO de la RAM.",
                whea.Take(5).Select(e => $"{When(e.Time)} · {First(e.Message)}").ToList()));

        // --- Errores de disco y sistema de archivos ---
        var disk = Query("System", $"*[System[(Provider[@Name='disk'] or Provider[@Name='Ntfs'] or Provider[@Name='stornvme'] or Provider[@Name='storahci'] or Provider[@Name='Microsoft-Windows-Ntfs']) and (Level=1 or Level=2 or Level=3) and {Since(days)}]]");
        // Solo discos físicos que siguen conectados: una ISO o un disco virtual montado (y luego quitado)
        // deja avisos de «Harddisk N» que no son fallos del PC.
        var phys = Wmi(@"root\cimv2", "SELECT Index, Model FROM Win32_DiskDrive")
            .Where(o => !((o["Model"] as string ?? "").Contains("Virtual", StringComparison.OrdinalIgnoreCase)))
            .Select(o => Convert.ToInt32(o["Index"])).ToHashSet();
        bool OnRealDisk(string? msg)
        {
            var m = System.Text.RegularExpressions.Regex.Match(msg ?? "", @"Harddisk(\d+)");
            return !m.Success || phys.Count == 0 || phys.Contains(int.Parse(m.Groups[1].Value));
        }
        var diskReal = disk.Where(e => !(e.Provider.Contains("Ntfs") && e.Id == 98) && OnRealDisk(e.Message)).ToList(); // 98 = volumen revisado y OK
        items.Add(diskReal.Count == 0
            ? new DiagItem("ok", "Errores de disco", "Sin errores de lectura/escritura ni del sistema de archivos.", Array.Empty<string>())
            : new DiagItem(diskReal.Any(e => e.Provider == "disk" && e.Id is 7 or 11 or 51) ? "warn" : "info", "Errores de disco",
                $"{P(diskReal.Count, "aviso", "avisos")} de los discos en los últimos {days} días. Si son pocos, suele ser un cable flojo o un apagado de golpe; en «Salud de discos» ves si el disco está bien.",
                diskReal.Take(5).Select(e => $"{When(e.Time)} · {e.Provider} {e.Id}" + (DiskWhat(e.Provider, e.Id) is { } dw ? $"\n{dw}" : $" · {First(e.Message)}")).ToList()));

        // --- Drivers/servicios que fallaron ---
        var svc = Query("System", $"*[System[Provider[@Name='Service Control Manager'] and (EventID=7000 or EventID=7001 or EventID=7023 or EventID=7024 or EventID=7031 or EventID=7034) and {Since(days)}]]");
        // Los que se sabe que no importan (luafv, antitrampas, máquinas virtuales…) no se enseñan: solo ruido.
        var groups = SvcThatMatter(svc.Select(e => e.Props.Count > 0 ? e.Props[0].Value?.ToString() ?? "?" : "?"));
        var svcNames = groups.Take(6).Select(g => $"{g.Name} · {P(g.Count, "vez", "veces")}" + (SvcWhat(g.Name) is { } w ? $"\n{w}" : "")).ToList();
        if (groups.Count > 6) svcNames.Add($"Otros {groups.Count - 6} servicios · {P(groups.Skip(6).Sum(g => g.Count), "vez", "veces")}");
        var shown = groups.Sum(g => g.Count);
        items.Add(groups.Count == 0
            ? new DiagItem("ok", "Servicios y drivers", svc.Count == 0 ? "Ningún servicio falló al arrancar o se cerró solo." : "Ningún servicio importante falló.", Array.Empty<string>())
            : new DiagItem("info", "Servicios y drivers",
                $"{P(shown, "aviso", "avisos")} en los últimos {days} días de servicios que no arrancaron o se cerraron solos. Si el PC va bien, no hay que hacer nada. Abajo dice qué es cada uno.", svcNames));

        // --- Antivirus (solo lectura) ---
        var av = Wmi(@"root\Microsoft\Windows\Defender", "SELECT AntivirusEnabled, RealTimeProtectionEnabled, AntivirusSignatureAge, QuickScanAge FROM MSFT_MpComputerStatus").FirstOrDefault();
        var avOthers = Wmi(@"root\SecurityCenter2", "SELECT displayName FROM AntiVirusProduct").Select(o => (string)o["displayName"]).Where(n => !n.Contains("Defender")).ToList();
        if (av is null)
            items.Add(new DiagItem(avOthers.Count > 0 ? "ok" : "info", "Antivirus",
                avOthers.Count > 0 ? $"Protegido por {string.Join(", ", avOthers)}." : "No se pudo leer el estado de Microsoft Defender.", Array.Empty<string>()));
        else
        {
            var on = av["AntivirusEnabled"] is true;
            var rt = av["RealTimeProtectionEnabled"] is true;
            var age = Convert.ToInt32(av["AntivirusSignatureAge"] ?? 0);
            var lv = !rt && avOthers.Count == 0 ? "bad" : rt && age > 7 ? "warn" : "ok";
            var detail = rt ? $"Microsoft Defender activo, firmas de hace {P(age, "día", "días")}."
                : avOthers.Count > 0 ? $"Defender en pausa; protege {string.Join(", ", avOthers)}."
                : !on ? "Microsoft Defender está desactivado y no hay otro antivirus. El equipo no tiene protección contra malware."
                : "Defender está instalado pero la protección en tiempo real está apagada.";
            items.Add(new DiagItem(lv, "Antivirus", detail, Array.Empty<string>()));
        }

        // --- Reinicio pendiente ---
        var pending = false;
        try
        {
            using var lm = Microsoft.Win32.Registry.LocalMachine;
            pending = lm.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired") is not null
                   || lm.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending") is not null;
        }
        catch { }
        items.Add(new DiagItem(pending ? "info" : "ok", "Reinicio pendiente",
            pending ? $"Windows tiene actualizaciones esperando un reinicio (encendido hace {uptime:0} h)." : $"Nada pendiente. Encendido hace {uptime:0} h.",
            Array.Empty<string>()));

        items.Add(Clock());

        List<Crash> crashes; try { crashes = Crashes(days); } catch { crashes = []; }
        return new DiagReport(sys, days, items, DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), crashes);
    }

    // --- Reloj del sistema ---
    // Guías viejas de «más FPS» dejan opciones de arranque que empeoran la latencia en CPUs modernas.
    // Solo se leen; Vigia no las cambia.
    [System.Runtime.InteropServices.DllImport("ntdll.dll")]
    static extern int NtQueryTimerResolution(out uint min, out uint max, out uint cur);

    /// <summary>¿El arranque trae esa opción puesta? Los nombres de bcdedit no cambian con el idioma, pero los valores sí
    /// (Yes/Sí/Sim/Oui/Ja). Ninguna de estas opciones existe por defecto: si aparece con un valor que no sea «no», está puesta.</summary>
    internal static bool BcdSet(string bcd, string key)
    {
        var m = System.Text.RegularExpressions.Regex.Match(bcd ?? "", $@"^\s*{System.Text.RegularExpressions.Regex.Escape(key)}\s+(\S+)", System.Text.RegularExpressions.RegexOptions.Multiline | System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        return m.Success && !new[] { "no", "não", "nao", "non", "nein" }.Contains(m.Groups[1].Value.ToLowerInvariant());
    }

    public static string BcdSelfTest()
    {
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        Check(BcdSet("identifier {current}\r\nuseplatformclock        Yes\r\n", "useplatformclock"), "bcdedit en inglés (Yes)");
        Check(BcdSet("identificador {current}\r\nuseplatformclock        Sí\r\n", "useplatformclock"), "bcdedit en español (Sí)");
        Check(BcdSet("Bezeichner {current}\r\ndisabledynamictick      Ja\r\n", "disabledynamictick"), "bcdedit en alemán (Ja)");
        Check(BcdSet("useplatformclock        Oui", "useplatformclock") && BcdSet("useplatformclock Sim", "useplatformclock"), "bcdedit en francés y portugués");
        Check(!BcdSet("disabledynamictick      Nein", "disabledynamictick") && !BcdSet("disabledynamictick Não", "disabledynamictick"), "«no» en cualquier idioma = no puesta");
        Check(!BcdSet("description             Windows 11\r\nnx                      OptIn", "useplatformclock"), "opción ausente = no puesta");
        Check(BcdSet("tscsyncpolicy           Enhanced", "tscsyncpolicy"), "tscsyncpolicy Enhanced");
        return string.Join(Environment.NewLine, log);
    }

    static readonly (string Key, string Why)[] BootKeys = {
        ("useplatformclock", "useplatformclock: obliga a usar el reloj HPET, más lento. Suele bajar el rendimiento."),
        ("useplatformtick", "useplatformtick: tick fijo de la placa en vez del de la CPU."),
        ("disabledynamictick", "disabledynamictick: la CPU no descansa entre ticks. Más consumo, casi sin ganancia."),
        ("tscsyncpolicy", "tscsyncpolicy: cambia cómo se sincroniza el reloj entre núcleos.") };

    /// <summary>Opciones de reloj del arranque actual (1 = puesta, 0 = no). Null si bcdedit no deja leer (sin permisos).
    /// La usa también el servicio de sensores, que corre como SYSTEM. Solo lee.</summary>
    internal static Dictionary<string, double>? BootFlags()
    {
        var bcdedit = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "bcdedit.exe");
        var (bex, bcd) = Tweaks.Run(bcdedit, "/enum {current}");
        // sin permisos bcdedit falla («acceso denegado»): eso no es «todo por defecto»
        if (bex != 0 || !bcd.Contains("{current}", StringComparison.OrdinalIgnoreCase)) return null;
        return BootKeys.ToDictionary(k => k.Key, k => BcdSet(bcd, k.Key) ? 1.0 : 0.0);
    }

    /// <summary>Lo que publicó el servicio de sensores: solo claves conocidas con 0 o 1, y las cuatro presentes.</summary>
    internal static Dictionary<string, double>? BootFromService(Dictionary<string, Dictionary<string, double>>? sys)
    {
        if (sys is null || !sys.TryGetValue("boot", out var b)) return null;
        return BootKeys.All(k => b.TryGetValue(k.Key, out var v) && v is 0 or 1) ? BootKeys.ToDictionary(k => k.Key, k => b[k.Key]) : null;
    }

    static DiagItem Clock()
    {
        var bad = new List<string>();
        Dictionary<string, double>? flags = null;
        try { flags = BootFlags(); } catch { }
        if (flags is null && !Telemetry.Elevated && SensorHost.Enabled)
            try { SensorHost.WaitFresh(TimeSpan.FromSeconds(10)); flags = BootFromService(SensorHost.ReadShared().Item3?.Sys); } catch { }
        var read = flags is not null;
        if (flags is not null)
            foreach (var (key, why) in BootKeys)
                if (flags[key] == 1) bad.Add(why);
        var res = "";
        try { if (NtQueryTimerResolution(out _, out var max, out var cur) == 0) { var es = System.Globalization.CultureInfo.GetCultureInfo("es-ES"); res = $" Resolución actual del temporizador: {(cur / 10000.0).ToString("0.0##", es)} ms (mejor posible {(max / 10000.0).ToString("0.0##", es)} ms)."; } }
        catch { }
        if (!read)
            return new DiagItem("info", "Reloj del sistema", "No se pudieron revisar las opciones de arranque: Windows solo deja leerlas con permisos y Sensores de Vigia no respondió. Usa «Reparar», abajo a la izquierda." + res, Array.Empty<string>());
        return bad.Count == 0
            ? new DiagItem("ok", "Reloj del sistema", "El arranque usa el reloj por defecto de Windows." + res, Array.Empty<string>())
            : new DiagItem("warn", "Reloj del sistema",
                $"El arranque tiene {bad.Count} {(bad.Count == 1 ? "opción cambiada" : "opciones cambiadas")} por alguna guía de optimización. Para quitarla: bcdedit /deletevalue <nombre> como administrador." + res, bad);
    }

    static string BugCode(Ev e)
    {
        // El primer parámetro del 1001 es el código de parada (p. ej. 0x0000001a)
        var p = e.Props.Count > 0 ? e.Props[0].Value?.ToString() : null;
        return string.IsNullOrWhiteSpace(p) ? "desconocido" : p!;
    }
}
