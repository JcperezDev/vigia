using System.Reflection;
using LibreHardwareMonitor.Hardware;

namespace Vigia;

/// <summary>
/// Perfiles EXPO y XMP 3.0 grabados en el SPD de cada módulo DDR5 (solo lectura).
/// El tAA de fábrica (JEDEC) no vale cuando la RAM va con su perfil: en una DDR5-6000 CL30 daría «CL50».
/// Aquí se leen la velocidad (tCK) y el tAA de cada perfil para calcular el CL del perfil que coincide con la velocidad actual.
/// Distribución en el SPD de DDR5: XMP 3.0 en 640 (cabecera 0x0C 0x4A), perfiles en 704 y 768 (64 bytes; tCK en +5, tAA en +13);
/// EXPO en 832 (cabecera «EXPO»), perfiles en 842 y 882 (40 bytes; tCK en +4, tAA en +6). Todo en picosegundos, little-endian.
/// Detrás de tAA van tRCD, tRP y tRAS, 2 bytes cada uno, en el mismo orden que la parte JEDEC del SPD.
/// </summary>
static class SpdProfile
{
    /// <summary>Un perfil: nombre («EXPO 1», «XMP 2»), tCK y tAA en nanosegundos; tRCD, tRP y tRAS en ns o 0 si no se pudieron leer.</summary>
    internal readonly record struct Prof(string Name, double TckNs, double TaaNs, double TrcdNs = 0, double TrpNs = 0, double TrasNs = 0)
    {
        /// <summary>Velocidad del perfil en MT/s (redondeada a 100).</summary>
        public int Mts => (int)Math.Round(2000.0 / TckNs / 100) * 100;

        /// <summary>Ciclos a la velocidad nominal del perfil (el SPD guarda el tCK truncado: 333 ps a 6000 MT/s). null si no hay dato.</summary>
        public int? Clocks(double ns) => ns > 0 && Mts > 0 ? (int)Math.Ceiling(ns / (2000.0 / Mts) - 0.025) : null;
    }

    internal const string KeyPrefix = "Profile|";

    static readonly Dictionary<string, Prof[]> Cache = new();

    /// <summary>Lee los perfiles del módulo una sola vez (SMBus es lento) y los guarda por identificador.</summary>
    internal static Prof[] Of(IHardware dimm)
    {
        var id = dimm.Identifier.ToString();
        lock (Cache)
        {
            if (Cache.TryGetValue(id, out var have)) return have;
            Prof[] got;
            try { got = Accessor(dimm) is { } at ? Decode(at) : []; }
            catch { got = []; }
            Cache[id] = got;
            return got;
        }
    }

    /// <summary>Valores para el bloque del servicio: «Profile|EXPO 1 tCK» y «Profile|EXPO 1 tAA» (ns).</summary>
    internal static IEnumerable<(string, double)> Values(IHardware dimm) => Values(Of(dimm)).Concat(Makers(dimm));

    internal const string MakerKey = "Spd|Maker", ChipsKey = "Spd|Chips";

    static readonly Dictionary<string, (string, double)[]> MakerCache = new();

    /// <summary>Fabricante del módulo y de los chips (código JEDEC JEP106 del SPD), leídos una sola vez como los perfiles.</summary>
    static (string, double)[] Makers(IHardware dimm)
    {
        var id = dimm.Identifier.ToString();
        lock (MakerCache)
        {
            if (MakerCache.TryGetValue(id, out var have)) return have;
            (string, double)[] got;
            try { got = Accessor(dimm) is { } at ? MakerValues(at).ToArray() : []; }
            catch { got = []; }
            MakerCache[id] = got;
            return got;
        }
    }

    /// <summary>DDR5: fabricante del módulo en 512-513 y de los chips en 552-553 (banco y código).</summary>
    internal static IEnumerable<(string, double)> MakerValues(Func<ushort, byte> at)
    {
        if (Code(at(512), at(513)) is int m) yield return (MakerKey, m);
        if (Code(at(552), at(553)) is int c) yield return (ChipsKey, c);
    }

    /// <summary>Banco (0-15, sin el bit de paridad) × 256 + código. El código JEP106 lleva paridad impar; 0 y FF = sin dato.</summary>
    internal static int? Code(byte bank, byte id) =>
        id is 0 or 0xFF || (bank & 0x7F) > 15 || System.Numerics.BitOperations.PopCount(id) % 2 == 0 ? null : (bank & 0x7F) << 8 | id;

    /// <summary>Nombre del fabricante según la tabla JEDEC que trae la librería del SPD; null si no está.</summary>
    internal static string? MakerName(int code)
    {
        try
        {
            return RAMSPDToolkit.SPD.Mappings.ManufacturerMapping.ManufacturerBanks.TryGetValue((byte)((code >> 8) + 1), out var bank)
                && bank.TryGetValue((byte)(code & 0xFF), out var name) && !string.IsNullOrWhiteSpace(name) ? name.Trim() : null;
        }
        catch { return null; }
    }

    /// <summary>
    /// La SMBIOS a veces da el fabricante como código: «80CE», «0x80CE», «80AD000080AD» o «CE00000000000000» (DDR4).
    /// Se prueba banco+id y, si no cuadra, id+banco. Si no es un código, se deja como viene.
    /// </summary>
    internal static string? MakerFromSmbios(string? s)
    {
        if (s is null) return null;
        var h = s.StartsWith("0x", StringComparison.OrdinalIgnoreCase) ? s[2..] : s;
        if (!System.Text.RegularExpressions.Regex.IsMatch(h, "^[0-9A-Fa-f]{4}([0-9A-Fa-f]{4})*$")) return s;
        if (h.All(c => c == '0') || h.All(c => c is 'F' or 'f')) return null;   // relleno: no dice nada
        byte b0 = Convert.ToByte(h[..2], 16), b1 = Convert.ToByte(h[2..4], 16);
        if (Code(b0, b1) is int c && MakerName(c) is { } n) return n;
        if (Code(b1, b0) is int c2 && MakerName(c2) is { } n2) return n2;
        return h.Length == 4 ? s : null;   // un código largo que no se reconoce no es un nombre
    }

    /// <summary>Si Windows y el SPD no lo dicen, el modelo del módulo suele empezar igual en cada marca.</summary>
    internal static string? MakerFromPart(string? part)
    {
        if (string.IsNullOrWhiteSpace(part)) return null;
        var p = part.Trim().ToUpperInvariant();
        (string Pre, string Name)[] map =
        [
            ("F3-", "G.Skill"), ("F4-", "G.Skill"), ("F5-", "G.Skill"),
            ("CMK", "Corsair"), ("CMW", "Corsair"), ("CMT", "Corsair"), ("CMH", "Corsair"), ("CMG", "Corsair"), ("CMR", "Corsair"),
            ("CMD", "Corsair"), ("CMN", "Corsair"), ("CMP", "Corsair"), ("CMV", "Corsair"), ("CMSX", "Corsair"), ("CMSO", "Corsair"), ("CMU", "Corsair"),
            ("KHX", "Kingston"), ("KF", "Kingston"), ("KVR", "Kingston"), ("KCP", "Kingston"), ("KSM", "Kingston"),
            ("BLS", "Crucial"), ("BLM", "Crucial"), ("BLT", "Crucial"), ("BLE", "Crucial"), ("BL", "Crucial"), ("CT", "Crucial"),
            ("TEAMGROUP", "Team Group"), ("TF", "Team Group"), ("TED", "Team Group"), ("TLZ", "Team Group"),
            ("AX4U", "ADATA"), ("AX5U", "ADATA"), ("AD4U", "ADATA"), ("AD5U", "ADATA"),
            ("PSD4", "Patriot"), ("PSD5", "Patriot"), ("PVS", "Patriot"), ("PVE", "Patriot"), ("PV4", "Patriot"), ("PVB", "Patriot"), ("PVR", "Patriot"),
            ("M378", "Samsung"), ("M471", "Samsung"), ("M393", "Samsung"), ("M391", "Samsung"), ("M323", "Samsung"), ("M425", "Samsung"),
            ("HMA", "SK Hynix"), ("HMT", "SK Hynix"), ("HMC", "SK Hynix"),
            ("MTA", "Micron"), ("MTC", "Micron"),
            ("LD4", "Lexar"), ("LD5", "Lexar"),
            ("SP0", "Silicon Power"),
        ];
        foreach (var (pre, name) in map) if (p.StartsWith(pre, StringComparison.Ordinal)) return name;
        return null;
    }

    internal static IEnumerable<(string, double)> Values(IEnumerable<Prof> profs) =>
        profs.SelectMany(p => new[] { ($"{KeyPrefix}{p.Name} tCK", p.TckNs), ($"{KeyPrefix}{p.Name} tAA", p.TaaNs),
                                      ($"{KeyPrefix}{p.Name} tRCD", p.TrcdNs), ($"{KeyPrefix}{p.Name} tRP", p.TrpNs), ($"{KeyPrefix}{p.Name} tRAS", p.TrasNs) })
             .Where(v => v.Item2 > 0);

    /// <summary>Al revés: perfiles a partir de los valores publicados por el servicio.</summary>
    internal static IEnumerable<Prof> FromValues(IReadOnlyDictionary<string, double> d)
    {
        foreach (var kv in d)
        {
            if (!kv.Key.StartsWith(KeyPrefix, StringComparison.Ordinal) || !kv.Key.EndsWith(" tCK", StringComparison.Ordinal)) continue;
            var name = kv.Key[KeyPrefix.Length..^4];
            double Opt(string t) => d.TryGetValue($"{KeyPrefix}{name} {t}", out var v) ? v : 0;
            if (d.TryGetValue($"{KeyPrefix}{name} tAA", out var taa) && Valid(kv.Value, taa))
                yield return Extra(new Prof(name, kv.Value, taa), Opt("tRCD"), Opt("tRP"), Opt("tRAS"));
        }
    }

    /// <summary>tCK entre 0,2 y 0,5 ns (DDR5-4000 a 10000) y tAA entre 8 y 25 ns: lo demás es basura o una ranura vacía.</summary>
    internal static bool Valid(double tckNs, double taaNs) => tckNs is >= 0.2 and <= 0.5 && taaNs is >= 8 and <= 25;

    /// <summary>Añade tRCD, tRP y tRAS si son creíbles (tRCD y tRP como tAA, 8 a 25 ns; tRAS 20 a 60 ns); si no, quedan en 0 (N/D).</summary>
    static Prof Extra(Prof p, double trcd, double trp, double tras) => p with
    {
        TrcdNs = trcd is >= 8 and <= 25 ? trcd : 0,
        TrpNs = trp is >= 8 and <= 25 ? trp : 0,
        TrasNs = tras is >= 20 and <= 60 ? tras : 0,
    };

    /// <summary>Decodifica con una función que devuelve el byte del SPD en una dirección.</summary>
    internal static Prof[] Decode(Func<ushort, byte> at)
    {
        var list = new List<Prof>();
        ushort U16(int a) => (ushort)(at((ushort)a) | at((ushort)(a + 1)) << 8);
        void Add(string name, int tck, int taa)
        {
            var (c, a) = (U16(tck) / 1000.0, U16(taa) / 1000.0);
            if (Valid(c, a) && !list.Any(p => p.TckNs == c && p.TaaNs == a && p.Name[..3] == name[..3]))
                list.Add(Extra(new Prof(name, c, a), U16(taa + 2) / 1000.0, U16(taa + 4) / 1000.0, U16(taa + 6) / 1000.0));
        }
        if (at(832) == 'E' && at(833) == 'X' && at(834) == 'P' && at(835) == 'O')
            for (var i = 0; i < 2; i++) Add($"EXPO {i + 1}", 842 + 40 * i + 4, 842 + 40 * i + 6);
        if (at(640) == 0x0C && at(641) == 0x4A)
            for (var i = 0; i < 2; i++) Add($"XMP {i + 1}", 704 + 64 * i + 5, 704 + 64 * i + 13);
        return list.ToArray();
    }

    /// <summary>
    /// El lector SPD del módulo, que la librería de sensores no expone: DimmMemory._thermalSensor (SpdThermalSensor)
    /// guarda el accesor DDR5 del módulo. Solo DDR5 (en DDR4 los perfiles están en otro sitio y con otra codificación).
    /// </summary>
    static Func<ushort, byte>? Accessor(IHardware dimm)
    {
        const BindingFlags F = BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public;
        var sensor = dimm.GetType().GetField("_thermalSensor", F)?.GetValue(dimm);
        if (sensor is null) return null;
        var acc = sensor.GetType().GetFields(F).Select(f => f.GetValue(sensor)).FirstOrDefault(v => v is RAMSPDToolkit.SPD.DDR5Accessor);
        return acc is RAMSPDToolkit.SPD.DDR5Accessor ddr5 ? a => ddr5.At(a) : null;
    }
}
