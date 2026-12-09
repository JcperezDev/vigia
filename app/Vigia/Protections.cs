namespace Vigia;

/// <summary>
/// Protecciones: zonas de Windows que los ajustes de Vigia no tocan mientras estén encendidas. Se eligen en la primera
/// pantalla. Las comprueba el motor de ajustes (Tweaks.BlockedReason), no solo la interfaz.
/// Cada ajuste del catálogo dice en «protect» qué zonas toca; si alguna está protegida, no se ofrece ni se aplica.
/// La impresora ya no es una protección: «Apagar la impresión» es un ajuste más, con Aplicar y Deshacer. Un «print» guardado
/// por una versión anterior se descarta en Clean.
/// </summary>
public static class Protections
{
    public record Zone(string Id, string Title, string Detail);

    public static readonly Zone[] Zones =
    [
        new("update", "Windows Update", "No se cambia cuándo ni cómo se instalan las actualizaciones de Windows ni de los drivers."),
        new("laptop", "Batería y suspensión", "No se cambia el plan de energía, la hibernación ni el ahorro de USB y PCIe. Pensada para portátiles."),
    ];

    /// <summary>Versión de la licencia que se acepta en la primera pantalla.</summary>
    public const string TermsVersion = "gpl-3.0";

    internal static Func<IReadOnlyCollection<string>>? Override;   // para --selftest
    internal static bool? BatteryOverride;

    /// <summary>¿Tiene batería? (portátil). Si Windows no lo sabe, se da por que no.</summary>
    public static bool HasBattery()
    {
        if (BatteryOverride is { } b) return b;
        try { return Suggestions.HasBattery(); } catch { return false; }
    }

    /// <summary>Las de fábrica: en un portátil, «Batería y suspensión»; en un PC de escritorio, ninguna.</summary>
    public static List<string> Defaults() => HasBattery() ? ["laptop"] : [];

    /// <summary>Solo ids conocidos y sin repetir (lo que venga de la interfaz se filtra aquí).</summary>
    public static List<string> Clean(IEnumerable<string>? ids) =>
        (ids ?? []).Where(id => Zones.Any(z => z.Id == id)).Distinct().ToList();

    // Windows Update se protege siempre en el motor, aunque una configuración antigua o la UI no lo marque.
    public static IReadOnlyCollection<string> Active() => (Override?.Invoke() ?? (Settings.Load().Protect is { } p ? Clean(p) : Defaults())).Append("update").Distinct().ToArray();

    /// <summary>El nombre de la primera protección encendida que bloquea estas zonas, o null.</summary>
    public static string? Blocking(IEnumerable<string> zones, IReadOnlyCollection<string>? active = null)
    {
        var on = active ?? Active();
        var hit = zones.FirstOrDefault(on.Contains);
        return hit is null ? null : Zones.FirstOrDefault(z => z.Id == hit)?.Title ?? hit;
    }
}
