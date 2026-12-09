using System.Diagnostics;
using System.Diagnostics.Eventing.Reader;
using System.Numerics;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text.Json;
using LibreHardwareMonitor.Hardware;

namespace Vigia;

/// <summary>
/// Curve Optimizer en vivo para Ryzen 7000/9000 de escritorio: pide al procesador (SMU, el mismo camino que AMD Ryzen
/// Master) que trabaje con un poco menos de voltaje en todos los núcleos. No toca la BIOS: reiniciar lo deja de fábrica.
/// Solo −10 (decisión del dueño, 2026-11-10): nada de PBO, frecuencias ni voltajes fijos.
/// Seguridad:
/// · antes de activarse pasa una prueba de estabilidad propia (cálculos con resultado conocido, WHEA y temperatura);
/// · mientras dura la prueba queda una marca «pendiente»: si el PC se reinicia o se cuelga, al arrancar se apaga sola;
/// · al arrancar Windows el servicio lo vuelve a poner solo si quedó estable, con el mismo procesador y la misma BIOS,
///   si la BIOS no trae ya su propio Curve Optimizer y si Windows no se apagó mal o vio errores del procesador desde
///   que se puso;
/// · el estado vive en %ProgramData%\Vigia\cpu (solo SYSTEM y Administradores).
/// El acceso al SMU es el módulo firmado RyzenSMU de PawnIO que ya trae LibreHardwareMonitor.
/// </summary>
static class CpuCurve
{
    public const int Margin = -10;
    const uint RsmuSetOne = 0x6, RsmuSetAll = 0x7, RsmuGet = 0xD5;
    const long CodeRaphael = 16, CodeGraniteRidge = 17;   // orden de CodeName en RyzenSMU.p
    const string Module = "LibreHardwareMonitor.Resources.PawnIo.RyzenSMU.bin";

    // ------------------------------------------------------------ estado

    public sealed record State(bool Enabled, bool Stable, bool Pending, int Margin, int[] Baseline, string Cpu, string Bios,
                               DateTimeOffset At, DateTimeOffset? AppliedAt, string? Note, TestResult? Test);

    public sealed record Phase(string Name, double Seconds, long Items, double? AvgClockMHz, double? AvgPowerW, double? MaxTempC, double? AvgVidV);

    public sealed record TestResult(bool Passed, string Verdict, double Minutes, long Items, long Mismatches, int Whea, double? MaxTempC,
                                    Phase? Before, Phase? After, Phase[] Phases);

    internal static string Dir => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), Canal.Carpeta, "cpu");
    static string StatePath => Path.Combine(Dir, "curve.json");
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };

    public static State? Load()
    {
        try
        {
            var d = new DirectoryInfo(Dir);
            if (!d.Exists || !BackupGuard.LockedDown(d)) return null;   // otra cuenta pudo dejar ahí un archivo: no se cree
            return JsonSerializer.Deserialize<State>(File.ReadAllText(StatePath), Json);
        }
        catch { return null; }
    }

    static void Save(State s)
    {
        var d = new DirectoryInfo(Dir);
        if (!d.Exists) d.Create();
        if (!BackupGuard.LockedDown(d)) BackupGuard.TakeOver(d);
        var tmp = StatePath + ".tmp";
        File.WriteAllText(tmp, JsonSerializer.Serialize(s, Json));
        File.Move(tmp, StatePath, overwrite: true);
    }

    // ------------------------------------------------------------ quién puede

    public static string Cpu() { try { return Wmi1("Win32_Processor", "Name"); } catch { return ""; } }
    public static string Bios() { try { return Wmi1("Win32_BIOS", "SMBIOSBIOSVersion"); } catch { return ""; } }
    static string Board() { try { return Wmi1("Win32_BaseBoard", "Product"); } catch { return ""; } }

    static string Wmi1(string cls, string prop)
    {
        using var s = new System.Management.ManagementObjectSearcher($"SELECT {prop} FROM {cls}");
        foreach (var o in s.Get()) return (o[prop]?.ToString() ?? "").Trim();
        return "";
    }

    /// <summary>Por qué no se puede (null = se puede intentar). Solo lee.</summary>
    public static string? Why(string cpu, string board, bool battery)
    {
        if (battery) return "En portátiles no: el fabricante fija los límites del procesador.";
        if (!cpu.Contains("Ryzen", StringComparison.OrdinalIgnoreCase)) return "Solo para procesadores AMD Ryzen.";
        if (board.Contains("A620", StringComparison.OrdinalIgnoreCase) || board.Contains("A520", StringComparison.OrdinalIgnoreCase))
            return "Las placas A620 y A520 no permiten Curve Optimizer.";
        return null;
    }

    // ------------------------------------------------------------ SMU por PawnIO

    sealed unsafe class Smu : IDisposable
    {
        readonly IntPtr _lib, _h;
        readonly delegate* unmanaged[Stdcall]<IntPtr, byte*, ulong*, nuint, ulong*, nuint, nuint*, int> _exec;
        readonly delegate* unmanaged[Stdcall]<IntPtr, int> _close;
        readonly Mutex _pci;

        Smu(IntPtr lib, IntPtr h, IntPtr exec, IntPtr close, Mutex pci)
        {
            _lib = lib; _h = h; _pci = pci;
            _exec = (delegate* unmanaged[Stdcall]<IntPtr, byte*, ulong*, nuint, ulong*, nuint, nuint*, int>)exec;
            _close = (delegate* unmanaged[Stdcall]<IntPtr, int>)close;
        }

        public static Smu? Open(out string? why)
        {
            why = null;
            var path = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "PawnIO", "PawnIOLib.dll");
            if (!File.Exists(path)) { why = "Falta PawnIO (el driver de sensores)."; return null; }
            byte[] blob;
            using (var rs = typeof(Computer).Assembly.GetManifestResourceStream(Module))
            {
                if (rs is null) { why = "Falta el módulo RyzenSMU."; return null; }
                using var ms = new MemoryStream(); rs.CopyTo(ms); blob = ms.ToArray();
            }
            var lib = NativeLibrary.Load(path);
            try
            {
                var open = (delegate* unmanaged[Stdcall]<IntPtr*, int>)NativeLibrary.GetExport(lib, "pawnio_open");
                var load = (delegate* unmanaged[Stdcall]<IntPtr, byte*, nuint, int>)NativeLibrary.GetExport(lib, "pawnio_load");
                IntPtr h;
                var hr = open(&h);
                if (hr != 0) { why = $"PawnIO no abrió (0x{hr:X8})."; NativeLibrary.Free(lib); return null; }
                fixed (byte* b = blob) hr = load(h, b, (nuint)blob.Length);
                var close = NativeLibrary.GetExport(lib, "pawnio_close");
                if (hr != 0)
                {
                    ((delegate* unmanaged[Stdcall]<IntPtr, int>)close)(h);
                    why = $"Este procesador no acepta el módulo del SMU (0x{hr:X8})."; NativeLibrary.Free(lib); return null;
                }
                return new Smu(lib, h, NativeLibrary.GetExport(lib, "pawnio_execute"), close, new Mutex(false, @"Global\Access_PCI"));
            }
            catch (Exception e) { why = e.Message; NativeLibrary.Free(lib); return null; }
        }

        int Exec(string name, ulong[] input, ulong[] output)
        {
            var n = System.Text.Encoding.ASCII.GetBytes(name + "\0");
            nuint ret = 0;
            fixed (byte* pn = n) fixed (ulong* pi = input) fixed (ulong* po = output)
                return _exec(_h, pn, input.Length == 0 ? null : pi, (nuint)input.Length, output.Length == 0 ? null : po, (nuint)output.Length, &ret);
        }

        public long? CodeName() { var o = new ulong[1]; return Exec("ioctl_get_code_name", [], o) == 0 ? (long)o[0] : null; }

        /// <summary>Un mensaje al buzón RSMU. args entra con 6 valores y vuelve con la respuesta. 0 = bien.</summary>
        public int Send(uint cmd, uint[] args)
        {
            var input = new ulong[7]; input[0] = cmd;
            for (var i = 0; i < 6; i++) input[i + 1] = args[i];
            var output = new ulong[6];
            bool got = false;
            try { got = _pci.WaitOne(5000); } catch (AbandonedMutexException) { got = true; }
            if (!got) return -1;
            try
            {
                var hr = Exec("ioctl_send_smu_command", input, output);
                if (hr == 0) for (var i = 0; i < 6; i++) args[i] = (uint)output[i];
                return hr;
            }
            finally { _pci.ReleaseMutex(); }
        }

        public void Dispose() { try { _close(_h); } catch { } try { NativeLibrary.Free(_lib); } catch { } _pci.Dispose(); }
    }

    /// <summary>Máscara de núcleo del SMU (Zen 4/5): CCD en [31-28], núcleo en [23-20].</summary>
    internal static uint Mask(int ccd, int core) => ((uint)ccd << 28) | ((uint)(core % 8) << 20);
    /// <summary>Margen en 16 bits con signo (lo que manda AMD en el argumento).</summary>
    internal static uint Arg(int margin) => (uint)(0x100000 + margin) & 0xFFFF;
    internal static int Decode(uint v) => (short)(v & 0xFFFF);

    static int? Get(Smu s, int ccd, int core)
    {
        var a = new uint[6]; a[0] = Mask(ccd, core);
        return s.Send(RsmuGet, a) == 0 ? Decode(a[0]) : null;
    }

    /// <summary>Margen de las 16 posiciones (2 CCD × 8). null = el SMU no contestó para esa posición.</summary>
    static int?[] ReadAll(Smu s)
    {
        var r = new int?[16];
        for (var ccd = 0; ccd < 2; ccd++) for (var c = 0; c < 8; c++) r[ccd * 8 + c] = Get(s, ccd, c);
        return r;
    }

    static bool SetAll(Smu s, int margin) { var a = new uint[6]; a[0] = Arg(margin); return s.Send(RsmuSetAll, a) == 0; }
    static bool SetOne(Smu s, int ccd, int core, int margin) { var a = new uint[6]; a[0] = (Mask(ccd, core) & 0xFFF00000) | Arg(margin); return s.Send(RsmuSetOne, a) == 0; }

    public sealed record Reading(bool Ok, string? Why, long? Code, int?[] Margins);

    public static Reading Read()
    {
        if (Why(Cpu(), Board(), Suggestions.HasBattery()) is { } no) return new(false, no, null, []);
        using var s = Smu.Open(out var why);
        if (s is null) return new(false, why, null, []);
        var code = s.CodeName();
        if (code is not (CodeRaphael or CodeGraniteRidge)) return new(false, "Solo Ryzen 7000 y 9000 de escritorio.", code, []);
        return new(true, null, code, ReadAll(s));
    }

    /// <summary>Núcleos que existen: los que, tras pedir el margen, devuelven exactamente ese margen.</summary>
    static int[] Live(int?[] after, int margin) => Enumerable.Range(0, after.Length).Where(i => after[i] == margin).ToArray();

    static bool Restore(Smu s, int[] baseline)
    {
        var ok = true;
        // las posiciones sin núcleo guardan int.MinValue
        var real = Enumerable.Range(0, baseline.Length).Where(i => baseline[i] != int.MinValue).ToArray();
        if (real.Length > 0 && real.All(i => baseline[i] == baseline[real[0]])) ok = SetAll(s, baseline[real[0]]);
        else foreach (var i in real) ok &= SetOne(s, i / 8, i % 8, baseline[i]);
        var now = ReadAll(s);
        return ok && real.All(i => now[i] == baseline[i]);
    }

    // ------------------------------------------------------------ al arrancar Windows (servicio, SYSTEM)

    /// <summary>Lo llama el servicio al arrancar. Devuelve qué hizo (también queda en el estado).</summary>
    public static string AtBoot()
    {
        var st = Load();
        if (st is null || !st.Enabled && !st.Pending) return "apagado";
        try
        {
            if (st.Pending)
            {
                Save(st with { Enabled = false, Stable = false, Pending = false, At = DateTimeOffset.Now, Note = "El PC se reinició durante la prueba: se quitó." });
                return "pendiente → quitado";
            }
            if (!st.Stable) return "no estable";
            if (st.Cpu != Cpu() || st.Bios != Bios())
            {
                Save(st with { Enabled = false, At = DateTimeOffset.Now, Note = "Cambió el procesador o la BIOS: hay que volver a probarlo." });
                return "otro hardware → quitado";
            }
            if (st.AppliedAt is { } since && BadSince(since) is { } bad)
            {
                Save(st with { Enabled = false, Stable = false, At = DateTimeOffset.Now, Note = bad });
                return "fallo → quitado";
            }
            using var s = Smu.Open(out var why);
            if (s is null) return "sin SMU: " + why;
            var now = ReadAll(s);
            var real = Enumerable.Range(0, st.Baseline.Length).Where(i => st.Baseline[i] != int.MinValue).ToArray();
            if (real.Any(i => now[i] != st.Baseline[i]))
            {
                Save(st with { Enabled = false, At = DateTimeOffset.Now, Note = "La BIOS ya trae otro Curve Optimizer: Vigia no lo pisa." });
                return "BIOS con su propio CO → quitado";
            }
            if (!SetAll(s, st.Margin)) return "el SMU no aceptó";
            var after = ReadAll(s);
            var ok = real.All(i => after[i] == st.Margin);
            Save(st with { At = DateTimeOffset.Now, AppliedAt = DateTimeOffset.Now, Note = ok ? "Puesto al iniciar Windows." : "No se pudo comprobar al iniciar." });
            return ok ? "puesto" : "sin confirmar";
        }
        catch (Exception e) { return "error: " + e.Message; }
    }

    /// <summary>Apagado inesperado (Kernel-Power 41), pantallazo (BugCheck 1001) o error del procesador (WHEA) desde <paramref name="since"/>.</summary>
    internal static string? BadSince(DateTimeOffset since)
    {
        var n = Count(since, "(Provider[@Name='Microsoft-Windows-Kernel-Power'] and EventID=41) or (Provider[@Name='Microsoft-Windows-WER-SystemErrorReporting'] and EventID=1001)");
        if (n > 0) return "Windows se apagó mal desde que se puso: se quitó por si fue esto.";
        if (Whea(since) > 0) return "El procesador avisó de errores (WHEA) desde que se puso: se quitó.";
        return null;
    }

    /// <summary>Solo errores del procesador (18 = grave, 19 = corregido); los de PCIe (17) no cuentan.</summary>
    static int Whea(DateTimeOffset since) => Count(since, "Provider[@Name='Microsoft-Windows-WHEA-Logger'] and (EventID=18 or EventID=19)");

    static int Count(DateTimeOffset since, string filter)
    {
        try
        {
            var ms = Math.Max(1, (long)(DateTimeOffset.Now - since).TotalMilliseconds);
            var q = new EventLogQuery("System", PathType.LogName, $"*[System[({filter}) and TimeCreated[timediff(@SystemTime) <= {ms}]]]");
            using var r = new EventLogReader(q);
            var n = 0;
            while (r.ReadEvent() is { } e) { e.Dispose(); n++; }
            return n;
        }
        catch { return 0; }
    }

    /// <summary>Quitar a mano: devuelve los márgenes de antes y apaga el arranque automático.</summary>
    public static (bool Ok, string Msg) Off()
    {
        var st = Load();
        using var s = Smu.Open(out var why);
        if (s is null) return (false, why ?? "sin SMU");
        var base0 = st?.Baseline ?? Enumerable.Repeat(0, 16).ToArray();
        var ok = Restore(s, base0);
        if (st is not null) Save(st with { Enabled = false, Pending = false, At = DateTimeOffset.Now, Note = ok ? "Quitado: el procesador vuelve a como venía." : "No se pudo confirmar al quitarlo: reinicia y queda de fábrica." });
        return (ok, ok ? "Quitado." : "Reinicia y queda de fábrica.");
    }

    // ------------------------------------------------------------ prueba de estabilidad

    /// <summary>
    /// Mide, pone −10, mide y prueba <paramref name="minutes"/> minutos. Si algo falla, lo quita al momento.
    /// <paramref name="progress"/> recibe un texto corto por fase (la UI o el archivo de progreso).
    /// </summary>
    public static TestResult? Test(double minutes, Action<string> progress, CancellationToken stop, out string? why)
    {
        why = Why(Cpu(), Board(), Suggestions.HasBattery());
        if (why is not null) return null;
        if (AutoStart.Busy()) { why = "Hay un juego o algo a pantalla completa: la prueba espera a que lo cierres."; return null; }
        using var s = Smu.Open(out why);
        if (s is null) return null;
        if (s.CodeName() is not (CodeRaphael or CodeGraniteRidge)) { why = "Solo Ryzen 7000 y 9000 de escritorio."; return null; }

        var before = ReadAll(s);
        if (before.All(m => m is null)) { why = "El procesador no contestó al leer el Curve Optimizer."; return null; }
        if (before.Any(m => m is not null and not 0)) { why = "La BIOS ya trae un Curve Optimizer propio: Vigia no lo pisa."; return null; }

        var refs = Reference();
        using var hw = new Hw();
        var whea0 = DateTimeOffset.Now;

        progress("Midiendo cómo va de fábrica…");
        var pBefore = AllCore("de fábrica", TimeSpan.FromSeconds(45), refs, hw, stop, out var mm0);
        if (mm0 > 0) { why = "Ya de fábrica salieron cálculos mal: no se toca nada."; return null; }

        var cpu = Cpu(); var bios = Bios();
        Save(new State(false, false, true, Margin, Enumerable.Repeat(int.MinValue, 16).ToArray(), cpu, bios, DateTimeOffset.Now, DateTimeOffset.Now, "Probando…", null));
        if (!SetAll(s, Margin)) { Save(new State(false, false, false, Margin, [], cpu, bios, DateTimeOffset.Now, null, "El SMU no aceptó el cambio.", null)); why = "El procesador no aceptó el cambio."; return null; }
        var after = ReadAll(s);
        var live = Live(after, Margin);
        var baseline = Enumerable.Range(0, 16).Select(i => live.Contains(i) ? before[i] ?? 0 : int.MinValue).ToArray();
        Save(new State(false, false, true, Margin, baseline, cpu, bios, DateTimeOffset.Now, DateTimeOffset.Now, "Probando…", null));
        if (live.Length == 0)
        {
            Restore(s, Enumerable.Range(0, 16).Select(i => before[i] ?? int.MinValue).ToArray());
            Save(new State(false, false, false, Margin, baseline, cpu, bios, DateTimeOffset.Now, null, "El procesador no confirmó el cambio.", null));
            why = "El procesador no confirmó el cambio."; return null;
        }

        var phases = new List<Phase>();
        long items = 0, mism = 0; double? maxT = null;
        string verdict = "";
        var t0 = Stopwatch.StartNew();
        var end = TimeSpan.FromMinutes(minutes);
        Phase? pAfter = null;
        try
        {
            progress("Midiendo con −10…");
            pAfter = AllCore("con −10", TimeSpan.FromSeconds(45), refs, hw, stop, out var m1);
            phases.Add(pAfter); items += pAfter.Items; mism += m1; maxT = Max(maxT, pAfter.MaxTempC);
            var round = 0;
            while (mism == 0 && t0.Elapsed < end && !stop.IsCancellationRequested && !(maxT >= 95) && Whea(whea0) == 0)
            {
                round++;
                Phase p; long m;
                switch (round % 4)
                {
                    case 1: progress($"Prueba {Pct(t0.Elapsed, end)} %: núcleo por núcleo"); p = Sweep(refs, hw, stop, out m); break;
                    case 2: progress($"Prueba {Pct(t0.Elapsed, end)} %: carga a ratos"); p = Bursty(TimeSpan.FromSeconds(75), refs, hw, stop, out m); break;
                    case 3: progress($"Prueba {Pct(t0.Elapsed, end)} %: casi en reposo"); p = Idle(TimeSpan.FromSeconds(40), refs, hw, stop, out m); break;
                    default: progress($"Prueba {Pct(t0.Elapsed, end)} %: todos los núcleos"); p = AllCore("todos", TimeSpan.FromSeconds(75), refs, hw, stop, out m); break;
                }
                phases.Add(p); items += p.Items; mism += m; maxT = Max(maxT, p.MaxTempC);
            }
            var whea = Whea(whea0);
            var passed = mism == 0 && whea == 0 && !(maxT >= 95) && !stop.IsCancellationRequested && t0.Elapsed >= end;
            verdict = mism > 0 ? $"{mism} cálculos salieron mal: el procesador no aguanta −10."
                    : whea > 0 ? "El procesador avisó de errores (WHEA)."
                    : maxT >= 95 ? "Se calentó demasiado (95 °C)."
                    : stop.IsCancellationRequested ? "Prueba cancelada."
                    : passed ? "Estable." : "Prueba incompleta.";
            var result = new TestResult(passed, verdict, Math.Round(t0.Elapsed.TotalMinutes, 1), items, mism, whea, maxT, pBefore, pAfter, phases.ToArray());
            if (passed)
                Save(new State(true, true, false, Margin, baseline, cpu, bios, DateTimeOffset.Now, DateTimeOffset.Now, "Estable: se pone solo al iniciar Windows.", result));
            else
            {
                var back = Restore(s, baseline);
                Save(new State(false, false, false, Margin, baseline, cpu, bios, DateTimeOffset.Now, null, verdict + (back ? " Quitado." : " Reinicia y queda de fábrica."), result));
            }
            progress(verdict);
            return result;
        }
        catch (Exception e)
        {
            var back = Restore(s, baseline);
            Save(new State(false, false, false, Margin, baseline, cpu, bios, DateTimeOffset.Now, null, "Error en la prueba: " + e.Message + (back ? " Quitado." : ""), null));
            why = e.Message; return null;
        }
    }

    static int Pct(TimeSpan t, TimeSpan end) => (int)Math.Clamp(t.TotalSeconds * 100 / end.TotalSeconds, 0, 99);
    static double? Max(double? a, double? b) => a is null ? b : b is null ? a : Math.Max(a.Value, b.Value);

    // Trabajo con resultado conocido: enteros, coma flotante con vectores (AVX) y SHA-256 sobre memoria.
    const int Seeds = 16, Iter = 400_000;
    static readonly byte[] Buf = RandomNumberGenerator.GetBytes(256 * 1024);

    internal static ulong Work(int seed)
    {
        ulong h = 0x9E3779B97F4A7C15UL ^ (ulong)(seed + 1) * 0xBF58476D1CE4E5B9UL;
        double d = seed + 1.5;
        var v = new Vector<double>(seed + 0.25);
        var k = new Vector<double>(1.0000001); var c = new Vector<double>(1e-9);
        for (var i = 0; i < Iter; i++)
        {
            h ^= h << 13; h ^= h >> 7; h ^= h << 17; h *= 0x2545F4914F6CDD1DUL;
            d = Math.FusedMultiplyAdd(d, 1.0000001, 1e-9);
            v = v * k + c;
        }
        Span<byte> sha = stackalloc byte[32];
        SHA256.HashData(Buf.AsSpan((seed * 4096) % (Buf.Length - 128 * 1024), 128 * 1024), sha);
        return h ^ BitConverter.DoubleToUInt64Bits(d) ^ BitConverter.DoubleToUInt64Bits(Vector.Dot(v, Vector<double>.One)) ^ BitConverter.ToUInt64(sha);
    }

    static ulong[] Reference() => Enumerable.Range(0, Seeds).Select(Work).ToArray();

    sealed class Hw : IDisposable
    {
        readonly Computer _c = new() { IsCpuEnabled = true };
        readonly IHardware? _cpu;
        public Hw() { try { _c.Open(); _cpu = _c.Hardware.FirstOrDefault(h => h.HardwareType == HardwareType.Cpu); } catch { } }
        public (double? clock, double? power, double? temp, double? vid) Sample()
        {
            if (_cpu is null) return default;
            try
            {
                _cpu.Update();
                var cl = _cpu.Sensors.Where(s => s.SensorType == SensorType.Clock && s.Name.StartsWith("Core #") && s.Value > 0).Select(s => (double)s.Value!.Value).ToList();
                var pw = _cpu.Sensors.FirstOrDefault(s => s.SensorType == SensorType.Power && s.Name == "Package")?.Value;
                var t = _cpu.Sensors.Where(s => s.SensorType == SensorType.Temperature && (s.Name.Contains("Tctl") || s.Name.Contains("Tdie"))).Select(s => s.Value).Max();
                var vid = _cpu.Sensors.Where(s => s.SensorType == SensorType.Voltage && s.Name.StartsWith("Core #") && s.Name.Contains("VID") && s.Value > 0).Select(s => (double)s.Value!.Value).ToList();
                return (cl.Count > 0 ? cl.Average() : null, pw, t, vid.Count > 0 ? vid.Average() : null);
            }
            catch { return default; }
        }
        public void Dispose() { try { _c.Close(); } catch { } }
    }

    /// <summary>Corre <paramref name="body"/> mientras muestrea sensores cada segundo. body devuelve (ítems, malos).</summary>
    static Phase Run(string name, TimeSpan len, Hw hw, Func<DateTime, (long, long)> body, out long bad)
    {
        var until = DateTime.UtcNow + len;
        var samples = new List<(double? c, double? p, double? t, double? v)>();
        using var done = new ManualResetEventSlim();
        var sampler = new Thread(() => { while (!done.Wait(1000)) lock (samples) samples.Add(hw.Sample()); }) { IsBackground = true, Priority = ThreadPriority.AboveNormal };
        sampler.Start();
        var sw = Stopwatch.StartNew();
        var (n, b) = body(until);
        done.Set(); sampler.Join();
        bad = b;
        double? Avg(Func<(double? c, double? p, double? t, double? v), double?> f) { var x = samples.Select(f).Where(y => y is not null).Select(y => y!.Value).ToList(); return x.Count > 0 ? Math.Round(x.Average(), 3) : null; }
        var mt = samples.Select(z => z.t).Where(y => y is not null).Select(y => y!.Value).DefaultIfEmpty(double.NaN).Max();
        return new Phase(name, Math.Round(sw.Elapsed.TotalSeconds, 1), n, Avg(z => z.c), Avg(z => z.p), double.IsNaN(mt) ? null : Math.Round(mt, 1), Avg(z => z.v));
    }

    static (long, long) Threads(int count, Func<int, (long, long)> worker)
    {
        long n = 0, b = 0;
        var ts = Enumerable.Range(0, count).Select(i => new Thread(() => { var (a, c) = worker(i); Interlocked.Add(ref n, a); Interlocked.Add(ref b, c); }) { IsBackground = true }).ToList();
        ts.ForEach(t => t.Start()); ts.ForEach(t => t.Join());
        return (n, b);
    }

    static Phase AllCore(string name, TimeSpan len, ulong[] refs, Hw hw, CancellationToken stop, out long bad) =>
        Run(name, len, hw, until => Threads(Environment.ProcessorCount, i =>
        {
            long n = 0, b = 0; var seed = i;
            while (DateTime.UtcNow < until && !stop.IsCancellationRequested) { seed = (seed + 1) % Seeds; if (Work(seed) != refs[seed]) b++; n++; }
            return (n, b);
        }), out bad);

    [DllImport("kernel32.dll")] static extern IntPtr GetCurrentThread();
    [DllImport("kernel32.dll")] static extern UIntPtr SetThreadAffinityMask(IntPtr h, UIntPtr mask);

    /// <summary>Un hilo solo, pasando por cada procesador lógico: así sube cada núcleo a su máximo, donde −10 falla primero.</summary>
    static Phase Sweep(ulong[] refs, Hw hw, CancellationToken stop, out long bad)
    {
        var cpus = Math.Min(Environment.ProcessorCount, 64);
        return Run("núcleo por núcleo", TimeSpan.FromSeconds(cpus * 4), hw, until => Threads(1, _ =>
        {
            long n = 0, b = 0;
            Thread.BeginThreadAffinity();
            try
            {
                for (var p = 0; p < cpus && !stop.IsCancellationRequested; p++)
                {
                    SetThreadAffinityMask(GetCurrentThread(), (UIntPtr)(1UL << p));
                    var slot = DateTime.UtcNow.AddSeconds(4);
                    var seed = p;
                    while (DateTime.UtcNow < slot && !stop.IsCancellationRequested) { seed = (seed + 1) % Seeds; if (Work(seed) != refs[seed]) b++; n++; }
                }
            }
            finally { SetThreadAffinityMask(GetCurrentThread(), (UIntPtr)(ulong.MaxValue >> (64 - cpus))); Thread.EndThreadAffinity(); }
            return (n, b);
        }), out bad);
    }

    /// <summary>Ráfagas cortas con pausas: el procesador sube y baja de frecuencia todo el rato.</summary>
    static Phase Bursty(TimeSpan len, ulong[] refs, Hw hw, CancellationToken stop, out long bad) =>
        Run("a ratos", len, hw, until => Threads(Math.Max(1, Environment.ProcessorCount / 4), i =>
        {
            long n = 0, b = 0; var rnd = new Random(1000 + i); var seed = i;
            while (DateTime.UtcNow < until && !stop.IsCancellationRequested)
            {
                seed = (seed + 1) % Seeds; if (Work(seed) != refs[seed]) b++; n++;
                Thread.Sleep(rnd.Next(20, 140));
            }
            return (n, b);
        }), out bad);

    /// <summary>Casi en reposo: un cálculo de vez en cuando. Los cuelgues por poco voltaje suelen salir aquí.</summary>
    static Phase Idle(TimeSpan len, ulong[] refs, Hw hw, CancellationToken stop, out long bad) =>
        Run("casi en reposo", len, hw, until => Threads(1, _ =>
        {
            long n = 0, b = 0; var seed = 0;
            while (DateTime.UtcNow < until && !stop.IsCancellationRequested) { Thread.Sleep(400); seed = (seed + 1) % Seeds; if (Work(seed) != refs[seed]) b++; n++; }
            return (n, b);
        }), out bad);

    // ------------------------------------------------------------ autoprueba (sin tocar el procesador)

    public static void SelfTest(Action<bool, string> check)
    {
        check(Arg(-10) == 0xFFF6 && Arg(0) == 0 && Arg(5) == 5 && Decode(0xFFF6) == -10 && Decode(0) == 0 && Decode(0xFFFFFFF6) == -10,
              "curve: margen en 16 bits con signo (−10 = 0xFFF6) y lectura de vuelta");
        check(Mask(1, 5) == 0x10500000 && Mask(0, 0) == 0 && (Mask(1, 3) & 0xFFF00000 | Arg(-10)) == 0x1030FFF6,
              "curve: máscara de núcleo (CCD en 28, núcleo en 20) y argumento de un núcleo");
        check(Why("AMD Ryzen 9 9900X 12-Core Processor", "MAG B650 TOMAHAWK WIFI (MS-7D75)", false) is null
              && Why("AMD Ryzen 5 7600", "A620M-E", false) is not null && Why("Intel Core i7-14700K", "Z790", false) is not null
              && Why("AMD Ryzen 7 8845HS", "", true) is not null,
              "curve: solo Ryzen de escritorio fuera de A620/A520 y sin batería");
        var a = Work(3); var b2 = Work(3);
        check(a == b2 && Work(4) != a, "curve: el cálculo de prueba da siempre lo mismo para la misma semilla");
        check(Live([0, -10, -10, null, 0, 0, 0, 0, -10, -10, 0, 0, 0, 0, 0, 0], -10).SequenceEqual([1, 2, 8, 9]),
              "curve: núcleos reales = los que devuelven el margen pedido");
        check(Margin == -10, "curve: solo −10, nunca más (decisión del dueño)");
    }
}
