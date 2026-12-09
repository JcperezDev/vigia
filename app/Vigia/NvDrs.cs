using System.Runtime.InteropServices;
using System.Text.Json.Nodes;

namespace Vigia;

/// <summary>
/// Ajustes 3D globales del driver de NVIDIA (los de «Administrar la configuración 3D › Configuración global» de su panel).
/// Se leen y se cambian con NVAPI (nvapi64.dll, que instala el propio driver; funciones DRS del SDK público de NVIDIA).
/// Nada de programas de terceros. Antes de cambiar nada se guarda cómo estaba en Copias; «De fábrica» devuelve cada
/// ajuste al valor que trae el driver. Solo los ajustes de la lista y solo sus valores (ids de NvApiDriverSettings.h).
/// </summary>
public static class NvDrs
{
    public record Choice(uint Value, string Label);
    /// <summary>Default = el valor que trae el driver (null si el SDK no lo publica). Play = el del botón «Para jugar» (null = no se toca).</summary>
    public record Def(string Key, uint Id, string Title, string Detail, uint? Default, Choice[] Choices, uint? Play);
    public record Row(string Key, string Title, string Detail, uint? Value, bool Custom, Choice[] Choices, uint? Play);
    public record State(bool Nvidia, string? Error, string Gpu, string? Driver, Row[] Rows);
    public record Done(bool Ok, string Message);

    const uint Unlimited = 0xFFFFFFFF;

    /// <summary>
    /// «Para jugar» solo marca lo que casi nunca empeora nada en un PC de sobremesa; lo demás se deja como esté.
    /// Sin cifras: el efecto depende del juego y aquí no se ha medido.
    /// </summary>
    public static readonly Def[] Defs =
    [
        new("power", 0x1057EB71, "Modo de energía",
            "Máximo rendimiento no deja que la tarjeta baje de velocidad en mitad del juego. Gasta más y se calienta más con el PC en reposo.",
            5, [new(5, "Normal"), new(0, "Adaptable"), new(1, "Máximo rendimiento")], 1),
        new("lowlat", 0x007BA09E, "Modo de baja latencia",
            "Activado hace que el procesador no prepare fotogramas de más: menos retraso. Solo cambia algo en juegos DirectX 11 o anteriores; si el juego trae NVIDIA Reflex, usa Reflex.",
            0, [new(0, "Lo decide el juego"), new(1, "Activado")], 1),
        new("refresh", 0x0064B541, "Frecuencia preferida",
            "«La más alta» hace que los juegos a pantalla completa usen todos los Hz de tu monitor, no 60.",
            0, [new(0, "Lo decide el juego"), new(1, "La más alta")], 1),
        new("vsync", 0x00A879CF, "Sincronización vertical",
            "Desactivada da menos retraso; activada evita que la imagen se corte. Lo normal es dejar que lo decida el juego.",
            0x60925292, [new(0x60925292, "Lo decide el juego"), new(0x08416747, "Desactivada"), new(0x47814940, "Activada")], null),
        new("fps", 0x10835002, "Límite de FPS",
            "Un tope un poco por debajo de los Hz de tu monitor da una imagen más pareja con G-SYNC o FreeSync.",
            0, [new(0, "Sin límite")], null),
        new("texq", 0x00CE2691, "Filtrado de texturas: calidad",
            "Alto rendimiento ahorra algo de trabajo a la tarjeta y las texturas lejanas se ven un poco peor. En tarjetas actuales la diferencia suele ser pequeña.",
            0, [new(0xFFFFFFF6, "Alta calidad"), new(0, "Calidad"), new(10, "Rendimiento"), new(20, "Alto rendimiento")], 20),
        new("anisoopt", 0x00E73211, "Optimización de muestras anisotrópicas",
            "Ahorra trabajo al filtrar texturas, con un poco menos de nitidez.",
            0, [new(0, "Desactivada"), new(1, "Activada")], 1),
        new("threads", 0x20C1221E, "Optimización de subprocesos",
            "Reparte el trabajo del driver entre más núcleos. Automática va bien casi siempre; en algún juego viejo, forzarla va peor.",
            0, [new(0, "Automática"), new(1, "Activada"), new(2, "Desactivada")], 0),
        new("shadercache", 0x00AC8497, "Tamaño de la caché de sombreadores",
            "Si juegas a muchos juegos grandes y la caché se llena, el juego vuelve a preparar efectos y da tirones la primera vez. Más grande ocupa más disco.",
            null, [new(10240, "10 GB"), new(102400, "100 GB"), new(Unlimited, "Sin límite")], null),
        new("fxaa", 0x1074C972, "FXAA",
            "Suaviza los bordes desde el driver en todos los juegos, pero desenfoca un poco la imagen.",
            0, [new(0, "Desactivado"), new(1, "Activado")], null),
    ];

    /// <summary>Topes de FPS que se ofrecen: 3 por debajo de los Hz de cada pantalla, más 60, 120 y el que ya tengas.</summary>
    static Choice[] FpsChoices(uint? current)
    {
        var caps = new SortedSet<uint> { 60, 120 };
        try { foreach (var s in Rig.Screens()) if (s.MaxHz > 63) caps.Add((uint)(s.MaxHz - 3)); } catch { }
        if (current is > 0 and <= 1023) caps.Add(current.Value);
        return [new(0, "Sin límite"), .. caps.Select(c => new Choice(c, $"{c} FPS"))];
    }

    /// <summary>Opciones de un ajuste; si el valor que tienes no está en la lista, se añade tal cual para no esconderlo.</summary>
    static Choice[] ChoicesFor(Def d, uint? current)
    {
        var list = d.Key == "fps" ? FpsChoices(current) : d.Choices;
        if (current is uint c && list.All(x => x.Value != c))
            list = [.. list, new(c, d.Key == "shadercache" ? $"{c / 1024.0:0.#} GB" : $"Otro ({c})")];
        return list;
    }

    public static State Read()
    {
        var gpu = Gpu(out var drv);
        if (!Api.Present()) return new(false, null, gpu, drv, []);
        try
        {
            using var s = Api.Open();
            var rows = Defs.Select(d =>
            {
                var cur = s.Get(d.Id) ?? d.Default;
                var custom = cur is uint cv && d.Default is uint def && cv != def;   // sin dato del driver no se marca
                return new Row(d.Key, d.Title, d.Detail, cur, custom, ChoicesFor(d, cur), d.Play);
            }).ToArray();
            return new(true, null, gpu, drv, rows);
        }
        catch (Exception e) { return new(true, e.Message, gpu, drv, []); }
    }

    /// <summary>¿Este valor se puede poner en este ajuste? (lo de la lista; en FPS, 0-1023).</summary>
    public static bool Allowed(Def d, uint v) => d.Key == "fps" ? v <= 1023 : d.Choices.Any(c => c.Value == v);

    /// <summary>Comprueba lo pedido sin tocar nada: null si vale, o el motivo.</summary>
    public static string? Validate(IReadOnlyDictionary<string, uint?> want, out List<(Def d, uint? v)> plan)
    {
        plan = [];
        foreach (var (k, v) in want)
        {
            var d = Defs.FirstOrDefault(x => x.Key == k);
            if (d is null) return $"Ajuste desconocido: {k}.";
            if (v is uint u && !Allowed(d, u)) return $"Valor no permitido para «{d.Title}».";
            plan.Add((d, v));
        }
        return plan.Count == 0 ? "Nada que cambiar." : null;
    }

    /// <summary>
    /// Cambia los ajustes pedidos (clave → valor; null = de fábrica). Antes guarda cómo estaba en Copias;
    /// si no puede guardar la copia, no cambia nada. Solo con el clic del usuario.
    /// </summary>
    public static Done Apply(IReadOnlyDictionary<string, uint?> want, string title)
    {
        if (Validate(want, out var plan) is { } why) return new(why == "Nada que cambiar.", why);
        if (!Api.Present()) return new(false, "No hay driver de NVIDIA en este PC.");
        try
        {
            using var s = Api.Open();
            // «sin poner» vale lo mismo que el valor de fábrica: poner a mano ese mismo valor no es un cambio
            var changes = plan.Select(p => (p.d, p.v, before: s.Get(p.d.Id)))
                .Where(p => p.v is null ? p.before is not null && p.before != p.d.Default : (p.before ?? p.d.Default) != p.v).ToList();
            if (changes.Count == 0) return new(true, "Ya estaba así: no se cambió nada.");
            if (Backups.Save("nvidia", title, changes.Select(c => Snap(c.d, c.before))) is null)
                return new(false, "No se pudo guardar la copia de cómo estaba, así que no se cambió nada.");
            foreach (var (d, v, _) in changes)
                if (v is uint u) s.Set(d.Id, u); else s.Reset(d.Id);
            s.Save();
            var n = changes.Count;
            return new(true, n == 1 ? "Listo: 1 ajuste cambiado. Se nota al volver a abrir el juego. Se puede deshacer en Copias de seguridad."
                                    : $"Listo: {n} ajustes cambiados. Se nota al volver a abrir el juego. Se puede deshacer en Copias de seguridad.");
        }
        catch (Exception e) { return new(false, e.Message); }
    }

    /// <summary>Elemento de copia: el valor de antes, o «sin poner» (= el del driver).</summary>
    public static JsonObject Snap(Def d, uint? cur) => new()
    {
        ["t"] = "nvdrs", ["id"] = (long)d.Id, ["set"] = cur is not null, ["v"] = (long)(cur ?? 0),
        ["label"] = $"NVIDIA: {d.Title} ({(cur is uint c ? ChoicesFor(d, c).First(x => x.Value == c).Label : "de fábrica")})",
    };

    /// <summary>Para Copias: comprueba un elemento sin tocar nada (null = vale).</summary>
    internal static string? CheckItem(JsonObject it)
    {
        if (it["id"] is not JsonValue iv || !iv.TryGetValue<long>(out var id) || Defs.FirstOrDefault(x => x.Id == id) is not { } d) return "ajuste de NVIDIA no permitido";
        if (it["set"] is not JsonValue sv || !sv.TryGetValue<bool>(out var set)) return "ajuste de NVIDIA no válido";
        if (it["v"] is not JsonValue vv || !vv.TryGetValue<long>(out var v) || v < 0 || v > uint.MaxValue) return "valor de NVIDIA no válido";
        return !set || Allowed(d, (uint)v) ? null : "valor de NVIDIA no permitido";
    }

    /// <summary>Para Copias: deja el ajuste como estaba.</summary>
    internal static void Restore(JsonObject it)
    {
        if (CheckItem(it) is { } why) throw new InvalidOperationException(why + ".");
        var id = (uint)(long)it["id"]!;
        using var s = Api.Open();
        if ((bool)it["set"]!) s.Set(id, (uint)(long)it["v"]!); else s.Reset(id);
        s.Save();
    }

    /// <summary>Para Copias: cómo está ahora ese ajuste (para poder deshacer la restauración).</summary>
    internal static JsonObject? Capture(JsonObject it)
    {
        try
        {
            if (CheckItem(it) is not null || !Api.Present()) return null;
            var id = (uint)(long)it["id"]!;
            using var s = Api.Open();
            return Snap(Defs.First(x => x.Id == id), s.Get(id));
        }
        catch { return null; }
    }

    /// <summary>Solo lee: lo que devuelve el driver para cada ajuste (Vigia.exe --nv-read).</summary>
    public static object Probe()
    {
        if (!Api.Present()) return new { nvidia = false, state = Read() };
        using var s = Api.Open();
        return new { nvidia = true, state = Read(), raw = Defs.Select(d => s.Raw(d.Id)).ToArray() };
    }

    /// <summary>
    /// Prueba en un PC con NVIDIA sin cambiar cómo juega (Vigia.exe --nv-check): vuelve a escribir cada ajuste con el valor
    /// que ya tiene por el camino de Copias, pide aplicar lo mismo (no debe escribir nada) y devuelve a fábrica solo los
    /// que ya están en su valor de fábrica. Al final todo tiene que leerse igual que al principio.
    /// </summary>
    /// <param name="roundTrip">Además cambia FXAA (solo si está desactivado, que es el de fábrica) y lo deshace en el acto
    /// por Copias de seguridad, para probar el camino entero. Usar con un VIGIA_DATA de prueba.</param>
    public static string LiveCheck(bool roundTrip = false)
    {
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        var a = Read();
        if (!a.Nvidia || a.Error is not null) return $"FAIL sin NVIDIA o sin leer: {a.Error}";
        string Sig(State s) => string.Join(",", s.Rows.Select(r => $"{r.Key}={r.Value}"));
        using (var s = Api.Open())
            foreach (var d in Defs) Restore(Snap(d, s.Get(d.Id)));
        var b = Read();
        Check(Sig(a) == Sig(b), "nvidia (real): restaurar por Copias el mismo valor deja todo igual");
        var same = Apply(a.Rows.Where(r => r.Value is not null).ToDictionary(r => r.Key, r => r.Value), "prueba");
        Check(same is { Ok: true, Message: "Ya estaba así: no se cambió nada." }, $"nvidia (real): aplicar lo que ya tienes no escribe nada ({same.Message})");
        var atDefault = Defs.Where(d => d.Default is uint def && a.Rows.First(r => r.Key == d.Key).Value == def).Select(d => d.Key).ToList();
        if (atDefault.Count > 0)
        {
            using (var s = Api.Open()) { foreach (var k in atDefault) s.Reset(Defs.First(d => d.Key == k).Id); s.Save(); }
            var c = Read();
            Check(Sig(a) == Sig(c), $"nvidia (real): «de fábrica» en los que ya estaban de fábrica ({string.Join(", ", atDefault)}) los deja igual");
        }
        if (roundTrip && a.Rows.First(r => r.Key == "fxaa").Value is 0u)
        {
            var on = Apply(new Dictionary<string, uint?> { ["fxaa"] = 1 }, "prueba");
            var mid = Read().Rows.First(r => r.Key == "fxaa").Value;
            var id = Backups.List().Where(x => x.Kind == "nvidia" && x.Title == "prueba").OrderBy(x => x.At, StringComparer.Ordinal).Select(x => x.Id).LastOrDefault();
            var back = id is null ? null : Backups.Restore(id);
            var end = Read();
            Check(on.Ok && mid == 1u && back is { Ok: true } && Sig(a) == Sig(end),
                $"nvidia (real): cambiar FXAA y deshacerlo desde Copias lo deja como estaba ({on.Message} / {back?.Message})");
        }
        log.Add("antes:   " + Sig(a)); log.Add("después: " + Sig(Read()));
        return string.Join(Environment.NewLine, log);
    }

    /// <summary>Nombre de la tarjeta NVIDIA y versión del driver como la escribe NVIDIA.</summary>
    static string Gpu(out string? driver)
    {
        driver = null;
        try
        {
            using var q = new System.Management.ManagementObjectSearcher("SELECT Name, DriverVersion FROM Win32_VideoController");
            foreach (var o in q.Get())
            {
                var n = o["Name"] as string ?? "";
                if (!n.Contains("NVIDIA", StringComparison.OrdinalIgnoreCase)) continue;
                driver = NvVersion(o["DriverVersion"] as string);
                return n.Trim();
            }
        }
        catch { }
        return "";
    }

    /// <summary>Los últimos 5 dígitos del número de Windows: 32.0.15.9649 → 596.49 (así lo escribe NVIDIA).</summary>
    public static string? NvVersion(string? win)
    {
        if (string.IsNullOrEmpty(win)) return null;
        var digits = new string(win.Where(char.IsDigit).ToArray());
        if (digits.Length < 5) return null;
        var t = digits[^5..];
        return $"{int.Parse(t[..3])}.{t[3..]}";
    }

    public static string SelfTest()
    {
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        Check(NvVersion("32.0.15.9649") == "596.49" && NvVersion("31.0.15.5222") == "552.22" && NvVersion("") is null && NvVersion("1.2") is null,
            "nvidia: versión del driver como la escribe NVIDIA (32.0.15.9649 → 596.49)");
        Check(Defs.Select(d => d.Key).Distinct().Count() == Defs.Length && Defs.Select(d => d.Id).Distinct().Count() == Defs.Length, "nvidia: cada ajuste una vez");
        Check(Defs.All(d => d.Play is null || Allowed(d, d.Play.Value)) && Defs.All(d => d.Default is null || Allowed(d, d.Default.Value)),
            "nvidia: «Para jugar» y «de fábrica» son valores de la lista");
        Check(Defs.First(d => d.Key == "vsync").Play is null && Defs.First(d => d.Key == "fps").Play is null && Defs.First(d => d.Key == "fxaa").Play is null,
            "nvidia: «Para jugar» no toca V-Sync, límite de FPS ni FXAA (dependen del monitor y del gusto)");
        Check(Validate(new Dictionary<string, uint?> { ["power"] = 7 }, out _) is not null && Validate(new Dictionary<string, uint?> { ["otro"] = 1 }, out _) is not null
              && Validate(new Dictionary<string, uint?> { ["fps"] = 5000 }, out _) is not null,
            "nvidia: valores o ajustes fuera de la lista se rechazan antes de tocar nada");
        Check(Validate(new Dictionary<string, uint?> { ["power"] = 1, ["fps"] = 141, ["vsync"] = null }, out var pl) is null && pl.Count == 3, "nvidia: lo de la lista y «de fábrica» valen");
        Check(Apply(new Dictionary<string, uint?> { ["power"] = 99 }, "x") is { Ok: false }, "nvidia: aplicar un valor no permitido no cambia nada");
        var it = Snap(Defs[0], 1);
        Check(CheckItem(it) is null && CheckItem(Snap(Defs[0], null)) is null, "copias nvidia: lo guardado se puede restaurar");
        it["id"] = 0x12345678L;
        Check(CheckItem(it) is not null, "copias nvidia: un ajuste que no es de la lista se rechaza");
        var bad = Snap(Defs[0], 1); bad["v"] = 77L;
        Check(CheckItem(bad) is not null, "copias nvidia: un valor que no es de la lista se rechaza");
        Check(ChoicesFor(Defs.First(d => d.Key == "shadercache"), 4096).Any(c => c.Label == "4 GB") && ChoicesFor(Defs.First(d => d.Key == "power"), 3).Any(c => c.Value == 3),
            "nvidia: un valor que no está en la lista se enseña tal cual, no se esconde");
        return string.Join(Environment.NewLine, log);
    }

    // ================= NVAPI DRS =================
    static class Api
    {
        [DllImport("nvapi64.dll", EntryPoint = "nvapi_QueryInterface", CallingConvention = CallingConvention.Cdecl)]
        static extern IntPtr QueryInterface(uint id);

        [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int InitFn();
        [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int SessionFn(out IntPtr h);
        [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int HFn(IntPtr h);
        [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int ProfFn(IntPtr h, out IntPtr p);
        [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int GetFn(IntPtr h, IntPtr p, uint id, IntPtr setting);
        [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int SetFn(IntPtr h, IntPtr p, IntPtr setting);
        [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int DelFn(IntPtr h, IntPtr p, uint id);

        // ids de nvapi_interface.h (SDK público de NVIDIA)
        const uint ID_Initialize = 0x0150e828, ID_Create = 0x0694d52e, ID_Destroy = 0xdad9cff8, ID_Load = 0x375dbd6b,
                   ID_Save = 0xfcbc7e14, ID_Global = 0x617bff9f, ID_Get = 0x73bf8338, ID_Set = 0x577dd202, ID_Restore = 0x53f0381e;
        const int OK = 0, SETTING_NOT_FOUND = -160, PRIVILEGE = -137;

        // NVDRS_SETTING_V1: nombre 2048 wchar y dos uniones de 4100 bytes seguidas (el driver rechaza con -9 otro tamaño)
        const int Size = 12320, OffId = 4100, OffType = 4104, OffLoc = 4108, OffCur = 8220;
        const uint Version = Size | (1u << 16);

        static T Fn<T>(uint id) where T : Delegate
        {
            var p = QueryInterface(id);
            if (p == IntPtr.Zero) throw new InvalidOperationException("El driver de NVIDIA no tiene esta función (driver demasiado viejo).");
            return Marshal.GetDelegateForFunctionPointer<T>(p);
        }

        public static bool Present()
        {
            if (!NativeLibrary.TryLoad("nvapi64.dll", out var h)) return false;
            NativeLibrary.Free(h);
            try { return Fn<InitFn>(ID_Initialize)() == OK; } catch { return false; }
        }

        public static Session Open()
        {
            Check(Fn<InitFn>(ID_Initialize)(), "iniciar NVAPI");
            Check(Fn<SessionFn>(ID_Create)(out var h), "abrir los ajustes");
            try
            {
                Check(Fn<HFn>(ID_Load)(h), "leer los ajustes");
                Check(Fn<ProfFn>(ID_Global)(h, out var p), "leer el perfil global");
                return new Session(h, p);
            }
            catch { Fn<HFn>(ID_Destroy)(h); throw; }
        }

        static void Check(int r, string what)
        {
            if (r == OK) return;
            throw new InvalidOperationException(r == PRIVILEGE
                ? "El driver de NVIDIA pide permiso de administrador para guardar."
                : $"NVIDIA no dejó {what} (código {r}).");
        }

        public sealed class Session(IntPtr h, IntPtr prof) : IDisposable
        {
            /// <summary>El valor puesto en el perfil global, o null si no está puesto (= el del driver).</summary>
            public uint? Get(uint id)
            {
                var buf = Marshal.AllocHGlobal(Size);
                try
                {
                    Zero(buf); Marshal.WriteInt32(buf, 0, (int)Version);
                    var r = Fn<GetFn>(ID_Get)(h, prof, id, buf);
                    if (r == SETTING_NOT_FOUND) return null;
                    Check(r, "leer un ajuste");
                    if (Marshal.ReadInt32(buf, OffType) != 0) return null;   // solo DWORD
                    // solo cuenta lo puesto en este perfil (ubicación 0); lo heredado es «sin poner»
                    if (Marshal.ReadInt32(buf, OffLoc) != 0) return null;
                    return (uint)Marshal.ReadInt32(buf, OffCur);
                }
                finally { Marshal.FreeHGlobal(buf); }
            }

            /// <summary>Para comprobar en el PC: código, ubicación, valor y si es el predefinido, tal cual.</summary>
            public object Raw(uint id)
            {
                var buf = Marshal.AllocHGlobal(Size);
                try
                {
                    Zero(buf); Marshal.WriteInt32(buf, 0, (int)Version);
                    var r = Fn<GetFn>(ID_Get)(h, prof, id, buf);
                    return new { id = $"0x{id:X8}", r, name = Marshal.PtrToStringUni(buf + 4), type = Marshal.ReadInt32(buf, OffType), loc = Marshal.ReadInt32(buf, OffLoc),
                                 predef = Marshal.ReadInt32(buf, 4112), predefValid = Marshal.ReadInt32(buf, 4116), def = (uint)Marshal.ReadInt32(buf, 4120), cur = (uint)Marshal.ReadInt32(buf, OffCur) };
                }
                finally { Marshal.FreeHGlobal(buf); }
            }

            public void Set(uint id, uint v)
            {
                var buf = Marshal.AllocHGlobal(Size);
                try
                {
                    Zero(buf); Marshal.WriteInt32(buf, 0, (int)Version);
                    Marshal.WriteInt32(buf, OffId, (int)id);
                    Marshal.WriteInt32(buf, OffType, 0);
                    Marshal.WriteInt32(buf, OffCur, (int)v);
                    Check(Fn<SetFn>(ID_Set)(h, prof, buf), "cambiar un ajuste");
                }
                finally { Marshal.FreeHGlobal(buf); }
            }

            /// <summary>Vuelve el ajuste al valor que trae el driver (NvAPI_DRS_RestoreProfileDefaultSetting).</summary>
            public void Reset(uint id)
            {
                var r = Fn<DelFn>(ID_Restore)(h, prof, id);
                if (r != SETTING_NOT_FOUND) Check(r, "volver un ajuste a de fábrica");
            }

            public void Save() => Check(Fn<HFn>(ID_Save)(h), "guardar los ajustes");

            public void Dispose() { try { Fn<HFn>(ID_Destroy)(h); } catch { } }

            static void Zero(IntPtr p) { for (var i = 0; i < Size; i += 8) Marshal.WriteInt64(p, i, 0); }
        }
    }
}
