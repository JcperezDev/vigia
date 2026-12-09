using System.Diagnostics;
using System.Management;
using System.Runtime.InteropServices;
using System.Runtime.Intrinsics.X86;
using System.Text.Json;
using Microsoft.Win32;

namespace Vigia;

/// <summary>
/// Panel «Equipo»: procesador, placa, memoria, SPD, gráfica y una prueba de velocidad propia.
/// Todo sale de Windows (WMI/SMBIOS, registro, GetLogicalProcessorInformationEx), del SPD que publica el servicio de sensores
/// y de lo que Vigia mide. Lo que no se puede leer va como null y la interfaz lo enseña como N/D con su motivo; nada se rellena a ojo.
/// </summary>
static class HwPanel
{
    public sealed record Cache(int Level, string Kind, int Count, int Kb, int Ways);
    public sealed record Cpu(string Name, string? Vendor, string? Socket, int? Family, int? Model, int? Stepping, int Cores, int Threads,
                             int? BaseMhz, IReadOnlyList<Cache> Caches, IReadOnlyList<string> Isa);
    public sealed record Board(string? Maker, string? Model, string? Version, string? BiosVendor, string? BiosVersion, string? BiosDate,
                               string? SystemMaker, string? SystemModel);
    public sealed record Module(string? Slot, string? Bank, string? Maker, string? Part, double? Gb, int? Mts, int? ConfiguredMts, string? Type, string? Chips = null);
    /// <summary>Un perfil del SPD tal cual (MT/s y ciclos a esa velocidad); los ciclos que no se pudieron leer van null.</summary>
    public sealed record Profile(string Dimm, string Name, int Mts, int? Cl, int? Trcd, int? Trp, int? Tras);
    public sealed record Jedec(string Dimm, int Mts, int? Cl);
    public sealed record Gpu(string Name, string? Driver, string? DriverDate, double? VramGb, int? Width, int? Height, int? Hz);
    public sealed record BenchRun(DateTime At, string Cpu, int Threads, double Single, double Multi, double Seconds);
    public sealed record View(Cpu Cpu, Board Board, IReadOnlyList<Module> Modules, IReadOnlyList<Profile> Profiles, IReadOnlyList<Jedec> Jedec,
                              string? SpdWhy, IReadOnlyList<Gpu> Gpus, IReadOnlyList<BenchRun> Bench, DateTime? SimpleAt = null);

    public static View Get()
    {
        var (profiles, jedec, why, mem) = Spd();
        return new(GetCpu(), GetBoard(), WithSpdMakers(GetModules(), mem), profiles, jedec, why, GetGpus(), History(), SimpleAt());
    }

    // ---------------------------------------------------------------- procesador

    static Cpu GetCpu()
    {
        string name = "", vendor = "", socket = "", caption = "";
        int cores = 0, threads = 0; int? mhz = null;
        Wmi("SELECT Name, Manufacturer, SocketDesignation, Caption, NumberOfCores, NumberOfLogicalProcessors, MaxClockSpeed FROM Win32_Processor", o =>
        {
            if (name.Length > 0) return;   // un solo zócalo; con varios, el primero
            name = (Str(o["Name"]) ?? "").Trim(); vendor = Str(o["Manufacturer"]) ?? ""; socket = Str(o["SocketDesignation"]) ?? ""; caption = Str(o["Caption"]) ?? "";
            cores = Int(o["NumberOfCores"]) ?? 0; threads = Int(o["NumberOfLogicalProcessors"]) ?? 0; mhz = Int(o["MaxClockSpeed"]) is > 0 and var m ? m : null;
        });
        var (fam, model, step) = ParseCaption(caption);
        return new(name.Length > 0 ? name : "N/D", Blank(vendor), Blank(socket), fam, model, step,
                   cores > 0 ? cores : Environment.ProcessorCount, threads > 0 ? threads : Environment.ProcessorCount, mhz, Caches(), Isa());
    }

    /// <summary>«AMD64 Family 26 Model 68 Stepping 0» → (26, 68, 0). Otro formato → nulls.</summary>
    internal static (int?, int?, int?) ParseCaption(string? c)
    {
        var m = System.Text.RegularExpressions.Regex.Match(c ?? "", @"Family (\d+) Model (\d+) Stepping (\d+)");
        return m.Success ? (int.Parse(m.Groups[1].Value), int.Parse(m.Groups[2].Value), int.Parse(m.Groups[3].Value)) : (null, null, null);
    }

    /// <summary>Instrucciones que este procesador tiene y .NET detecta en este momento (no una lista de catálogo).</summary>
    static List<string> Isa()
    {
        var l = new List<string>();
        void A(bool ok, string n) { if (ok) l.Add(n); }
        A(Sse3.IsSupported, "SSE3"); A(Ssse3.IsSupported, "SSSE3"); A(Sse41.IsSupported, "SSE4.1"); A(Sse42.IsSupported, "SSE4.2");
        A(Aes.IsSupported, "AES"); A(Pclmulqdq.IsSupported, "PCLMUL"); A(Popcnt.IsSupported, "POPCNT");
        A(Avx.IsSupported, "AVX"); A(Avx2.IsSupported, "AVX2"); A(Fma.IsSupported, "FMA3"); A(Bmi1.IsSupported, "BMI1"); A(Bmi2.IsSupported, "BMI2");
        A(Avx512F.IsSupported, "AVX-512F"); A(Avx512BW.IsSupported, "AVX-512BW"); A(Avx512Vbmi.IsSupported, "AVX-512VBMI"); A(AvxVnni.IsSupported, "AVX-VNNI");
        A(Environment.Is64BitOperatingSystem && X86Base.X64.IsSupported, "x86-64");
        return l;
    }

    [StructLayout(LayoutKind.Sequential)] struct GroupAffinity { public UIntPtr Mask; public ushort Group; ushort r1, r2, r3; }
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetLogicalProcessorInformationEx(int rel, IntPtr buf, ref uint len);

    /// <summary>Cachés según Windows: nivel, tipo, cuántas hay, tamaño de cada una y vías.</summary>
    static List<Cache> Caches()
    {
        const int RelationCache = 2;
        uint len = 0;
        GetLogicalProcessorInformationEx(RelationCache, IntPtr.Zero, ref len);
        if (len == 0) return [];
        var buf = Marshal.AllocHGlobal((int)len);
        try
        {
            if (!GetLogicalProcessorInformationEx(RelationCache, buf, ref len)) return [];
            var raw = new List<(int lvl, int type, int kb, int ways)>();
            for (var off = 0; off < len;)
            {
                var p = buf + off;
                var size = Marshal.ReadInt32(p, 4);
                if (size <= 0) break;
                if (Marshal.ReadInt32(p, 0) == RelationCache)
                    raw.Add((Marshal.ReadByte(p, 8), Marshal.ReadInt32(p, 16), (int)((uint)Marshal.ReadInt32(p, 12) / 1024), Marshal.ReadByte(p, 9)));
                off += size;
            }
            return Group(raw);
        }
        finally { Marshal.FreeHGlobal(buf); }
    }

    internal static List<Cache> Group(IEnumerable<(int lvl, int type, int kb, int ways)> raw) =>
        raw.GroupBy(c => c)
           .Select(g => new Cache(g.Key.lvl, g.Key.type switch { 1 => "instrucciones", 2 => "datos", _ => "unificada" }, g.Count(), g.Key.kb, g.Key.ways))
           .OrderBy(c => c.Level).ThenBy(c => c.Kind == "datos" ? 0 : c.Kind == "instrucciones" ? 1 : 2).ToList();

    // ---------------------------------------------------------------- placa

    static Board GetBoard()
    {
        string? mk = null, md = null, ver = null, bv = null, bver = null, bdate = null, sm = null, smd = null;
        Wmi("SELECT Manufacturer, Product, Version FROM Win32_BaseBoard", o => { mk ??= Str(o["Manufacturer"]); md ??= Str(o["Product"]); ver ??= Str(o["Version"]); });
        Wmi("SELECT Manufacturer, SMBIOSBIOSVersion, ReleaseDate FROM Win32_BIOS", o =>
        {
            bv ??= Str(o["Manufacturer"]); bver ??= Str(o["SMBIOSBIOSVersion"]);
            if (Str(o["ReleaseDate"]) is { Length: >= 8 } d) bdate ??= $"{d[..4]}-{d[4..6]}-{d[6..8]}";
        });
        Wmi("SELECT Manufacturer, Model FROM Win32_ComputerSystem", o => { sm ??= Str(o["Manufacturer"]); smd ??= Str(o["Model"]); });
        return new(Clean(mk), Clean(md), Clean(ver), Clean(bv), Clean(bver), bdate, Clean(sm), Clean(smd));
    }

    // ---------------------------------------------------------------- memoria

    static List<Module> GetModules()
    {
        var l = new List<Module>();
        Wmi("SELECT DeviceLocator, BankLabel, Manufacturer, PartNumber, Capacity, Speed, ConfiguredClockSpeed, SMBIOSMemoryType FROM Win32_PhysicalMemory", o =>
        {
            var cap = o["Capacity"] is { } c ? Convert.ToDouble(c) / (1L << 30) : (double?)null;
            l.Add(new(Clean(Str(o["DeviceLocator"])), Clean(Str(o["BankLabel"])), SpdProfile.MakerFromSmbios(Clean(Str(o["Manufacturer"]))), Clean(Str(o["PartNumber"])),
                      cap is > 0 ? Math.Round(cap.Value, 1) : null, Int(o["Speed"]) is > 0 and var s ? s : null,
                      Int(o["ConfiguredClockSpeed"]) is > 0 and var cs ? cs : null, MemType(Int(o["SMBIOSMemoryType"]))));
        });
        return l;
    }

    internal static string? MemType(int? t) => t switch { 20 => "DDR", 21 => "DDR2", 24 => "DDR3", 26 => "DDR4", 34 => "DDR5", 35 => "LPDDR5", _ => null };

    /// <summary>Perfiles EXPO/XMP y la parte de fábrica de cada módulo, tal como los publica el servicio de sensores (lee el SPD como SYSTEM).</summary>
    static (List<Profile>, List<Jedec>, string?, Dictionary<string, Dictionary<string, double>>?) Spd()
    {
        SensorHost.WaitFresh(TimeSpan.FromSeconds(3));
        var (st, _, data) = SensorHost.ReadShared();
        if (data?.Mem is not { Count: > 0 } mem)
            return ([], [], SensorHost.Enabled ? SensorHost.Explain(st) ?? "Sensores de Vigia no publicó datos de la RAM." : "Esta versión no trae Sensores de Vigia.", null);
        var (p, j, w) = FromMem(mem);
        return (p, j, w, mem);
    }

    /// <summary>
    /// Windows suele decir «Unknown» de fabricante; el SPD de cada módulo sí lo trae. Como el servicio no sabe en qué
    /// ranura está cada «DIMM #n», solo se rellena si todos los módulos dicen lo mismo (un kit); si no, se deja sin dato.
    /// </summary>
    internal static List<Module> WithSpdMakers(List<Module> mods, Dictionary<string, Dictionary<string, double>>? mem)
    {
        string? maker = null, chips = null;
        if (mem is { Count: > 0 } && mem.Count == mods.Count)
        {
            string? One(string key)
            {
                var names = mem.Values.Select(v => v.TryGetValue(key, out var c) ? SpdProfile.MakerName((int)c) : null).ToList();
                return names.Count == mem.Count && names.All(n => n is not null) && names.Distinct().Count() == 1 ? names[0] : null;
            }
            (maker, chips) = (One(SpdProfile.MakerKey), One(SpdProfile.ChipsKey));
        }
        // orden: lo que dice Windows, luego el SPD (si todos los módulos coinciden), luego el modelo del módulo
        return mods.Select(m => m with { Maker = m.Maker ?? maker ?? SpdProfile.MakerFromPart(m.Part), Chips = m.Chips ?? chips }).ToList();
    }

    internal static (List<Profile>, List<Jedec>, string?) FromMem(Dictionary<string, Dictionary<string, double>> mem)
    {
        var profs = new List<Profile>(); var jedec = new List<Jedec>();
        foreach (var (dimm, vals) in mem.OrderBy(kv => kv.Key, StringComparer.Ordinal))
        {
            foreach (var p in SpdProfile.FromValues(vals).OrderBy(p => p.Name, StringComparer.Ordinal))
                profs.Add(new(dimm, p.Name, p.Mts, Even(p.Clocks(p.TaaNs)), p.Clocks(p.TrcdNs), p.Clocks(p.TrpNs), p.Clocks(p.TrasNs)));
            if (vals.TryGetValue("Timing|tCKAVGmin (Minimum Cycle Time)", out var tck) && tck > 0)
            {
                var mts = (int)Math.Round(2000.0 / tck / 100) * 100;
                var cl = vals.TryGetValue("Timing|tAA (CAS Latency Time)", out var taa) ? Telemetry.Cas(taa, tck, mts, "DDR5").Cl : null;
                jedec.Add(new(dimm, mts, cl));
            }
        }
        return (profs, jedec, profs.Count == 0 && jedec.Count == 0 ? "El servicio no publicó el SPD de los módulos." : null);
    }

    static int? Even(int? cl) => cl is int c && c % 2 == 1 ? c + 1 : cl;   // DDR5: el CL siempre es par

    // ---------------------------------------------------------------- gráfica

    static List<Gpu> GetGpus()
    {
        var l = new List<Gpu>();
        var vram = Vram();
        Wmi("SELECT Name, DriverVersion, DriverDate, CurrentHorizontalResolution, CurrentVerticalResolution, CurrentRefreshRate, PNPDeviceID FROM Win32_VideoController", o =>
        {
            var name = Clean(Str(o["Name"]));
            if (name is null || (Str(o["PNPDeviceID"]) ?? "").StartsWith("ROOT\\", StringComparison.OrdinalIgnoreCase)) return;   // adaptadores virtuales fuera
            var d = Str(o["DriverDate"]);
            l.Add(new(name, Clean(Str(o["DriverVersion"])), d is { Length: >= 8 } ? $"{d[..4]}-{d[4..6]}-{d[6..8]}" : null,
                      vram.TryGetValue(name, out var gb) ? gb : null,
                      Int(o["CurrentHorizontalResolution"]) is > 0 and var w ? w : null, Int(o["CurrentVerticalResolution"]) is > 0 and var h ? h : null,
                      Int(o["CurrentRefreshRate"]) is > 1 and var hz ? hz : null));
        });
        return l;
    }

    /// <summary>Memoria de vídeo según el driver (HardwareInformation.qwMemorySize); WMI la corta en 4 GB.</summary>
    static Dictionary<string, double> Vram()
    {
        var d = new Dictionary<string, double>(StringComparer.OrdinalIgnoreCase);
        try
        {
            using var cls = Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}");
            if (cls is null) return d;
            foreach (var n in cls.GetSubKeyNames())
            {
                if (!int.TryParse(n, out _)) continue;
                try
                {
                    using var k = cls.OpenSubKey(n);
                    if (k?.GetValue("DriverDesc") is string desc && k.GetValue("HardwareInformation.qwMemorySize") is long bytes && bytes > 0)
                        d[desc.Trim()] = Math.Round(bytes / (double)(1L << 30), 1);
                }
                catch { /* subclave sin permiso de lectura */ }
            }
        }
        catch { }
        return d;
    }

    // ---------------------------------------------------------------- prueba de velocidad

    static string BenchFile => Path.Combine(Settings.Dir, "bench.json");
    static readonly object BenchGate = new();
    static bool _benchBusy;
    static long _sink;

    /// <summary>Cuándo se aplicó el Modo simple por última vez (con algún cambio), para comparar Velocidad antes y después.</summary>
    static string SimpleFile => Path.Combine(Settings.Dir, "simple-ultima.json");
    public static DateTime? SimpleAt()
    {
        try { return File.Exists(SimpleFile) ? JsonSerializer.Deserialize<DateTime>(File.ReadAllText(SimpleFile), Program.Json) : null; }
        catch { return null; }
    }
    public static void MarkSimple(DateTime at)
    {
        try { Directory.CreateDirectory(Settings.Dir); File.WriteAllText(SimpleFile, JsonSerializer.Serialize(at, Program.Json)); } catch { }
    }

    public static IReadOnlyList<BenchRun> History()
    {
        try { return JsonSerializer.Deserialize<List<BenchRun>>(File.ReadAllText(BenchFile), Program.Json) ?? []; }
        catch { return []; }
    }

    /// <summary>
    /// Mide: el mismo bucle de enteros y coma flotante, primero en un hilo y luego en todos, <paramref name="seconds"/> s cada uno.
    /// El resultado es millones de vueltas por segundo: sirve para comparar este PC consigo mismo (antes y después de un cambio).
    /// Con un juego abierto no se mide: compartiría el procesador y el número no valdría.
    /// </summary>
    public static BenchRun Run(double seconds = 3)
    {
        if (AutoStart.KnownGameRunning()) throw new InvalidOperationException("Cierra el juego para medir: compartiría el procesador y el resultado no valdría.");
        lock (BenchGate) { if (_benchBusy) throw new InvalidOperationException("Ya se está midiendo."); _benchBusy = true; }
        try
        {
            var single = Score(1, seconds);
            var n = Environment.ProcessorCount;
            var multi = Score(n, seconds);
            var r = new BenchRun(DateTime.UtcNow, GetCpuName(), n, Math.Round(single, 1), Math.Round(multi, 1), seconds);
            var all = History().Append(r).TakeLast(20).ToList();
            Directory.CreateDirectory(Settings.Dir);
            File.WriteAllText(BenchFile, JsonSerializer.Serialize(all, Program.Json));
            return r;
        }
        finally { lock (BenchGate) _benchBusy = false; }
    }

    static string GetCpuName()
    {
        string n = "";
        Wmi("SELECT Name FROM Win32_Processor", o => { if (n.Length == 0) n = Str(o["Name"]) ?? ""; });
        return n.Trim();
    }

    /// <summary>Millones de vueltas por segundo con <paramref name="threads"/> hilos a la vez.</summary>
    internal static double Score(int threads, double seconds)
    {
        var counts = new long[threads];
        using var go = new ManualResetEventSlim(false);
        var ts = Enumerable.Range(0, threads).Select(i => new Thread(() =>
        {
            go.Wait();
            var sw = Stopwatch.StartNew();
            var limit = (long)(seconds * Stopwatch.Frequency);
            ulong x = 0x9E3779B97F4A7C15UL ^ (ulong)(i + 1);
            double f = 1;
            long n = 0;
            while (sw.ElapsedTicks < limit)
            {
                for (var k = 0; k < 4096; k++)
                {
                    x ^= x << 13; x ^= x >> 7; x ^= x << 17;
                    f = f * 0.9999999 + (x & 0xFF) * 1e-9;
                }
                n += 4096;
            }
            counts[i] = (long)(n / sw.Elapsed.TotalSeconds);
            Interlocked.Add(ref _sink, unchecked((long)(x ^ (ulong)f)));
        }) { IsBackground = true, Priority = ThreadPriority.Normal }).ToList();
        ts.ForEach(t => t.Start());
        go.Set();
        ts.ForEach(t => t.Join());
        return counts.Sum() / 1e6;
    }

    // ---------------------------------------------------------------- utilidades

    static void Wmi(string q, Action<ManagementBaseObject> each)
    {
        try
        {
            using var s = new ManagementObjectSearcher(q);
            foreach (var o in s.Get()) using (o) each(o);
        }
        catch { /* WMI no disponible: esa parte queda N/D */ }
    }

    static string? Str(object? o) => o?.ToString();
    static int? Int(object? o) { try { return o is null ? null : Convert.ToInt32(o); } catch { return null; } }
    static string? Blank(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();

    /// <summary>Valores de relleno de la SMBIOS («To Be Filled By O.E.M.», «Default string», «Unknown») cuentan como no dichos.</summary>
    internal static string? Clean(string? s)
    {
        s = Blank(s);
        if (s is null) return null;
        string[] junk = ["To Be Filled By O.E.M.", "Default string", "Unknown", "System Product Name", "System manufacturer", "Not Specified", "None", "N/A", "0"];
        return junk.Any(j => s.Equals(j, StringComparison.OrdinalIgnoreCase)) ? null : s;
    }

    public static string SelfTest()
    {
        var o = new List<string>();
        void Check(bool ok, string what) => o.Add((ok ? "OK   " : "FAIL ") + what);
        Check(ParseCaption("AMD64 Family 26 Model 68 Stepping 0") == (26, 68, 0) && ParseCaption("raro") == (null, null, null) && ParseCaption(null) == (null, null, null),
              "familia, modelo y revisión del procesador desde Windows; otro formato no se adivina");
        var g = Group([(1, 2, 48, 12), (1, 1, 32, 8), (1, 2, 48, 12), (1, 1, 32, 8), (2, 0, 1024, 16), (2, 0, 1024, 16), (3, 0, 32768, 16)]);
        Check(g.Count == 4 && g[0] is { Level: 1, Kind: "datos", Count: 2, Kb: 48, Ways: 12 } && g[1].Kind == "instrucciones" && g[2] is { Level: 2, Count: 2 } && g[3] is { Level: 3, Count: 1, Kb: 32768 },
              "cachés agrupadas por nivel y tipo, con cuántas hay");
        Check(Clean("To Be Filled By O.E.M.") is null && Clean("Unknown") is null && Clean("  MAG B650 TOMAHAWK WIFI (MS-7D75) ") == "MAG B650 TOMAHAWK WIFI (MS-7D75)",
              "valores de relleno de la SMBIOS = no dicho");
        Check(MemType(34) == "DDR5" && MemType(26) == "DDR4" && MemType(0) is null && MemType(null) is null, "tipo de RAM desde la SMBIOS; desconocido = N/D");
        // Fabricante JEDEC del SPD: módulo en 512-513, chips en 552-553 (banco sin paridad + código con paridad impar)
        {
            var sp = new byte[1024];
            sp[512] = 0x04; sp[513] = 0xEF; sp[552] = 0x80; sp[553] = 0xAD;   // Team Group (banco 5) y SK Hynix (banco 1, 0x80 = paridad)
            var mv = SpdProfile.MakerValues(a => sp[a]).ToDictionary(v => v.Item1, v => v.Item2);
            Check(SpdProfile.MakerName((int)mv[SpdProfile.MakerKey]) == "Team Group Inc" && SpdProfile.MakerName((int)mv[SpdProfile.ChipsKey]) == "SK Hynix",
                  "fabricante del módulo y de los chips desde el SPD");
            Check(!SpdProfile.MakerValues(a => 0).Any() && !SpdProfile.MakerValues(a => 0xFF).Any() && SpdProfile.Code(0, 0xCC) is null,
                  "SPD vacío o código sin paridad impar = sin fabricante");
            Check(SpdProfile.MakerFromSmbios("04CD") == "G Skill Intl" && SpdProfile.MakerFromSmbios("80CE") == "Samsung" && SpdProfile.MakerFromSmbios("Kingston") == "Kingston",
                  "código de la SMBIOS («04CD») traducido; un nombre se deja igual");
            Module M(string slot) => new(slot, null, null, "UD5-6000", 16, 4800, 6000, "DDR5");
            var kit = new Dictionary<string, Dictionary<string, double>> { ["DIMM #1"] = new(mv), ["DIMM #2"] = new(mv) };
            var got = WithSpdMakers([M("DIMMA2"), M("DIMMB2")], kit);
            Check(got.All(m => m.Maker == "Team Group Inc" && m.Chips == "SK Hynix"), "kit: Windows dice «Unknown» y se rellena con el SPD");
            var mixed = new Dictionary<string, Dictionary<string, double>> { ["DIMM #1"] = new(mv), ["DIMM #2"] = new() { [SpdProfile.MakerKey] = 0x02 << 8 | 0x98 } };
            got = WithSpdMakers([M("DIMMA2"), M("DIMMB2")], mixed);
            Check(got.All(m => m.Maker is null), "módulos de marcas distintas: no se adivina cuál va en cada ranura");
            Check(WithSpdMakers([M("A") with { Maker = "Corsair" }, M("B") with { Maker = "Corsair" }], kit).All(m => m.Maker == "Corsair"), "lo que dice Windows manda");
            Check(SpdProfile.MakerFromSmbios("0x80CE") == "Samsung" && SpdProfile.MakerFromSmbios("CE00000000000000") == "Samsung"
                  && SpdProfile.MakerFromSmbios("80AD000080AD") == "SK Hynix" && SpdProfile.MakerFromSmbios("859B") is { } cru && cru.Contains("Crucial")
                  && SpdProfile.MakerFromSmbios("0000") is null && SpdProfile.MakerFromSmbios("0000000000000000") is null,
                  "fabricante: códigos de la SMBIOS en sus formatos (0x, DDR4 largo, relleno)");
            Check(WithSpdMakers([M("A") with { Part = "F4-3200C16-8GVKB" }, M("B") with { Part = "CMK16GX4M2B3200C16" }], null).Select(m => m.Maker).SequenceEqual(["G.Skill", "Corsair"])
                  && WithSpdMakers([M("A") with { Part = "XYZ-123" }], null)[0].Maker is null,
                  "fabricante: sin Windows ni SPD sale del modelo del módulo; si no se reconoce, no se inventa");
            Check(WithSpdMakers([M("DIMMA2") with { Part = "KF432C16BB/8" }, M("DIMMB2") with { Part = "KF432C16BB/8" }], mixed).All(m => m.Maker == "Kingston"),
                  "fabricante: SPD mezclado pero el modelo lo dice");
        }
        // SPD sintético: DDR5-6000 30-36-36-76 en EXPO 1 (tCK 333 ps, tAA 10000, tRCD 12000, tRP 12000, tRAS 25333) y XMP 1 igual
        var spd = new byte[1024];
        void W(int a, int v) { spd[a] = (byte)v; spd[a + 1] = (byte)(v >> 8); }
        "EXPO"u8.ToArray().CopyTo(spd, 832);
        W(842 + 4, 333); W(842 + 6, 10000); W(842 + 8, 12000); W(842 + 10, 12000); W(842 + 12, 25333);
        spd[640] = 0x0C; spd[641] = 0x4A;
        W(704 + 5, 333); W(704 + 13, 10000); W(704 + 15, 12000); W(704 + 17, 12000); W(704 + 19, 25333);
        var dec = SpdProfile.Decode(a => spd[a]);
        var vals = SpdProfile.Values(dec).ToDictionary(v => v.Item1, v => v.Item2);
        vals["Timing|tCKAVGmin (Minimum Cycle Time)"] = 0.416; vals["Timing|tAA (CAS Latency Time)"] = 16.64;
        var (pr, je, why) = FromMem(new() { ["DIMM #1"] = vals });
        Check(pr.Count == 2 && pr.All(p => p is { Mts: 6000, Cl: 30, Trcd: 36, Trp: 36, Tras: 76 }) && why is null,
              $"EXPO/XMP del SPD: 6000 MT/s 30-36-36-76 ({string.Join("; ", pr.Select(p => $"{p.Name} {p.Mts} {p.Cl}-{p.Trcd}-{p.Trp}-{p.Tras}"))})");
        Check(je is [{ Mts: 4800, Cl: 40 }], "parte de fábrica (JEDEC): 4800 MT/s CL40");
        // un perfil con tRCD ilegible (0xFFFF = 65,5 ns) no inventa el número
        W(842 + 8, 0xFFFF);
        var bad = SpdProfile.Decode(a => spd[a]).First(p => p.Name == "EXPO 1");
        Check(bad.TrcdNs == 0 && bad.Clocks(bad.TrcdNs) is null && bad.Clocks(bad.TaaNs) == 30, "tRCD fuera de rango: N/D, el resto del perfil sigue");
        var (np, nj, nw) = FromMem(new() { ["DIMM #1"] = new() { ["Temperature|DIMM #1"] = 38 } });
        Check(np.Count == 0 && nj.Count == 0 && nw is not null, "sin SPD publicado: N/D con motivo");
        var sc = Score(1, 0.15);
        Check(sc > 1 && double.IsFinite(sc), $"prueba de velocidad: el bucle corre y cuenta ({sc:0.0} M vueltas/s en 0,15 s, un hilo)");
        Check(Isa().Contains("SSE4.2") || !Sse42.IsSupported, $"instrucciones detectadas: {string.Join(" ", Isa())}");
        return string.Join(Environment.NewLine, o);
    }
}
