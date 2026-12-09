namespace Vigia;

/// <summary>Un punto de «Dejarla al máximo». State: ok (ya está), todo (falta), later (primero otro punto),
/// unknown (no se puede leer), opt (opcional: se prueba a mano, nunca se escribe ni cuenta como pendiente).
/// Change solo si la placa deja escribir y el ajuste es editable.</summary>
public record BiosMaxItem(string Id, string Title, string State, string Detail, string? Where, BiosChange? Change);

/// <summary>
/// «Dejarla al máximo» en BIOS (decisión del dueño, 2026-11-10): solo lo que da rendimiento sin overclock — perfil de la
/// RAM (EXPO/XMP), Resizable BAR, Above 4G y, en AMD, Memory Context Restore. Nunca PBO, Curve Optimizer, voltajes ni
/// frecuencias. Con el catálogo de la placa manda el valor real de la BIOS; sin él, lo que ve Windows. Si la placa no deja
/// escribir (o no está en el catálogo), se dice dónde se cambia a mano. La escritura va por el mismo diálogo de riesgos,
/// copia y relectura de siempre (BiosSetup.Apply): aquí solo se decide qué proponer.
/// Con el perfil de la RAM ya puesto se añaden, como opcionales, los ajustes de memoria propios de cada marca (decisión del
/// dueño, 2026-11-16: «más cosas que den menos latencia y más rendimiento»): solo guía, con su riesgo dicho y sin botón.
/// Las rutas de menú salen de los manuales de BIOS de cada fabricante (ver docs/informes/2026-11-16-bios-otras-placas.md).
/// </summary>
public static class BiosMax
{
    public const string NoOverclock = "Lo que da rendimiento sin overclock: nada de PBO, voltajes ni frecuencias.";
    internal static readonly string[] RamAmd = ["AMD EXPO", "EXPO"], RamIntel = ["XMP", "Intel XMP"];
    internal static readonly string[] Bar = ["Re-Size BAR Support"], Above4G = ["Above 4G memory/Crypto Currency mining", "Above 4G Decoding"];
    /// <summary>Ajustes de los que BiosSetup calcula la ruta de menús.</summary>
    internal static readonly string[] Names = [.. RamAmd, .. RamIntel, .. Bar, .. Above4G, BiosSetup.Mcr];

    public static BiosMaxItem[] For(IReadOnlyList<Rig.Check> checks, BiosSetupView? setup, string maker, bool amd, bool ramBelowLabel)
    {
        var vendor = Rig.Vendor(maker);
        var rows = setup is { Available: true } ? setup.Settings.Where(r => r.Info.Visible == "si").ToArray() : [];
        BiosSetting[] Named(string[] names) => rows.Where(r => names.Any(n => r.Info.Name.Trim().Equals(n, StringComparison.OrdinalIgnoreCase))).ToArray();
        Rig.Check? Ck(string key) => checks.FirstOrDefault(c => c.Key == key);
        BiosMaxItem? FromRows(string id, string title, BiosSetting[] found, string on, string off)
        {
            if (found.Length == 0) return null;
            var todo = found.Where(r => r.Recommended is not null).ToArray();
            // sin nada que recomendar: «ya está» solo si ninguno sale apagado; si no, que decida lo que ve Windows
            if (todo.Length == 0) return found.All(r => !r.Current.Equals("Disabled", StringComparison.OrdinalIgnoreCase)) ? new(id, title, "ok", on, null, null) : null;
            var first = todo[0];
            var change = setup!.Writable && todo.Length == 1 && first.Editable ? new BiosChange(first.Id, first.Recommended!.Value) : null;
            return new(id, title, "todo", off, change is null ? Where(vendor, first) : null, change);
        }

        var list = new List<BiosMaxItem>();
        var ramTitle = amd ? "Perfil de la RAM (EXPO)" : "Perfil de la RAM (XMP)";
        var ram = FromRows("ram", ramTitle, Named(amd ? RamAmd : RamIntel), "Activado: la RAM va a la velocidad de su etiqueta.", "Apagado: la RAM va más lenta que su etiqueta.");
        if (ram is null && Ck("ram") is { } rc)
            ram = rc.Level == "ok" ? new("ram", ramTitle, "ok", rc.Detail, null, null)
                : new("ram", ramTitle, "unknown", rc.Detail, ramBelowLabel ? $"Se activa en la BIOS: {Rig.BiosRam(maker, amd ? "EXPO" : "XMP")}" : null, null);
        if (ram is not null) list.Add(ram);

        // Con solo la gráfica integrada, Resizable BAR y Above 4G no aplican.
        var gpu = Ck("rebar");
        if (gpu is { Level: "ok" } && gpu.Detail != "Activado.") list.Add(new("rebar", "Resizable BAR", "ok", gpu.Detail, null, null));   // la tarjeta no lo admite
        else if (gpu is null || !gpu.Detail.StartsWith(Rig.NoDgpu))
        {
            var bar = FromRows("rebar", "Resizable BAR", Named(Bar), "Activado.", "Apagado: la gráfica solo ve 256 MB de su memoria a la vez.");
            // la BIOS dice Enabled pero Windows ve que la tarjeta no lo usa (CSM, Above 4G…): manda Windows
            if (gpu is { Level: "warn" } && bar is not { State: "todo" }) bar = new("rebar", "Resizable BAR", "todo", gpu.Detail, gpu.How, null);
            else if (bar is null && gpu is not null)
                bar = new("rebar", "Resizable BAR", gpu.Level == "ok" ? "ok" : "unknown", gpu.Detail, gpu.Level == "ok" ? null : gpu.How, null);
            if (bar is not null) list.Add(bar);
            var g4 = FromRows("above4g", "Above 4G Decoding", Named(Above4G), "Activado.", "Apagado: Resizable BAR lo necesita.");
            if (g4 is null && gpu is { Level: "ok", Detail: "Activado." })
                g4 = new("above4g", "Above 4G Decoding", "ok", "Activado: Resizable BAR lo necesita y está funcionando.", null, null);
            if (g4 is not null) list.Add(g4);
        }

        // Memory Context Restore (AMD): solo acorta el arranque y solo tiene sentido con el perfil de la RAM puesto.
        if (amd && ram is { State: "todo" })
            list.Add(new("mcr", "Memory Context Restore", "later", "Primero el perfil de la RAM: después de reiniciar, vuelve aquí.", null, null));
        else if (amd && ram is { State: "ok" })
            list.Add(FromRows("mcr", "Memory Context Restore", Named([BiosSetup.Mcr]), "Activado: el PC arranca sin volver a probar la RAM.",
                    "No está activado: en cada encendido vuelve a probar la RAM y tarda más en arrancar.")
                ?? new("mcr", "Memory Context Restore", "unknown", "Solo acorta el arranque. Vigia no pudo leer este ajuste.", McrWhere(vendor), null));
        // Opcionales de cada marca: solo en AMD y con el perfil puesto. Con catálogo, solo los que esa BIOS trae de verdad.
        if (amd && ram is { State: "ok" })
            list.AddRange(Extras(vendor).Where(e => rows.Length == 0 || Named(e.Names).Length > 0).Select(e => e.Item));
        return list.ToArray();
    }

    internal static string McrWhere(string vendor) => vendor switch
    {
        "msi" => "Supr al encender, F7, OC → «Memory Context Restore»: Enabled. Guarda con F10.",
        "asus" => "Supr al encender, F7, Ai Tweaker (o Extreme Tweaker) → DRAM Timing Control → «Memory Context Restore»: Enabled. Guarda con F10.",
        "gigabyte" => "Supr al encender, Tweaker → Advanced Memory Settings → «Memory Context Restore»: Enabled. Guarda con F10.",
        "asrock" => "F2 al encender, Advanced → AMD CBS → UMC Common Options → DDR Options → DDR Memory Features → «Memory Context Restore»: Enabled. Guarda con F10.",
        _ => "Búscalo en el menú de la RAM o de overclock de la BIOS y ponlo en Enabled.",
    };

    internal const string TuneDetail = "Aprieta los tiempos de la RAM más allá de su perfil. Puede bajar la latencia de la memoria o dejar la RAM inestable: después pasa una prueba de memoria larga y, si falla, déjalo como estaba.";

    /// <summary>Ajustes de memoria propios de cada marca (AM5). Names: cómo se llama en el catálogo, para no ofrecer lo que esa BIOS no trae.</summary>
    internal static (string[] Names, BiosMaxItem Item)[] Extras(string vendor) => vendor switch
    {
        "msi" =>
        [
            (["Latency Killer"], new("latency", "Latency Killer", "opt", "Según MSI baja la latencia de la memoria. La propia BIOS avisa de que puede restar rendimiento al procesador: mide antes y después.",
                "Supr al encender, F7, OC → «Latency Killer»: Enabled. Guarda con F10.", null)),
            (["High-Efficiency Mode"], new("ramtune", "High-Efficiency Mode", "opt", TuneDetail,
                "Supr al encender, F7, OC → «High-Efficiency Mode»: Enabled; si te deja elegir nivel, empieza por el más suave. Guarda con F10.", null)),
        ],
        "gigabyte" => [(["Low Latency Support", "XMP/EXPO High Bandwidth Support"], new("ramtune", "Low Latency y High Bandwidth", "opt", TuneDetail,
            "Supr al encender, Tweaker → «Low Latency Support» y «XMP/EXPO High Bandwidth Support»: Enabled. Guarda con F10.", null))],
        "asus" => [(["Ai Overclock Tuner"], new("ramtune", "EXPO Tweaked", "opt", TuneDetail,
            "Supr al encender, F7, Ai Tweaker (o Extreme Tweaker) → Ai Overclock Tuner → «EXPO Tweaked». Guarda con F10.", null))],
        _ => [],
    };

    static string Where(string vendor, BiosSetting r)
    {
        var to = r.Choices.FirstOrDefault(c => c.Value == r.Recommended)?.Text ?? "";
        var menu = r.Menu is { Length: > 0 } m ? string.Join(" → ", m) : r.Info.Form;
        var name = r.Info.Name.Trim();
        return vendor == "msi" ? $"Supr al encender, F7, {menu} → «{name}»: {to}. Guarda con F10." : $"En la BIOS: {menu} → «{name}»: {to}. Guarda con F10.";
    }
}
