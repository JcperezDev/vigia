using System.Management;

namespace Vigia;

public sealed record SmartAttr(int Id, string Name, long Raw, string Level, string Hint);
public sealed record DiskHealth(
    int Number, string Model, string Media, string Bus, double SizeGb, IReadOnlyList<string> Letters,
    string Level, string Verdict, IReadOnlyList<string> Issues,
    double? Temp, double? WarnTemp, double? LifePct, double? AvailableSpare, double? SpareThreshold,
    double? PowerOnHours, double? PowerCycles, double? WrittenTb, double? ReadTb,
    IReadOnlyList<SmartAttr> Attributes);

/// <summary>Salud de discos (solo lectura): Storage API de Windows + SMART NVMe (LHM) + atributos SMART ATA (WMI root\wmi)
/// + lo que cada disco contesta a Windows sin servicio ni permisos (DiskDirect).</summary>
public static class Health
{
    // Atributos ATA que importan para el veredicto. Cualquier valor > 0 en 5/197/198 indica sectores dañados.
    static readonly (int id, string name, string level, string hint)[] AtaWatch =
    {
        (5,   "Sectores reasignados",        "warn", "El disco ya reemplazó sectores dañados. Si sube, haz copia de seguridad."),
        (197, "Sectores pendientes",         "warn", "Sectores ilegibles esperando reasignación. Copia lo importante."),
        (198, "Sectores irrecuperables",     "bad",  "Hay datos que el disco no pudo leer. Copia de seguridad ya."),
        (199, "Contador de transmisión (CRC)",      "info", "Contador histórico de transmisión SATA. No demuestra daño, desgaste ni una causa por sí solo."),
        (10,  "Reintentos de arranque",      "warn", "El motor tuvo que reintentar girar."),
        (187, "Errores no corregidos",       "warn", "Errores que el ECC no pudo corregir."),
        (188, "Timeouts de comando",         "info", "Comandos que tardaron demasiado; suele ser cable o fuente."),
    };

    /// <summary>Lo que el servicio de sensores publica de cada disco ATA: los vigilados, horas (9) y encendidos (12).</summary>
    internal static readonly HashSet<int> SmartIds = [.. AtaWatch.Select(a => a.id), 9, 12, 241, 242];

    /// <summary>241/242 = sectores escritos/leídos: en discos de 2 TB pasan de 32 bits, así que van con sus 48 bits.</summary>
    internal static readonly HashSet<int> Smart48 = [241, 242];
    internal static long SmartRaw(int id, ulong raw) => (long)(raw & (Smart48.Contains(id) ? 0xFFFFFFFFFFFFUL : 0xFFFFFFFFUL));

    /// <summary>
    /// TB escritos/leídos de un disco mecánico (SMART 241/242, en sectores de 512 bytes). Solo HDD: en los SSD SATA cada marca
    /// usa otra unidad (GB, páginas, 32 MB…) y no se puede saber sin una tabla por modelo. Una cifra imposible para un HDD
    /// (más de 300 MB/s durante todas sus horas encendido) se descarta.
    /// </summary>
    internal static double? HddTb(long? sectors, double? hours)
    {
        if (sectors is not > 0 || hours is not > 0) return null;
        var bytes = sectors.Value * 512.0;
        return bytes > hours.Value * 3600 * 300e6 ? null : Math.Round(bytes / 1e12, 2);
    }

    static List<ManagementBaseObject> Wmi(string scope, string q)
    {
        var list = new List<ManagementBaseObject>();
        try { using var s = new ManagementObjectSearcher(scope, q); foreach (var o in s.Get()) list.Add(o); } catch { }
        return list;
    }

    const string StorageNs = @"root\Microsoft\Windows\Storage";

    /// <summary>Número de disco -> letras de unidad.</summary>
    public static Dictionary<int, List<string>> LettersByDisk()
    {
        var map = new Dictionary<int, List<string>>();
        foreach (var p in Wmi(StorageNs, "SELECT DiskNumber, DriveLetter FROM MSFT_Partition"))
        {
            var c = p["DriveLetter"] switch { char ch => ch, ushort u => (char)u, _ => '\0' };
            if (!char.IsLetter(c)) continue;
            var n = Convert.ToInt32(p["DiskNumber"]);
            (map.TryGetValue(n, out var l) ? l : map[n] = new()).Add($"{c}:");
        }
        return map;
    }

    /// <summary>Número de disco -> tipo de medio ("SSD"/"HDD"/…).</summary>
    public static Dictionary<int, string> MediaByDisk() =>
        Wmi(StorageNs, "SELECT DeviceId, MediaType FROM MSFT_PhysicalDisk")
            .Where(d => int.TryParse(d["DeviceId"]?.ToString(), out _))
            .GroupBy(d => int.Parse(d["DeviceId"]!.ToString()!)).ToDictionary(g => g.Key, g => MediaName(Convert.ToInt32(g.First()["MediaType"] ?? 0)));

    /// <summary>Discos físicos para el informe de la BIOS: modelo, tipo, conexión y tamaño. Solo lectura.</summary>
    public static List<Bios.Disk> DiskList()
    {
        var l = new List<Bios.Disk>();
        try
        {
            foreach (var d in Wmi(StorageNs, "SELECT DeviceId, FriendlyName, MediaType, BusType, Size FROM MSFT_PhysicalDisk")
                         .OrderBy(d => int.TryParse(d["DeviceId"]?.ToString(), out var n) ? n : 99))
            {
                var gb = Convert.ToDouble(d["Size"] ?? 0) / 1e9;
                l.Add(new(((string?)d["FriendlyName"])?.Trim() ?? "", MediaName(Convert.ToInt32(d["MediaType"] ?? 0)), BusName(Convert.ToInt32(d["BusType"] ?? 0)),
                          gb >= 1 ? Math.Round(gb) : null));
            }
        }
        catch { }
        return l;
    }

    /// <summary>Número de disco, modelo y conexión (para leerlos por número con DiskDirect).</summary>
    internal static List<(int Number, string Model, string Bus)> Numbered() =>
        Wmi(StorageNs, "SELECT DeviceId, FriendlyName, BusType FROM MSFT_PhysicalDisk")
            .Where(d => int.TryParse(d["DeviceId"]?.ToString(), out _))
            .Select(d => (int.Parse(d["DeviceId"]!.ToString()!), ((string?)d["FriendlyName"])?.Trim() ?? "", BusName(Convert.ToInt32(d["BusType"] ?? 0))))
            .OrderBy(x => x.Item1).ToList();

    static string MediaName(int m) => m switch { 3 => "HDD", 4 => "SSD", 5 => "SCM", _ => "Desconocido" };
    static string BusName(int b) => b switch { 17 => "NVMe", 11 => "SATA", 7 => "USB", 8 => "RAID", 10 => "SAS", 3 => "ATA", _ => "Otro" };

    /// <summary>Atributos SMART ATA por fragmento de modelo (InstanceName trae "Prod_&lt;modelo truncado&gt;").</summary>
    static List<(string prod, bool predict, Dictionary<int, long> raw)> AtaSmart()
    {
        var predict = new Dictionary<string, bool>();
        foreach (var s in Wmi(@"root\wmi", "SELECT InstanceName, PredictFailure FROM MSStorageDriver_FailurePredictStatus"))
            predict[(string)s["InstanceName"]] = s["PredictFailure"] is true;
        var res = new List<(string, bool, Dictionary<int, long>)>();
        foreach (var d in Wmi(@"root\wmi", "SELECT InstanceName, VendorSpecific FROM MSStorageDriver_FailurePredictData"))
        {
            var inst = (string)d["InstanceName"];
            if (d["VendorSpecific"] is not byte[] v) continue;
            var raw = new Dictionary<int, long>();
            // Tabla SMART: 30 entradas de 12 bytes desde el offset 2: id, flags(2), actual, peor, raw(6), reservado
            for (var i = 2; i + 11 < v.Length && i < 362; i += 12)
            {
                if (v[i] == 0) continue;
                long r = 0;
                for (var b = 5; b >= 0; b--) r = (r << 8) | v[i + 5 + b];
                raw[v[i]] = r;
            }
            var prod = inst.Contains("Prod_") ? inst[(inst.IndexOf("Prod_") + 5)..].Split('\\', '&')[0] : inst;
            res.Add((Telemetry.NormKey(prod), predict.GetValueOrDefault(inst), raw));
        }
        return res;
    }

    public static List<DiskHealth> Scan(Telemetry tel)
    {
        var letters = LettersByDisk();
        SensorHost.WaitFresh(TimeSpan.FromSeconds(10));   // al abrir Vigia el servicio tarda unos segundos en despertar
        var sensors = tel.StorageSensors();
        var ata = AtaSmart();
        var list = new List<DiskHealth>();
        var disks = Wmi(StorageNs, "SELECT DeviceId, FriendlyName, MediaType, BusType, HealthStatus, OperationalStatus, Size FROM MSFT_PhysicalDisk").ToList();
        // Los sensores se emparejan por modelo: con dos discos del mismo modelo no se sabe de cuál es cada lectura.
        var twins = disks.GroupBy(d => Telemetry.NormKey(((string?)d["FriendlyName"])?.Trim() ?? "")).Where(g => g.Count() > 1).Select(g => g.Key).ToHashSet();

        foreach (var d in disks)
        {
            if (!int.TryParse(d["DeviceId"]?.ToString(), out var num)) continue;   // un disco mal identificado no tumba el resto
            var model = ((string?)d["FriendlyName"])?.Trim() ?? $"Disco {num}";
            var media = MediaName(Convert.ToInt32(d["MediaType"] ?? 0));
            var bus = BusName(Convert.ToInt32(d["BusType"] ?? 0));
            var hs = Convert.ToInt32(d["HealthStatus"] ?? 5);
            var issues = new List<string>();
            var level = hs switch { 0 => "ok", 1 => "warn", 2 => "bad", _ => "info" };
            if (hs == 1) issues.Add("Windows marca el disco con advertencia de salud.");
            if (hs == 2) issues.Add("Windows marca el disco como en mal estado.");

            // Sensores LHM por modelo
            var key = Telemetry.NormKey(model);
            var s = twins.Contains(key) ? new()
                    : sensors.FirstOrDefault(kv => Telemetry.NormKey(kv.Key) == key).Value
                    ?? sensors.FirstOrDefault(kv => Telemetry.NormKey(kv.Key).Contains(key) || key.Contains(Telemetry.NormKey(kv.Key))).Value
                    ?? new();
            // Lo que el disco contesta a Windows sin servicio ni permisos (DiskDirect). Va por número de disco, así que vale
            // también con dos discos del mismo modelo. Con «Acceso controlado a carpetas» activo no se abre el disco (DiskGuard).
            var direct = DiskGuard.Protected() ? null : DiskDirect.Read(num, bus);
            if (twins.Contains(key) && direct is not { Any: true }) issues.Add("Hay otro disco del mismo modelo: no se puede saber de cuál es cada lectura, así que sus datos salen N/D.");
            double? G(string k) => s.TryGetValue(k, out var v) ? Math.Round(v, 1) : null;
            var temp = G("Temperature|Composite Temperature") ?? G("Temperature|Temperature");
            var warnT = G("Temperature|Warning Temperature");
            var life = G("Level|Life");
            var spare = G("Level|Available Spare");
            var spareTh = G("Level|Available Spare Threshold");
            var hours = G("Factor|Power On Hours");
            var cycles = G("Factor|Power On Count");
            var wr = G("Data|Data Written") is double w ? Math.Round(w / 1000, 2) : (double?)null;   // LHM lo da en GB
            var rd = G("Data|Data Read") is double r ? Math.Round(r / 1000, 2) : (double?)null;
            if (direct is not null)
            {
                temp ??= direct.Temp; warnT ??= direct.WarnTemp; life ??= direct.LifePct;
                spare ??= direct.Spare; spareTh ??= direct.SpareThreshold;
                hours ??= direct.Hours; cycles ??= direct.Cycles;
                wr ??= direct.WrittenTb; rd ??= direct.ReadTb;
                if (media == "HDD") { wr ??= HddTb(direct.SectorsWritten, hours); rd ??= HddTb(direct.SectorsRead, hours); }
                foreach (var (text, lv) in DiskDirect.Issues(direct)) { issues.Add(text); level = Worst(level, lv); }
            }

            if (life is double lp && lp <= 10) { issues.Add($"Le queda {lp:0} % de vida útil."); level = Worst(level, lp <= 3 ? "bad" : "warn"); }
            if (spare is double sp && spareTh is double th && sp <= th) { issues.Add("Bloques de reserva por debajo del umbral."); level = Worst(level, "bad"); }
            if (temp is double tc && warnT is double wt && tc >= wt) { issues.Add($"Temperatura {tc:0} °C por encima del aviso ({wt:0} °C)."); level = Worst(level, "warn"); }
            else if (temp is double tc2 && warnT is null && media == "HDD" && tc2 >= 55) { issues.Add($"Disco mecánico a {tc2:0} °C; lo ideal es menos de 50 °C."); level = Worst(level, "warn"); }

            // SMART ATA (discos SATA)
            var attrs = new List<SmartAttr>();
            var a = ata.FirstOrDefault(x => x.prod.Length >= 6 && key.StartsWith(x.prod));
            // sin permisos: lo publica el servicio. Nunca en NVMe: allí los IDs no son atributos ATA.
            if (a.raw is null && bus != "NVMe" && FromService(s) is { Count: > 0 } svc) a = ("", false, svc);
            if (a.raw is not null)
            {
                hours ??= a.raw.TryGetValue(9, out var h9) ? h9 & 0xFFFFFFFF : null;
                cycles ??= a.raw.TryGetValue(12, out var c12) ? c12 & 0xFFFFFFFF : null;
                if (media == "HDD")
                {
                    wr ??= HddTb(a.raw.TryGetValue(241, out var w241) ? w241 & 0xFFFFFFFFFFFF : null, hours);
                    rd ??= HddTb(a.raw.TryGetValue(242, out var r242) ? r242 & 0xFFFFFFFFFFFF : null, hours);
                }
                if (a.predict) { issues.Add("El firmware del disco predice una falla (SMART)."); level = Worst(level, "bad"); }
                foreach (var (id, name, lv, hint) in AtaWatch)
                {
                    if (!a.raw.TryGetValue(id, out var val)) continue;
                    val &= 0xFFFFFFFF;
                    var l = val > 0 ? lv : "ok";
                    attrs.Add(new SmartAttr(id, name, val, l, val > 0 ? hint : ""));
                    if (val > 0)
                    {
                        if (lv != "info") issues.Add($"{name}: {val}.");
                        level = Worst(level, lv);
                    }
                }
            }

            var verdict = level switch
            {
                "ok" => "Saludable",
                "info" => "Saludable, con detalles",
                "warn" => "Vigilar",
                _ => "En riesgo",
            };
            list.Add(new DiskHealth(num, model, media, bus, Math.Round(Convert.ToDouble(d["Size"] ?? 0) / 1e9, 0),
                letters.GetValueOrDefault(num) ?? new(), level, verdict, issues,
                temp, warnT, life, spare, spareTh, hours, cycles, wr, rd, attrs));
        }
        return list.OrderBy(x => x.Letters.FirstOrDefault() ?? "Z").ToList();
    }

    /// <summary>Atributos SMART que publica el servicio («Smart|5» → 5). Valores fuera de 32 bits o negativos se descartan.</summary>
    internal static Dictionary<int, long> FromService(Dictionary<string, double> s)
    {
        var res = new Dictionary<int, long>();
        foreach (var (k, v) in s)
            if (k.StartsWith("Smart|", StringComparison.Ordinal) && int.TryParse(k.AsSpan(6), out var id) && SmartIds.Contains(id)
                && v >= 0 && v <= (Smart48.Contains(id) ? 0xFFFFFFFFFFFFL : uint.MaxValue) && v == Math.Floor(v)) res[id] = (long)v;
        return res;
    }

    static readonly string[] Order = { "ok", "info", "warn", "bad" };
    internal static string Worst(string a, string b) => b != "info" && Array.IndexOf(Order, b) > Array.IndexOf(Order, a) ? b : a;
}
