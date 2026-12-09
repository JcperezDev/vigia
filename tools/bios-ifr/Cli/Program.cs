using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using BiosIfr;

Console.OutputEncoding = Encoding.UTF8;
if (args.Length == 3 && args[0] == "--catalog")
{
    var catalog = FirmwareReader.Read(File.ReadAllBytes(args[1]));
    if (catalog.ImageSha256 != "f2700469623a80c9ea4a83bcecf545fefe722e838b148c333516e75eff4a82b4" ||
        catalog.ReadSettings().Count != 1965 || catalog.FormSets.SelectMany(f => f.VarStores)
            .Where(SetupIdentity.Matches).Any(v => v.Size != 3054))
        throw new InvalidDataException("La imagen no coincide con la placa y versión verificadas.");
    // Menús que enseña la pantalla de MSI (Click BIOS): Settings, Overclocking, M-Flash y OC Profiles, enlazados desde
    // el formulario raíz 10001. Las pestañas clásicas de AMI (Main/Advanced/Chipset… 10002–10007) también cuelgan de ahí
    // pero MSI no las enseña; lo que solo se alcanza desde ellas queda sin confirmar (no editable).
    var setup = catalog.FormSets.Single(f => f.VarStores.Any(SetupIdentity.Matches) && f.Forms.Any(x => x.Id == 10001));
    ushort[] menus = [10008, 10010, 10011, 10012];
    string[] names = ["Settings", "Overclocking", "M-Flash", "OC Profiles"];
    if (!menus.Select((id, i) => setup.Links.Any(l => l.From == 10001 && l.To == id) && setup.Forms.Any(x => x.Id == id && x.Name == names[i])).All(ok => ok))
        throw new InvalidDataException("Los menús de MSI no están donde se verificaron.");
    setup.MenuRoots.AddRange(menus);
    using var output = new FileStream(args[2], FileMode.CreateNew, FileAccess.Write);
    JsonSerializer.Serialize(output, EmbeddedCatalog.From(catalog, "MS-7D75", "1.R3", 3054), EmbeddedCatalog.Json);
    return 0;
}
if (args.Length == 1 && args[0] is "--help" or "-h")
{
    Console.WriteLine("Uso: bios-ifr <imagen> [--setup <dump.bin>] --json <salida.json>");
    Console.WriteLine("Catálogo embebido: bios-ifr --catalog <imagen oficial> <salida.json>");
    Console.WriteLine("Solo lee archivos. No accede a variables UEFI. El dump debe contener únicamente los bytes de Setup.");
    Console.WriteLine("La salida debe ser un archivo nuevo; nunca se sobrescriben archivos existentes.");
    return 0;
}
try
{
    if (args.Length < 3 || args[0].StartsWith('-')) throw new ArgumentException("Falta la imagen o la salida JSON. Consulte --help.");
    string imagePath = Path.GetFullPath(args[0]);
    string? setupPath = null, outputPath = null;
    for (int i = 1; i < args.Length; i++)
    {
        string option = args[i];
        if (++i >= args.Length || args[i].StartsWith("--", StringComparison.Ordinal)) throw new ArgumentException($"Falta el valor de {option}.");
        switch (option)
        {
            case "--setup" when setupPath is null: setupPath = Path.GetFullPath(args[i]); break;
            case "--json" when outputPath is null: outputPath = Path.GetFullPath(args[i]); break;
            default: throw new ArgumentException($"Opción desconocida o repetida: {option}.");
        }
    }
    if (outputPath is null) throw new ArgumentException("Es obligatorio --json <salida.json>.");
    if (StringComparer.OrdinalIgnoreCase.Equals(outputPath, imagePath) ||
        (setupPath is not null && StringComparer.OrdinalIgnoreCase.Equals(outputPath, setupPath)))
        throw new ArgumentException("La salida no puede sobrescribir un archivo de entrada.");
    if (File.Exists(outputPath)) throw new ArgumentException("La salida ya existe; elija un nombre nuevo.");
    // Abrir solo archivos ordinarios: no rutas de dispositivo ni proveedores de firmware.
    static byte[] ReadInput(string path, int limit)
    {
        if (path.StartsWith(@"\\", StringComparison.Ordinal) || !File.Exists(path))
            throw new ArgumentException("La entrada debe ser un archivo local existente.");
        using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
        if (stream.Length > limit) throw new InvalidDataException($"La entrada supera el límite de {limit} bytes.");
        byte[] bytes = new byte[(int)stream.Length];
        stream.ReadExactly(bytes);
        return bytes;
    }
    byte[] image = ReadInput(imagePath, FirmwareReader.MaximumImageSize);
    byte[]? setup = setupPath is null ? null : ReadInput(setupPath, 65535);
    var catalog = FirmwareReader.Read(image);
    if (catalog.FormSets.Count == 0) throw new InvalidDataException("No se encontraron formsets HII válidos.");
    var settings = catalog.ReadSettings(setup);
    if (settings.Count == 0) throw new InvalidDataException("No se encontraron ajustes del Setup solicitado.");
    int[] sizes = catalog.FormSets.SelectMany(f => f.VarStores).Where(SetupIdentity.Matches).Select(v => v.Size).Distinct().ToArray();
    if (setup is not null && (sizes.Length != 1 || setup.Length != sizes[0]))
        throw new InvalidDataException($"El dump debe tener el tamaño exacto declarado por Setup ({string.Join(", ", sizes)} bytes); recibido: {setup.Length}.");
    var statistics = new
    {
        catalog.LzmaSections, catalog.MaximumCompressionDepth, catalog.DecompressedBytes, catalog.StringPackages,
        Formsets = catalog.FormSets.Count, Forms = catalog.FormSets.Sum(f => f.Forms.Count),
        Questions = catalog.FormSets.Sum(f => f.QuestionCount), SetupQuestions = settings.Count,
        VisibleYes = settings.Count(s => s.Visible == "si"), VisibleNo = settings.Count(s => s.Visible == "no"),
        VisibleUnknown = settings.Count(s => s.Visible == "desconocido"),
        WithDifferentOffsets = settings.Count(s => s.Dupes.Length != 0)
    };
    var document = new
    {
        SchemaVersion = 1, catalog.ImageSha256, SetupGuid = SetupIdentity.Guid, SetupSizes = sizes,
        HasSetupDump = setup is not null, Statistics = statistics, catalog.Warnings, catalog.CompressionSections, catalog.FormSets, Settings = settings
    };
    var options = new JsonSerializerOptions
    {
        WriteIndented = true, PropertyNamingPolicy = JsonNamingPolicy.CamelCase, Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping
    };
    string json = JsonSerializer.Serialize(document, options).Replace("\r\n", "\n").Replace("\n", "\r\n") + "\r\n";
    // CreateNew impide truncar entradas a través de alias, enlaces o una ruta de salida equivocada.
    using (var output = new FileStream(outputPath, FileMode.CreateNew, FileAccess.Write, FileShare.None))
    using (var writer = new StreamWriter(output, new UTF8Encoding(false))) writer.Write(json);
    Console.WriteLine(JsonSerializer.Serialize(statistics, options));
    Console.WriteLine($"SHA-256: {catalog.ImageSha256}");
    Console.WriteLine($"JSON: {outputPath}");
    foreach (string warning in catalog.Warnings) Console.Error.WriteLine($"Aviso: {warning}");
    return 0;
}
catch (Exception e) when (e is ArgumentException or IOException or InvalidDataException or UnauthorizedAccessException or OverflowException)
{
    Console.Error.WriteLine($"Error: {e.Message}");
    return 1;
}
