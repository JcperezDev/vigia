using System.Diagnostics.Eventing.Reader;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace Vigia;

/// <summary>
/// «Reporte para soporte»: junta en texto lo que hace falta para entender un fallo (versión, Windows, placa, estado de
/// los sensores, avisos del servicio, cierres de Vigia y la cola de ui.log). Solo lee y solo al pulsar el botón; no se
/// envía nada: el usuario lo copia y lo pega donde quiera. El nombre de usuario y del PC se tapan.
/// </summary>
public static class SupportReport
{
    public const int MaxChars = 60_000;
    public const int LogLines = 80;
    const int Days = 7;

    public static string Build()
    {
        var b = new StringBuilder();
        b.AppendLine($"Vigia {Updates.Current} ({Canal.Id}) · {DateTime.Now:yyyy-MM-dd HH:mm:ss} · admin: {(Elevation.IsAdmin ? "sí" : "no")}");
        b.AppendLine($"Windows: {WinVersion()} · encendido hace {Uptime()}");
        b.AppendLine($"Placa: {Reg(@"HARDWARE\DESCRIPTION\System\BIOS", "BaseBoardManufacturer")} {Reg(@"HARDWARE\DESCRIPTION\System\BIOS", "BaseBoardProduct")} · BIOS {Reg(@"HARDWARE\DESCRIPTION\System\BIOS", "BIOSVersion")}");
        b.AppendLine($"Procesador: {Reg(@"HARDWARE\DESCRIPTION\System\CentralProcessor\0", "ProcessorNameString")} · {Environment.ProcessorCount} hilos");
        try
        {
            using var me = System.Diagnostics.Process.GetCurrentProcess();
            b.AppendLine($"Esta Vigia: {me.TotalProcessorTime.TotalSeconds:F1} s de CPU en {(DateTime.Now - me.StartTime).TotalMinutes:F0} min · {me.PrivateMemorySize64 / 1048576} MB · {me.Threads.Count} hilos");
        }
        catch { }
        try
        {
            var (st, t, _) = SensorHost.ReadShared();
            b.AppendLine($"Sensores: {st}{(t is double c ? $" · CPU {c:F0} °C" : "")}{(SensorHost.Explain(st) is { } why ? " · " + why : "")}");
        }
        catch (Exception e) { b.AppendLine("Sensores: no se pudo leer (" + e.GetType().Name + ")"); }

        b.AppendLine($"Grados del procesador: driver PawnIO {(Pawn.Installed() ? "instalado" : "no instalado")}");
        try
        {
            // las tres fuentes por separado: así se ve cuál falla cuando sale «No se pudo comprobar BitLocker en C:»
            // WMI de BitLocker solo responde a administradores; sin permisos tarda ~10 s en negarse (medido), así que no se pregunta
            var wmi = Elevation.IsAdmin ? BiosSetup.WmiBitLocker() ?? "sin dato" : "sin admin";
            b.AppendLine($"BitLocker C:: WMI {wmi} · Explorador {BitLockerShell.Read("C:")?.ToString() ?? "sin dato"} · " +
                         $"sin controlador {(BiosSetup.NoBitLockerDriver() ? "sí" : "no")}{(Elevation.IsAdmin ? " · Vigia dice " + BiosSetup.ReadBitLockerNow() : "")}");
        }
        catch (Exception e) { b.AppendLine("BitLocker C:: no se pudo leer (" + e.GetType().Name + ")"); }
        b.AppendLine().AppendLine($"--- Avisos del servicio de sensores (últimos {Days} días)");
        Section(b, SensorEvents());
        b.AppendLine().AppendLine($"--- Cierres de Vigia (últimos {Days} días)");
        Section(b, VigiaCrashes());
        b.AppendLine().AppendLine($"--- ui.log (últimas {LogLines} líneas)");
        Section(b, Tail(Path.Combine(Settings.Dir, "ui.log"), LogLines));
        return Cap(Redact(b.ToString(), Environment.UserName, Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), Environment.MachineName));
    }

    static void Section(StringBuilder b, IReadOnlyList<string> lines)
    {
        if (lines.Count == 0) { b.AppendLine("(nada)"); return; }
        foreach (var l in lines) b.AppendLine(l);
    }

    /// <summary>Tapa la carpeta del usuario, su nombre y el del PC (sin distinguir mayúsculas).</summary>
    internal static string Redact(string s, string user, string profile, string machine)
    {
        if (profile.Length > 3) s = Regex.Replace(s, Regex.Escape(profile.TrimEnd('\\')), "%USERPROFILE%", RegexOptions.IgnoreCase);
        if (user.Length >= 3) s = Regex.Replace(s, @"(?<![\p{L}\p{N}])" + Regex.Escape(user) + @"(?![\p{L}\p{N}])", "<usuario>", RegexOptions.IgnoreCase);
        if (machine.Length >= 3) s = Regex.Replace(s, @"(?<![\p{L}\p{N}])" + Regex.Escape(machine) + @"(?![\p{L}\p{N}])", "<PC>", RegexOptions.IgnoreCase);
        return s;
    }

    /// <summary>Si pasa del tope se queda con el principio (lo del equipo) y el final (lo más reciente).</summary>
    internal static string Cap(string s, int max = MaxChars)
    {
        if (s.Length <= max) return s;
        const string cut = "\r\n[… recortado …]\r\n";
        int head = max / 3, tail = max - head - cut.Length;
        return s[..head] + cut + s[^tail..];
    }

    internal static List<string> Tail(string file, int n)
    {
        try
        {
            if (!File.Exists(file)) return [];
            using var fs = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            using var r = new StreamReader(fs);
            var q = new Queue<string>();
            for (string? l; (l = r.ReadLine()) is not null;) { q.Enqueue(l); if (q.Count > n) q.Dequeue(); }
            return [.. q];
        }
        catch { return []; }
    }

    static List<string> SensorEvents()
    {
        var res = new List<string>();
        try
        {
            var q = new EventLogQuery("Application", PathType.LogName,
                $"*[System[Provider[@Name='Application'] and TimeCreated[timediff(@SystemTime) <= {Days * 86_400_000L}]]]") { ReverseDirection = true };
            using var r = new EventLogReader(q);
            int seen = 0;
            for (EventRecord? e; res.Count < 30 && seen < 2000 && (e = r.ReadEvent()) is not null; seen++)
                using (e)
                {
                    string msg;
                    try { msg = e.FormatDescription() ?? ""; } catch { msg = ""; }
                    if (msg.Length == 0) try { msg = string.Join(" ", e.Properties.Select(p => p.Value?.ToString())); } catch { }
                    msg = msg.Trim();
                    if (msg.StartsWith("Sensores de Vigia", StringComparison.Ordinal))
                        res.Add($"{e.TimeCreated:yyyy-MM-dd HH:mm:ss} {OneLine(msg, 300)}");
                }
        }
        catch (Exception x) { res.Add("no se pudo leer el registro de eventos (" + x.GetType().Name + ")"); }
        return res;
    }

    static List<string> VigiaCrashes()
    {
        try
        {
            return Diagnostics.Crashes(Days)
                .Where(c => c.App.Contains("Vigia", StringComparison.OrdinalIgnoreCase) || c.Tech.Any(t => t.Contains("Vigia.exe", StringComparison.OrdinalIgnoreCase)))
                .Take(15)
                .Select(c => $"{c.Last:yyyy-MM-dd HH:mm} ×{c.Count} {c.App}: {OneLine(c.Why, 200)} | {OneLine(string.Join(" · ", c.Tech), 400)}")
                .ToList();
        }
        catch (Exception x) { return ["no se pudieron leer los cierres (" + x.GetType().Name + ")"]; }
    }

    internal static string OneLine(string s, int max)
    {
        s = Regex.Replace(s, @"\s+", " ").Trim();
        return s.Length > max ? s[..max] + "…" : s;
    }

    static string Reg(string key, string name)
    {
        try { using var k = Registry.LocalMachine.OpenSubKey(key); return (k?.GetValue(name)?.ToString() ?? "N/D").Trim(); }
        catch { return "N/D"; }
    }

    static string WinVersion()
    {
        const string k = @"SOFTWARE\Microsoft\Windows NT\CurrentVersion";
        return $"{Reg(k, "ProductName")} {Reg(k, "DisplayVersion")} · build {Reg(k, "CurrentBuild")}.{Reg(k, "UBR")}";
    }

    static string Uptime()
    {
        var t = TimeSpan.FromMilliseconds(Environment.TickCount64);
        return t.TotalDays >= 1 ? $"{(int)t.TotalDays} d {t.Hours} h" : $"{t.Hours} h {t.Minutes} min";
    }

    public static string SelfTest()
    {
        var log = new List<string>();
        void check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        var red = Redact(@"C:\Users\Ana Ruiz\AppData\x · Ana Ruiz · ANA-PC · c:\users\ana ruiz\y · AnaRuizX", "Ana Ruiz", @"C:\Users\Ana Ruiz", "ANA-PC");
        check(!red.Contains("Ana Ruiz", StringComparison.OrdinalIgnoreCase) && !red.Contains("ANA-PC") && red.Contains(@"%USERPROFILE%\AppData")
              && red.Contains("<usuario>") && red.Contains("<PC>") && red.Contains("AnaRuizX"),
              "reporte: tapa la carpeta del usuario, su nombre y el del PC (y no toca palabras que solo se parecen)");
        var big = new string('a', 1000) + new string('z', MaxChars * 2);
        var capped = Cap(big);
        check(capped.Length <= MaxChars && capped.StartsWith("aaa") && capped.EndsWith("zzz") && capped.Contains("recortado"),
              "reporte: no pasa del tope y guarda el principio y lo más reciente");
        var tmp = Path.Combine(Path.GetTempPath(), "vigia-tail-" + Guid.NewGuid().ToString("N") + ".log");
        try
        {
            File.WriteAllLines(tmp, Enumerable.Range(1, 500).Select(i => "línea " + i));
            var t = Tail(tmp, LogLines);
            check(t.Count == LogLines && t[0] == "línea " + (500 - LogLines + 1) && t[^1] == "línea 500", "reporte: de ui.log solo van las últimas líneas");
        }
        finally { try { File.Delete(tmp); } catch { } }
        check(Tail(tmp, 5).Count == 0, "reporte: sin ui.log no falla");
        check(OneLine("a\r\n  b\tc", 10) == "a b c" && OneLine(new string('x', 20), 5) == "xxxxx…", "reporte: cada aviso va en una línea corta");
        return string.Join(Environment.NewLine, log);
    }
}
