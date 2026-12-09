using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text.Json;
using Microsoft.Diagnostics.Tracing.Parsers;
using Microsoft.Diagnostics.Tracing.Parsers.Kernel;
using Microsoft.Diagnostics.Tracing.Session;

namespace Vigia;

/// <summary>
/// Latencia de drivers medida de verdad: cuánto tarda cada DPC e interrupción (ISR) que el núcleo de Windows ejecuta,
/// en microsegundos. Sale de la traza del núcleo (ETW, la misma fuente que usan xperf y Windows Performance Recorder):
/// cada evento trae su duración. Es de todo el sistema; no mira ningún juego ni proceso, no inyecta nada.
/// Necesita administrador (sesión ETW del núcleo). Solo corre cuando la persona lo pide.
/// </summary>
public static class Latency
{
    /// <summary>Un driver: cuántas veces corrió y cuánto tardó (µs). Name = archivo .sys, o «?» si la dirección no cae en ninguno.</summary>
    public record Driver(string Name, long Count, double AvgUs, double MaxUs, double TotalMs);
    /// <summary>
    /// Una medición. Total = DPC e ISR juntos: AvgUs es la duración media de una ejecución y MaxUs la más larga.
    /// Over500/Over1000: ejecuciones de 500 µs o más y de 1 ms o más (las que se notan como tirones o audio que cruje).
    /// </summary>
    public record Result(string Id, string At, int Seconds, string Label, long Dpc, long Isr,
        double AvgUs, double MaxUs, double P99Us, double DpcAvgUs, double DpcMaxUs, double IsrAvgUs, double IsrMaxUs,
        long Over500, long Over1000, List<Driver> Top, Dictionary<string, string> Setup, string Mapped);
    public record State(bool Active, string Phase, int Done, int Target, string? Error);

    const string SessionName = "Vigia-Latencia";
    static string FilePath => Path.Combine(Settings.Dir, "latency.json");
    static readonly object Gate = new();
    static CancellationTokenSource? _cts;
    static State _state = new(false, "idle", 0, 0, null);
    public static State Current { get { lock (Gate) return _state; } }
    public static event Action<State>? Changed;
    static void Set(State s) { lock (Gate) _state = s; Changed?.Invoke(s); }

    // ---------- historial ----------
    public static List<Result> History()
    {
        try { return File.Exists(FilePath) ? JsonSerializer.Deserialize<List<Result>>(File.ReadAllText(FilePath), Program.Json) ?? [] : []; }
        catch { return []; }
    }

    static void Append(Result r)
    {
        lock (Gate)
        {
            var all = History(); all.Add(r);
            Directory.CreateDirectory(Settings.Dir);
            var tmp = FilePath + ".tmp";
            File.WriteAllText(tmp, JsonSerializer.Serialize(all.TakeLast(100).ToList(), Program.Json));
            File.Move(tmp, FilePath, true);
        }
    }

    public static void Delete(string id)
    {
        lock (Gate)
        {
            var all = History().Where(r => r.Id != id).ToList();
            Directory.CreateDirectory(Settings.Dir);
            File.WriteAllText(FilePath, JsonSerializer.Serialize(all, Program.Json));
        }
    }

    public static void Cancel() { lock (Gate) _cts?.Cancel(); }

    public static readonly int[] Durations = [30, 60, 120];

    /// <summary>Mide <paramref name="seconds"/> y guarda. Termina con el resultado (o null si se canceló o falló).</summary>
    public static async Task<Result?> RunAsync(int seconds, string label)
    {
        if (!Durations.Contains(seconds)) throw new ArgumentException("seconds");
        CancellationToken ct;
        lock (Gate)
        {
            if (_state.Active) return null;
            _cts = new CancellationTokenSource(); ct = _cts.Token;
            _state = new(true, "measuring", 0, seconds, null);
        }
        Changed?.Invoke(Current);
        try
        {
            var r = await Task.Run(() => Measure(seconds, label, ct, d => Set(new(true, "measuring", d, seconds, null))), CancellationToken.None);
            if (r is null) { Set(new(false, "idle", 0, seconds, null)); return null; }
            Append(r);
            Set(new(false, "done", seconds, seconds, null));
            return r;
        }
        catch (Exception e) { Set(new(false, "error", 0, seconds, e.Message)); return null; }
    }

    /// <summary>Una ejecución vista en la traza: dirección de la rutina, duración en µs y si fue interrupción.</summary>
    public readonly record struct Sample(ulong Routine, double Us, bool Isr);
    /// <summary>Un módulo del núcleo cargado: base y tamaño (tamaño 0 = desconocido, vale hasta el siguiente).</summary>
    public readonly record struct Module(ulong Base, ulong Size, string Name);

    public static Result? Measure(int seconds, string label, CancellationToken ct, Action<int>? progress = null)
    {
        if (!(TraceEventSession.IsElevated() ?? false)) throw new InvalidOperationException("Medir la latencia de drivers necesita permisos de administrador.");
        var samples = new List<Sample>(seconds * 4000);
        var modules = new List<Module>();
        var gate = new object();
        using var session = new TraceEventSession(SessionName) { StopOnDispose = true, BufferSizeMB = 64 };
        session.EnableKernelProvider(KernelTraceEventParser.Keywords.DeferedProcedureCalls | KernelTraceEventParser.Keywords.Interrupt
            | KernelTraceEventParser.Keywords.ImageLoad);
        var k = session.Source.Kernel;
        void Dpc(DPCTraceData d) { lock (gate) samples.Add(new(d.Routine, d.ElapsedTimeMSec * 1000.0, false)); }
        k.PerfInfoDPC += Dpc; k.PerfInfoThreadedDPC += Dpc; k.PerfInfoTimerDPC += Dpc;
        k.PerfInfoISR += d => { lock (gate) samples.Add(new(d.Routine, d.ElapsedTimeMSec * 1000.0, true)); };
        void Img(ImageLoadTraceData d) { if (d.ImageBase >= 0xFFFF800000000000UL) lock (gate) modules.Add(new(d.ImageBase, (ulong)d.ImageSize, Path.GetFileName(d.FileName))); }
        k.ImageDCStart += Img; k.ImageLoad += Img; k.ImageGroup += Img;
        var pump = new Thread(() => { try { session.Source.Process(); } catch { } }) { IsBackground = true, Name = "vigia-latencia" };
        pump.Start();
        int done = 0;
        while (done < seconds && !ct.IsCancellationRequested) { Thread.Sleep(1000); done++; progress?.Invoke(done); }
        session.Stop();
        pump.Join(5000);
        if (ct.IsCancellationRequested) return null;
        List<Sample> s; List<Module> m;
        lock (gate) { s = [.. samples]; m = [.. modules]; }
        var mapped = "etw";
        if (m.Count == 0) { m = DeviceDrivers(); mapped = m.Count > 0 ? "psapi" : "no"; }
        var r = Stats(s, m, seconds, label, Fps.SetupFor(""));
        return r with { Mapped = mapped };
    }

    /// <summary>Números de una medición. Separado de la traza para probarlo con datos inventados en el selftest.</summary>
    public static Result Stats(IReadOnlyList<Sample> s, IReadOnlyList<Module> modules, int seconds, string label, Dictionary<string, string> setup)
    {
        static double R(double x) => Math.Round(x, 3);
        var dpc = s.Where(x => !x.Isr).Select(x => x.Us).ToList();
        var isr = s.Where(x => x.Isr).Select(x => x.Us).ToList();
        var all = s.Select(x => x.Us).OrderBy(x => x).ToList();
        var sorted = modules.Where(x => !string.IsNullOrEmpty(x.Name)).GroupBy(x => x.Base).Select(g => g.First()).OrderBy(x => x.Base).ToList();
        string Owner(ulong a)
        {
            int lo = 0, hi = sorted.Count - 1, best = -1;
            while (lo <= hi) { int mid = (lo + hi) / 2; if (sorted[mid].Base <= a) { best = mid; lo = mid + 1; } else hi = mid - 1; }
            if (best < 0) return "?";
            var mod = sorted[best];
            if (mod.Size > 0 && a >= mod.Base + mod.Size) return "?";
            return mod.Name;
        }
        var top = s.GroupBy(x => Owner(x.Routine), StringComparer.OrdinalIgnoreCase)
            .Select(g => new Driver(g.Key, g.LongCount(), R(g.Average(x => x.Us)), R(g.Max(x => x.Us)), Math.Round(g.Sum(x => x.Us) / 1000.0, 2)))
            .OrderByDescending(d => d.MaxUs).Take(8).ToList();
        return new Result($"{DateTime.Now:yyyyMMdd-HHmmss}", DateTime.Now.ToString("s"), seconds, label, dpc.Count, isr.Count,
            all.Count > 0 ? R(all.Average()) : 0, all.Count > 0 ? R(all[^1]) : 0, all.Count > 0 ? R(Fps.Percentile(all, 0.99)) : 0,
            dpc.Count > 0 ? R(dpc.Average()) : 0, dpc.Count > 0 ? R(dpc.Max()) : 0,
            isr.Count > 0 ? R(isr.Average()) : 0, isr.Count > 0 ? R(isr.Max()) : 0,
            all.LongCount(x => x >= 500), all.LongCount(x => x >= 1000), top, setup, "etw");
    }

    // Reserva si la traza no trae la lista de módulos: direcciones de carga de los drivers (solo con permisos).
    [DllImport("psapi.dll", SetLastError = true)] static extern bool EnumDeviceDrivers([Out] ulong[] lpImageBase, uint cb, out uint lpcbNeeded);
    [DllImport("psapi.dll", CharSet = CharSet.Unicode)] static extern uint GetDeviceDriverBaseNameW(ulong ImageBase, System.Text.StringBuilder lpBaseName, uint nSize);
    static List<Module> DeviceDrivers()
    {
        var res = new List<Module>();
        try
        {
            var buf = new ulong[2048];
            if (!EnumDeviceDrivers(buf, (uint)(buf.Length * 8), out var need)) return res;
            for (int i = 0; i < Math.Min(buf.Length, (int)(need / 8)); i++)
            {
                if (buf[i] == 0) continue;
                var sb = new System.Text.StringBuilder(260);
                if (GetDeviceDriverBaseNameW(buf[i], sb, 260) > 0) res.Add(new(buf[i], 0, sb.ToString()));
            }
        }
        catch { }
        return res;
    }

    /// <summary>Qué es cada driver conocido y qué se puede hacer, para la persona. Lo desconocido no se adivina.</summary>
    public static (string What, string Do)? Explain(string sys)
    {
        var n = sys.ToLowerInvariant();
        if (n.StartsWith("nvlddmkm")) return ("Driver de la gráfica NVIDIA", "Actualiza o reinstala el driver de NVIDIA (instalación limpia).");
        if (n.StartsWith("amdkmdag") || n.StartsWith("atikmdag")) return ("Driver de la gráfica AMD", "Actualiza o reinstala el driver de AMD.");
        if (n.StartsWith("igdkmd")) return ("Driver de la gráfica Intel", "Actualiza el driver de gráficos de Intel.");
        if (n == "dxgkrnl.sys") return ("Núcleo gráfico de Windows", "Suele subir con el driver de la gráfica: actualízalo.");
        if (n == "ndis.sys" || n == "tcpip.sys" || n == "netio.sys") return ("Red de Windows", "Actualiza el driver de la tarjeta de red (Ethernet o Wi‑Fi).");
        if (n.StartsWith("netwtw") || n.StartsWith("netwbw") || n.StartsWith("rtwlan") || n.StartsWith("mtkwl") || n.StartsWith("athw") || n.StartsWith("rtl8192"))
            return ("Driver de Wi‑Fi", "Actualiza el driver del Wi‑Fi o juega por cable con el Wi‑Fi apagado.");
        if (n.StartsWith("rt640") || n.StartsWith("rtux") || n.StartsWith("e1d") || n.StartsWith("e1r") || n.StartsWith("e2f") || n.StartsWith("rtcx"))
            return ("Driver de Ethernet", "Actualiza el driver de la tarjeta de red desde la web de la placa o del fabricante.");
        if (n == "storport.sys" || n == "stornvme.sys" || n == "storahci.sys" || n.StartsWith("iastor") || n == "amdsata.sys")
            return ("Disco (NVMe o SATA)", "Actualiza el driver de chipset de la placa.");
        if (n == "acpi.sys") return ("Energía y placa (ACPI)", "Actualiza la BIOS y el driver de chipset; prueba el plan de energía de alto rendimiento.");
        if (n == "usbxhci.sys" || n == "usbport.sys" || n == "ucx01000.sys" || n == "usbhub3.sys")
            return ("USB", "Desconecta lo USB que no uses (RGB, hubs, mandos) y actualiza el chipset.");
        if (n == "hdaudbus.sys" || n == "portcls.sys" || n.StartsWith("rtkvhd") || n.StartsWith("rtkhdaud")) return ("Audio", "Actualiza el driver de audio de la placa.");
        if (n == "wdf01000.sys") return ("Marco de drivers de Windows", "Lo usa otro driver por debajo; mira el siguiente de la lista.");
        if (n == "ntoskrnl.exe") return ("Núcleo de Windows", "Es el propio Windows (reloj y tareas internas): normal que aparezca.");
        if (n == "hal.dll") return ("Capa de hardware de Windows", "Normal que aparezca; si es el peor, revisa BIOS y chipset.");
        return null;
    }

    /// <summary>Explicaciones de los drivers que salen en el historial (para la interfaz).</summary>
    public static Dictionary<string, object> ExplainAll(IEnumerable<Result> hist)
    {
        var d = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
        foreach (var n in hist.SelectMany(r => r.Top).Select(t => t.Name).Distinct(StringComparer.OrdinalIgnoreCase))
            if (Explain(n) is { } e) d[n] = new { what = e.What, todo = e.Do };
        return d;
    }

    public static string SelfTest()
    {
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        const ulong K = 0xFFFFF80000000000UL;
        var mods = new List<Module> { new(K, 0x100000, "ntoskrnl.exe"), new(K + 0x200000, 0x50000, "nvlddmkm.sys"), new(K + 0x400000, 0, "ndis.sys") };
        var s = new List<Sample>
        {
            new(K + 0x10, 10, false), new(K + 0x20, 30, false),            // núcleo: 10 y 30 µs
            new(K + 0x200100, 600, false), new(K + 0x200200, 1200, true), // gráfica: 600 µs DPC, 1,2 ms ISR
            new(K + 0x400010, 20, false),                                    // red (tamaño desconocido: vale hasta el final)
            new(K + 0x180000, 5, false),                                     // en un hueco: nadie
        };
        var r = Stats(s, mods, 60, "", []);
        Check(r.Dpc == 5 && r.Isr == 1, "latencia: cuenta DPC e ISR por separado");
        Check(Math.Abs(r.AvgUs - (10 + 30 + 600 + 1200 + 20 + 5) / 6.0) < 0.001 && r.MaxUs == 1200, $"latencia: total medio y máximo en µs ({r.AvgUs} / {r.MaxUs})");
        Check(r.IsrMaxUs == 1200 && r.DpcMaxUs == 600, "latencia: máximo de DPC y de ISR");
        Check(r.Over500 == 2 && r.Over1000 == 1, "latencia: cuenta las de 500 µs y 1 ms o más");
        Check(r.Top[0].Name == "nvlddmkm.sys" && r.Top[0].Count == 2 && r.Top[0].MaxUs == 1200, "latencia: el peor driver es el de la gráfica, por dirección");
        Check(r.Top.Any(d => d.Name == "ndis.sys") && r.Top.Any(d => d.Name == "?"), "latencia: módulo sin tamaño vale hasta el siguiente; un hueco queda «?»");
        var e = Stats([], mods, 30, "", []);
        Check(e.AvgUs == 0 && e.MaxUs == 0 && e.Top.Count == 0, "latencia: sin muestras no se inventa nada");
        Check(Explain("nvlddmkm.sys") is not null && Explain("algo-raro.sys") is null, "latencia: solo se explica lo conocido");
        try { RunAsync(45, "").GetAwaiter().GetResult(); Check(false, "latencia: duración fuera de la lista rechazada"); }
        catch (ArgumentException) { Check(true, "latencia: duración fuera de la lista rechazada"); }
        return string.Join(Environment.NewLine, log);
    }
}
