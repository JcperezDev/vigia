using System.Management;
using LibreHardwareMonitor.Hardware;

namespace Vigia;

public sealed record CpuInfo(string Name, int Cores, int Threads, double? ClockGhz, double? Load, double? Temp);
/// <param name="PowerW">Consumo de la gráfica según su propio sensor (vatios).</param>
/// <param name="HotSpot">El punto más caliente del chip.</param>
/// <param name="FanRpm">Ventilador más rápido; 0 = parado (muchas gráficas los paran en reposo).</param>
public sealed record GpuInfo(string Name, double? Load, double? Temp, double? CoreClockMhz, double? VramUsedGb, double? VramTotalGb,
                             double? PowerW = null, double? HotSpot = null, int? FanRpm = null);
/// <param name="Profile">La RAM va más rápido que su velocidad JEDEC (perfil EXPO/XMP): el CL lo fija el perfil y no se deduce del SPD.</param>
public sealed record RamInfo(double UsedGb, double TotalGb, int? SpeedMts, string? Type, int? Cl, double? LatencyNs, double? Temp, bool Profile = false,
                             int? Channels = null, int Modules = 0);
public sealed record DiskInfo(string Letter, string Label, double UsedGb, double FreeGb, double TotalGb, double? Temp, string? Model);
public sealed record Snapshot(long Ts, bool Elevated, CpuInfo Cpu, GpuInfo? Gpu, RamInfo Ram, IReadOnlyList<DiskInfo> Drives, IReadOnlyList<string> Notes)
{
    /// <summary>Esta compilación lee los sensores del servicio: sin permisos no hace falta pedir administrador.</summary>
    public bool SensorService { get; init; } = SensorHost.Enabled;
    /// <summary>El servicio de sensores falta o no responde: Monitor ofrece «Reparar» (nunca «abre como administrador»).</summary>
    public bool SensorRepair { get; init; }
}

/// <summary>Lecturas de hardware: LibreHardwareMonitor para sensores, WMI para datos estáticos.</summary>
public sealed class Telemetry : IDisposable
{
    // Con «Acceso controlado a carpetas» activo no se abren los discos (ver DiskGuard): Windows lo marcaría como bloqueado.
    bool _diskBlocked = DiskGuard.Protected(); DateTime _diskBlockedAt = DateTime.UtcNow;
    readonly Computer _pc;
    Dictionary<string, Dictionary<string, double>>? _wmiSto; DateTime _wmiStoAt;
    /// <summary>Si activan o quitan la protección con Vigia abierta, cierra o abre los discos de la librería (cada 30 s; con _lock).</summary>
    void RefreshDiskBlocked()
    {
        if (DateTime.UtcNow - _diskBlockedAt < TimeSpan.FromSeconds(30)) return;
        _diskBlockedAt = DateTime.UtcNow;
        var b = DiskGuard.Protected();
        if (b == _diskBlocked) return;
        _diskBlocked = b;
        try { _pc.IsStorageEnabled = !b; } catch (Exception e) { _notes.Add("discos: " + e.Message); }
    }
    /// <summary>Discos leídos por WMI cuando no se abren (solo con permisos; cada 30 s).</summary>
    Dictionary<string, Dictionary<string, double>>? WmiSto()
    {
        if (!_diskBlocked || !Elevated) return null;
        if (_wmiSto is null || DateTime.UtcNow - _wmiStoAt > TimeSpan.FromSeconds(30)) { _wmiSto = DiskGuard.Read(); _wmiStoAt = DateTime.UtcNow; }
        return _wmiSto;
    }
    readonly object _lock = new();
    // Tras Close() LHM ya liberó sus librerías nativas (ADL de AMD, NVAPI): tocarlas tumba el proceso
    // con una AccessViolation que .NET no deja atrapar. Todo acceso al hardware pasa por _lock y mira _closed.
    bool _closed;
    Snapshot? _last;
    readonly string _cpuName; readonly int _cores, _threads;
    readonly int? _ramSpeed; readonly string? _ramType;
    readonly List<string> _notes = new();
    readonly Dictionary<string, string> _diskModel = new(StringComparer.OrdinalIgnoreCase);
    static string Norm(string s) => new string(s.Where(char.IsLetterOrDigit).ToArray()).ToUpperInvariant();

    public Telemetry()
    {
        _pc = new() { IsCpuEnabled = true, IsGpuEnabled = true, IsMemoryEnabled = true, IsStorageEnabled = !_diskBlocked };
        try { _pc.Open(); } catch (Exception e) { _notes.Add("LibreHardwareMonitor no abrió: " + e.Message); }

        (_cpuName, _cores, _threads) = ("CPU", Environment.ProcessorCount, Environment.ProcessorCount);
        foreach (var o in Wmi("SELECT Name, NumberOfCores, NumberOfLogicalProcessors, MaxClockSpeed FROM Win32_Processor"))
        {
            _baseMhz = o["MaxClockSpeed"] is null ? null : Convert.ToDouble(o["MaxClockSpeed"]);
            _cpuName = ((string)o["Name"]).Trim();
            _cores = Convert.ToInt32(o["NumberOfCores"]);
            _threads = Convert.ToInt32(o["NumberOfLogicalProcessors"]);
            break;
        }
        var banks = new List<string?>(); var slots = new List<string?>();
        foreach (var o in Wmi("SELECT ConfiguredClockSpeed, SMBIOSMemoryType, BankLabel, DeviceLocator FROM Win32_PhysicalMemory"))
        {
            banks.Add((string?)o["BankLabel"]); slots.Add((string?)o["DeviceLocator"]);
            _ramSpeed ??= o["ConfiguredClockSpeed"] is null ? null : Convert.ToInt32(o["ConfiguredClockSpeed"]);
            _ramType ??= Convert.ToInt32(o["SMBIOSMemoryType"] ?? 0) switch { 34 => "DDR5", 26 => "DDR4", 24 => "DDR3", _ => null };
        }
        // Un solo módulo va siempre en un canal, aunque la placa no lo etiquete (pasa en muchos portátiles: «BANK 0» / «DIMM 0»).
        (_ramChannels, _ramModules) = (Channels(banks) ?? Channels(slots) ?? (banks.Count == 1 ? 1 : null), banks.Count);
        // letra de unidad -> modelo del disco físico
        var models = new Dictionary<uint, string>();
        foreach (var disk in Wmi("SELECT Index, Model FROM Win32_DiskDrive"))
            if (disk["Index"] is uint ix && ((string?)disk["Model"])?.Trim() is { Length: > 0 } m) models[ix] = m;
        foreach (var p in Wmi("SELECT DiskNumber, DriveLetter FROM MSFT_Partition", @"root\Microsoft\Windows\Storage"))
            if ((p["DriveLetter"] switch { char ch => ch, ushort u => (char)u, _ => '\0' }) is var c && char.IsLetter(c) && models.TryGetValue(Convert.ToUInt32(p["DiskNumber"]), out var model))
                _diskModel[$"{c}:"] = model;
        if (!Elevated) _notes.Add("Sin privilegios de administrador: temperaturas y timings pueden no estar disponibles.");
    }

    // Los mismos contadores que el Administrador de tareas: «Uso» y «Velocidad» de la CPU.
    readonly Pdh? _pdh = Pdh.TryOpen(@"\Processor Information(_Total)\% Processor Utility", @"\Processor Information(_Total)\% Processor Performance");
    double? _baseMhz;
    int? _ramChannels;
    int _ramModules;
    DateTime _slowAt = DateTime.MinValue;

    /// Canales con módulo según la SMBIOS («P0 CHANNEL A», «ChannelB-DIMM0», «BANK 1»…). Muchos portátiles ponen «BANK 0»
    /// en BankLabel y el canal en DeviceLocator («Controller1-ChannelA-DIMM0»): por eso se prueba primero uno y luego el
    /// otro. Con varios controladores, «Controller0-ChannelA» y «Controller1-ChannelA» son canales distintos. Si alguna
    /// etiqueta no nombra el canal no se adivina: null (N/D). En DDR5 cada módulo tiene dos subcanales de 32 bits; aquí
    /// se cuentan los del controlador, como en la BIOS.
    internal static int? Channels(IEnumerable<string?> banks)
    {
        var set = new HashSet<string>();
        foreach (var b in banks)
        {
            var m = System.Text.RegularExpressions.Regex.Match(b ?? "", @"(?:CONTROLLER[\s_-]*(\d+)[\s_-]*)?CHANNEL[\s_-]*([A-H])\b", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
            if (!m.Success) return null;
            set.Add(m.Groups[1].Value + m.Groups[2].Value.ToUpperInvariant());
        }
        return set.Count == 0 ? null : set.Count;
    }

    static readonly DateTime Started = DateTime.UtcNow;

    public static bool Elevated
    {
        get
        {
            using var id = System.Security.Principal.WindowsIdentity.GetCurrent();
            return new System.Security.Principal.WindowsPrincipal(id).IsInRole(System.Security.Principal.WindowsBuiltInRole.Administrator);
        }
    }

    // Materializa dentro del try: WMI puede fallar durante la enumeración, no solo en Get().
    static List<ManagementBaseObject> Wmi(string q, string scope = @"root\cimv2")
    {
        var list = new List<ManagementBaseObject>();
        try { using var s = new ManagementObjectSearcher(scope, q); foreach (var o in s.Get()) list.Add(o); } catch { }
        return list;
    }

    string? _cpuTempWhy;
    // Si el driver llega con Vigia ya abierta, el procesador se lee aparte: cerrar y reabrir todo LHM
    // tocaría las librerías de la gráfica (ver _closed) y puede tumbar el proceso.
    Computer? _cpuLate;

    /// <summary>PawnIO recién instalado: empezar a leer los grados del procesador sin reiniciar Vigia.</summary>
    public void CpuDriverReady()
    {
        lock (_lock)
        {
            if (_closed || _cpuLate is not null) return;
            try { var c = new Computer { IsCpuEnabled = true }; c.Open(); _cpuLate = c; } catch { return; }
            if (_cpuTempWhy is { } old) _notes.Remove(old);
            _cpuTempWhy = null;
        }
    }

    static readonly string[] CpuTempNames = ["CPU Package", "Core (Tctl/Tdie)", "Core (Tdie)", "Core (Tctl)", "CCDs Max (Tdie)", "CCD1 (Tdie)", "Core Average", "Core Max"];
    internal static double? CpuTemp(IHardware h) => Temp(h, CpuTempNames);

    // Un sensor sin driver devuelve 0 en vez de nada: 0 °C (o 150+) no es una lectura real.
    static double? Temp(IHardware h, params string[] names)
    {
        foreach (var n in names)
            foreach (var s in h.Sensors)
                if (s.SensorType == SensorType.Temperature && s.Name.Equals(n, StringComparison.OrdinalIgnoreCase) && s.Value is float v && v > 1 && v < 150)
                    return Math.Round(v, 2);
        return null;
    }

    static bool PawnIoInstalled() => Pawn.Installed();

    internal const string NoTempAdmin = "Temperatura de CPU no disponible. Sin permisos de administrador Windows no deja leer los grados del procesador; con el ayudante de Vigia abierto se intentan leer, si el procesador es compatible.";
    internal const string NoTempCpu = "Temperatura de CPU no disponible. Este procesador no entrega una lectura válida.";

    /// <summary>Por qué no hay grados del procesador. Nunca null: sin lectura válida siempre se explica.</summary>
    internal static string CpuTempWhy(bool cpuFound, bool pawn, bool elevated, SensorHost.Share? share) =>
        !cpuFound ? NoTempCpu
        : !pawn ? "Para ver los grados del procesador hace falta el driver PawnIO, que no está instalado en este PC."
        : share is { } s && SensorHost.Explain(s) is { } e ? e
        : !elevated ? NoTempAdmin
        : NoTempCpu;

    static double? S(IHardware h, SensorType t, params string[] names)
    {
        foreach (var n in names)
            foreach (var s in h.Sensors)
                if (s.SensorType == t && s.Name.Equals(n, StringComparison.OrdinalIgnoreCase) && s.Value is float v && !float.IsNaN(v))
                    return Math.Round(v, 2);
        return null;
    }

    // El Administrador de tareas muestra el motor D3D más ocupado; NVAPI («GPU Core») cuenta distinto y sale más alto en reposo.
    static double? GpuLoad(IHardware h)
    {
        var d3d = h.Sensors.Where(s => s.SensorType == SensorType.Load && s.Name.StartsWith("D3D ") && s.Value is float v && !float.IsNaN(v))
                           .Select(s => (double)s.Value!.Value).ToList();
        return d3d.Count > 0 ? Math.Round(Math.Min(100, d3d.Max()), 1) : S(h, SensorType.Load, "GPU Core");
    }

    // Ventilador de la gráfica: el más rápido. Sin sensor de ventilador (portátiles, algunas AMD) no hay dato, no un 0.
    static int? GpuFan(IHardware h)
    {
        var rpm = h.Sensors.Where(s => s.SensorType == SensorType.Fan && s.Value is float v && !float.IsNaN(v) && v >= 0 && v < 10000)
                           .Select(s => (double)s.Value!.Value).ToList();
        return rpm.Count > 0 ? (int)Math.Round(rpm.Max()) : null;
    }

    internal static IEnumerable<IHardware> All(IHardware h) => new[] { h }.Concat(h.SubHardware.SelectMany(All));

    public Snapshot Read()
    {
        lock (_lock)
        {
            if (_closed) return _last ?? new Snapshot(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), Elevated,
                new CpuInfo(_cpuName, _cores, _threads, null, null, null), null, new RamInfo(0, 0, 0, null, null, null, null), Array.Empty<DiskInfo>(), _notes);
            RefreshDiskBlocked();
            var hw = _pc.Hardware.SelectMany(All).ToList();
            // Los módulos de RAM (SPD por SMBus) y los discos (SMART) son lecturas lentas que pueden congelar un instante
            // el sistema; su temperatura cambia despacio, así que se leen cada 30 s y no cada segundo.
            var slow = DateTime.UtcNow - _slowAt >= TimeSpan.FromSeconds(30);
            if (slow) _slowAt = DateTime.UtcNow;
            foreach (var h in hw)
            {
                if (!slow && (h.HardwareType == HardwareType.Storage || (h.HardwareType == HardwareType.Memory && h.Sensors.Any(s => s.SensorType == SensorType.Timing)))) continue;
                try { h.Update(); } catch { }
            }

            // CPU
            var cpuH = hw.FirstOrDefault(h => h.HardwareType == HardwareType.Cpu);
            double? load = null, clock = null;
            if (_pdh?.Read() is [double util, double perf])
            {
                load = Math.Round(Math.Clamp(util, 0, 100), 1);
                if (_baseMhz > 0) clock = Math.Round(_baseMhz.Value * perf / 100 / 1000, 2);
            }
            load ??= cpuH is null ? null : S(cpuH, SensorType.Load, "CPU Total");
            double? temp = cpuH is null ? null : CpuTemp(cpuH);
            if (temp is null && _cpuLate is not null)
                foreach (var h in _cpuLate.Hardware.Where(h => h.HardwareType == HardwareType.Cpu))
                {
                    try { h.Update(); temp ??= CpuTemp(h); } catch { }
                }
            // Sin permisos el driver no se puede abrir: los grados (y el SPD de la RAM y el SMART de los discos, que Windows
            // tampoco deja leer) los publica el servicio «Sensores de Vigia».
            // Lo del servicio sirve con permisos y sin ellos: aunque Vigia vaya como administrador, el driver lo tiene
            // abierto el servicio, y quien llega segundo se queda sin grados. Si el dato propio falta, se usa el del servicio.
            SensorHost.Share? share = null;
            SensorHost.Sensors? shared = null;
            if (SensorHost.Enabled) { var (st, st_t, data) = SensorHost.ReadShared(); shared = data; if (temp is null) { temp = st_t; share = st; } }
            // Recién abierta, el servicio aún está despertando: un dato viejo es normal, no es una avería.
            if (share == SensorHost.Share.Stale && DateTime.UtcNow - Started < SensorHost.WakeGrace) share = SensorHost.Share.Waking;
            // Sin el driver PawnIO, LibreHardwareMonitor deja los sensores del procesador en 0: mejor decir por qué que mostrar 0 °C.
            // El motivo se recalcula en cada lectura: si el servicio pasa de «sin dato» a «no responde», el aviso cambia con él.
            // Sin lectura fiable nunca hay número: la tarjeta queda en N/D y aquí se dice por qué.
            string? why = temp is not null ? null : CpuTempWhy(cpuH is not null, PawnIoInstalled(), Elevated, share);
            if (why != _cpuTempWhy)
            {
                if (_cpuTempWhy is { } old) _notes.Remove(old);
                _cpuTempWhy = why;
                if (why is not null) _notes.Add(why);
            }
            if (clock is null && cpuH is not null)
            {
                var clocks = cpuH.Sensors.Where(s => s.SensorType == SensorType.Clock && s.Name.StartsWith("Core #") && s.Value > 0).Select(s => (double)s.Value!.Value).ToList();
                if (clocks.Count > 0) clock = Math.Round(clocks.Average() / 1000, 2);
            }
            if (clock is null)
                foreach (var o in Wmi("SELECT CurrentClockSpeed FROM Win32_Processor")) { clock = Math.Round(Convert.ToDouble(o["CurrentClockSpeed"]) / 1000, 2); break; }
            var cpu = new CpuInfo(_cpuName, _cores, _threads, clock, load, temp);

            // GPU: la de más VRAM dedicada (evita escoger la integrada del procesador)
            var gpuH = hw.Where(h => h.HardwareType is HardwareType.GpuNvidia or HardwareType.GpuAmd or HardwareType.GpuIntel)
                         .OrderByDescending(h => S(h, SensorType.SmallData, "GPU Memory Total", "D3D Dedicated Memory Total") ?? 0)
                         .FirstOrDefault();
            GpuInfo? gpu = gpuH is null ? null : new GpuInfo(
                gpuH.Name,
                GpuLoad(gpuH),
                S(gpuH, SensorType.Temperature, "GPU Core", "GPU Hot Spot"),
                S(gpuH, SensorType.Clock, "GPU Core"),
                Gb(S(gpuH, SensorType.SmallData, "GPU Memory Used", "D3D Dedicated Memory Used")),
                Gb(S(gpuH, SensorType.SmallData, "GPU Memory Total", "D3D Dedicated Memory Total")),
                S(gpuH, SensorType.Power, "GPU Package", "GPU Power", "GPU Core") is double pw and > 0 and < 2000 ? Math.Round(pw) : null,
                S(gpuH, SensorType.Temperature, "GPU Hot Spot") is double hs and > 1 and < 150 ? hs : null,
                GpuFan(gpuH));

            // RAM
            var memH = hw.FirstOrDefault(h => h.HardwareType == HardwareType.Memory && h.Name.Contains("Total", StringComparison.OrdinalIgnoreCase))
                       ?? hw.FirstOrDefault(h => h.HardwareType == HardwareType.Memory);
            double used = 0, avail = 0;
            if (memH is not null) { used = S(memH, SensorType.Data, "Memory Used") ?? 0; avail = S(memH, SensorType.Data, "Memory Available") ?? 0; }
            if (used + avail <= 0)
                foreach (var o in Wmi("SELECT TotalVisibleMemorySize, FreePhysicalMemory FROM Win32_OperatingSystem"))
                {
                    var tot = Convert.ToDouble(o["TotalVisibleMemorySize"]) / 1048576; avail = Convert.ToDouble(o["FreePhysicalMemory"]) / 1048576; used = tot - avail;
                }
            // CL: el SPD da tAA en nanosegundos (no en ciclos). CL = ceil(tAA / tCK) a la velocidad actual; en DDR5 el CL es par.
            // A velocidad JEDEC se usa el tAA de fábrica. Por encima, el de su perfil EXPO/XMP (SpdProfile): el tAA JEDEC daría
            // p. ej. «CL50» en una DDR5-6000 CL30. Es el CL del módulo, no el timing leído del controlador.
            static double? Pick(IEnumerable<double?> v) => v.FirstOrDefault(x => x is > 0 and < 100);
            var dimms = hw.Where(h => h.HardwareType == HardwareType.Memory && h.Sensors.Any(s => s.SensorType == SensorType.Timing)).ToList();
            double? Spd(string name) => Pick(dimms.Select(d => S(d, SensorType.Timing, name)))
                                        ?? Pick(shared?.Mem.Values.Select(d => d.TryGetValue("Timing|" + name, out var x) ? (double?)Math.Round(x, 3) : null) ?? []);
            var taa = Spd("tAA (CAS Latency Time)");
            var profs = dimms.SelectMany(SpdProfile.Of)
                             .Concat(shared?.Mem.Values.SelectMany(SpdProfile.FromValues) ?? []).ToList();
            var (cl, ns, profile) = Cas(taa, Spd("tCKAVGmin (Minimum Cycle Time)"), _ramSpeed, _ramType, profs);
            var ramTemp = dimms.Select(d => d.Sensors.Where(s => s.SensorType == SensorType.Temperature && s.Name.StartsWith("DIMM #") && s.Value > 0)
                                                     .Select(s => (double?)s.Value).Max()).Max()
                          ?? shared?.Mem.Values.SelectMany(d => d.Where(kv => kv.Key.StartsWith("Temperature|DIMM #", StringComparison.Ordinal) && kv.Value > 1 && kv.Value < 150)
                                                            .Select(kv => (double?)kv.Value)).Max();
            var ram = new RamInfo(Math.Round(used, 1), Math.Round(used + avail, 1), _ramSpeed, _ramType, cl, ns, ramTemp is double rt ? Math.Round(rt, 1) : null, profile,
                                  _ramChannels, _ramModules);

            // Discos
            // Temperatura por letra: letra -> modelo físico (WMI) -> sensor LHM con ese nombre
            var storage = hw.Where(h => h.HardwareType == HardwareType.Storage).ToList();
            var drives = System.IO.DriveInfo.GetDrives().Where(d => d.IsReady && d.DriveType == DriveType.Fixed).Select(d =>
            {
                var letter = d.Name.TrimEnd('\\');
                _diskModel.TryGetValue(letter, out var model);
                var sh = model is null ? null : storage.FirstOrDefault(h => Norm(h.Name) == Norm(model))
                         ?? storage.FirstOrDefault(h => Norm(h.Name).Contains(Norm(model)) || Norm(model).Contains(Norm(h.Name)));
                return new DiskInfo(letter, string.IsNullOrWhiteSpace(d.VolumeLabel) ? "Disco local" : d.VolumeLabel,
                    Math.Round((d.TotalSize - d.TotalFreeSpace) / 1073741824.0, 1), Math.Round(d.TotalFreeSpace / 1073741824.0, 1),
                    Math.Round(d.TotalSize / 1073741824.0, 1),
                    (sh is null ? null : S(sh, SensorType.Temperature, "Composite Temperature", "Temperature"))
                        ?? (ForModel(shared?.Sto, model) is { } sd ? DiskTemp(sd) : null)
                        ?? (ForModel(WmiSto(), model) is { } wd ? DiskTemp(wd) : null),
                    model);
            }).ToList();

            return _last = new Snapshot(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), Elevated, cpu, gpu, ram, drives, _notes)
                // «Reparar» solo si esta copia puede repararlo de verdad: en Vigia Dev el botón no hacía nada
                // (se repara con tools/dev.sh --instalar) y quedaba gris para siempre.
                { SensorRepair = (share is SensorHost.Share.Missing or SensorHost.Share.Stale) && Updates.UpdatesAllowed };
        }
    }

    /// <summary>CL a la velocidad actual. A velocidad JEDEC, con el tAA de fábrica. Si la RAM va por encima (más de un 2 %), va con
    /// EXPO/XMP: se usa el tAA del perfil cuya velocidad coincide (±2 %); si no hay ninguno, no se calcula (sería un número que
    /// el módulo no usa) y solo se marca el perfil.</summary>
    static (int c, double ns) ProfCl(SpdProfile.Prof p, string? type)
    {
        var tck = 2000.0 / p.Mts;   // velocidad nominal del perfil: el SPD guarda el tCK truncado (333 ps a 6000 MT/s)
        var c = (int)Math.Ceiling(p.TaaNs / tck - 0.025);
        if (type == "DDR5" && c % 2 == 1) c++;
        return (c, Math.Round(c * tck, 1));
    }

    internal static (int? Cl, double? Ns, bool Profile) Cas(double? taa, double? tckMin, int? speed, string? type,
                                                             IEnumerable<SpdProfile.Prof>? profiles = null)
    {
        if (speed is not int sp || sp <= 0) return (null, null, false);
        var tck = 2000.0 / sp;
        (int, double) Of(double t)
        {
            var c = (int)Math.Ceiling(t / tck - 0.025);
            if (type == "DDR5" && c % 2 == 1) c++;
            return (c, Math.Round(c * tck, 1));
        }
        if (tckMin is double m && m > 0 && sp > 2000.0 / m * 1.02)
        {
            // El CL del perfil se calcula con su propio tCK (no con la velocidad medida, que puede variar un poco).
            // Si varios perfiles encajan con esa velocidad y no dan el mismo CL, no se sabe cuál está puesto: sin CL.
            var cls = (profiles ?? []).Where(p => p.TckNs > 0 && p.Mts > 0 && Math.Abs(2000.0 / p.TckNs - sp) <= sp * 0.02)
                                      .Select(p => ProfCl(p, type)).Distinct().ToList();
            if (cls.Count != 1) return (null, null, true);
            return (cls[0].c, cls[0].ns, true);
        }
        if (taa is not double t || t <= 0) return (null, null, false);
        var (jc, jn) = Of(t);
        return (jc, jn, false);
    }

    /// <summary>Datos de un disco publicados por el servicio, por modelo (misma regla que con LHM: nombre igual o contenido).</summary>
    internal static Dictionary<string, double>? ForModel(Dictionary<string, Dictionary<string, double>>? sto, string? model)
    {
        if (sto is null || model is null) return null;
        var k = Norm(model);
        if (k.Length == 0) return null;
        return sto.FirstOrDefault(kv => Norm(kv.Key) == k).Value
            ?? sto.FirstOrDefault(kv => Norm(kv.Key) is { Length: > 0 } n && (n.Contains(k) || k.Contains(n))).Value;
    }

    static double? DiskTemp(Dictionary<string, double> d) =>
        new[] { "Temperature|Composite Temperature", "Temperature|Temperature" }
            .Select(k => d.TryGetValue(k, out var v) && v > 1 && v < 150 ? Math.Round(v, 2) : (double?)null).FirstOrDefault(v => v is not null);

    static double? Gb(double? mb) => mb is null ? null : Math.Round(mb.Value / 1024, 1);

    /// <summary>Sensores de cada disco (LHM): nombre del hardware -> "Tipo|Sensor" -> valor.</summary>
    public Dictionary<string, Dictionary<string, double>> StorageSensors()
    {
        lock (_lock)
        {
            var res = new Dictionary<string, Dictionary<string, double>>();
            if (_closed) return res;
            foreach (var h in _pc.Hardware.SelectMany(All).Where(h => h.HardwareType == HardwareType.Storage))
            {
                try { h.Update(); } catch { }
                var d = res.TryGetValue(h.Name, out var ex) ? ex : res[h.Name] = new();
                foreach (var s in h.Sensors)
                    if (s.Value is float v && !float.IsNaN(v)) d[$"{s.SensorType}|{s.Name}"] = v;
            }
            if (WmiSto() is { } wmi)
                foreach (var (name, vals) in wmi)
                {
                    var d = res.TryGetValue(name, out var ex) ? ex : res[name] = new();
                    foreach (var (k, v) in vals) d.TryAdd(k, v);
                }
            // El SMART lo publica el servicio: con permisos y sin ellos, porque el disco solo deja leerlo a uno a la vez.
            if (SensorHost.Enabled && SensorHost.ReadShared().Data is { } sh)
                foreach (var (name, vals) in sh.Sto)
                {
                    var d = res.TryGetValue(name, out var ex) ? ex : res[name] = new();
                    foreach (var (k, v) in vals) d[k] = v;   // lo del servicio (SYSTEM) es más completo que lo que se ve sin permisos
                }
            return res;
        }
    }

    internal static string NormKey(string s) => Norm(s);

    /// <summary>Volcado de todos los sensores (diagnóstico).</summary>
    public IEnumerable<string> Dump()
    {
        lock (_lock)
            foreach (var h in _closed ? Enumerable.Empty<IHardware>() : _pc.Hardware.SelectMany(All).Concat(_cpuLate?.Hardware.SelectMany(All) ?? Enumerable.Empty<IHardware>()))
            {
                h.Update();
                foreach (var s in h.Sensors) yield return $"{h.HardwareType}|{h.Name}|{s.SensorType}|{s.Name}|{s.Value}";
            }
    }

    // Espera a que termine la lectura en curso antes de liberar las librerías nativas.
    public void Dispose() { lock (_lock) { if (_closed) return; _closed = true; try { _pc.Close(); } catch { } try { _cpuLate?.Close(); } catch { } _pdh?.Dispose(); } }
}

/// <summary>Contadores de rendimiento de Windows (PDH), sin paquetes extra. Cada Read() mide desde la lectura anterior.</summary>
sealed class Pdh : IDisposable
{
    [System.Runtime.InteropServices.DllImport("pdh.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)] static extern uint PdhOpenQueryW(string? src, IntPtr user, out IntPtr q);
    [System.Runtime.InteropServices.DllImport("pdh.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)] static extern uint PdhAddEnglishCounterW(IntPtr q, string path, IntPtr user, out IntPtr c);
    [System.Runtime.InteropServices.DllImport("pdh.dll")] static extern uint PdhCollectQueryData(IntPtr q);
    [System.Runtime.InteropServices.DllImport("pdh.dll")] static extern uint PdhGetFormattedCounterValue(IntPtr c, uint fmt, IntPtr type, out Value v);
    [System.Runtime.InteropServices.DllImport("pdh.dll")] static extern uint PdhCloseQuery(IntPtr q);
    [System.Runtime.InteropServices.StructLayout(System.Runtime.InteropServices.LayoutKind.Explicit)]
    struct Value { [System.Runtime.InteropServices.FieldOffset(0)] public uint Status; [System.Runtime.InteropServices.FieldOffset(8)] public double D; }
    const uint Double = 0x200, NoCap100 = 0x8000;

    IntPtr _q; readonly IntPtr[] _c; bool _primed;
    Pdh(IntPtr q, IntPtr[] c) { _q = q; _c = c; }

    public static Pdh? TryOpen(params string[] paths)
    {
        if (PdhOpenQueryW(null, IntPtr.Zero, out var q) != 0) return null;
        var cs = new IntPtr[paths.Length];
        for (int i = 0; i < paths.Length; i++)
            if (PdhAddEnglishCounterW(q, paths[i], IntPtr.Zero, out cs[i]) != 0) { PdhCloseQuery(q); return null; }
        var p = new Pdh(q, cs);
        PdhCollectQueryData(q); p._primed = true;
        return p;
    }

    public double[]? Read()
    {
        if (_q == IntPtr.Zero || !_primed || PdhCollectQueryData(_q) != 0) return null;
        var r = new double[_c.Length];
        for (int i = 0; i < _c.Length; i++)
            if (PdhGetFormattedCounterValue(_c[i], Double | NoCap100, IntPtr.Zero, out var v) != 0 || v.Status > 1) return null;
            else r[i] = v.D;
        return r;
    }

    public void Dispose() { if (_q != IntPtr.Zero) { PdhCloseQuery(_q); _q = IntPtr.Zero; } }
}
