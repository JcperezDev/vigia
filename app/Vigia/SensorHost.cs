using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Text.Json;
using LibreHardwareMonitor.Hardware;

namespace Vigia;

/// <summary>
/// «Sensores de Vigia»: servicio de Windows de solo lectura que instala Puente. Corre como SYSTEM desde la carpeta
/// protegida de Archivos de programa, lee los grados del procesador (con el driver oficial PawnIO, que exige permisos)
/// y los deja en una memoria compartida que los demás procesos solo pueden leer. No escucha órdenes: no hay tubería ni
/// puerto. Lo único que lee de fuera son tres valores de «Liberar sola» en los ajustes de quien tiene Vigia abierta
/// (acotados), para soltar la caché de memoria sin pedir UAC. Así Vigia puede correr sin administrador.
/// Solo trabaja mientras hay una ventana de Vigia abierta; sin Vigia abierta no toca el hardware.
/// </summary>
public static class SensorHost
{
    public const string ServiceName = Canal.Dev ? "VigiaSensoresDev" : "VigiaSensores";
    /// <summary>¿Esta compilación usa el servicio? La versión pública lo trae desde 0.21.1 (docs/informes/SENSOR_SERVICE_AUDIT.md).</summary>
#if SENSOR_SERVICE
    public static readonly bool Enabled = true;
#else
    public static readonly bool Enabled = false;
#endif
    public const string MapName = Canal.Dev ? @"Global\VigiaSensoresDev" : @"Global\VigiaSensores";
    const string TestPrefix = @"Local\VigiaSensoresTest";
    const uint Magic = 0x31534756;            // "VGS1"
    const int Ver = 2, Size = 16384, Head = 40, MaxBlob = Size - Head, MaxHw = 16, MaxSensors = 96;
    // 0 magic u32 · 4 versión i32 · 8 secuencia i64 (impar = escribiendo) · 16 hora UTC (FILETIME) i64 · 24 grados double (NaN = sin dato)
    // · 32 largo i32 del bloque · 40 bloque JSON UTF-8: {"mem":{módulo:{"Tipo|Sensor":valor}},"sto":{disco:{…}}}
    // (SPD de la RAM y SMART de los discos: sin permisos Windows tampoco deja leerlos). Solo números; el lector lo valida todo.
    static readonly TimeSpan Fresh = TimeSpan.FromSeconds(15);

    public enum Share { Ok, Missing, Untrusted, Stale, NoValue, Waking }

    /// <summary>Sensores de RAM y discos publicados por el servicio: hardware -> "Tipo|Sensor" -> valor.</summary>
    public sealed record Sensors(Dictionary<string, Dictionary<string, double>> Mem, Dictionary<string, Dictionary<string, double>> Sto,
                                 Dictionary<string, Dictionary<string, double>>? Sys = null);

    /// <summary>Nombre que se lee. VIGIA_SENSOR_MAP solo puede apuntar a un nombre de prueba (Local\VigiaSensoresTest…).</summary>
    static string ReadName()
    {
        var env = Environment.GetEnvironmentVariable("VIGIA_SENSOR_MAP");
        return env is not null && env.StartsWith(TestPrefix, StringComparison.Ordinal) ? env : MapName;
    }

    /// <summary>El mapa del otro canal (Vigia ↔ Vigia Dev). Con las dos versiones instaladas los dos servicios
    /// arrancan, pero el hardware solo deja que un proceso abra los sensores: el segundo publica un bloque a cero
    /// y su Monitor se queda en «N/D» aunque el otro los esté leyendo bien. Se lee el del otro canal, que lo crea
    /// el mismo SYSTEM y pasa la misma comprobación de dueño.</summary>
    internal const string AltMapName = Canal.Dev ? @"Global\VigiaSensores" : @"Global\VigiaSensoresDev";

    // ---------------------------------------------------------------- lectura (Vigia sin permisos)

    public static (Share State, double? Temp) ReadCpu() { var (s, t, _) = ReadShared(); return (s, t); }

    internal static (Share, double?) ReadCpu(string name, DateTime now) { var (s, t, _) = ReadShared(name, now); return (s, t); }

    /// <summary>Grados del procesador y, si el servicio los publicó, los sensores de RAM y discos. Si el servicio
    /// de este canal no tiene datos, se mira el del otro canal antes de dar «N/D» por respuesta.</summary>
    public static (Share State, double? Temp, Sensors? Data) ReadShared()
    {
        var name = ReadName();
        var now = DateTime.UtcNow;
        var mine = ReadShared(name, now);
        // Con un nombre de prueba no hay respaldo: las pruebas solo deben ver lo que publican ellas.
        if (mine.Item1 is Share.Ok || !string.Equals(name, MapName, StringComparison.Ordinal)) return mine;
        var other = ReadShared(AltMapName, now);
        return other.Item1 is Share.Ok ? other : mine;
    }

    /// <summary>Con el servicio dormido (Vigia cerrada no lee el hardware) espera a que publique, como mucho <paramref name="max"/>.
    /// Sin servicio, con permisos o si nunca va a llegar (no existe o no es de fiar) vuelve en seguida.</summary>
    public static void WaitFresh(TimeSpan max)
    {
        if (!Enabled) return;
        var until = DateTime.UtcNow + max;
        while (true)
        {
            var (st, _, data) = ReadShared();
            if (st is Share.Missing or Share.Untrusted || (st is Share.Ok or Share.NoValue && data is not null) || DateTime.UtcNow >= until) return;
            Thread.Sleep(250);
        }
    }

    /// <summary>Margen al abrir Vigia: el servicio despierta cada 2 s y abrir los sensores tarda unos segundos más.
    /// Mientras tanto un dato viejo es normal y no se pide «Reparar».</summary>
    public static readonly TimeSpan WakeGrace = TimeSpan.FromSeconds(20);

    internal static (Share, double?, Sensors?) ReadShared(string name, DateTime now)
    {
        var h = OpenFileMappingW(FILE_MAP_READ | READ_CONTROL, false, name);
        if (h == IntPtr.Zero) return (Share.Missing, null, null);
        try
        {
            // Solo vale si lo creó SYSTEM o Administradores. Un usuario normal puede llegar a crear el nombre (probado en
            // la VM con el servicio parado), pero su objeto tiene otro dueño y se ignora.
            if (!TrustedOwner(h)) return (Share.Untrusted, null, null);
            var v = MapViewOfFile(h, FILE_MAP_READ, 0, 0, (UIntPtr)Size);
            if (v == IntPtr.Zero) return (Share.Missing, null, null);
            try
            {
                if ((uint)Marshal.ReadInt32(v, 0) != Magic || Marshal.ReadInt32(v, 4) != Ver) return (Share.Untrusted, null, null);
                for (var i = 0; i < 5; i++)
                {
                    var s1 = Marshal.ReadInt64(v, 8);
                    if ((s1 & 1) != 0) { Thread.Sleep(1); continue; }
                    Thread.MemoryBarrier();
                    var ft = Marshal.ReadInt64(v, 16);
                    var t = BitConverter.Int64BitsToDouble(Marshal.ReadInt64(v, 24));
                    var len = Marshal.ReadInt32(v, 32);
                    var blob = len is > 0 and <= MaxBlob ? new byte[len] : Array.Empty<byte>();
                    if (blob.Length > 0) Marshal.Copy(v + Head, blob, 0, blob.Length);
                    Thread.MemoryBarrier();
                    if (Marshal.ReadInt64(v, 8) != s1) continue;
                    DateTime at;
                    try { at = DateTime.FromFileTimeUtc(ft); } catch { return (Share.Stale, null, null); }
                    if (now - at > Fresh || at - now > TimeSpan.FromSeconds(5)) return (Share.Stale, null, null);
                    var data = Parse(blob);
                    return double.IsFinite(t) && t > 1 && t < 150 ? (Share.Ok, Math.Round(t, 2), data) : (Share.NoValue, null, data);
                }
                return (Share.Stale, null, null);
            }
            finally { UnmapViewOfFile(v); }
        }
        finally { CloseHandle(h); }
    }

    /// <summary>Lee el bloque de RAM y discos. Cualquier cosa rara (no es JSON, textos de control, valores no numéricos,
    /// demasiadas entradas) se descarta; nunca lanza.</summary>
    internal static Sensors? Parse(byte[] blob)
    {
        if (blob.Length == 0) return null;
        try
        {
            using var doc = System.Text.Json.JsonDocument.Parse(blob, new System.Text.Json.JsonDocumentOptions { MaxDepth = 4 });
            if (doc.RootElement.ValueKind != System.Text.Json.JsonValueKind.Object) return null;
            return new Sensors(Group(doc.RootElement, "mem"), Group(doc.RootElement, "sto"), Group(doc.RootElement, "sys"));
        }
        catch { return null; }
    }

    static Dictionary<string, Dictionary<string, double>> Group(System.Text.Json.JsonElement root, string key)
    {
        var res = new Dictionary<string, Dictionary<string, double>>(StringComparer.Ordinal);
        if (!root.TryGetProperty(key, out var g) || g.ValueKind != System.Text.Json.JsonValueKind.Object) return res;
        foreach (var hw in g.EnumerateObject())
        {
            if (res.Count >= MaxHw) break;
            if (!Clean(hw.Name) || hw.Value.ValueKind != System.Text.Json.JsonValueKind.Object) continue;
            var d = new Dictionary<string, double>(StringComparer.Ordinal);
            foreach (var s in hw.Value.EnumerateObject())
                if (d.Count < MaxSensors && Clean(s.Name) && s.Value.ValueKind == System.Text.Json.JsonValueKind.Number
                    && s.Value.TryGetDouble(out var x) && double.IsFinite(x)) d[s.Name] = x;
            res[hw.Name] = d;
        }
        return res;
    }

    static bool Clean(string s) => s.Length is > 0 and <= 128 && !s.Any(char.IsControl);

    /// <summary>Arma el bloque que publica el servicio. Si no cabe, va vacío (mejor N/D que medio dato).</summary>
    internal static byte[] Payload(IEnumerable<(string Hw, IEnumerable<(string Key, double Value)> Values)> mem,
                                   IEnumerable<(string Hw, IEnumerable<(string Key, double Value)> Values)> sto,
                                   IEnumerable<(string Hw, IEnumerable<(string Key, double Value)> Values)>? sys = null)
    {
        using var ms = new MemoryStream();
        using (var w = new System.Text.Json.Utf8JsonWriter(ms))
        {
            w.WriteStartObject();
            foreach (var (name, items) in new[] { ("mem", mem), ("sto", sto), ("sys", sys ?? []) })
            {
                w.WriteStartObject(name);
                var seen = new HashSet<string>(StringComparer.Ordinal);
                foreach (var (hw, vals) in items.Take(MaxHw))
                {
                    if (!Clean(hw) || !seen.Add(hw)) continue;
                    w.WriteStartObject(hw);
                    var keys = new HashSet<string>(StringComparer.Ordinal);
                    foreach (var (k, x) in vals)
                        if (keys.Count < MaxSensors && Clean(k) && double.IsFinite(x) && keys.Add(k)) w.WriteNumber(k, Math.Round(x, 3));
                    w.WriteEndObject();
                }
                w.WriteEndObject();
            }
            w.WriteEndObject();
        }
        return ms.Length <= MaxBlob ? ms.ToArray() : Array.Empty<byte>();
    }

    /// <summary>Lo que se publica de cada módulo de RAM (CL de fábrica, perfiles EXPO/XMP y grados) y de cada disco (todo su SMART).</summary>
    static byte[] Payload(IEnumerable<IHardware> hw, Dictionary<string, double>? boot = null)
    {
        static IEnumerable<(string, double)> Vals(IHardware h, Func<ISensor, bool> keep) =>
            h.Sensors.Where(s => s.Value is float f && !float.IsNaN(f) && keep(s)).Select(s => ($"{s.SensorType}|{s.Name}", (double)s.Value!.Value));
        var list = hw.ToList();
        var mem = list.Where(h => h.HardwareType == HardwareType.Memory && h.Sensors.Any(s => s.SensorType == SensorType.Timing))
                      .Select(h => (h.Name, Vals(h, s => s.SensorType == SensorType.Temperature || s.Name is "tAA (CAS Latency Time)" or "tCKAVGmin (Minimum Cycle Time)")
                                    .Concat(SpdProfile.Values(h))));
        var sto = list.Where(h => h.HardwareType == HardwareType.Storage).Select(h => (h.Name, Vals(h, _ => true).Concat(Smart(h))));
        if (!list.Any(h => h.HardwareType == HardwareType.Storage) && DiskGuard.Protected())
            sto = DiskGuard.Read().Select(kv => (kv.Key, kv.Value.Select(x => (x.Key, x.Value))));
        return Payload(mem, sto, boot is null ? null : new[] { ("boot", boot.Select(kv => (kv.Key, kv.Value))) });
    }

    /// <summary>Atributos SMART ATA que mira «Salud de discos» (valor bruto, 32 bits bajos). Sin permisos Windows no los da.</summary>
    static IEnumerable<(string, double)> Smart(IHardware h)
    {
        // En NVMe la librería numera sus campos con IDs propios que chocan con los de ATA (p. ej. «5» = % usado): no se publican.
        if (h is not LibreHardwareMonitor.Hardware.Storage.StorageDevice sd || sd.Storage is null || sd.Storage.IsNVMe) return [];
        try
        {
            return sd.Attributes.Where(a => a is not null && Health.SmartIds.Contains(a.Id))
                     .Select(a => ($"Smart|{a.Id}", (double)Health.SmartRaw(a.Id, a.Attribute.Attribute.RawValueULong))).ToList();
        }
        catch { return []; }
    }

    static bool TrustedOwner(IntPtr h) => Owner(h) is { } sid
        && (sid.IsWellKnown(WellKnownSidType.LocalSystemSid) || sid.IsWellKnown(WellKnownSidType.BuiltinAdministratorsSid));

    static SecurityIdentifier? Owner(IntPtr h)
    {
        if (GetSecurityInfo(h, 6 /*SE_KERNEL_OBJECT*/, 1 /*OWNER*/, out var owner, out _, out _, out _, out var sd) != 0) return null;
        try { return new SecurityIdentifier(owner); }
        catch { return null; }
        finally { LocalFree(sd); }
    }

    /// <summary>Texto para Monitor cuando no hay grados y Vigia no tiene permisos.</summary>
    public static string? Explain(Share s) => s switch
    {
        Share.Missing => "Sensores de Vigia no está activo, así que no se ven los grados del procesador. Usa «Reparar», abajo a la izquierda.",
        Share.Stale => "Sensores de Vigia no está respondiendo. Si sigue así, usa «Reparar», abajo a la izquierda.",
        Share.Waking => "Leyendo sensores…",
        Share.Untrusted => "Se ignoró una fuente de sensores que no es de Vigia.",
        Share.NoValue => "Sensores de Vigia está activo, pero este procesador no entrega una temperatura válida.",
        _ => null,
    };

    // ---------------------------------------------------------------- escritura (servicio)

    sealed class Publisher : IDisposable
    {
        readonly IntPtr _h, _v;
        long _seq;
        public Publisher(IntPtr h, IntPtr v)
        {
            _h = h; _v = v;
            _seq = Marshal.ReadInt64(_v, 8);   // reutilizada: sigue la secuencia (par = dato completo) para no confundir a un lector
            if ((_seq & 1) != 0) _seq++;
            Marshal.WriteInt32(_v, 0, (int)Magic); Marshal.WriteInt32(_v, 4, Ver);
        }

        public void Write(double? temp, DateTime utc) => Write(temp, Array.Empty<byte>(), utc);

        public void Write(double? temp, byte[] blob, DateTime utc)
        {
            if (blob.Length > MaxBlob) blob = Array.Empty<byte>();
            Marshal.WriteInt64(_v, 8, ++_seq);   // impar: escribiendo
            Thread.MemoryBarrier();
            Marshal.WriteInt64(_v, 16, utc.ToFileTimeUtc());
            Marshal.WriteInt64(_v, 24, BitConverter.DoubleToInt64Bits(temp ?? double.NaN));
            Marshal.WriteInt32(_v, 32, blob.Length);
            if (blob.Length > 0) Marshal.Copy(blob, 0, _v + Head, blob.Length);
            Thread.MemoryBarrier();
            Marshal.WriteInt64(_v, 8, ++_seq);
        }

        public void Dispose() { UnmapViewOfFile(_v); CloseHandle(_h); }
    }

    /// <summary>Crea la memoria compartida: escribe solo SYSTEM; leen Administradores y usuarios autenticados.
    /// Si el nombre ya existía se reutiliza solo si su dueño es el mismo que pondría este proceso (la dejó la copia
    /// anterior y un lector la mantenía abierta); con otro dueño se rechaza.</summary>
    static Publisher? Create(string name, out string? error)
    {
        error = null;
        var system = WindowsIdentity.GetCurrent().IsSystem;
        var owner = system ? "SY" : "BA";
        if (!ConvertStringSecurityDescriptorToSecurityDescriptorW($"O:{owner}D:P(A;;GA;;;SY)(A;;GR;;;BA)(A;;GR;;;AU)", 1, out var sd, IntPtr.Zero))
        { error = "permisos: " + Marshal.GetLastWin32Error(); return null; }
        try
        {
            var sa = new SECURITY_ATTRIBUTES { nLength = Marshal.SizeOf<SECURITY_ATTRIBUTES>(), lpSecurityDescriptor = sd };
            var h = CreateFileMappingW(new IntPtr(-1), ref sa, 0x04 /*PAGE_READWRITE*/, 0, Size, name);
            var err = Marshal.GetLastWin32Error();
            if (h == IntPtr.Zero) { error = "crear: " + err; return null; }
            if (err == 183 /*ERROR_ALREADY_EXISTS*/ && Owner(h)?.IsWellKnown(system ? WellKnownSidType.LocalSystemSid : WellKnownSidType.BuiltinAdministratorsSid) != true)
            { CloseHandle(h); error = "el nombre ya existía con otro dueño"; return null; }
            var v = MapViewOfFile(h, 0x02 /*FILE_MAP_WRITE*/, 0, 0, (UIntPtr)Size);
            if (v == IntPtr.Zero) { error = "mapear: " + Marshal.GetLastWin32Error(); CloseHandle(h); return null; }
            return new Publisher(h, v);
        }
        finally { LocalFree(sd); }
    }

    /// <summary>¿Hay una Vigia de esta instalación abierta? Un proceso que solo se llame «Vigia» desde otra carpeta no cuenta.</summary>
    static bool VigiaOpen() => VigiaOpen(out _);

    // La Vigia encontrada se recuerda con un identificador abierto: mientras siga viva no se recorre la lista de procesos
    // ni sus módulos cada 2 s (eso era lo que más gastaba el servicio en reposo). El identificador impide que otro
    // proceso herede su número.
    static Microsoft.Win32.SafeHandles.SafeProcessHandle? _open;
    static int _openPid;
    internal static int Scans;   // veces que se recorrió la lista de procesos (para la prueba)

    [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(Microsoft.Win32.SafeHandles.SafeProcessHandle h, uint ms);
    [DllImport("kernel32.dll", EntryPoint = "OpenProcess", SetLastError = true)]
    static extern Microsoft.Win32.SafeHandles.SafeProcessHandle OpenProcessSafe(uint access, bool inherit, int pid);

    /// <summary>¿Sigue vivo el proceso de ese identificador? Uno nulo, cerrado o inválido cuenta como cerrado.</summary>
    internal static bool StillOpen(Microsoft.Win32.SafeHandles.SafeProcessHandle? h)
        => h is { IsInvalid: false, IsClosed: false } && WaitForSingleObject(h, 0) == 0x102 /* WAIT_TIMEOUT: sigue corriendo */;

    static bool VigiaOpen(out int pid)
    {
        if (StillOpen(_open)) { pid = _openPid; return true; }
        _open?.Dispose(); _open = null; _openPid = 0;
        if (!FindVigia(out pid)) return false;
        var h = OpenProcessSafe(0x00100000 /* SYNCHRONIZE */, false, pid);
        if (!h.IsInvalid) { _open = h; _openPid = pid; } else h.Dispose();
        return true;
    }

    static bool FindVigia(out int pid)
    {
        Scans++;
        pid = 0;
        var me = Environment.ProcessId;
        var root = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..")).TrimEnd('\\') + "\\";
        var all = Process.GetProcessesByName("Vigia");
        try
        {
            foreach (var p in all)
            {
                if (p.Id == me) continue;
                var exe = ImagePath(p.Id);   // sin recorrer los módulos (MainModule): medido, 5 → 3 ms por búsqueda
                if (exe is not null && exe.StartsWith(root, StringComparison.OrdinalIgnoreCase)) { pid = p.Id; return true; }
            }
            return false;
        }
        finally { foreach (var p in all) p.Dispose(); }
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool QueryFullProcessImageNameW(IntPtr h, int flags, char[] path, ref int size);

    internal static string? ImagePath(int pid)
    {
        var h = OpenProcess(0x1000 /* QUERY_LIMITED_INFORMATION */, false, pid);
        if (h == IntPtr.Zero) return null;
        try { var b = new char[1024]; int n = b.Length; return QueryFullProcessImageNameW(h, 0, b, ref n) ? new string(b, 0, n) : null; }
        finally { CloseHandle(h); }
    }

    /// <summary>Qué piezas se abren. Con un juego conocido abierto, solo el procesador: abrir la RAM (buscar sus módulos por
    /// SMBus) y los discos es lo que más gasta (medido como admin: todo ≈ 590 ms de CPU en frío, solo CPU ≈ 120 ms), y se
    /// deja para cuando se cierre el juego.</summary>
    internal static Computer NewComputer(bool diskBlocked, bool game)
        => new() { IsCpuEnabled = true, IsMemoryEnabled = !game, IsStorageEnabled = !game && !diskBlocked };

    /// <summary>Bucle del servicio. Sin una ventana de Vigia abierta no lee el hardware.</summary>
    static int Loop(string name, WaitHandle stop, TimeSpan? limit, bool always, Action? ready = null)
    {
        Publisher? made = null; string? error = null;
        for (var i = 0; i < 5 && made is null; i++)
            if ((made = Create(name, out error)) is null && stop.WaitOne(TimeSpan.FromSeconds(2))) break;
        using var pub = made;
        if (pub is null) { Log("no se pudo publicar: " + error); return 5; }
        ready?.Invoke();   // «en marcha» solo cuando ya se puede publicar
        Computer? pc = null;
        var blocked = false;
        byte[] blob = [];
        var slowAt = DateTime.MinValue;
        var misses = 0;
        var lite = false; var liteAt = DateTime.MinValue;   // abierto solo con el procesador porque había un juego
        Dictionary<string, double>? boot = null;   // opciones de arranque (solo lectura); cambian muy poco
        var bootAt = DateTime.MinValue;
        var until = limit is { } l ? DateTime.UtcNow + l : DateTime.MaxValue;
        try
        {
            while (!stop.WaitOne(TimeSpan.FromSeconds(2)) && DateTime.UtcNow < until)
            {
                int pid = 0;
                if (!always && !VigiaOpen(out pid)) { if (pc is not null) { try { pc.Close(); } catch { } pc = null; } blob = []; continue; }
                if (pid != 0) CareTick(pid);
                // Si activan o quitan la protección con Vigia abierta, se reabre la librería con los discos como toque (solo CPU/RAM/discos aquí).
                if (pc is not null && DiskGuard.Protected() != blocked) { try { pc.Close(); } catch { } pc = null; }
                // abierto con juego: cada 30 s se mira si ya se cerró, y entonces se abre completo
                if (pc is not null && lite && DateTime.UtcNow - liteAt >= SlowEvery)
                { liteAt = DateTime.UtcNow; if (!AutoStart.KnownGameRunning()) { try { pc.Close(); } catch { } pc = null; } }
                if (pc is null)
                {
                    // Con «Acceso controlado a carpetas» activo no se abren los discos: se publica lo que da Windows (DiskGuard.Read).
                    blocked = DiskGuard.Protected();
                    lite = AutoStart.KnownGameRunning(); liteAt = DateTime.UtcNow;
                    var c = NewComputer(blocked, lite);
                    try { c.Open(); pc = c; slowAt = DateTime.MinValue; }
                    catch (Exception e) { Log("abrir sensores: " + e.Message); try { c.Close(); } catch { } }
                }
                double? t = null;
                if (pc is not null)
                {
                    // RAM (SPD por SMBus) y discos (SMART) son lecturas lentas y cambian despacio: cada 30 s, como en Monitor.
                    var slow = SlowDue(DateTime.UtcNow, slowAt, () => AutoStart.KnownGameRunning());
                    if (!slow && DateTime.UtcNow - slowAt >= SlowEvery) slowAt = DateTime.UtcNow;   // con juego: se vuelve a mirar en 30 s
                    var all = pc.Hardware.SelectMany(Telemetry.All).ToList();
                    foreach (var h in all)
                        if (h.HardwareType == HardwareType.Cpu) { try { h.Update(); t ??= Telemetry.CpuTemp(h); } catch { } }
                        else if (slow && h.HardwareType is HardwareType.Memory or HardwareType.Storage) { try { h.Update(); } catch { } }
                    if (slow && !lite && DateTime.UtcNow - bootAt >= TimeSpan.FromMinutes(10))   // bcdedit: no con juego { bootAt = DateTime.UtcNow; try { boot = Diagnostics.BootFlags(); } catch { boot = null; } }
                    if (slow) { slowAt = DateTime.UtcNow; try { blob = Payload(all, boot); } catch { blob = []; } }
                }
                pub.Write(t, blob, DateTime.UtcNow);
                // si el driver llegó después de arrancar, LHM hay que reabrirlo para que lo use
                if (t is null && ++misses >= 30 && pc is not null) { try { pc.Close(); } catch { } pc = null; misses = 0; }
                if (t is not null) misses = 0;
            }
        }
        finally { try { pc?.Close(); } catch { } }
        return 0;
    }

    static readonly TimeSpan SlowEvery = TimeSpan.FromSeconds(30);

    /// <summary>¿Toca leer RAM (SMBus) y discos (SMART)? Cada 30 s, pero no con un juego conocido abierto: se quedan los
    /// últimos valores hasta que se cierre. La primera lectura se hace siempre para que haya datos. Solo se pregunta por
    /// el juego cuando ya tocaría leer.</summary>
    internal static bool SlowDue(DateTime now, DateTime slowAt, Func<bool> gameRunning)
        => slowAt == DateTime.MinValue || (now - slowAt >= SlowEvery && !gameRunning());

    // ---------------------------------------------------------------- «Liberar sola»
    // Soltar la caché de memoria pide permisos de administrador. El servicio ya los tiene: así «Liberar sola» funciona
    // nada más instalar, sin el aviso de UAC. No recibe órdenes: lee tres valores de los ajustes de la cuenta que tiene
    // Vigia abierta, los acota y aplica la misma política prudente de siempre (Memory.AutoTick).

    internal sealed record CarePrefs(bool On, int Threshold, int IntervalMin);

    /// <summary>Solo MemAuto, MemAutoThreshold y MemAutoIntervalMin; lo demás se ignora. Sin archivo o roto: lo de fábrica.</summary>
    internal static CarePrefs ParseCare(string? json)
    {
        var d = new Settings();
        bool on = d.MemAuto; int thr = d.MemAutoThreshold, iv = d.MemAutoIntervalMin;
        if (json is { Length: > 0 and < 65536 })
            try
            {
                using var doc = JsonDocument.Parse(json);
                foreach (var pr in doc.RootElement.EnumerateObject())
                    switch (pr.Name.ToLowerInvariant())
                    {
                        case "memauto" when pr.Value.ValueKind is JsonValueKind.True or JsonValueKind.False: on = pr.Value.GetBoolean(); break;
                        case "memautothreshold" when pr.Value.TryGetInt32(out var t): thr = t; break;
                        case "memautointervalmin" when pr.Value.TryGetInt32(out var i): iv = i; break;
                    }
            }
            catch { }
        return new(on, Math.Clamp(thr, 50, 98), Math.Clamp(iv, 1, 120));
    }

    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
    [DllImport("advapi32.dll", SetLastError = true)] static extern bool OpenProcessToken(IntPtr proc, uint access, out IntPtr token);

    /// <summary>settings.json de la cuenta dueña de ese proceso de Vigia (perfil sacado del registro de Windows). Null si no se puede.</summary>
    static string? OwnerSettingsText(int pid)
    {
        IntPtr proc = OpenProcess(0x1000 /* QUERY_LIMITED_INFORMATION */, false, pid), tok = IntPtr.Zero;
        if (proc == IntPtr.Zero) return null;
        try
        {
            if (!OpenProcessToken(proc, 0x0008 /* TOKEN_QUERY */, out tok)) return null;
            using var id = new WindowsIdentity(tok);
            if (id.User is not { } sid) return null;
            using var k = Microsoft.Win32.Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList\" + sid.Value);
            if (k?.GetValue("ProfileImagePath") is not string prof || prof.Length == 0) return null;
            var f = new FileInfo(Path.Combine(Environment.ExpandEnvironmentVariables(prof), "AppData", "Local", Canal.Carpeta, "settings.json"));
            // un enlace o un archivo enorme no se sigue: solo el archivo normal que escribe Vigia
            if (!f.Exists) return "";
            if (f.Attributes.HasFlag(FileAttributes.ReparsePoint) || f.Length >= 65536) return null;
            return File.ReadAllText(f.FullName);
        }
        catch { return null; }
        finally { if (tok != IntPtr.Zero) CloseHandle(tok); CloseHandle(proc); }
    }

    static DateTime _careCheck = DateTime.MinValue;

    static void CareTick(int pid)
    {
        if (DateTime.UtcNow - _careCheck < TimeSpan.FromSeconds(30)) return;
        _careCheck = DateTime.UtcNow;
        try
        {
            if (OwnerSettingsText(pid) is not { } text) return;
            var c = ParseCare(text);
            if (!c.On) return;
            Memory.AutoTick(new Settings { MemAuto = true, MemAutoThreshold = c.Threshold, MemAutoIntervalMin = c.IntervalMin });
        }
        catch (Exception e) { Log("liberar sola: " + e.Message); }
    }

    static void Log(string s)
    {
        try { EventLog.WriteEntry("Application", "Sensores de Vigia: " + s, EventLogEntryType.Warning); } catch { }
    }

    /// <summary>Vigia.exe --sensor-service: solo como SYSTEM y solo desde la carpeta protegida.</summary>
    public static int RunService()
    {
        if (!WindowsIdentity.GetCurrent().IsSystem) return 3;
        if (InstallTrust.Problem(AppContext.BaseDirectory) is { } why) { Log("carpeta sin proteger, no arranco: " + why); return 3; }
        _main = ServiceMain; _handler = Handler;
        var table = new[] { new TableEntry { Name = ServiceName, Proc = _main }, new TableEntry() };
        return StartServiceCtrlDispatcherW(table) ? 0 : 2;
    }

    /// <summary>Prueba sin servicio: Vigia.exe --sensor-publish SEGUNDOS (administrador; nombre Local\VigiaSensoresTest).</summary>
    public static int RunTest(int seconds)
    {
        if (!Elevation.IsAdmin) return 3;
        var name = Environment.GetEnvironmentVariable("VIGIA_SENSOR_MAP") is { } n && n.StartsWith(TestPrefix, StringComparison.Ordinal) ? n : TestPrefix;
        using var stop = new ManualResetEvent(false);
        return Loop(name, stop, TimeSpan.FromSeconds(Math.Clamp(seconds, 1, 300)), always: true);
    }

    static ServiceMainFn? _main;
    static HandlerEx? _handler;
    static IntPtr _status;
    static readonly ManualResetEvent Stop = new(false);

    static void ServiceMain(int argc, IntPtr argv)
    {
        _status = RegisterServiceCtrlHandlerExW(ServiceName, _handler!, IntPtr.Zero);
        if (_status == IntPtr.Zero) return;
        Report(2 /*START_PENDING*/, 0);
        // Curve Optimizer en vivo: solo si pasó la prueba (CpuCurve.AtBoot decide y lo deja anotado). En otro hilo: el servicio no espera.
        new Thread(() => { try { Log("curve: " + CpuCurve.AtBoot()); } catch { } }) { IsBackground = true }.Start();
        var rc = 0;
        try { rc = Loop(MapName, Stop, null, always: false, ready: () => Report(4 /*RUNNING*/, 0)); } catch (Exception e) { Log(e.Message); rc = 1; }
        Report(1 /*STOPPED*/, rc);
    }

    static int Handler(int control, int type, IntPtr data, IntPtr ctx)
    {
        switch (control)
        {
            case 1: case 5: Report(3 /*STOP_PENDING*/, 0); Stop.Set(); return 0;   // parar / apagar
            case 4: return 0;                                                        // interrogar
            default: return 120;                                                     // ERROR_CALL_NOT_IMPLEMENTED
        }
    }

    static void Report(int state, int exit)
    {
        var s = new SERVICE_STATUS
        {
            dwServiceType = 0x10, dwCurrentState = state,
            dwControlsAccepted = state == 4 ? 1 | 4 : 0,
            dwWin32ExitCode = exit == 0 ? 0 : 1066 /*ERROR_SERVICE_SPECIFIC_ERROR*/, dwServiceSpecificExitCode = exit,
            dwWaitHint = state == 3 ? 5000 : state == 2 ? 15000 : 0,
        };
        SetServiceStatus(_status, ref s);
    }

    // ---------------------------------------------------------------- pruebas

    public static string SelfTest()
    {
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        var name = $"{TestPrefix}Self{Environment.ProcessId}";
        Check(ParseCare(null) == new CarePrefs(true, 60, 5) && ParseCare("") == new CarePrefs(true, 60, 5) && ParseCare("{roto") == new CarePrefs(true, 60, 5),
              "liberar sola: sin ajustes guardados viene encendida al 60 % cada 5 min");
        Check(ParseCare("{\"memAuto\":false}").On == false && ParseCare("{\"MemAuto\":true,\"MemAutoThreshold\":75,\"MemAutoIntervalMin\":10}") == new CarePrefs(true, 75, 10),
              "liberar sola: respeta lo que eligió la persona");
        Check(ParseCare("{\"memAutoThreshold\":5,\"memAutoIntervalMin\":0}") == new CarePrefs(true, 50, 1)
              && ParseCare("{\"memAutoThreshold\":500,\"memAutoIntervalMin\":99999,\"memAuto\":\"si\"}") == new CarePrefs(true, 98, 120)
              && ParseCare(new string(' ', 70000)) == new CarePrefs(true, 60, 5),
              "liberar sola: valores fuera de rango se acotan; tipos raros o archivo enorme no cuentan");
        var ten = TimeSpan.FromMinutes(10);
        Check(Memory.AutoWhen(59, 60, ten, 5, false, 0.5, 4) == Memory.AutoDo.Wait && Memory.AutoWhen(90, 60, TimeSpan.FromMinutes(2), 5, false, 0.5, 4) == Memory.AutoDo.Wait,
              "liberar sola: por debajo del umbral o antes del intervalo no hace nada");
        Check(Memory.AutoWhen(90, 60, ten, 5, true, 0.5, 4) == Memory.AutoDo.Skip, "liberar sola: con un juego abierto se salta");
        Check(Memory.AutoWhen(75, 60, ten, 5, false, 6, 4) == Memory.AutoDo.Nothing && Memory.AutoWhen(95, 60, ten, 5, false, 1.5, 0.3) == Memory.AutoDo.Nothing,
              "liberar sola: pasar del 60 % no basta; con 2 GB libres o más, o sin caché que soltar, no toca nada");
        Check(Memory.AutoWhen(95, 60, ten, 5, false, 1.5, 3) == Memory.AutoDo.Free, "liberar sola: menos de 2 GB libres y caché en espera: la suelta");
        Check(ReadCpu(name, DateTime.UtcNow).Item1 == Share.Missing, "sin servicio: «no activo», nunca 0 °C");
        // sin lectura fiable siempre se explica, y empieza por «Temperatura de CPU no disponible» salvo los casos con causa propia
        Check(Telemetry.CpuTempWhy(true, true, false, null) == Telemetry.NoTempAdmin && Telemetry.NoTempAdmin.StartsWith("Temperatura de CPU no disponible"),
            "sin permisos y sin servicio: «Temperatura de CPU no disponible» con el motivo");
        Check(Telemetry.CpuTempWhy(true, true, true, null) == Telemetry.NoTempCpu && Telemetry.CpuTempWhy(false, true, true, null) == Telemetry.NoTempCpu,
            "con permisos pero sin dato válido (o sin procesador detectado): «Temperatura de CPU no disponible»");
        Check(Telemetry.CpuTempWhy(true, false, false, null).Contains("PawnIO"), "sin el driver se dice que falta PawnIO");
        Check(Telemetry.CpuTempWhy(true, true, false, Share.Missing) == Explain(Share.Missing), "con el servicio de laboratorio se dice su estado");
        Check(Telemetry.CpuTempWhy(true, true, false, Share.Ok) == Telemetry.NoTempAdmin, "nunca queda sin explicar");
        // Con permisos el servicio también cuenta: el driver lo tiene abierto él, y quien llega segundo se queda sin
        // grados. Antes se decía «este procesador no entrega una lectura válida», que no era verdad.
        Check(Telemetry.CpuTempWhy(true, true, true, Share.Stale) == Explain(Share.Stale)
           && Telemetry.CpuTempWhy(true, true, true, Share.Missing) == Explain(Share.Missing),
            "con permisos, si el servicio no responde se dice eso y no que el procesador no sirve");
        Check(Telemetry.CpuTempWhy(true, true, true, Share.Ok) == Telemetry.NoTempCpu, "con permisos y el servicio al día: sigue explicado");
        log.Add($"INFO servicio de sensores en esta compilación: {(Enabled ? "sí" : "no")}");
        // Bloque de RAM y discos: ida y vuelta, y todo lo raro se descarta
        IEnumerable<(string, double)> V(params (string, double)[] x) => x;
        var blob = Payload(new[] { ("DIMM #1", V(("Timing|tAA (CAS Latency Time)", 16), ("Temperature|DIMM #1", 38.25))) },
                           new[] { ("WD_BLACK SN7100 2TB", V(("Temperature|Composite Temperature", 40), ("Level|Life", 99), ("Raro", double.NaN))) });
        var got = Parse(blob);
        Check(got is not null && got.Mem["DIMM #1"]["Timing|tAA (CAS Latency Time)"] == 16 && got.Mem["DIMM #1"]["Temperature|DIMM #1"] == 38.25
              && got.Sto["WD_BLACK SN7100 2TB"]["Level|Life"] == 99 && !got.Sto["WD_BLACK SN7100 2TB"].ContainsKey("Raro"),
              "RAM y discos van y vuelven por el bloque del servicio (sin valores que no son números)");
        Check(Parse("no es json"u8.ToArray()) is null && Parse("[1,2]"u8.ToArray()) is null && Parse([]) is null, "un bloque que no es un objeto JSON se descarta");
        Check(Parse("{\"sto\":{\"a\\u0007b\":{\"x\":1},\"ok\":{\"t\":\"40\",\"u\":1e400,\"v\":true}}}"u8.ToArray()) is { } odd && odd.Sto.Count == 1 && odd.Sto["ok"].Count == 0,
              "nombres con caracteres de control y valores que no son números se descartan");
        var many = "{\"sto\":{" + string.Join(",", Enumerable.Range(0, 40).Select(i => $"\"d{i}\":{{\"x\":{i}}}")) + "}}";
        Check(Parse(System.Text.Encoding.UTF8.GetBytes(many))?.Sto.Count == MaxHw, $"como mucho {MaxHw} piezas por grupo");
        Check(Payload([], new[] { ("big", Enumerable.Range(0, 5000).Select(i => ($"k{i}", (double)i))) }).Length is > 0 and <= MaxBlob, "un disco con demasiados sensores se recorta, no rompe el bloque");
        Check(Payload([], new[] { (new string('x', 129), V(("t", 1))) }) is var lb && Parse(lb)!.Sto.Count == 0, "nombres demasiado largos no se publican");
        // CL: solo a velocidad JEDEC; con EXPO/XMP no se inventa (datos reales de una DDR5-6000: tAA 16.64 ns, tCKAVGmin 0.416 ns)
        Check(Telemetry.Cas(16.64, 0.416, 6000, "DDR5") == (null, null, true), "DDR5-6000 con EXPO: sin CL inventado («CL50») y se marca el perfil");
        Check(Telemetry.Cas(16.64, 0.416, 4800, "DDR5") == (40, 16.7, false), "DDR5-4800 JEDEC: CL40, 16.7 ns");
        Check(Telemetry.Cas(13.75, 0.625, 3200, "DDR4") == (22, 13.8, false), "DDR4-3200 JEDEC: CL22");
        Check(Telemetry.Cas(16.64, null, 4800, "DDR5") == (40, 16.7, false) && Telemetry.Cas(null, 0.416, 4800, "DDR5") == (null, null, false)
              && Telemetry.Cas(16.64, 0.416, null, "DDR5") == (null, null, false), "sin dato no se inventa nada");
        // Perfil EXPO/XMP del SPD: DDR5-6000 CL30 (tCK 333 ps, tAA 10000 ps) en la ranura 1 de EXPO; la 2 vacía
        var spd = new byte[1024];
        "EXPO"u8.ToArray().CopyTo(spd, 832);
        void W(int a, int v) { spd[a] = (byte)v; spd[a + 1] = (byte)(v >> 8); }
        W(842 + 4, 333); W(842 + 6, 10000);
        var profs = SpdProfile.Decode(a => spd[a]);
        Check(profs.Length == 1 && profs[0] is { Name: "EXPO 1", TckNs: 0.333, TaaNs: 10.0, Mts: 6000 }, "se lee el perfil EXPO del SPD (ranura vacía ignorada)");
        // valores reales del SPD de un kit DDR5-6000 (EXPO/XMP 1: 0,333/9,99 ns; 2: 0,357/14,28 ns; fábrica 0,416/16,64 ns)
        SpdProfile.Prof[] kit = [new("EXPO 1", 0.333, 9.99), new("EXPO 2", 0.357, 14.28), new("XMP 1", 0.333, 9.99), new("XMP 2", 0.357, 14.28)];
        Check(Telemetry.Cas(16.64, 0.416, 6000, "DDR5", kit) == (30, 10.0, true) && Telemetry.Cas(16.64, 0.416, 5600, "DDR5", kit).Cl == 40
              && Telemetry.Cas(16.64, 0.416, 4800, "DDR5", kit) == (40, 16.7, false), "CL30 a 6000 y CL40 a 5600 con el SPD real; a 4800 el de fábrica");
        Check(Telemetry.Cas(16.64, 0.416, 6120, "DDR5", kit).Cl == 30 && Telemetry.Cas(16.64, 0.416, 6000, "DDR5", [new("EXPO 1", 0.333, 10.0)]).Cl == 30,
              "el CL sale de la velocidad nominal del perfil, no de la medida ni del tCK truncado");
        Check(Telemetry.Cas(16.64, 0.416, 6000, "DDR5", [new("EXPO 1", 0.333, 9.99), new("EXPO 2", 0.333, 11.99)]) == (null, null, true),
              "dos perfiles a la misma velocidad con distinto CL: no se elige uno");
        Check(Telemetry.Channels(["P0 CHANNEL A", "P0 CHANNEL B"]) == 2 && Telemetry.Channels(["ChannelA-DIMM0", "ChannelA-DIMM1"]) == 1
              && Telemetry.Channels(["P0 CHANNEL A", "BANK 1"]) is null && Telemetry.Channels([]) is null && Telemetry.Channels([null]) is null
              && Telemetry.Channels(["BANK 0", "BANK 2"]) is null
              && Telemetry.Channels(["Controller0-ChannelA-DIMM0", "Controller1-ChannelA-DIMM0"]) == 2
              && Telemetry.Channels(["Controller0-ChannelA-DIMM0", "Controller0-ChannelB-DIMM0"]) == 2
              && Telemetry.Channels(["Controller0-ChannelA-DIMM0"]) == 1,
              "canales de RAM según la SMBIOS; sin canal en la etiqueta no se adivina");
        {
            var old = Environment.GetEnvironmentVariable("VIGIA_CFA");
            Environment.SetEnvironmentVariable("VIGIA_CFA", "1"); var on = DiskGuard.Protected();
            Environment.SetEnvironmentVariable("VIGIA_CFA", "0"); var off = DiskGuard.Protected();
            Environment.SetEnvironmentVariable("VIGIA_CFA", old);
            Check(on && !off && DiskGuard.Read() is not null, "con «Acceso controlado a carpetas» activo no se abren discos; la lectura por WMI no falla");
        }
        Check(SpdProfile.Decode(a => 0).Length == 0 && SpdProfile.Decode(a => 0xFF).Length == 0, "sin cabecera EXPO/XMP (o SPD ilegible) no hay perfil");
        var xmp = new byte[1024]; xmp[640] = 0x0C; xmp[641] = 0x4A;
        xmp[704 + 5] = 0x38; xmp[704 + 6] = 0x01; xmp[704 + 13] = 0x10; xmp[704 + 14] = 0x27;   // 312 ps (6400), 10000 ps
        Check(SpdProfile.Decode(a => xmp[a]) is [{ Name: "XMP 1", Mts: 6400 }], "se lee el perfil XMP 3.0 del SPD");
        Check(Telemetry.Cas(16.64, 0.416, 6000, "DDR5", profs) == (30, 10.0, true), "DDR5-6000 con EXPO CL30: «CL30», no «CL50»");
        Check(Telemetry.Cas(16.64, 0.416, 6000, "DDR5", [new SpdProfile.Prof("XMP 1", 0.3125, 10.0)]) == (null, null, true),
              "un perfil de otra velocidad (6400) no se aplica a 6000");
        Check(Telemetry.Cas(16.64, 0.416, 4800, "DDR5", profs) == (40, 16.7, false), "a velocidad JEDEC manda el tAA de fábrica");
        var pb = Parse(Payload(new[] { ("DIMM #1", V(("Timing|tAA (CAS Latency Time)", 16.64)).Concat(profs.SelectMany(p => new[] { ($"Profile|{p.Name} tCK", p.TckNs), ($"Profile|{p.Name} tAA", p.TaaNs) }))) }, []));
        Check(pb is not null && SpdProfile.FromValues(pb.Mem["DIMM #1"]).SequenceEqual(profs), "el perfil va y vuelve por el bloque del servicio");
        // SMART ATA publicado por el servicio: solo los vigilados, enteros de 32 bits
        var sm = Parse(Payload([], new[] { ("ST2000", V(("Smart|5", 0), ("Smart|197", 8), ("Smart|9", 10395), ("Smart|194", 38), ("Smart|198", -1), ("Smart|187", 1.5), ("Smart|x", 3))) }));
        var fs = sm is null ? null : Health.FromService(sm.Sto["ST2000"]);
        Check(fs is not null && fs.Count == 3 && fs[5] == 0 && fs[197] == 8 && fs[9] == 10395,
              $"SMART del servicio: se usan 5/197/9; 194 no vigilado, negativos, decimales y nombres raros fuera ({(fs is null ? "null" : string.Join(",", fs.Keys))})");
        // 241 (sectores escritos) pasa de 32 bits en un disco de 2 TB: va entero; el resto sigue en 32
        var big = 30_000_000_000d;   // 15,36 TB
        var sw = Parse(Payload([], new[] { ("ST2000", V(("Smart|241", big), ("Smart|9", 10398), ("Smart|5", 5_000_000_000d))) }));
        var fw = sw is null ? null : Health.FromService(sw.Sto["ST2000"]);
        Check(fw is not null && fw.TryGetValue(241, out var f241) && f241 == 30_000_000_000L && !fw.ContainsKey(5),
              "SMART 241 del servicio con sus 48 bits; los demás siguen limitados a 32");
        Check(Health.SmartRaw(241, 0xABCD_0000_0001_0000UL) == 0x0000_0001_0000L && Health.SmartRaw(5, 0x1_0000_0003UL) == 3, "241/242 a 48 bits, el resto a 32");
        Check(Health.HddTb(30_000_000_000, 10398) == 15.36, "HDD: 30 mil millones de sectores = 15,36 TB escritos");
        Check(Health.HddTb(30_000_000_000, 1) is null && Health.HddTb(0, 100) is null && Health.HddTb(null, 100) is null && Health.HddTb(5, null) is null,
              "HDD: cifra imposible para sus horas, cero o sin horas = sin dato");
        // opciones de arranque leídas por el servicio (SYSTEM): van y vuelven; valores raros o incompletos no cuentan
        var bootOk = new[] { ("boot", V(("useplatformclock", 0), ("useplatformtick", 0), ("disabledynamictick", 1), ("tscsyncpolicy", 0))) };
        var bf = Diagnostics.BootFromService(Parse(Payload([], [], bootOk))?.Sys);
        Check(bf is not null && bf["disabledynamictick"] == 1 && bf["useplatformclock"] == 0, "opciones de arranque del servicio: se leen tal cual");
        Check(Diagnostics.BootFromService(Parse(Payload([], [], new[] { ("boot", V(("useplatformclock", 2), ("useplatformtick", 0), ("disabledynamictick", 0), ("tscsyncpolicy", 0))) }))?.Sys) is null
              && Diagnostics.BootFromService(Parse(Payload([], [], new[] { ("boot", V(("useplatformclock", 0))) }))?.Sys) is null
              && Diagnostics.BootFromService(Parse(Payload([], []))?.Sys) is null,
              "opciones de arranque: un valor que no es 0/1, faltan claves o no hay dato → no revisado (no «todo bien»)");
        var t0 = new DateTime(2026, 11, 8, 12, 0, 0, DateTimeKind.Utc); var asked = 0;
        Check(SlowDue(t0, DateTime.MinValue, () => true) && SlowDue(t0, t0.AddSeconds(-31), () => false)
              && !SlowDue(t0, t0.AddSeconds(-31), () => true) && !SlowDue(t0, t0.AddSeconds(-10), () => { asked++; return false; }) && asked == 0,
              "RAM y discos: cada 30 s, no con un juego abierto (salvo la primera lectura); solo se mira el juego cuando toca");
        using (var self = OpenProcessSafe(0x00100000, false, Environment.ProcessId))
            Check(StillOpen(self) && !StillOpen(null) && !StillOpen(new Microsoft.Win32.SafeHandles.SafeProcessHandle(IntPtr.Zero, false)),
                  "la Vigia abierta se recuerda con su identificador: vivo = abierta, nulo o inválido = cerrada");
        var sc0 = Scans; _open = OpenProcessSafe(0x00100000, false, Environment.ProcessId); _openPid = Environment.ProcessId;
        Check(VigiaOpen(out var vp) && vp == Environment.ProcessId && Scans == sc0, "con la Vigia recordada viva no se recorre la lista de procesos");
        _open?.Dispose(); _open = null; _openPid = 0;   // «?»: si el atajo falta, VigiaOpen ya lo soltó y la prueba debe fallar, no romperse
        { var g = NewComputer(false, true); var n = NewComputer(false, false); var b = NewComputer(true, false);   // sin Open: no toca el hardware
            Check(g.IsCpuEnabled && !g.IsMemoryEnabled && !g.IsStorageEnabled && n.IsCpuEnabled && n.IsMemoryEnabled && n.IsStorageEnabled
                  && b.IsMemoryEnabled && !b.IsStorageEnabled, "con un juego abierto se abre solo el procesador (sin buscar la RAM por SMBus ni los discos)"); }
        Check(ImagePath(Environment.ProcessId) is { } selfPath && selfPath.Equals(Environment.ProcessPath, StringComparison.OrdinalIgnoreCase) && ImagePath(-1) is null,
              "la ruta de cada Vigia se lee sin recorrer sus módulos");
        Check(Explain(Share.Waking) == "Leyendo sensores…" && WakeGrace > TimeSpan.FromSeconds(10), "al abrir Vigia, mientras el servicio despierta, no se pide «Reparar»");
        var sto = got?.Sto;
        Check(Telemetry.ForModel(sto, "WD_BLACK SN7100 2TB") is not null && Telemetry.ForModel(sto, "WD BLACK SN7100 2TB") is not null
              && Telemetry.ForModel(sto, "CT1000T500SSD8") is null && Telemetry.ForModel(sto, "") is null, "cada disco recibe solo sus datos (por modelo)");
        if (!Elevation.IsAdmin) { Check(true, "(publicar se prueba solo con administrador)"); return string.Join(Environment.NewLine, log); }
        using (var pub = Create(name, out var err))
        {
            Check(pub is not null, "se crea la memoria compartida " + (err ?? ""));
            if (pub is null) return string.Join(Environment.NewLine, log);
            // Reabrir para escribir solo lo puede SYSTEM (la DACL da a Administradores solo lectura): el servicio que se reinicia
            // reutiliza la memoria que dejó su copia anterior; un administrador u otro proceso, no.
            using (var again = Create(name, out var againErr))
                if (WindowsIdentity.GetCurrent().IsSystem) Check(again is not null, "SYSTEM reutiliza la memoria que dejó su copia anterior");
                else Check(again is null && againErr is not null, "sin ser SYSTEM no se puede reabrir para escribir (" + againErr + ")");
            var squat = $"{TestPrefix}Ajena{Environment.ProcessId}";
            var me = WindowsIdentity.GetCurrent().User!.Value;
            if (ConvertStringSecurityDescriptorToSecurityDescriptorW($"O:{me}D:P(A;;GA;;;WD)", 1, out var ssd, IntPtr.Zero))
            {
                var sa = new SECURITY_ATTRIBUTES { nLength = Marshal.SizeOf<SECURITY_ATTRIBUTES>(), lpSecurityDescriptor = ssd };
                var sh = CreateFileMappingW(new IntPtr(-1), ref sa, 0x04, 0, Size, squat);
                LocalFree(ssd);
                try
                {
                    using (var taken = Create(squat, out var why)) Check(sh != IntPtr.Zero && taken is null && why!.Contains("otro dueño"), "un nombre creado por otro dueño (cualquiera puede escribir) no se usa");
                    Check(ReadCpu(squat, DateTime.UtcNow).Item1 == Share.Untrusted, "y el lector tampoco se fía de él");
                }
                finally { if (sh != IntPtr.Zero) CloseHandle(sh); }
            }
            else Check(false, "no se pudo preparar el objeto ajeno de prueba");
            var now = DateTime.UtcNow;
            pub.Write(54.37, now);
            var (s, t) = ReadCpu(name, now);
            Check(s == Share.Ok && t == 54.37, "se leen los grados publicados");
            Check(ReadCpu(name, now + TimeSpan.FromSeconds(30)).Item1 == Share.Stale, "un dato viejo (servicio colgado) no se muestra");
            pub.Write(54.37, blob, now);
            var (s2, t2, d2) = ReadShared(name, now);
            Check(s2 == Share.Ok && t2 == 54.37 && d2?.Mem.ContainsKey("DIMM #1") == true && d2.Sto.ContainsKey("WD_BLACK SN7100 2TB"), "se leen los grados y el bloque de RAM y discos");
            Check(ReadShared(name, now + TimeSpan.FromSeconds(30)).Item3 is null, "con el servicio colgado tampoco se muestran RAM ni discos");
            pub.Write(null, blob, now);
            Check(ReadShared(name, now) is (Share.NoValue, null, { } d3) && d3.Sto.Count == 1, "sin grados del procesador, la RAM y los discos siguen llegando");
            pub.Write(54.37, now);
            Check(ReadShared(name, now).Item3 is null, "sin bloque no queda el anterior");
            pub.Write(null, now);
            Check(ReadCpu(name, now).Item1 == Share.NoValue, "sin temperatura válida se dice, no sale 0 °C");
            pub.Write(0, now);
            Check(ReadCpu(name, now).Item1 == Share.NoValue, "0 °C no cuenta como lectura");
            pub.Write(200, now);
            Check(ReadCpu(name, now).Item1 == Share.NoValue, "200 °C no cuenta como lectura");
        }
        Check(ReadCpu(name, DateTime.UtcNow).Item1 == Share.Missing, "al cerrar el servicio desaparece");
        Environment.SetEnvironmentVariable("VIGIA_SENSOR_MAP", @"Global\Otra");
        Check(ReadName() == MapName, "VIGIA_SENSOR_MAP no puede apuntar a otro nombre");
        Environment.SetEnvironmentVariable("VIGIA_SENSOR_MAP", null);
        Check(!string.Equals(AltMapName, MapName, StringComparison.Ordinal) && AltMapName.StartsWith(@"Global\VigiaSensores", StringComparison.Ordinal),
            "el respaldo mira el mapa del otro canal (Vigia ↔ Vigia Dev), nunca el propio");
        Environment.SetEnvironmentVariable("VIGIA_SENSOR_MAP", TestPrefix + "Nada");
        Check(ReadShared().State == Share.Missing, "con un nombre de prueba no se cae al mapa del otro canal");
        Environment.SetEnvironmentVariable("VIGIA_SENSOR_MAP", null);
        Check(Explain(Share.Missing)!.Contains("Reparar"), "si falta el servicio se dice qué hacer");
        return string.Join(Environment.NewLine, log);
    }

    // ---------------------------------------------------------------- Win32

    const uint FILE_MAP_READ = 0x04, READ_CONTROL = 0x20000;
    [StructLayout(LayoutKind.Sequential)] struct SECURITY_ATTRIBUTES { public int nLength; public IntPtr lpSecurityDescriptor; public int bInheritHandle; }
    [StructLayout(LayoutKind.Sequential)]
    struct SERVICE_STATUS { public int dwServiceType, dwCurrentState, dwControlsAccepted, dwWin32ExitCode, dwServiceSpecificExitCode, dwCheckPoint, dwWaitHint; }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct TableEntry { public string? Name; public ServiceMainFn? Proc; }
    [UnmanagedFunctionPointer(CallingConvention.Winapi)] delegate void ServiceMainFn(int argc, IntPtr argv);
    [UnmanagedFunctionPointer(CallingConvention.Winapi)] delegate int HandlerEx(int control, int type, IntPtr data, IntPtr ctx);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr OpenFileMappingW(uint access, bool inherit, string name);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr CreateFileMappingW(IntPtr file, ref SECURITY_ATTRIBUTES sa, uint protect, uint hi, uint lo, string name);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr MapViewOfFile(IntPtr h, uint access, uint hi, uint lo, UIntPtr bytes);
    [DllImport("kernel32.dll")] static extern bool UnmapViewOfFile(IntPtr v);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll")] static extern IntPtr LocalFree(IntPtr p);
    [DllImport("advapi32.dll")] static extern int GetSecurityInfo(IntPtr h, int type, int info, out IntPtr owner, out IntPtr group, out IntPtr dacl, out IntPtr sacl, out IntPtr sd);
    [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool ConvertStringSecurityDescriptorToSecurityDescriptorW(string sddl, int rev, out IntPtr sd, IntPtr size);
    [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool StartServiceCtrlDispatcherW(TableEntry[] table);
    [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr RegisterServiceCtrlHandlerExW(string name, HandlerEx handler, IntPtr ctx);
    [DllImport("advapi32.dll", SetLastError = true)] static extern bool SetServiceStatus(IntPtr h, ref SERVICE_STATUS s);
}
