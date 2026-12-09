using System.ComponentModel;
using System.Diagnostics;
using System.Management;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using BiosIfr;

namespace Vigia;

public record FirmwareVariable(byte[] Bytes, uint Attributes);
public interface IFirmwareVars
{
    FirmwareVariable Read();
    void Write(byte[] bytes, uint attributes);
    // Solo lectura de otras variables de la placa que deciden qué menús se ven. Nunca se escriben.
    byte[]? ReadOther(string name, Guid guid) => null;
}
public record BiosIdentity(string Board, string Version, bool Uefi, string Cpu);
public record BiosChoice(ulong Value, string Text, bool Allowed);
// A la interfaz va solo lo que pinta (nombre, ayuda, menú, visibilidad, valor): el Setting entero con sus condiciones
// pesaba 9,7 MB en tu placa y no cabía por la tubería del ayudante (8 MB), así que la BIOS se quedaba «escaneando».
public record BiosSettingInfo(string Name, string Help, string Form, string Visible, ulong? Current);
public record BiosSetting(string Id, [property: JsonIgnore] Setting Data, string Current, string Default, bool Editable, string Reason,
    BiosChoice[] Choices, ulong? Recommended, string? Why, string? Risk, string[]? Menu = null)
{
    [JsonPropertyName("data")] public BiosSettingInfo Info => new(Data.Name, Data.Help, Data.Form, Data.Visible, Data.Current);
}
public record BiosBackupInfo(string Id, string Date, BiosDelta[] Changes);
public record BiosSetupView(bool Available, bool Writable, string Message, string? Token, string BitLocker,
    BiosSetting[] Settings, BiosBackupInfo[] Backups, string[] Guidance)
{
    public string Risks => BiosSetup.Risks;
}
public record BiosChange(string Id, ulong Value);
public record BiosDelta(string Id, string Name, int Offset, int Size, ulong Before, ulong After);
public record BiosBackup(string Board, string Version, string ImageSha256, int Size, uint Attributes,
    string Sha256, string WrittenSha256, BiosDelta[] Changes);
public record BiosSetupResult(bool Ok, string Message, string? Backup = null, bool CanRestore = false);

public sealed partial class BiosSetup
{
    public static BiosSetupView Unavailable(string message) => new(false, false, message, null, "unknown", [], [], []);
    public const string Unsupported = "Tu placa/BIOS no está en el catálogo: solo puedo decirte dónde se cambia.";
    public const string Risks = "Si un ajuste no le gusta a la placa, el PC puede no arrancar o reiniciarse en bucle hasta borrar la CMOS. Mira en el manual de tu placa cómo usar el botón o puente Clear CMOS. EXPO/XMP puede dar inestabilidad si la RAM no lo aguanta. Si C: usa BitLocker, al arrancar puede pedir la clave de recuperación. Los cambios son para esta placa y esta versión de BIOS; al actualizar la BIOS se pierden.";
    public const string NextBoot = "Se aplica en el próximo reinicio.";
    public const string Locked = "Tu placa no deja cambiar la BIOS desde Windows: el firmware protege estos ajustes. No se cambió nada. Para cambiarlos, entra a la BIOS al encender el PC (en MSI, tecla Supr).";
    /// <summary>Igual que Locked, pero antes de intentar nada: ya se midió que este firmware rechaza la escritura.</summary>
    public const string Protected = "Esta BIOS protege sus ajustes: no deja guardarlos desde Windows. Vigia te dice dónde está cada uno y te lleva con «Reiniciar y entrar a la BIOS»; se cambian ahí y se guardan con F10.";
    /// <summary>BIOS en las que ya se comprobó que el firmware rechaza escribir Setup (ERROR_WRITE_PROTECT):
    /// se identifican por el SHA-256 de su imagen, que es lo que distingue una BIOS concreta de otra.
    /// Sin esto Vigia da la escritura por buena hasta que falla y ofrece guardar un cambio que esa placa
    /// nunca va a aceptar. Medido en MS-7D75 1.R3 (ERROR_WRITE_PROTECT, nada cambiado).</summary>
    static readonly string[] RejectsWrites = ["f2700469623a80c9ea4a83bcecf545fefe722e838b148c333516e75eff4a82b4"];
    bool FirmwareRejectsWrites() => RejectsWrites.Contains(embedded.ImageSha256);
    string LockFile => Path.Combine(directory, "escritura-bloqueada.json");
    bool IsLocked()
    {
        try { return File.Exists(LockFile) && JsonSerializer.Deserialize<BiosBackup>(File.ReadAllText(LockFile), Program.Json) is { } b && b.Board == embedded.Board && b.Version == embedded.Version && b.ImageSha256 == embedded.ImageSha256; }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException) { return false; }
    }
    readonly IFirmwareVars firmware;
    readonly Func<BiosIdentity> identity;
    readonly Func<string> bitlocker;
    readonly EmbeddedCatalog embedded;
    readonly Catalog catalog;
    readonly string directory;
    readonly object gate = new();
    FirmwareVariable? snapshot;
    IReadOnlyDictionary<string, byte[]>? others;
    BiosIdentity? shownIdentity;
    string? token;
    static readonly Lazy<BiosSetup> live = new(() => new(new WindowsFirmwareVars(), ReadIdentity,
        LoadCatalog(), Settings.Dir, ReadBitLocker));
    public static BiosSetup Live => live.Value;
    public BiosSetup(IFirmwareVars firmware, Func<BiosIdentity> identity, EmbeddedCatalog embedded, string data,
        Func<string>? bitlocker = null)
    {
        this.firmware = firmware; this.identity = identity; this.embedded = embedded;
        catalog = embedded.ToCatalog(); directory = Path.Combine(data, "bios-copias");
        this.bitlocker = bitlocker ?? (() => "unknown");
    }
    internal static EmbeddedCatalog LoadCatalog()
    {
        using var stream = typeof(BiosSetup).Assembly.GetManifestResourceStream("Vigia.bios.MS-7D75_1.R3.json")
            ?? throw new InvalidDataException("Falta el catálogo de BIOS.");
        return JsonSerializer.Deserialize<EmbeddedCatalog>(stream, EmbeddedCatalog.Json)!;
    }
    static string Hash(byte[] bytes) => Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
    // Windows da el nombre comercial con el código entre paréntesis («MAG B650 TOMAHAWK WIFI (MS-7D75)»): vale el código exacto o ese final exacto.
    bool Matches(BiosIdentity i) => (i.Board == embedded.Board || i.Board.EndsWith($"({embedded.Board})", StringComparison.Ordinal))
        && i.Version == embedded.Version && i.Uefi;
    /// <summary>Menús por los que se llega a un formulario desde las pestañas que enseña la placa
    /// (p. ej. Settings → Advanced → PCIe Subsystem Settings), para decir dónde se cambia a mano. Null si no se llega.</summary>
    internal static string[]? MenuPath(FormSet set, ushort form)
    {
        if (set.MenuRoots.Count == 0) return null;
        var names = set.Forms.GroupBy(f => f.Id).ToDictionary(g => g.Key, g => g.First().Name);
        var back = new Dictionary<ushort, (ushort From, string Name)>();
        var seen = new HashSet<ushort>(set.MenuRoots);
        var queue = new Queue<ushort>(set.MenuRoots);
        var outgoing = set.Links.ToLookup(l => l.From);
        while (queue.Count > 0 && !back.ContainsKey(form) && !set.MenuRoots.Contains(form))
        {
            var at = queue.Dequeue();
            foreach (var l in outgoing[at]) if (seen.Add(l.To)) { back[l.To] = (at, l.Name); queue.Enqueue(l.To); }
        }
        if (!seen.Contains(form)) return null;
        var path = new List<string>();
        var here = form;
        while (back.TryGetValue(here, out var step)) { path.Insert(0, step.Name.Trim().Length > 0 ? step.Name.Trim() : names.GetValueOrDefault(here, "")); here = step.From; }
        path.Insert(0, names.GetValueOrDefault(here, ""));
        return path.Any(p => p.Length == 0) ? null : path.ToArray();
    }
    public static string Id(Setting s) => $"{s.FormSet:N}:{s.FormId}:{s.QuestionId}:{s.Offset}";
    static ulong Read(byte[] b, int offset, int size)
    {
        ulong v = 0; for (int n = 0; n < size; n++) v |= (ulong)b[offset + n] << (8 * n); return v;
    }
    static void Put(byte[] b, int offset, int size, ulong value)
    { for (int n = 0; n < size; n++) b[offset + n] = (byte)(value >> (8 * n)); }
    static bool Fits(ulong value, int size) => size == 8 || size is 1 or 2 or 4 && value < (1ul << (size * 8));

    // Abiertos aparte por su nombre exacto (informe 2026-11-08-bios-opciones): sin valor recomendado y con su aviso.
    // Memory Context Restore solo con EXPO activo (ver Rows).
    internal const string Mcr = "Memory Context Restore", PowerDown = "Power Down Enable";
    internal const string NeedsExpo = "Solo se puede cambiar con EXPO activado.";
    internal const string McrRisk = "Arranca más rápido porque no vuelve a probar la RAM cada vez. Con EXPO, en algunas placas el PC no arranca o se vuelve inestable: se arregla borrando la CMOS.";
    internal const string PowerDownRisk = "Ahorra algo de energía en la RAM, que responde un poco más lento.";
    static bool Opened(string name) => name.Trim() is var n && (n.Equals(Mcr, StringComparison.OrdinalIgnoreCase) || n.Equals(PowerDown, StringComparison.OrdinalIgnoreCase));
    // Se bloquean tanto nombres como formularios; no basta ocultar el control en la interfaz.
    public static bool Blocked(string name, string form) => name.Trim() != "EXPO" && !Opened(name) && Regex.IsMatch(name + " " + form,
        @"secure|security|trusted|tpm|\bptt\b|platform trust|psp|\bcsm\b|legacy|password|credential|flash|update|erase|clear|reset|factory|boot|\bbbs\b|arranque|seguridad|contrase|iommu|\bdma\b|\bvt-d\b|virtualiz|\bsvm\b|\btxt\b|\bsgx\b|\btme\b|memory encryption|\bsme\b|\bsev\b|device guard|windows|key management|voltage|frequency|timing|precision boost|\bpbo\b|curve optimizer" +
        // protecciones y energía de la CPU: quitarlas puede dañar el equipo o hacer que Windows no arranque (NX es obligatorio en Windows 11)
        @"|loadline|\bllc\b|protection|\bvrm\b|digitall power|\bnx\b|no-execute|execute disable|\bpss\b|\bppc\b|c-state|oc explore|workaround|intrusion|gen switch" +
        // overclock extremo, reparto de líneas PCIe y qué gráfica arranca primero: se bloquean por nombre, no solo por «ratio»
        @"|\bln2\b|\blanes\b|initiate graphic" +
        // nada de overclock: ratios, núcleos, relojes, RAM, AVX, TDP (EXPO se permite aparte, es la recomendación)
        @"|overclock|ratio|\bccd|core control|clock|speed|\bfclk|\buclk|\bavx|\btdp\b|dfll|spread spectrum|latency killer|try it|context restore|x3d|performance profile|high-efficiency|a-xmp|\bxmp\b|dram|memory oc|memory-z|gfx" +
        // AMD CBS: límites y protecciones térmicas/eléctricas, cifrado de memoria, NUMA, prefetchers, watchdog
        @"|amd cbs|prefetch|watchdog|prochot|thermal|\btdc\b|\bedc\b|performance boost|tsme|scramble|numa|opcache|streaming stores|latency under load|\bari\b",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    // Lee (nunca escribe) las variables auxiliares que el catálogo usa en sus condiciones de visibilidad.
    IReadOnlyDictionary<string, byte[]> ReadOthers()
    {
        var result = new Dictionary<string, byte[]>();
        foreach (var store in catalog.FormSets.SelectMany(f => f.VarStores)
                     .Where(v => v.Kind == "buffer" && !SetupIdentity.Matches(v) && v.Size is > 0 and <= 4096))
        {
            var key = EvaluationContext.OtherKey(store);
            if (result.ContainsKey(key)) continue;
            try { if (firmware.ReadOther(store.Name, store.Guid) is { Length: > 0 } bytes) result[key] = bytes; }
            catch (Exception e) when (e is Win32Exception or InvalidOperationException or UnauthorizedAccessException) { }
        }
        // SystemAccess (AMI) dice con qué contraseña entró alguien al menú de la BIOS: 1 = usuario, y entonces MSI pone en
        // gris casi todo. Solo existe mientras arranca la BIOS; Windows no la puede leer (verificado en MS-7D75 1.R3).
        // Desde Windows nadie entró a ese menú y quien cambia es el administrador que aceptó el UAC: se toma 0. Si se
        // puede leer, manda lo que diga.
        foreach (var store in catalog.FormSets.SelectMany(f => f.VarStores).Where(v => v.Kind == "buffer" && v.Name == "SystemAccess" && v.Size == 1))
            result.TryAdd(EvaluationContext.OtherKey(store), [0]);
        return result;
    }
    bool Coherent(Setting[] settings)
    {
        var one = settings.Where(s => s.Kind == "OneOf" && s.Options.Length > 0).ToArray();
        return one.Length > 0 && one.Count(s => s.Options.Any(o => o.Value == s.Current)) >= Math.Ceiling(one.Length * .95);
    }
    BiosSetting[] Rows(FirmwareVariable variable, BiosIdentity machine, out bool coherent)
    {
        var extra = others ??= ReadOthers();
        var settings = catalog.ReadSettings(variable.Bytes, extra).ToArray(); coherent = Coherent(settings);
        var result = new List<BiosSetting>();
        var contexts = catalog.FormSets.ToDictionary(f => f.Guid, f => new EvaluationContext(f, variable.Bytes, extra));
        bool expoOn = settings.Any(x => x.Name.Trim().Equals("EXPO", StringComparison.OrdinalIgnoreCase) && x.Visible == "si" && x.Current is ulong e && e != 0);
        foreach (var s in settings)
        {
            var context = contexts[s.FormSet];
            var choices = s.Kind == "CheckBox" ? new[] { new BiosChoice(0, "Desactivado", true), new BiosChoice(1, "Activado", true) }
                : s.Options.Where(o => o.Value is not null).Select(o => new BiosChoice(o.Value!.Value, o.Text,
                    Fits(o.Value.Value, s.Size) && o.Conditions.All(c => context.EvaluateBoolean(c.Expression) == false))).ToArray();
            bool bounds = s.Size is 1 or 2 or 4 or 8 && s.Offset >= 0 && s.Offset <= variable.Bytes.Length - s.Size;
            bool ambiguous = s.Dupes.Length > 0 && (settings.Count(x => x.Name.Equals(s.Name, StringComparison.OrdinalIgnoreCase) && x.Visible == "si") != 1 ||
                settings.Any(x => x.Name.Equals(s.Name, StringComparison.OrdinalIgnoreCase) && x.Visible == "desconocido"));
            bool overlap = settings.Any(x => !ReferenceEquals(x, s) && x.Offset < s.Offset + s.Size && s.Offset < x.Offset + x.Size &&
                x.Visible != "no" && (x.Offset != s.Offset || x.Size != s.Size || x.Name != s.Name));
            string reason = Blocked(s.Name, s.Form) ? "Bloqueado por protección de la placa o del arranque."
                : s.Name.Trim().Equals(Mcr, StringComparison.OrdinalIgnoreCase) && !expoOn ? NeedsExpo
                : s.Kind is not ("OneOf" or "CheckBox") ? "Solo lectura: este tipo de ajuste no se puede cambiar desde Vigia."
                : !bounds || s.Current is null ? "No se pudo leer el valor actual."
                : !choices.Any(o => o.Value == s.Current) ? "El valor actual no coincide con las opciones del catálogo."
                : s.Visible != "si" || s.Selectable != "si" ? "La visibilidad o disponibilidad no está confirmada."
                : ambiguous ? "Hay variantes duplicadas: no se puede elegir una sin ambigüedad."
                : overlap ? "Comparte bytes con otro ajuste: solo lectura."
                : !coherent ? "Los valores no concuerdan con el catálogo: escritura bloqueada."
                : variable.Attributes != 7 ? "Los atributos de Setup no permiten una escritura ordinaria." : "";
            var defs = s.Defaults.Select(d => d.Value is ulong v ? Label(s, v) : "Desconocido").Distinct().ToArray();
            ulong? recommended = null; string? why = null, risk = null;
            string name = s.Name.ToLowerInvariant();
            bool amd = machine.Cpu.Contains("AMD", StringComparison.OrdinalIgnoreCase);
            bool intel = machine.Cpu.Contains("Intel", StringComparison.OrdinalIgnoreCase);
            if ((amd || intel) && machine.Uefi)
            {
                bool bar = name.Contains("re-size bar") || name.Contains("resizable bar") || name.Contains("above 4g");
                bool memory = amd ? name is "expo" or "amd expo" : name is "xmp" or "intel xmp";
                if (bar || memory)
                {
                    var target = choices.FirstOrDefault(o => o.Allowed && (Regex.IsMatch(o.Text, @"^(enabled|enable|on)$", RegexOptions.IgnoreCase) ||
                        memory && Regex.IsMatch(o.Text, @"^(expo|xmp)?[ -]*(profile)?[ -]*(1|i)$", RegexOptions.IgnoreCase)));
                    if (target is not null && s.Current is not null && s.Current != target.Value)
                    {
                        recommended = target.Value;
                        why = bar ? "Permite a la gráfica acceder a más memoria; requiere arranque UEFI."
                            : "Usa el perfil de memoria preparado para tu RAM.";
                        risk = memory ? "Puede dar inestabilidad si la RAM no aguanta el perfil." : "La compatibilidad depende de la placa y la gráfica.";
                    }
                }
                // Memory Context Restore entra en «Dejarla al máximo» (decisión del dueño, 2026-11-10): solo AMD y con EXPO ya activo.
                if (amd && expoOn && s.Name.Trim().Equals(Mcr, StringComparison.OrdinalIgnoreCase))
                {
                    var target = choices.FirstOrDefault(o => o.Allowed && Regex.IsMatch(o.Text, @"^(enabled|enable|on)$", RegexOptions.IgnoreCase));
                    if (target is not null && s.Current is not null && s.Current != target.Value)
                    {
                        recommended = target.Value;
                        why = "Arranca más rápido: no vuelve a probar la RAM en cada encendido.";
                    }
                }
            }
            if (s.Name.Trim().Equals(Mcr, StringComparison.OrdinalIgnoreCase)) risk = McrRisk;
            else if (s.Name.Trim().Equals(PowerDown, StringComparison.OrdinalIgnoreCase)) risk = PowerDownRisk;
            var set = catalog.FormSets.FirstOrDefault(f => f.Guid == s.FormSet);
            var menu = set is not null && BiosMax.Names.Contains(s.Name.Trim(), StringComparer.OrdinalIgnoreCase) ? MenuPath(set, s.FormId) : null;
            result.Add(new(Id(s), s, s.Current is ulong current ? Label(s, current) : "Desconocido",
                defs.Length == 0 ? "Desconocido" : string.Join(" / ", defs), reason.Length == 0, reason, choices, recommended, why, risk, menu));
        }
        return result.ToArray();
    }
    static string Label(Setting s, ulong value) => s.Options.FirstOrDefault(o => o.Value == value)?.Text ??
        (s.Kind == "CheckBox" ? value == 0 ? "Desactivado" : value == 1 ? "Activado" : value.ToString() : value.ToString());
    public BiosSetupView Get()
    {
        lock (gate)
        {
            snapshot = null; token = null; shownIdentity = null;
            var machine = identity();
            var guidance = machine.Cpu.Contains("Intel", StringComparison.OrdinalIgnoreCase)
                ? new[] { IntelGuide }
                : Array.Empty<string>();
            BiosSetupView Empty(string message) => new(false, false, message, null, bitlocker(), [], [], guidance);
            // Sin catálogo, la guía es lo único que se enseña: antes AMD se quedaba sin ella aunque el aviso promete
            // «solo puedo decirte dónde se cambia».
            if (!Matches(machine)) return new(false, false, Unsupported, null, bitlocker(), [], [], Guide(machine));
            try
            {
                var data = firmware.Read();
                if (data.Bytes.Length != embedded.SetupSize) return Empty("El tamaño de Setup no coincide: escritura bloqueada.");
                others = ReadOthers();
                var rows = Rows(data, machine, out var coherent);
                snapshot = new((byte[])data.Bytes.Clone(), data.Attributes); shownIdentity = machine; token = Guid.NewGuid().ToString("N");
                bool known = FirmwareRejectsWrites();
                bool locked = known || IsLocked();
                return new(true, coherent && data.Attributes == 7 && !locked, known ? Protected : locked ? Locked : coherent ? "Ajustes leídos de tu BIOS."
                    : "Los valores no concuerdan con el catálogo: escritura bloqueada.", token, bitlocker(), rows, Backups(), guidance);
            }
            catch (Exception e) when (e is Win32Exception or InvalidOperationException or IOException or UnauthorizedAccessException)
            { return Empty("No se pudo leer Setup. Abre Vigia con permisos de administrador para consultar esta placa. " + e.Message); }
        }
    }
    public const string IntelGuide = "Intel: Re-Size BAR y Above 4G Decoding se cambian en PCI Subsystem Settings; XMP, en el perfil de memoria. Sin catálogo Intel no se conoce su valor real: revisa la BIOS antes de decidir. XMP puede dar inestabilidad. No se aplican solos.";
    public const string AmdGuide = "AMD: Re-Size BAR y Above 4G Decoding se cambian en PCI Subsystem Settings; el perfil de la RAM (A-XMP, DOCP o EXPO, según la placa), en el menú de overclock. Sin catálogo de tu placa no se conoce su valor real: revisa la BIOS antes de decidir. El perfil de la RAM puede dar inestabilidad. No se aplican solos.";
    internal static string[] Guide(BiosIdentity machine) =>
        machine.Cpu.Contains("Intel", StringComparison.OrdinalIgnoreCase) ? [IntelGuide]
        : machine.Cpu.Contains("AMD", StringComparison.OrdinalIgnoreCase) ? [AmdGuide] : [];
    BiosBackupInfo[] Backups()
    {
        var result = new List<BiosBackupInfo>();
        if (!Directory.Exists(directory)) return [];
        foreach (var path in Directory.EnumerateFiles(directory, "*.json").OrderDescending())
        {
            var id = Path.GetFileNameWithoutExtension(path); if (!SafeId(id)) continue;
            try
            {
                var backup = JsonSerializer.Deserialize<BiosBackup>(File.ReadAllText(path), Program.Json);
                if (backup is not null && backup.Changes is { Length: > 0 and <= 128 } && backup.Changes.All(d => d is not null) &&
                    backup.Board == embedded.Board && backup.Version == embedded.Version && backup.ImageSha256 == embedded.ImageSha256)
                    result.Add(new(id, id, backup.Changes));
            }
            catch (Exception e) when (e is IOException or JsonException or UnauthorizedAccessException) { }
        }
        return result.ToArray();
    }
    static bool SafeId(string id) => Regex.IsMatch(id, @"^\d{4}-\d{2}-\d{2}_\d{6}_[a-f0-9]{8}$");
    public BiosSetupResult Apply(string? shownToken, BiosChange[] changes, bool understood)
    {
        lock (gate)
        {
            try
            {
                if (!understood) return new(false, "Marca Entiendo los riesgos antes de continuar.");
                if (FirmwareRejectsWrites()) return new(false, Protected);
                if (IsLocked()) return new(false, Locked);
                if (snapshot is null || token != shownToken || shownIdentity is null || !Matches(identity()))
                    return new(false, "La lectura ya no es válida. Vuelve a analizar la BIOS.");
                var rows = Rows(snapshot, shownIdentity, out bool coherent);
                if (!coherent || snapshot.Attributes != 7) return new(false, "Escritura bloqueada por falta de coherencia.");
                if (changes.Length == 0 || changes.Length > 128 || changes.Any(c => c is null || string.IsNullOrEmpty(c.Id)) ||
                    changes.Select(c => c.Id).Distinct().Count() != changes.Length)
                    return new(false, "La lista de cambios no es válida.");
                var next = (byte[])snapshot.Bytes.Clone(); var deltas = new List<BiosDelta>();
                foreach (var change in changes)
                {
                    var row = rows.SingleOrDefault(r => r.Id == change.Id);
                    if (row is null || !row.Editable || !row.Choices.Any(o => o.Allowed && o.Value == change.Value))
                        return new(false, "Un ajuste o su opción destino está bloqueado. Vuelve a analizar.");
                    if (row.Data.Current == change.Value) continue;
                    if (deltas.Any(d => d.Offset < row.Data.Offset + row.Data.Size && row.Data.Offset < d.Offset + d.Size))
                        return new(false, "Dos cambios comparten bytes: no se puede escribir.");
                    Put(next, row.Data.Offset, row.Data.Size, change.Value);
                    deltas.Add(new(change.Id, row.Data.Name, row.Data.Offset, row.Data.Size, row.Data.Current!.Value, change.Value));
                }
                if (deltas.Count == 0) return new(false, "No hay cambios pendientes.");
                // Revalidar también las condiciones y opciones con el resultado conjunto.
                var final = Rows(new(next, snapshot.Attributes), shownIdentity, out var finalCoherent);
                if (!finalCoherent || deltas.Any(d => !final.Any(r => r.Id == d.Id && r.Editable && r.Data.Current == d.After && r.Choices.Any(o => o.Allowed && o.Value == d.After))))
                    return new(false, "Los cambios juntos dejan una opción bloqueada o desconocida.");
                return Write(snapshot, next, deltas.ToArray());
            }
            catch (Exception e) when (e is Win32Exception or IOException or UnauthorizedAccessException or InvalidOperationException or JsonException)
            { return new(false, "No se pudieron guardar los cambios. " + e.Message); }
        }
    }
    BiosSetupResult Write(FirmwareVariable before, byte[] next, BiosDelta[] deltas)
    {
        Directory.CreateDirectory(directory);
        var id = DateTime.Now.ToString("yyyy-MM-dd_HHmmss") + "_" + Guid.NewGuid().ToString("N")[..8];
        var backup = new BiosBackup(embedded.Board, embedded.Version, embedded.ImageSha256, before.Bytes.Length,
            before.Attributes, Hash(before.Bytes), Hash(next), deltas);
        using (var stream = new FileStream(Path.Combine(directory, id + ".bin"), FileMode.CreateNew, FileAccess.Write))
        { stream.Write(before.Bytes); stream.Flush(true); }
        using (var stream = new FileStream(Path.Combine(directory, id + ".json"), FileMode.CreateNew, FileAccess.Write))
        { JsonSerializer.Serialize(stream, backup, Program.Json); stream.Flush(true); }
        var current = firmware.Read();
        if (!Matches(identity()) || current.Attributes != before.Attributes || !current.Bytes.SequenceEqual(before.Bytes))
            return new(false, "Setup cambió desde que se mostró. No se escribió nada; vuelve a analizar.", id);
        token = null; snapshot = null;
        try
        {
            try { firmware.Write((byte[])next.Clone(), before.Attributes); }
            catch (Win32Exception e) when (e.NativeErrorCode == 19)   // ERROR_WRITE_PROTECT: la placa no deja escribir Setup desde Windows
            {
                var after = firmware.Read();
                if (after.Attributes != before.Attributes || !after.Bytes.SequenceEqual(before.Bytes)) throw;
                // no se cambió nada: la copia no sirve de nada y se recuerda para no volver a intentarlo con esta placa y BIOS
                File.Delete(Path.Combine(directory, id + ".json")); File.Delete(Path.Combine(directory, id + ".bin"));
                using (var stream = new FileStream(LockFile, FileMode.Create, FileAccess.Write))
                { JsonSerializer.Serialize(stream, backup with { Changes = [] }, Program.Json); stream.Flush(true); }
                return new(false, Locked);
            }
            var verified = firmware.Read();
            if (verified.Attributes != before.Attributes || !verified.Bytes.SequenceEqual(next))
                return new(false, "La relectura no coincide byte a byte. Puedes intentar Volver a como estaba con la copia.", id, true);
        }
        catch (Exception e) when (e is Win32Exception or IOException or InvalidOperationException or UnauthorizedAccessException)
        { return new(false, "No se pudo confirmar la escritura. Puedes intentar Volver a como estaba con la copia. " + e.Message, id, true); }
        return new(true, NextBoot, id, true);
    }
    public BiosSetupResult Undo(string id, bool understood)
    {
        lock (gate)
        {
            try
            {
                if (!understood) return new(false, "Marca Entiendo los riesgos antes de continuar.");
                if (!SafeId(id) || !Matches(identity())) return new(false, "La copia no corresponde a esta placa y BIOS.");
                var backup = JsonSerializer.Deserialize<BiosBackup>(File.ReadAllText(Path.Combine(directory, id + ".json")), Program.Json)!;
                var original = File.ReadAllBytes(Path.Combine(directory, id + ".bin"));
                if (backup is null || backup.Changes is null || backup.Changes.Any(d => d is null) ||
                    backup.Board != embedded.Board || backup.Version != embedded.Version || backup.ImageSha256 != embedded.ImageSha256 ||
                    original.Length != embedded.SetupSize || backup.Size != original.Length || backup.Attributes != 7 || Hash(original) != backup.Sha256 ||
                    backup.Changes.Length is 0 or > 128)
                    return new(false, "La copia está dañada o no coincide con el catálogo.");
                var current = firmware.Read();
                if (current.Bytes.Length != original.Length || current.Attributes != backup.Attributes) return new(false, "Setup ya no coincide con la copia.");
                var next = (byte[])current.Bytes.Clone(); var expected = (byte[])original.Clone(); var inverse = new List<BiosDelta>();
                var rows = Rows(new(original, backup.Attributes), identity(), out var coherent);
                foreach (var d in backup.Changes)
                {
                    var row = rows.SingleOrDefault(r => r.Id == d.Id);
                    if (!coherent || row is null || !row.Editable || d.Offset != row.Data.Offset || d.Size != row.Data.Size ||
                        !row.Choices.Any(c => c.Allowed && c.Value == d.After) || Read(original, d.Offset, d.Size) != d.Before ||
                        inverse.Any(x => x.Offset < d.Offset + d.Size && d.Offset < x.Offset + x.Size))
                        return new(false, "La lista de cambios de la copia no es válida.");
                    if (Read(current.Bytes, d.Offset, d.Size) != d.After)
                        return new(false, "Alguien cambió después uno de estos valores. No se tocó nada.");
                    Put(expected, d.Offset, d.Size, d.After); Put(next, d.Offset, d.Size, d.Before);
                    inverse.Add(d with { Before = d.After, After = d.Before });
                }
                if (Hash(expected) != backup.WrittenSha256) return new(false, "La copia está dañada o no coincide con el catálogo.");
                return Write(current, next, inverse.ToArray());
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException or Win32Exception or InvalidOperationException)
            { return new(false, "No se pudo restaurar la copia. " + e.Message); }
        }
    }
    public static BiosIdentity ReadIdentity()
    {
        string board = "", version = "";
        try
        {
            using var b = new ManagementObjectSearcher("SELECT Product FROM Win32_BaseBoard");
            foreach (var o in b.Get()) board = (o["Product"] as string ?? "").Trim();
            using var v = new ManagementObjectSearcher("SELECT SMBIOSBIOSVersion FROM Win32_BIOS");
            foreach (var o in v.Get()) version = (o["SMBIOSBIOSVersion"] as string ?? "").Trim();
        }
        catch { }
        return new(board, version, Bios.Uefi(), Rig.Cpu());
    }
    static string ReadBitLocker() => ReadBitLocker(WmiBitLocker, () => BitLockerShell.Read("C:"), NoBitLockerDriver);
    internal static string ReadBitLockerNow() => ReadBitLocker();

    // Win32_EncryptableVolume solo responde a administradores; sin permisos («Acceso denegado») se usa lo mismo que
    // enseña el Explorador. Antes, sin admin salía siempre «No se pudo comprobar BitLocker en C:».
    // Si ninguno de los dos sabe (Windows recortados sin BitLocker), solo se dice «apagado» cuando falta su controlador.
    internal static string ReadBitLocker(Func<string?> wmi, Func<int?> shell, Func<bool>? noDriver = null)
    {
        if (wmi() is { } w) return w;
        var s = BitLockerShell.ForBios(shell());
        return s != "unknown" ? s : noDriver?.Invoke() == true ? "off" : "unknown";
    }

    // Windows no puede arrancar desde un C: cifrado sin el controlador de BitLocker (fvevol): si no está instalado,
    // C: no tiene BitLocker. Ante cualquier duda (otra unidad de sistema, registro ilegible) se responde que no se sabe.
    internal static bool NoBitLockerDriver()
    {
        try
        {
            if (!string.Equals(Path.GetPathRoot(Environment.SystemDirectory), @"C:\", StringComparison.OrdinalIgnoreCase)) return false;
            using var k = Microsoft.Win32.Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Services\fvevol");
            return k is null || !File.Exists(Path.Combine(Environment.SystemDirectory, "drivers", "fvevol.sys"));
        }
        catch { return false; }
    }

    internal static string? WmiBitLocker()
    {
        try
        {
            using var s = new ManagementObjectSearcher(@"root\CIMV2\Security\MicrosoftVolumeEncryption",
                "SELECT ProtectionStatus, ConversionStatus FROM Win32_EncryptableVolume WHERE DriveLetter='C:'");
            foreach (var o in s.Get())
            {
                if (o["ProtectionStatus"] is null || o["ConversionStatus"] is null) return null;
                return Convert.ToInt32(o["ProtectionStatus"]) == 1 || Convert.ToInt32(o["ConversionStatus"]) > 0 ? "on" : "off";
            }
        }
        catch { }
        return null;
    }
}

// Solo el adaptador real conoce las API nativas; los tests inyectan IFirmwareVars.
public sealed class WindowsFirmwareVars : IFirmwareVars
{
    const string GuidText = "{EC87D643-EBA4-4BB5-A1E5-3F3E36B20DA9}";
    public byte[]? ReadOther(string name, Guid guid)
    {
        using var privilege = new EnvironmentPrivilege();
        var bytes = new byte[4096];
        uint length = GetFirmwareEnvironmentVariableExW(name, guid.ToString("B").ToUpperInvariant(), bytes, (uint)bytes.Length, out _);
        return length == 0 ? null : bytes[..(int)length];
    }
    public FirmwareVariable Read()
    {
        using var privilege = new EnvironmentPrivilege();
        var bytes = new byte[65536];
        uint length = GetFirmwareEnvironmentVariableExW("Setup", GuidText, bytes, (uint)bytes.Length, out var attributes);
        if (length == 0) throw new Win32Exception(Marshal.GetLastWin32Error());
        return new(bytes[..(int)length], attributes);
    }
    public void Write(byte[] bytes, uint attributes)
    {
        using var privilege = new EnvironmentPrivilege();
        if (!SetFirmwareEnvironmentVariableExW("Setup", GuidText, bytes, (uint)bytes.Length, attributes))
            throw new Win32Exception(Marshal.GetLastWin32Error());
    }
    sealed class EnvironmentPrivilege : IDisposable
    {
        IntPtr token; Privileges previous;
        public EnvironmentPrivilege()
        {
            if (!OpenProcessToken(Process.GetCurrentProcess().Handle, 0x28, out token)) throw new Win32Exception(Marshal.GetLastWin32Error());
            try
            {
                if (!LookupPrivilegeValue(null, "SeSystemEnvironmentPrivilege", out long luid)) throw new Win32Exception(Marshal.GetLastWin32Error());
                var requested = new Privileges { Count = 1, Luid = luid, Attributes = 2 };
                if (!AdjustTokenPrivileges(token, false, ref requested, (uint)Marshal.SizeOf<Privileges>(), out previous, out _) || Marshal.GetLastWin32Error() != 0)
                    throw new Win32Exception(Marshal.GetLastWin32Error());
            }
            catch { CloseHandle(token); token = IntPtr.Zero; throw; }
        }
        public void Dispose()
        {
            if (token == IntPtr.Zero) return;
            RestoreTokenPrivileges(token, false, ref previous, 0, IntPtr.Zero, IntPtr.Zero); CloseHandle(token); token = IntPtr.Zero;
        }
    }
    [StructLayout(LayoutKind.Sequential, Pack = 4)] struct Privileges { public uint Count; public long Luid; public uint Attributes; }
    [DllImport("advapi32.dll", SetLastError = true)] static extern bool OpenProcessToken(IntPtr process, uint access, out IntPtr token);
    [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool LookupPrivilegeValue(string? system, string name, out long luid);
    [DllImport("advapi32.dll", SetLastError = true)] static extern bool AdjustTokenPrivileges(IntPtr token, bool all, ref Privileges privileges, uint length, out Privileges previous, out uint returned);
    [DllImport("advapi32.dll", EntryPoint = "AdjustTokenPrivileges", SetLastError = true)] static extern bool RestoreTokenPrivileges(IntPtr token, bool all, ref Privileges privileges, uint length, IntPtr previous, IntPtr returned);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true, SetLastError = true)] static extern uint GetFirmwareEnvironmentVariableExW(string name, string guid, byte[] buffer, uint size, out uint attributes);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true, SetLastError = true)] static extern bool SetFirmwareEnvironmentVariableExW(string name, string guid, byte[] buffer, uint size, uint attributes);
}
