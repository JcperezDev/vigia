using System.Diagnostics;
using System.Management;
using System.Runtime.InteropServices;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Vigia;

/// <summary>
/// «Tu PC para jugar»: lo que más pesa en los FPS y casi nadie revisa. Pantallas a su frecuencia máxima,
/// RAM con su perfil EXPO/XMP, Resizable BAR, modo juego, HAGS y plan de energía.
/// Lo de la BIOS solo se detecta y se explica (Vigia nunca escribe en la BIOS); lo de Windows se cambia con copia.
/// </summary>
public static partial class Rig
{
    /// <summary>Level: ok | warn | info. Fix: qué puede hacer Vigia (hz:DEVICE:HZ, tweak:ID) o null si es cosa de la BIOS.</summary>
    /// <param name="Facts">Lo leído para decidirlo (solo en los ajustes que no salen como puestos): va a «Lo medido» y al resumen copiado.</param>
    public record Check(string Key, string Level, string Title, string Detail, string? How, string? Fix, string? FixLabel, bool Unknown = false, IReadOnlyList<string>? Facts = null);
    public record Screen(string Device, string Name, int Width, int Height, int Hz, int MaxHz, bool Primary, string Adapter = "", string AdapterPnp = "");
    public record HzDone(bool Ok, string Message, bool Pending);

    public static List<Check> Checks()
    {
        var list = new List<Check>();
        string board = "";
        try { using var s = new ManagementObjectSearcher("SELECT Manufacturer FROM Win32_BaseBoard"); foreach (var o in s.Get()) board = (o["Manufacturer"] as string ?? "").Trim(); } catch { }

        foreach (var sc in Screens())
        {
            var name = sc.Primary ? $"{sc.Name} (principal)" : sc.Name;
            list.Add(sc.MaxHz > sc.Hz
                ? new("hz:" + sc.Device, "warn", $"Pantalla: {name}", $"Va a {sc.Hz} Hz y puede ir a {sc.MaxHz} Hz en {sc.Width} × {sc.Height}. Estás viendo menos fotogramas de los que da tu juego.",
                      "Si el cambio no se ve bien, se vuelve solo en 15 segundos. Si no aparece la frecuencia que esperas, revisa que el cable sea DisplayPort o HDMI 2.1.",
                      $"hz:{sc.Device}:{sc.MaxHz}", $"Poner a {sc.MaxHz} Hz")
                : new("hz:" + sc.Device, "ok", $"Pantalla: {name}", $"A {sc.Hz} Hz, lo máximo que ofrece en {sc.Width} × {sc.Height}.", null, null, null));
        }

        try { if (Cable(Screens(), Adapters(), Suggestions.HasBattery()) is { } cable) list.Add(cable); } catch { }

        list.Add(Ram(board));
        if (ReBar(board) is { Key: "rebar" } rb && !rb.Detail.StartsWith(NoDgpu)) list.Add(rb);   // con solo la gráfica integrada no aplica
        try { if (Slot(Suggestions.HasBattery()) is { } slot) list.Add(slot); } catch { }

        var tw = Tweaks.List().ToDictionary(t => t.Id);
        // soft: si está apagado no es un fallo, solo se informa (no hay evidencia de que mejore en todos los equipos)
        void Tw(string id, string title, string on, string off, string label, bool soft = false)
        {
            // Modo de energía «Máximo rendimiento» de Windows 11 encima de Equilibrado: cuenta como puesto, pero no se dice
            // que el procesador va siempre a tope, porque el plan sigue dejándolo bajar.
            if (id == "power-ultimate" && Tweaks.CpuMin100() != true && Tweaks.Overlay() == Tweaks.BestPerformanceOverlay)
                on = "Usas «{plan}» con el modo de energía «Máximo rendimiento» de Windows.";
            on = on.Replace("{plan}", Tweaks.PlanName() ?? "Alto rendimiento"); off = off.Replace("{plan}", Tweaks.PlanName() ?? "Equilibrado");
            if (!tw.TryGetValue(id, out var t) || t.State == "na") return;
            var applied = t.State == "applied";
            list.Add(new("tweak:" + id, applied ? "ok" : soft ? "info" : "warn", title, applied ? on : off,
                applied ? null : t.Reboot ? "Hace falta reiniciar para que se note." : null,
                applied || t.Blocked is not null ? null : "tweak:" + id, applied ? null : label, Facts: applied ? null : Tweaks.Evidence(id)));
        }
        Tw("game-mode", "Modo juego", "Encendido.",
           "Apagado: Windows puede actualizar en plena partida.", "Encender modo juego");
        Tw("hags", "Programación de GPU por hardware (HAGS)", "Encendida.",
           "Apagada. Solo hace falta para la generación de fotogramas de DLSS; en lo demás depende del equipo: mide con Frametimes si la pruebas.", "Encender HAGS", soft: true);
        // El plan «Vigia» puede seguir creado aunque Windows use otro (lo cambió otro programa, el fabricante o la persona):
        // entonces no se dice «prueba el plan de Vigia» como si nunca lo hubiera puesto, sino que no es el que está activo.
        if (tw.TryGetValue("power-ultimate", out var pu) && pu.State != "applied" && Tweaks.VigiaPlanInactive())
            Tw("power-ultimate", "Plan de energía", "Usas «{plan}»: enchufado, el procesador va siempre a tope.",
               "Tienes el plan «Vigia» creado, pero Windows está usando «{plan}», que deja bajar el procesador cuando no hace nada. Otro programa o un cambio en Configuración lo pudo cambiar.", "Volver al plan de Vigia", soft: true);
        else
            Tw("power-ultimate", "Plan de energía", "Usas «{plan}»: enchufado, el procesador va siempre a tope.",
               "Usas «{plan}»: el procesador baja de velocidad cuando no hace nada. En la mayoría de PCs sube al instante; si notas tirones, prueba el plan de Vigia y mide.", "Aplicar plan de energía de Vigia", soft: true);
        return list;
    }

    // ---------- RAM ----------
    internal static Check Ram(string board)
    {
        try { return RamFor(ReadRamModules()); }
        catch { return new("ram", "info", "Memoria RAM", "No se pudo leer la velocidad de la RAM.", null, null, null, true); }
    }

    internal sealed record RamModule(string Part, int Configured, int Speed, int Type);
    internal static List<RamModule> ReadRamModules()
    {
        var mods = new List<RamModule>();
        using var s = new ManagementObjectSearcher("SELECT ConfiguredClockSpeed, Speed, PartNumber, SMBIOSMemoryType FROM Win32_PhysicalMemory");
        foreach (var o in s.Get())
            mods.Add(new((o["PartNumber"] as string ?? "").Trim(), Convert.ToInt32(o["ConfiguredClockSpeed"] ?? 0), Convert.ToInt32(o["Speed"] ?? 0), Convert.ToInt32(o["SMBIOSMemoryType"] ?? 0)));
        return mods;
    }

    internal static Check RamFor(IReadOnlyList<RamModule> mods)
    {
        Check Unknown(string detail) => new("ram", "info", "Memoria RAM", detail, null, null, null, true);
        if (mods.Count == 0 || mods.Any(m => m.Configured <= 0))
            return Unknown("No se pudo leer la velocidad de todos los módulos de RAM.");
        var configured = mods.Select(m => m.Configured).Distinct().ToList();
        var rated = mods.Select(m => RatedFromPart(m.Part)).ToList();
        // Speed de SMBIOS no prueba la velocidad de un perfil; nunca sustituye una etiqueta desconocida.
        if (configured.Count != 1 || rated.Any(v => v == 0) || rated.Distinct().Count() != 1 || mods.Select(m => m.Type).Distinct().Count() != 1 || mods.Select(m => m.Part.Trim().ToUpperInvariant()).Distinct().Count() != 1)
            return Unknown("Los módulos son distintos o faltan datos: no se puede confirmar una velocidad nominal común ni el perfil de RAM.");
        var conf = configured[0]; var nominal = rated[0];
        if (conf != nominal)
            return Unknown($"RAM a {conf} MT/s; la etiqueta indica {nominal} MT/s. No se ha leído el estado del perfil EXPO/XMP.");
        return new("ram", "ok", "Memoria RAM", $"RAM a {conf} MT/s en {mods.Count} módulos; coincide con la velocidad de sus etiquetas.", null, null, null);
    }

    /// <summary>Todos los módulos iguales y más lentos que su etiqueta (p. ej. 4800 con etiqueta 6000). No demuestra que el
    /// perfil EXPO/XMP esté apagado, pero basta para decir dónde se enciende. Módulos distintos o sin datos: false.</summary>
    internal static bool BelowLabel(IReadOnlyList<RamModule> mods)
    {
        if (mods.Count == 0 || mods.Any(m => m.Configured <= 0)) return false;
        var rated = mods.Select(m => RatedFromPart(m.Part)).Distinct().ToList();
        if (rated.Count != 1 || rated[0] == 0 || mods.Select(m => m.Configured).Distinct().Count() != 1
            || mods.Select(m => m.Type).Distinct().Count() != 1 || mods.Select(m => m.Part.Trim().ToUpperInvariant()).Distinct().Count() != 1) return false;
        return mods[0].Configured < rated[0];
    }

    /// <summary>La velocidad que pone en la etiqueta del módulo (p. ej. F5-6000J3038, CMK32GX5M2B6000C36, KF560C36).</summary>
    internal static int RatedFromPart(string? part)
    {
        if (string.IsNullOrWhiteSpace(part)) return 0;
        part = part.Trim().ToUpperInvariant();
        var k = KingstonRx().Match(part);   // Kingston: KF5 60 = DDR5-6000, KF4 32 = DDR4-3200
        if (k.Success) return int.Parse(k.Groups[1].Value[1..]) * 100;
        var speeds = SpeedRx().Matches(part).Select(m => int.Parse(m.Value)).Where(v => v is >= 2133 and <= 9600 && (v % 100 == 0 || v is 2133 or 2666 or 2933 or 4266)).Distinct().ToList();
        return speeds.Count == 1 ? speeds[0] : 0;
    }
    [GeneratedRegex(@"^KF(4\d\d|5\d\d)C")] private static partial Regex KingstonRx();
    [GeneratedRegex(@"(?<!\d)\d{4}(?!\d)")] private static partial Regex SpeedRx();

    static string Cap(string s) => s.Length == 0 ? s : char.ToUpperInvariant(s[0]) + s[1..];

    internal static string BiosRam(string board, string p) => Vendor(board) switch
    {
        "msi" => $"pulsa Supr al encender y, en la pantalla principal, activa «{p}» con el perfil 1. Guarda con F10.",
        "asus" => $"pulsa Supr al encender, F7 para el modo avanzado, Ai Tweaker → Ai Overclock Tuner → {p} I. Guarda con F10.",
        "gigabyte" => p == "EXPO" ? "pulsa Supr al encender, Tweaker → XMP/EXPO Profile → el perfil 1. Guarda con F10."
            : "pulsa Supr al encender, Tweaker → Extreme Memory Profile → Profile 1. Guarda con F10.",
        "asrock" => $"pulsa F2 al encender, OC Tweaker → DRAM Configuration → Load {p} Setting → Profile 1. Guarda con F10.",
        _ => $"busca «{p}» o «Memory Profile» en la BIOS y elige el perfil 1.",
    };

    internal static string SelfTest()
    {
        var cases = new (string Part, int Want)[]
        {
            ("ABC-3200-6000", 0), ("ABC-6000-3200", 0),
            ("UD5-6000", 6000), ("F5-6000J3038F16G", 6000), ("CMK32GX5M2B6000C36", 6000), ("KF560C36BBE-16", 6000),
            ("KF432C16BB/8", 3200), ("FLBD532G6000HC38A", 6000), ("M425R1GB4BB0-CQKOL", 0), ("", 0), ("HMCG78AGBUA081N", 0),
        };
        var lines = cases.Select(c =>
        {
            var got = RatedFromPart(c.Part);
            return $"{(got == c.Want ? "OK" : "FAIL")} ram «{c.Part}» -> {got} (esperado {c.Want})";
        }).ToList();
        void T(bool ok, string name) => lines.Add($"{(ok ? "OK" : "FAIL")} {name}");
        RamModule M(string part, int conf) => new(part, conf, 6000, 34);
        T(BelowLabel([M("F5-6000J3038F16G", 4800), M("F5-6000J3038F16G", 4800)]), "ram por debajo de su etiqueta: 4800 con etiqueta 6000");
        T(!BelowLabel([M("F5-6000J3038F16G", 6000), M("F5-6000J3038F16G", 6000)]) && !BelowLabel([]) && !BelowLabel([M("HMCG78AGBUA081N", 4800)])
            && !BelowLabel([M("F5-6000J3038F16G", 4800), M("KF560C36BBE-16", 4800)]) && !BelowLabel([M("F5-6000J3038F16G", 0)]), "ram: a su etiqueta, sin etiqueta, mezclada o sin dato → no se afirma");
        // Cable: pantallas en la integrada teniendo tarjeta aparte
        (string, string) nv = ("NVIDIA GeForce RTX 4070 Ti SUPER", @"PCI\VEN_10DE&DEV_2705"), igp = ("AMD Radeon(TM) Graphics", @"PCI\VEN_1002&DEV_13C0");
        Screen S(string name, bool primary, (string N, string P) a) => new(@"\\.\DISPLAY1", name, 2560, 1440, 240, 240, primary, a.N, a.P);
        T(Cable([S("Odyssey G61SH", true, nv), S("HP Z23n", false, nv)], [nv, igp], false) is { Level: "ok", Detail: "Las 2 pantallas están enchufadas a tu GeForce RTX 4070 Ti SUPER." }, "cable: las dos en la tarjeta → bien");
        T(Cable([S("Odyssey G61SH", true, igp)], [nv, igp], false) is { Level: "warn", How: { } h } c1 && c1.Detail.StartsWith("Odyssey G61SH está enchufada a la placa") && h.Contains("RTX 4070 Ti SUPER"), "cable: principal en la placa → aviso con cómo arreglarlo");
        T(Cable([S("Odyssey G61SH", true, nv), S("HP Z23n", false, igp)], [nv, igp], false) is { Level: "info" }, "cable: solo la secundaria en la placa → sugerencia suave");
        T(Cable([S("Odyssey G61SH", true, igp)], [igp], false) is null && Cable([S("Panel", true, igp)], [nv, igp], true) is null
            && Cable([S("Odyssey G61SH", true, ("Microsoft Basic Display Adapter", @"ROOT\BasicDisplay"))], [nv], false) is null
            && Cable([], [nv], false) is null, "cable: sin tarjeta aparte, portátil, adaptador básico o sin pantallas → nada");
        T(Cable([S("Monitor", true, ("Intel(R) Arc(TM) A770 Graphics", @"PCI\VEN_8086&DEV_56A0"))], [("Intel(R) Arc(TM) A770 Graphics", @"PCI\VEN_8086&DEV_56A0"), ("Intel(R) UHD Graphics 770", @"PCI\VEN_8086&DEV_4680")], false) is { Level: "ok" }, "cable: Intel Arc A770 cuenta como tarjeta aparte");
        return string.Join(Environment.NewLine, lines);
    }

    // ---------- Resizable BAR ----------
    internal static Check ReBar(string board)
    {
        const string title = "Resizable BAR";
        var how = $"Se activa en la BIOS: {BiosReBar(board)}";
        var smi = Path.Combine(Environment.SystemDirectory, "nvidia-smi.exe");
        if (!File.Exists(smi) || Environment.GetEnvironmentVariable("VIGIA_REBAR_GENERIC") == "1") return ReBarAny(board, title, how);
        var txt = Run(smi, "-q -d MEMORY");
        int fb = Total(txt, "FB Memory Usage"), bar = Total(txt, "BAR1 Memory Usage");
        if (fb == 0 || bar == 0) return ReBarAny(board, title, how);
        // Apagado, la ventana se queda en 256 MB. Con cualquier tamaño mayor ya está funcionando, aunque algunas placas
        // lo dejen en 8 GB en vez de toda la memoria: eso no es «apagado».
        if (bar > 256) return new("rebar", "ok", title, "Activado.", null, null, null);
        // 256 MB: puede estar en Enabled en la BIOS y aun así no usarse. Decir por qué, no «actívalo».
        var gpu = Run(smi, "--query-gpu=name --format=csv,noheader").Trim();
        var m = Regex.Match(gpu, @"RTX\s*(?:A\d+|(\d)\d{2,3})", RegexOptions.IgnoreCase);
        var gen = m.Success && m.Groups[1].Success ? int.Parse(m.Groups[1].Value) : 0;   // 2 = RTX 20, 3 = RTX 30...
        if (gpu.Length > 0 && gen is > 0 and < 3 || Regex.IsMatch(gpu, @"\bGTX\b|\bGT\s?\d", RegexOptions.IgnoreCase))
            return new("rebar", "ok", title, $"Tu {gpu.Replace("NVIDIA ", "")} no lo admite (NVIDIA lo trae desde las RTX 30), aunque la BIOS lo tenga activado. No hay nada que hacer.", null, null, null);
        if (!Bios.Uefi())
            return new("rebar", "warn", title, "No funciona: Windows arranca en modo antiguo (Legacy/CSM). Aunque la BIOS lo tenga en Enabled, así no se puede usar.",
                "Para usarlo hay que pasar el disco a GPT y arrancar en UEFI sin CSM. No lo hagas sin copia de seguridad.", null, null);
        var rtx30 = gen == 3
            ? " " + "Con RTX 30, si la tarjeta es de los primeros lotes, a veces hace falta actualizar la BIOS de la tarjeta desde la web de su fabricante."
            : "";
        return new("rebar", "warn", title, "La tarjeta no lo está usando: el procesador solo ve 256 MB de su memoria a la vez. Algunos juegos van más fluidos con él.",
            $"Si en la BIOS ya está en Enabled, revisa que «Above 4G» también lo esté y que CSM esté apagado ({BiosReBar(board)}).{rtx30} Después apaga el PC del todo y vuelve a encender.", null, null);
    }

    internal const string NoDgpu = "Tu PC usa la gráfica integrada";

    /// <summary>Cualquier marca (AMD, Intel Arc, NVIDIA sin nvidia-smi): mira la ventana de memoria más grande que Windows
    /// le asignó a la tarjeta. Apagado se queda en 256 MB. Solo lee los recursos del dispositivo, sin permisos especiales.
    /// Comprobado en una RTX 4070 Ti SUPER: 16.384 MB, igual que el BAR1 de nvidia-smi.</summary>
    static Check ReBarAny(string board, string title, string how)
    {
        var gpus = DiscreteGpus();
        if (gpus.Count == 0) return new("rebar", "info", title, $"{NoDgpu}: Resizable BAR solo sirve con una tarjeta gráfica aparte.", null, null, null);
        var (gname, gpnp) = gpus[0];
        var mb = BarMb(gpnp);
        if (mb is null) return new("rebar", "info", title, "No se pudo leer de la tarjeta gráfica.", how, null, null);
        if (mb > 256) return new("rebar", "ok", title, "Activado.", null, null, null);
        if (OldAmd(gname))
            return new("rebar", "ok", title, $"Tu {gname.Replace("AMD ", "")} no lo admite (AMD lo trae oficialmente desde las RX 6000), aunque la BIOS lo tenga activado. No hay nada que hacer.", null, null, null);
        if (!Bios.Uefi())
            return new("rebar", "warn", title, "No funciona: Windows arranca en modo antiguo (Legacy/CSM). Aunque la BIOS lo tenga en Enabled, así no se puede usar.",
                "Para usarlo hay que pasar el disco a GPT y arrancar en UEFI sin CSM. No lo hagas sin copia de seguridad.", null, null);
        return new("rebar", "warn", title, "La tarjeta no lo está usando: el procesador solo ve 256 MB de su memoria a la vez. Algunos juegos van más fluidos con él.",
            $"Si en la BIOS ya está en Enabled, revisa que «Above 4G» también lo esté y que CSM esté apagado ({BiosReBar(board)}). Después apaga el PC del todo y vuelve a encender.", null, null);
    }

    /// <summary>Tarjetas gráficas aparte, con el id de instancia que entiende cfgmgr32 (el de EnumDisplayDevices no sirve).</summary>
    static List<(string Name, string Pnp)> DiscreteGpus()
    {
        var gpus = new List<(string Name, string Pnp)>();
        try
        {
            using var s = new ManagementObjectSearcher("SELECT Name, PNPDeviceID FROM Win32_VideoController");
            foreach (var o in s.Get())
            {
                var name = ((o["Name"] as string) ?? "").Trim(); var pnp = (o["PNPDeviceID"] as string) ?? "";
                if (Discrete(name, pnp)) gpus.Add((name, pnp));
            }
        }
        catch { }
        return gpus;
    }

    // ---------- Ranura de la tarjeta gráfica ----------
    /// <summary>Con cuántas líneas PCIe trabaja la tarjeta frente a las que admite (x16 normalmente). Menos líneas =
    /// tarjeta en la ranura que no es, mal encajada, un M.2 que le quita líneas o un alargador. Solo se mira el ancho:
    /// la velocidad del enlace baja sola en reposo y daría avisos falsos. En portátiles no aplica (van soldadas a x4/x8).</summary>
    static Check? Slot(bool laptop)
    {
        var gpus = DiscreteGpus();
        if (laptop || gpus.Count == 0) return null;
        return PciWidth(gpus[0].Pnp) is { } w ? SlotFor(gpus[0].Name, w.Width, w.Max, laptop) : null;
    }

    /// <summary>Sin dato fiable (0) o en portátil no se dice nada: un dato desconocido no es un aviso.</summary>
    internal static Check? SlotFor(string gpu, int width, int max, bool laptop)
    {
        if (laptop || width <= 0 || max < 8 || width > max) return null;
        var card = Regex.Replace(gpu, @"^(NVIDIA|AMD|Intel\(R\))\s+", "").Trim();
        const string title = "Ranura de la tarjeta gráfica";
        if (width == max) return new("pcie", "ok", title, $"Tu {card} usa todas las líneas que admite (x{max}).", null, null, null);
        if (width >= 8)
            return new("pcie", "info", title, $"Tu {card} trabaja a x{width} y admite x{max}: usa la mitad de las líneas. En la mayoría de juegos se nota poco.",
                "Suele pasar si está en la segunda ranura larga, si un SSD M.2 comparte líneas con la primera (lo dice el manual de la placa) o si va con un cable alargador. Con el PC apagado y desenchufado, pásala a la ranura larga más cercana al procesador.", null, null);
        return new("pcie", "warn", title, $"Tu {card} trabaja a x{width} y admite x{max}: le llega una parte pequeña de las líneas y pierdes FPS.",
            "Apaga el PC y desenchúfalo, saca la tarjeta y encájala hasta que haga clic en la ranura larga más cercana al procesador. Si sigue igual, mira en el manual de la placa si un SSD M.2 u otra tarjeta comparte líneas con esa ranura.", null, null);
    }

    [StructLayout(LayoutKind.Sequential)] struct DevPropKey { public Guid Fmtid; public uint Pid; }
    [DllImport("cfgmgr32.dll")] static extern int CM_Get_DevNode_PropertyW(uint dn, ref DevPropKey key, out uint type, byte[] buf, ref uint size, uint flags);
    [DllImport("cfgmgr32.dll")] static extern int CM_Get_Parent(out uint parent, uint dn, uint flags);
    [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode)] static extern int CM_Get_Device_IDW(uint dn, [Out] char[] buf, uint len, uint flags);

    // pciprop.h (DEVPKEY_PciDevice_*): 1 = DeviceType, 10 = CurrentLinkWidth, 12 = MaxLinkWidth
    static readonly Guid PciDevice = new("3AB22E31-8264-4B4E-9AF5-A8D2D8E33E62");
    const uint PciDeviceType = 1, PciCurrentLinkWidth = 10, PciMaxLinkWidth = 12;

    static int PciProp(uint dn, uint pid)
    {
        var key = new DevPropKey { Fmtid = PciDevice, Pid = pid };
        var buf = new byte[4]; uint size = 4;
        // 7 = DEVPROP_TYPE_UINT32
        return CM_Get_DevNode_PropertyW(dn, ref key, out var type, buf, ref size, 0) == 0 && type == 7 && size == 4 ? BitConverter.ToInt32(buf, 0) : 0;
    }

    static string DevId(uint dn)
    {
        var buf = new char[256];
        return CM_Get_Device_IDW(dn, buf, (uint)buf.Length, 0) == 0 ? new string(buf).TrimEnd('\0') : "";
    }

    /// <summary>Ancho del enlace entre la tarjeta y la placa. Las AMD y las Intel Arc llevan un conmutador PCIe propio:
    /// el chip gráfico siempre dice x16 (habla con su conmutador), y el enlace con la placa es el del puerto de subida
    /// de ese conmutador (tipos 10 y 9, mismo fabricante que la tarjeta). Si ahí no hay dato, no se afirma nada.</summary>
    internal static (int Width, int Max)? PciWidth(string pnpId)
    {
        if (pnpId.Length == 0 || CM_Locate_DevNodeW(out var dn, pnpId, 0) != 0) return null;
        var vendor = Regex.Match(pnpId, @"VEN_[0-9A-F]{4}", RegexOptions.IgnoreCase).Value;
        var node = dn;
        for (var i = 0; i < 4 && vendor.Length > 0 && CM_Get_Parent(out var up, node, 0) == 0; i++)
        {
            if (PciProp(up, PciDeviceType) is not (9 or 10) || !DevId(up).Contains(vendor, StringComparison.OrdinalIgnoreCase)) break;
            node = up;
        }
        int width = PciProp(node, PciCurrentLinkWidth), max = PciProp(node, PciMaxLinkWidth);
        return width > 0 && max > 0 ? (width, max) : null;
    }

    internal static string SlotSelfTest()
    {
        var lines = new List<string>();
        void Ck(bool ok, string what) => lines.Add($"{(ok ? "OK" : "FAIL")} ranura: {what}");
        const string nv = "NVIDIA GeForce RTX 4070 Ti SUPER";
        Ck(SlotFor(nv, 16, 16, false) is { Key: "pcie", Level: "ok", Detail: "Tu GeForce RTX 4070 Ti SUPER usa todas las líneas que admite (x16)." }, "x16 de x16 → bien");
        Ck(SlotFor("NVIDIA GeForce RTX 4060", 8, 8, false) is { Level: "ok" }, "tarjeta que solo admite x8, a x8 → bien");
        Ck(SlotFor(nv, 8, 16, false) is { Level: "info", How: { } h8, Fix: null } c8 && c8.Detail.Contains("x8 y admite x16") && h8.Contains("M.2"), "x8 de x16 → sugerencia suave, sin botón");
        Ck(SlotFor(nv, 4, 16, false) is { Level: "warn", Fix: null } && SlotFor(nv, 1, 16, false) is { Level: "warn" } && SlotFor("AMD Radeon RX 7600", 4, 8, false) is { Level: "warn" }, "x4 o menos → aviso");
        Ck(SlotFor(nv, 8, 16, true) is null && SlotFor(nv, 0, 16, false) is null && SlotFor(nv, 16, 0, false) is null && SlotFor(nv, 4, 4, false) is null && SlotFor(nv, 16, 8, false) is null,
            "portátil, sin dato, tarjeta de x4 o dato incoherente → nada");
        Ck(PciWidth("") is null && PciWidth(@"PCI\VEN_FFFF&DEV_FFFF\NO_EXISTE") is null, "dispositivo que no existe → sin dato");
        return string.Join(Environment.NewLine, lines);
    }

    /// <summary>Todas las gráficas que ve Windows (nombre e id PCI), estén o no con pantalla.</summary>
    internal static List<(string Name, string Pnp)> Adapters()
    {
        var list = new List<(string, string)>();
        for (uint i = 0; ; i++)
        {
            var ad = NewDD();
            if (!EnumDisplayDevicesW(null, i, ref ad, 0)) break;
            if (!list.Any(a => a.Item2 == ad.DeviceID)) list.Add((ad.DeviceString.Trim(), ad.DeviceID));
        }
        return list;
    }

    /// <summary>
    /// Pantalla enchufada a la placa (gráfica integrada) teniendo una tarjeta gráfica aparte. Solo cuenta si su adaptador es
    /// de verdad la integrada de AMD o Intel: adaptadores sin PCI (básico de Microsoft, escritorio remoto, pantallas virtuales)
    /// no dicen nada del cable. En portátiles la pantalla interna va a la integrada a propósito: no se revisa.
    /// </summary>
    internal static Check? Cable(IReadOnlyList<Screen> screens, IReadOnlyList<(string Name, string Pnp)> adapters, bool laptop)
    {
        var dgpu = adapters.FirstOrDefault(a => Discrete(a.Name, a.Pnp));
        if (laptop || dgpu.Name is null || screens.Count == 0) return null;
        static bool Igpu(Screen s) => (s.AdapterPnp.Contains("VEN_1002", StringComparison.OrdinalIgnoreCase) || s.AdapterPnp.Contains("VEN_8086", StringComparison.OrdinalIgnoreCase))
            && !Discrete(s.Adapter, s.AdapterPnp);
        var card = Regex.Replace(dgpu.Name, @"^(NVIDIA|AMD|Intel\(R\))\s+", "").Trim();
        const string title = "Cable de la pantalla";
        var off = screens.Where(Igpu).ToList();
        if (off.Count == 0)
            return screens.All(s => Discrete(s.Adapter, s.AdapterPnp))
                ? new("cable", "ok", title, screens.Count == 1 ? $"Enchufada a tu {card}." : $"Las {screens.Count} pantallas están enchufadas a tu {card}.", null, null, null)
                : null;
        var how = $"Apaga el PC y pasa el cable de la salida de la placa (junto a los USB) a una salida de tu {card}.";
        var one = off.Count == 1;
        var who = one ? off[0].Name : string.Join(", ", off.Select(s => s.Name));
        var plugged = one ? $"{who} está enchufada a la placa" : $"{who} están enchufadas a la placa";
        return off.Any(s => s.Primary)
            ? new("cable", "warn", title, $"{plugged}, no a tu {card}. Los juegos en esa pantalla van por la gráfica integrada o copian cada imagen a la placa: menos FPS y más retraso.", how, null, null)
            : new("cable", "info", title, $"{plugged}, no a tu {card}. Si juegas en esa pantalla, pásala a la tarjeta gráfica.", how, null, null);
    }

    /// <summary>Tarjeta aparte, no la integrada del procesador (con esa no aplica).</summary>
    internal static bool Discrete(string name, string pnp)
    {
        if (pnp.Contains("VEN_10DE", StringComparison.OrdinalIgnoreCase)) return true;   // NVIDIA
        if (pnp.Contains("VEN_1002", StringComparison.OrdinalIgnoreCase)) return Regex.IsMatch(name, @"\bRX\s*\d|Radeon\s*(Pro|VII)\b", RegexOptions.IgnoreCase);
        if (pnp.Contains("VEN_8086", StringComparison.OrdinalIgnoreCase)) return Regex.IsMatch(name, @"\bArc\b(\(TM\))?\s*(Pro\s*)?[AB]\d{2,3}", RegexOptions.IgnoreCase);
        return false;
    }

    /// <summary>AMD anterior a las RX 6000 (RX 5700, RX 580, Vega): AMD no lo da como compatible.</summary>
    internal static bool OldAmd(string name)
    {
        var m = Regex.Match(name, @"\bRX\s*(\d{3,4})\b", RegexOptions.IgnoreCase);
        if (m.Success) return m.Groups[1].Value.Length == 3 || m.Groups[1].Value[0] < '6';
        return Regex.IsMatch(name, @"\bRX\s*Vega\b|Radeon\s*VII\b", RegexOptions.IgnoreCase);
    }

    [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode)] static extern int CM_Locate_DevNodeW(out uint dn, string id, uint flags);
    [DllImport("cfgmgr32.dll")] static extern int CM_Get_First_Log_Conf(out IntPtr lc, uint dn, uint flags);
    [DllImport("cfgmgr32.dll")] static extern int CM_Get_Next_Res_Des(out IntPtr rd, IntPtr cur, uint type, out uint got, uint flags);
    [DllImport("cfgmgr32.dll")] static extern int CM_Get_Res_Des_Data_Size(out uint size, IntPtr rd, uint flags);
    [DllImport("cfgmgr32.dll")] static extern int CM_Get_Res_Des_Data(IntPtr rd, byte[] buf, uint size, uint flags);
    [DllImport("cfgmgr32.dll")] static extern int CM_Free_Res_Des_Handle(IntPtr rd);
    [DllImport("cfgmgr32.dll")] static extern int CM_Free_Log_Conf_Handle(IntPtr lc);

    /// <summary>Rango de memoria más grande asignado al dispositivo, en MB (ALLOC_LOG_CONF; ResType_Mem y ResType_MemLarge).
    /// MEM_DES y MEM_LARGE_DES empiezan igual: Count, Type, base (8 bytes en +8), fin (8 bytes en +16).</summary>
    internal static long? BarMb(string pnpId)
    {
        if (pnpId.Length == 0 || CM_Locate_DevNodeW(out var dn, pnpId, 0) != 0) return null;
        if (CM_Get_First_Log_Conf(out var lc, dn, 2) != 0) return null;
        long best = 0;
        var owned = new List<IntPtr>();
        try
        {
            foreach (var type in new uint[] { 1, 7 })
            {
                var cur = lc;
                while (owned.Count < 64 && CM_Get_Next_Res_Des(out var rd, cur, type, out _, 0) == 0)
                {
                    owned.Add(rd);
                    if (CM_Get_Res_Des_Data_Size(out var size, rd, 0) == 0 && size >= 24)
                    {
                        var b = new byte[size];
                        if (CM_Get_Res_Des_Data(rd, b, size, 0) == 0) best = Math.Max(best, RangeMb(BitConverter.ToUInt64(b, 8), BitConverter.ToUInt64(b, 16)));
                    }
                    cur = rd;
                }
            }
        }
        catch { }
        finally { foreach (var h in owned) CM_Free_Res_Des_Handle(h); CM_Free_Log_Conf_Handle(lc); }
        return best > 0 ? best : null;
    }

    internal static long RangeMb(ulong start, ulong end) => end > start ? (long)((end - start + 1) / 1048576) : 0;

    internal static string ReBarSelfTest()
    {
        var lines = new List<string>();
        void Ck(bool ok, string what) => lines.Add($"{(ok ? "OK" : "FAIL")} rebar: {what}");
        Ck(Discrete("NVIDIA GeForce RTX 4070 Ti SUPER", @"PCI\VEN_10DE&DEV_2689"), "NVIDIA cuenta como tarjeta aparte");
        Ck(!Discrete("AMD Radeon(TM) Graphics", @"PCI\VEN_1002&DEV_13C0"), "la integrada de AMD no cuenta");
        Ck(Discrete("AMD Radeon RX 7800 XT", @"PCI\VEN_1002&DEV_747E"), "RX 7800 XT cuenta");
        Ck(!Discrete("Intel(R) UHD Graphics 770", @"PCI\VEN_8086&DEV_4680") && !Discrete("Intel(R) Arc(TM) Graphics", @"PCI\VEN_8086&DEV_7D55"), "las integradas de Intel (también Arc integrada) no cuentan");
        Ck(Discrete("Intel(R) Arc(TM) A770 Graphics", @"PCI\VEN_8086&DEV_56A0") && Discrete("Intel(R) Arc(TM) B580 Graphics", @"PCI\VEN_8086&DEV_E20B"), "Arc A770 y B580 cuentan");
        Ck(OldAmd("AMD Radeon RX 5700 XT") && OldAmd("Radeon RX 580 Series") && OldAmd("Radeon RX Vega") && !OldAmd("AMD Radeon RX 6700 XT") && !OldAmd("AMD Radeon RX 9070 XT"), "AMD antes de RX 6000 = no lo admite");
        Ck(RangeMb(0xF800000000, 0xFBFFFFFFFF) == 16384 && RangeMb(0xFC10000000, 0xFC1FFFFFFF) == 256 && RangeMb(5, 5) == 0, "tamaño del rango (16 GB, 256 MB)");
        return string.Join(Environment.NewLine, lines);
    }

    static int Total(string txt, string section)
    {
        var i = txt.IndexOf(section, StringComparison.Ordinal); if (i < 0) return 0;
        var m = Regex.Match(txt[i..], @"Total\s*:\s*(\d+)\s*MiB");
        return m.Success ? int.Parse(m.Groups[1].Value) : 0;
    }

    static string BiosReBar(string board) => Vendor(board) switch
    {
        "msi" => "Supr al encender, F7, Settings → Advanced → PCI Subsystem Settings: «Above 4G memory» y «Re-Size BAR Support» en Enabled. Guarda con F10.",
        "asus" => "Supr al encender, F7, Advanced → PCI Subsystem Settings: «Above 4G Decoding» y «Re-Size BAR Support» en Enabled. Guarda con F10.",
        "gigabyte" => "Supr al encender, Settings → IO Ports: «Above 4G Decoding» y «Re-Size BAR Support» en Enabled. Guarda con F10.",
        "asrock" => "F2 al encender, Advanced → PCI Configuration: «Above 4G Decoding» y «Re-Size BAR Support» en Enabled. Guarda con F10.",
        _ => "activa «Above 4G Decoding» y «Re-Size BAR Support». Necesita el arranque UEFI, sin CSM.",
    };

    internal static string Vendor(string board)
    {
        var b = board.ToLowerInvariant();
        return b.Contains("micro-star") || b.Contains("msi") ? "msi" : b.Contains("asus") ? "asus"
             : b.Contains("gigabyte") ? "gigabyte" : b.Contains("asrock") ? "asrock" : "";
    }

    internal static string Cpu()
    {
        try { using var s = new ManagementObjectSearcher("SELECT Manufacturer FROM Win32_Processor"); foreach (var o in s.Get()) return o["Manufacturer"] as string ?? ""; } catch { }
        return "";
    }

    static string Run(string exe, string args)
    {
        try
        {
            using var p = Process.Start(new ProcessStartInfo(exe, args) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true })!;
            var o = p.StandardOutput.ReadToEndAsync();
            if (!p.WaitForExit(8000)) { try { p.Kill(); } catch { } return ""; }
            return o.Result;
        }
        catch { return ""; }
    }

    // ---------- pantallas ----------
    public static List<Screen> Screens()
    {
        var names = MonitorNames();
        var list = new List<Screen>();
        for (uint i = 0; ; i++)
        {
            var ad = NewDD();
            if (!EnumDisplayDevicesW(null, i, ref ad, 0)) break;
            if ((ad.StateFlags & DISPLAY_DEVICE_ATTACHED_TO_DESKTOP) == 0) continue;
            var dm = NewDM();
            if (!EnumDisplaySettingsW(ad.DeviceName, ENUM_REGISTRY_SETTINGS, ref dm) && !EnumDisplaySettingsW(ad.DeviceName, ENUM_CURRENT_SETTINGS, ref dm)) continue;
            int w = dm.dmPelsWidth, h = dm.dmPelsHeight, hz = dm.dmDisplayFrequency, max = hz;
            for (var m = 0; ; m++)
            {
                var x = NewDM();
                if (!EnumDisplaySettingsW(ad.DeviceName, m, ref x)) break;
                if (x.dmPelsWidth == w && x.dmPelsHeight == h && x.dmBitsPerPel >= 32) max = Math.Max(max, x.dmDisplayFrequency);
            }
            var mon = NewDD();
            string name = "";
            if (EnumDisplayDevicesW(ad.DeviceName, 0, ref mon, EDD_GET_DEVICE_INTERFACE_NAME))
            {
                // \\?\DISPLAY#MSI3CA9#5&xx&0&UID4353#{...} → DISPLAY\MSI3CA9\5&xx&0&UID4353, igual que WmiMonitorID
                var parts = mon.DeviceID.Split('#');
                if (parts.Length >= 3 && names.TryGetValue($"DISPLAY\\{parts[1]}\\{parts[2]}".ToUpperInvariant(), out var nm)) name = nm;
                if (name == "" && !mon.DeviceString.Contains("Generic", StringComparison.OrdinalIgnoreCase) && !mon.DeviceString.Contains("PnP", StringComparison.OrdinalIgnoreCase)) name = mon.DeviceString;
            }
            if (name == "") name = $"Pantalla {list.Count + 1}";
            list.Add(new(ad.DeviceName, name, w, h, hz, max, (ad.StateFlags & DISPLAY_DEVICE_PRIMARY_DEVICE) != 0, ad.DeviceString.Trim(), ad.DeviceID));
        }
        return list.OrderByDescending(s => s.Primary).ToList();
    }

    static Dictionary<string, string> MonitorNames()
    {
        var d = new Dictionary<string, string>();
        try
        {
            using var s = new ManagementObjectSearcher(@"root\wmi", "SELECT InstanceName, UserFriendlyName FROM WmiMonitorID");
            foreach (var o in s.Get())
            {
                var inst = (o["InstanceName"] as string ?? "").ToUpperInvariant();
                var u = inst.LastIndexOf('_'); if (u > 0) inst = inst[..u];
                if (o["UserFriendlyName"] is ushort[] arr)
                {
                    var nm = new string(arr.TakeWhile(c => c != 0).Select(c => (char)c).ToArray()).Trim();
                    if (nm != "") d[inst] = nm;
                }
            }
        }
        catch { }
        return d;
    }

    static readonly object HzGate = new();
    static System.Threading.Timer? _revert;

    /// <summary>
    /// Sube la frecuencia con copia previa. Si en 15 s no llega Keep(), vuelve sola a la de antes
    /// (por si la pantalla se queda negra o con parpadeos).
    /// </summary>
    public static HzDone SetHz(string device, int hz, Action<HzDone>? reverted = null)
    {
        lock (HzGate)
        {
            var sc = Screens().FirstOrDefault(s => s.Device == device);
            if (sc is null) return new(false, "Esa pantalla ya no está conectada.", false);
            if (hz <= sc.Hz) return new(true, $"Ya está a {sc.Hz} Hz.", false);
            if (hz > sc.MaxHz) return new(false, $"{sc.Name} no ofrece {hz} Hz en {sc.Width} × {sc.Height}.", false);
            var item = new JsonObject { ["t"] = "hz", ["device"] = device, ["w"] = sc.Width, ["h"] = sc.Height, ["hz"] = sc.Hz, ["label"] = $"{sc.Name}: {sc.Width} × {sc.Height} a {sc.Hz} Hz" };
            if (Backups.Save("hz", $"Frecuencia de {sc.Name}", new[] { item }) is null) return new(false, "No se pudo guardar la copia, así que no se cambió nada.", false);
            var r = Change(device, sc.Width, sc.Height, hz);
            if (r != 0) return new(false, $"Windows no aceptó {hz} Hz (código {r}).", false);
            _revert?.Dispose();
            _revert = new System.Threading.Timer(_ =>
            {
                lock (HzGate)
                {
                    if (_revert is null) return;
                    _revert.Dispose(); _revert = null;
                    Change(device, sc.Width, sc.Height, sc.Hz);
                }
                reverted?.Invoke(new(true, $"Volvió a {sc.Hz} Hz porque no confirmaste.", false));
            }, null, 15000, Timeout.Infinite);
            return new(true, $"{sc.Name} ahora va a {hz} Hz. ¿Se ve bien?", true);
        }
    }

    public static HzDone Keep()
    {
        lock (HzGate) { _revert?.Dispose(); _revert = null; }
        return new(true, "Listo, se queda así.", false);
    }

    /// <summary>Para restaurar una copia. Devuelve null si salió bien.</summary>
    internal static string? Restore(string device, int w, int h, int hz)
    {
        var r = Change(device, w, h, hz);
        return r == 0 ? null : $"Windows no aceptó {w} × {h} a {hz} Hz (código {r}).";
    }

    static int Change(string device, int w, int h, int hz)
    {
        var dm = NewDM();
        dm.dmPelsWidth = w; dm.dmPelsHeight = h; dm.dmDisplayFrequency = hz;
        dm.dmFields = DM_PELSWIDTH | DM_PELSHEIGHT | DM_DISPLAYFREQUENCY;
        var t = ChangeDisplaySettingsExW(device, ref dm, IntPtr.Zero, CDS_TEST, IntPtr.Zero);
        return t != 0 ? t : ChangeDisplaySettingsExW(device, ref dm, IntPtr.Zero, CDS_UPDATEREGISTRY, IntPtr.Zero);
    }

    // ---------- Win32 ----------
    const int ENUM_CURRENT_SETTINGS = -1, ENUM_REGISTRY_SETTINGS = -2;
    const int DM_PELSWIDTH = 0x80000, DM_PELSHEIGHT = 0x100000, DM_DISPLAYFREQUENCY = 0x400000;
    const int CDS_UPDATEREGISTRY = 1, CDS_TEST = 2;
    const int DISPLAY_DEVICE_ATTACHED_TO_DESKTOP = 1, DISPLAY_DEVICE_PRIMARY_DEVICE = 4;
    const uint EDD_GET_DEVICE_INTERFACE_NAME = 1;

    static DEVMODE NewDM() => new() { dmSize = (short)Marshal.SizeOf<DEVMODE>(), dmDeviceName = "", dmFormName = "" };
    static DISPLAY_DEVICE NewDD() => new() { cb = Marshal.SizeOf<DISPLAY_DEVICE>(), DeviceName = "", DeviceString = "", DeviceID = "", DeviceKey = "" };

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct DISPLAY_DEVICE
    {
        public int cb;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string DeviceName;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceString;
        public int StateFlags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceID;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceKey;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct DEVMODE
    {
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmDeviceName;
        public short dmSpecVersion, dmDriverVersion, dmSize, dmDriverExtra;
        public int dmFields, dmPositionX, dmPositionY, dmDisplayOrientation, dmDisplayFixedOutput;
        public short dmColor, dmDuplex, dmYResolution, dmTTOption, dmCollate;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmFormName;
        public short dmLogPixels;
        public int dmBitsPerPel, dmPelsWidth, dmPelsHeight, dmDisplayFlags, dmDisplayFrequency;
        public int dmICMMethod, dmICMIntent, dmMediaType, dmDitherType, dmReserved1, dmReserved2, dmPanningWidth, dmPanningHeight;
    }

    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplayDevicesW(string? device, uint i, ref DISPLAY_DEVICE dd, uint flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplaySettingsW(string? device, int mode, ref DEVMODE dm);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int ChangeDisplaySettingsExW(string? device, ref DEVMODE dm, IntPtr hwnd, int flags, IntPtr param);
}
