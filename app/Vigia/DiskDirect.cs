using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

namespace Vigia;

/// <summary>
/// Salud de cada disco preguntada directamente a Windows, sin servicio, sin driver y sin permisos de administrador:
/// IOCTL_STORAGE_QUERY_PROPERTY con StorageDeviceProtocolSpecificProperty, la vía documentada por Microsoft
/// («Working with NVMe drives»). NVMe: registro de salud (log 02h) e Identify Controller (temperatura de aviso).
/// SATA: registro «Device Statistics» (log 04h, páginas 1, 5 y 7) del estándar ATA (ACS).
/// El disco se abre con acceso 0 (solo consultas): no se lee ni se escribe ningún sector.
/// Se pregunta por número de disco (\\.\PhysicalDriveN), así que dos discos del mismo modelo no se confunden.
/// </summary>
static class DiskDirect
{
    internal sealed record Reading(
        double? Temp, double? WarnTemp, double? LifePct, double? Spare, double? SpareThreshold,
        double? Hours, double? Cycles, double? WrittenTb, double? ReadTb,
        int? CriticalWarning, long? MediaErrors, long? SectorsWritten, long? SectorsRead)
    {
        internal bool Any => Temp is not null || LifePct is not null || Hours is not null || Cycles is not null
                             || WrittenTb is not null || SectorsWritten is not null || CriticalWarning is not null;
    }

    const uint IoctlStorageQueryProperty = 0x2D1400;
    const int StorageDeviceProtocolSpecificProperty = 50;
    const int ProtocolTypeAta = 2, ProtocolTypeNvme = 3;
    const int DataTypeIdentify = 1, DataTypeLogPage = 2;
    const int QueryHeader = 8;          // STORAGE_PROPERTY_QUERY hasta AdditionalParameters
    const int ProtocolData = 40;        // STORAGE_PROTOCOL_SPECIFIC_DATA (10 DWORD)

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern SafeFileHandle CreateFile(string name, uint access, uint share, IntPtr sec, uint disposition, uint flags, IntPtr template);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool DeviceIoControl(SafeFileHandle h, uint code, byte[] inBuf, int inLen, byte[] outBuf, int outLen, out int returned, IntPtr overlapped);

    /// <summary>Lectura de un disco por su número. bus = "NVMe" o "SATA"/"ATA"; cualquier otro (USB, RAID…) no se pregunta.
    /// null si no se pudo abrir o el disco no contesta.</summary>
    internal static Reading? Read(int number, string bus)
    {
        if (number < 0 || number > 255 || bus is not ("NVMe" or "SATA" or "ATA")) return null;
        try
        {
            using var h = CreateFile(@"\\.\PhysicalDrive" + number, 0, 3 /* lectura y escritura compartidas */, IntPtr.Zero, 3 /* OPEN_EXISTING */, 0, IntPtr.Zero);
            if (h.IsInvalid) return null;
            if (bus == "NVMe")
            {
                var log = Query(h, ProtocolTypeNvme, DataTypeLogPage, 2, 0, 512);
                if (log is null) return null;
                var id = Query(h, ProtocolTypeNvme, DataTypeIdentify, 1, 0, 4096);
                return ParseNvme(log, id);
            }
            if (bus is "SATA" or "ATA")
            {
                var p1 = Query(h, ProtocolTypeAta, DataTypeLogPage, 4, 1, 512);
                var p5 = Query(h, ProtocolTypeAta, DataTypeLogPage, 4, 5, 512);
                var p7 = Query(h, ProtocolTypeAta, DataTypeLogPage, 4, 7, 512);
                var r = ParseAta(p1, p5, p7);
                return r.Any ? r : null;
            }
        }
        catch { }
        return null;
    }

    static byte[]? Query(SafeFileHandle h, int protocol, int dataType, int value, int subValue, int length)
    {
        var buf = new byte[QueryHeader + ProtocolData + length];
        BitConverter.GetBytes(StorageDeviceProtocolSpecificProperty).CopyTo(buf, 0);   // QueryType 0 = PropertyStandardQuery
        var o = QueryHeader;
        BitConverter.GetBytes(protocol).CopyTo(buf, o);
        BitConverter.GetBytes(dataType).CopyTo(buf, o + 4);
        BitConverter.GetBytes(value).CopyTo(buf, o + 8);
        BitConverter.GetBytes(subValue).CopyTo(buf, o + 12);
        BitConverter.GetBytes(ProtocolData).CopyTo(buf, o + 16);   // los datos van justo después de esta estructura
        BitConverter.GetBytes(length).CopyTo(buf, o + 20);
        if (!DeviceIoControl(h, IoctlStorageQueryProperty, buf, buf.Length, buf, buf.Length, out var got, IntPtr.Zero)) return null;
        return Payload(buf, got, length);
    }

    /// <summary>Saca los datos de la respuesta (STORAGE_PROTOCOL_DATA_DESCRIPTOR: Version, Size y la estructura de protocolo,
    /// cuyo ProtocolDataOffset cuenta desde el inicio de esa estructura). Cualquier tamaño o posición fuera del búfer = null.</summary>
    internal static byte[]? Payload(byte[] buf, int returned, int want)
    {
        if (returned < QueryHeader + ProtocolData || returned > buf.Length) return null;
        var off = BitConverter.ToInt32(buf, QueryHeader + 16);
        var len = BitConverter.ToInt32(buf, QueryHeader + 20);
        if (off < ProtocolData || len < want) return null;
        var start = (long)QueryHeader + off;
        if (start + want > returned) return null;
        return buf.AsSpan((int)start, want).ToArray();
    }

    /// <summary>Registro de salud NVMe (NVMe Base Specification, «SMART / Health Information», log 02h, 512 bytes) y,
    /// si llegó, Identify Controller (WCTEMP en los bytes 266-267, en kelvin).</summary>
    internal static Reading? ParseNvme(byte[] log, byte[]? identify)
    {
        if (log.Length < 512) return null;
        double? temp = Kelvin(BitConverter.ToUInt16(log, 1));
        int spare = log[3], spareTh = log[4], used = log[5];
        var units = (R: BitConverter.ToUInt64(log, 32), W: BitConverter.ToUInt64(log, 48));
        var cycles = BitConverter.ToUInt64(log, 112);
        var hours = BitConverter.ToUInt64(log, 128);
        var media = BitConverter.ToUInt64(log, 160);
        double? warn = identify is { Length: >= 268 } ? Kelvin(BitConverter.ToUInt16(identify, 266)) : null;
        // Un disco que no contesta deja el registro entero a cero: eso no es «0 horas y 100 % de vida».
        if (temp is null && hours == 0 && cycles == 0 && units.W == 0 && spare == 0) return null;
        return new Reading(
            temp, warn,
            Math.Max(0, 100 - used),                                     // Percentage Used puede pasar de 100 (llega a 255)
            spare <= 100 ? spare : null, spareTh <= 100 ? spareTh : null,
            hours > 0 ? hours : null, cycles > 0 ? cycles : null,
            Tb(units.W), Tb(units.R),                                     // 1 unidad = 1000 sectores de 512 bytes
            log[0], media <= long.MaxValue ? (long)media : null, null, null);
    }

    static double? Kelvin(ushort k) => k > 273 && k < 273 + 150 ? k - 273 : null;
    static double? Tb(ulong units) => units > 0 && units < ulong.MaxValue / 512000 ? Math.Round(units * 512000.0 / 1e12, 2) : null;

    /// <summary>
    /// «Device Statistics» de ATA (ACS-4, log 04h). Cada dato es un qword: bit 63 = lo soporta, bit 62 = valor válido,
    /// valor en los bits 0-47. La primera qword de la página repite su número (bits 16-23): si no coincide se descarta.
    /// Página 1: encendidos (08h), horas (10h), sectores escritos (18h) y leídos (28h). Página 5: temperatura actual (08h).
    /// Página 7 (SSD): «Percentage Used Endurance Indicator» (08h).
    /// </summary>
    internal static Reading ParseAta(byte[]? p1, byte[]? p5, byte[]? p7)
    {
        p1 = Page(p1, 1); p5 = Page(p5, 5); p7 = Page(p7, 7);
        var cycles = Stat(p1, 0x08); var hours = Stat(p1, 0x10); var wr = Stat(p1, 0x18); var rd = Stat(p1, 0x28);
        double? temp = Stat(p5, 0x08) is long t && (sbyte)(t & 0xFF) is var c && c > 0 && c < 150 ? c : null;
        double? life = Stat(p7, 0x08) is long u ? Math.Max(0, 100 - (int)(u & 0xFF)) : null;
        return new Reading(temp, null, life, null, null,
            hours is > 0 ? hours : null, cycles is > 0 ? cycles : null, null, null,
            null, null, wr is > 0 ? wr : null, rd is > 0 ? rd : null);
    }

    static byte[]? Page(byte[]? p, int number) =>
        p is { Length: >= 512 } && ((BitConverter.ToUInt64(p, 0) >> 16) & 0xFF) == (ulong)number ? p : null;

    static long? Stat(byte[]? p, int offset)
    {
        if (p is null || offset + 8 > p.Length) return null;
        var q = BitConverter.ToUInt64(p, offset);
        const ulong supported = 1UL << 63, valid = 1UL << 62;
        return (q & supported) != 0 && (q & valid) != 0 ? (long)(q & 0xFFFFFFFFFFFFUL) : null;
    }

    /// <summary>Avisos que da el propio disco NVMe (Critical Warning) y errores sin corregir. El bit 0 (reserva baja) no se
    /// repite: ya lo cubre la comparación de reserva con su umbral.</summary>
    internal static List<(string Text, string Level)> Issues(Reading r)
    {
        var l = new List<(string, string)>();
        if (r.CriticalWarning is int w)
        {
            if ((w & 0x02) != 0) l.Add(("El propio disco avisa de temperatura fuera de lo normal.", "warn"));
            if ((w & 0x04) != 0) l.Add(("El propio disco avisa de que su fiabilidad bajó por errores internos. Copia lo importante.", "bad"));
            if ((w & 0x08) != 0) l.Add(("El disco se puso en solo lectura para proteger los datos. Copia lo importante.", "bad"));
            if ((w & 0x10) != 0) l.Add(("Falló la protección de la memoria interna del disco.", "warn"));
        }
        if (r.MediaErrors is > 0) l.Add(($"Errores de datos que el disco no pudo corregir: {r.MediaErrors}.", "warn"));
        return l;
    }

    internal static string SelfTest()
    {
        var res = new List<string>();
        void Check(bool ok, string what) => res.Add($"{(ok ? "OK" : "FAIL")} discos sin servicio: {what}");

        // NVMe como el Crucial T500 del PC del dueño: 45 °C, reserva 100/10 %, 5 % usado, 5159 h, 0 errores.
        var log = new byte[512];
        BitConverter.GetBytes((ushort)318).CopyTo(log, 1); log[3] = 100; log[4] = 10; log[5] = 5;
        BitConverter.GetBytes(79_830_000UL).CopyTo(log, 48);   // 40 873 GB escritos
        BitConverter.GetBytes(30_000_000UL).CopyTo(log, 32);
        BitConverter.GetBytes(1200UL).CopyTo(log, 112); BitConverter.GetBytes(5159UL).CopyTo(log, 128);
        var id = new byte[4096]; BitConverter.GetBytes((ushort)(273 + 84)).CopyTo(id, 266);
        var n = ParseNvme(log, id);
        Check(n is { Temp: 45, WarnTemp: 84, LifePct: 95, Spare: 100, SpareThreshold: 10, Hours: 5159, Cycles: 1200, CriticalWarning: 0, MediaErrors: 0 },
              "NVMe: temperatura, aviso, vida, reserva, horas y encendidos");
        Check(n?.WrittenTb == 40.87 && n?.ReadTb == 15.36, $"NVMe: TB escritos y leídos (unidades de 512 000 bytes) -> {n?.WrittenTb}/{n?.ReadTb}");
        Check(n is not null && Issues(n).Count == 0, "NVMe sano: ningún aviso");
        log[5] = 255; Check(ParseNvme(log, null)?.LifePct == 0, "NVMe: «usado» por encima de 100 da 0 % de vida, no negativo");
        log[5] = 5;
        Check(ParseNvme(log, null)?.WarnTemp is null, "NVMe sin Identify: aviso de temperatura N/D");
        Check(ParseNvme(new byte[512], id) is null, "NVMe que contesta todo a cero: sin lectura (no «0 horas»)");
        Check(ParseNvme(new byte[100], null) is null, "NVMe: registro corto se descarta");
        var hot = (byte[])log.Clone(); BitConverter.GetBytes((ushort)0).CopyTo(hot, 1);
        Check(ParseNvme(hot, null)?.Temp is null, "NVMe: temperatura 0 K = N/D, no -273 °C");
        var bad = (byte[])log.Clone(); bad[0] = 0x0E; BitConverter.GetBytes(3UL).CopyTo(bad, 160);
        var bi = Issues(ParseNvme(bad, null)!);
        Check(bi.Count == 4 && bi.Count(x => x.Level == "bad") == 2 && bi.Any(x => x.Text.Contains(": 3.")),
              "NVMe con aviso crítico (temperatura, fiabilidad, solo lectura) y 3 errores sin corregir");
        var spareOnly = (byte[])log.Clone(); spareOnly[0] = 0x01;
        Check(Issues(ParseNvme(spareOnly, null)!).Count == 0, "NVMe: el aviso de reserva baja no se repite (ya lo da la reserva)");

        // SATA como el Seagate del dueño: 2528 encendidos, 10 515 h, 38 °C.
        static byte[] Pg(int number, params (int Off, ulong Val, bool Ok)[] stats)
        {
            var p = new byte[512];
            BitConverter.GetBytes(((ulong)number << 16) | 1).CopyTo(p, 0);
            foreach (var (o, v, ok) in stats) BitConverter.GetBytes(v | (ok ? (3UL << 62) : (1UL << 63))).CopyTo(p, o);
            return p;
        }
        var a = ParseAta(Pg(1, (0x08, 2528, true), (0x10, 10515, true), (0x18, 9_000_000_000, true), (0x28, 0, false)),
                         Pg(5, (0x08, 38, true)), null);
        Check(a is { Cycles: 2528, Hours: 10515, Temp: 38, LifePct: null, SectorsWritten: 9_000_000_000, SectorsRead: null },
              "SATA: encendidos, horas, temperatura y sectores escritos; dato sin «válido» = N/D");
        Check(ParseAta(Pg(5, (0x08, 38, true)), Pg(1, (0x10, 10515, true)), null) is { Temp: null, Hours: null },
              "SATA: página que no es la pedida se descarta");
        Check(ParseAta(null, Pg(5, (0x08, 0xF6, true)), null).Temp is null, "SATA: temperatura negativa o imposible = N/D");
        Check(ParseAta(null, null, Pg(7, (0x08, 12, true))).LifePct == 88, "SATA SSD: 12 % usado = 88 % de vida");
        Check(!ParseAta(null, null, null).Any, "SATA sin estadísticas: sin lectura");

        // Respuesta de Windows: la posición de los datos viene en la propia respuesta.
        var buf = new byte[QueryHeader + ProtocolData + 512];
        BitConverter.GetBytes(ProtocolData).CopyTo(buf, QueryHeader + 16); BitConverter.GetBytes(512).CopyTo(buf, QueryHeader + 20);
        buf[QueryHeader + ProtocolData] = 0xAB;
        Check(Payload(buf, buf.Length, 512) is { } pl && pl[0] == 0xAB, "respuesta: datos tras la estructura de protocolo");
        Check(Payload(buf, buf.Length - 1, 512) is null, "respuesta: Windows devolvió menos bytes de los necesarios = N/D");
        BitConverter.GetBytes(int.MaxValue).CopyTo(buf, QueryHeader + 16);
        Check(Payload(buf, buf.Length, 512) is null, "respuesta: posición fuera del búfer = N/D (sin desbordar)");
        BitConverter.GetBytes(ProtocolData).CopyTo(buf, QueryHeader + 16); BitConverter.GetBytes(100).CopyTo(buf, QueryHeader + 20);
        Check(Payload(buf, buf.Length, 512) is null, "respuesta: menos datos de los pedidos = N/D");
        Check(Read(-1, "NVMe") is null && Read(0, "USB") is null, "número de disco imposible o bus no soportado: no se pregunta");
        return string.Join(Environment.NewLine, res);
    }
}
