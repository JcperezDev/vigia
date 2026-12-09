namespace Vigia;

// Pasa una ISO de Windows a una memoria USB para instalar desde ella, todo desde Vigia: sin programas aparte,
// sin PowerShell ni consolas (API de Windows en IsoNative.cs). Quien la usa solo pone la memoria.
// Solo acepta memorias USB extraíbles: nunca discos internos, el de arranque, el del sistema ni discos externos.
// La memoria se borra: la UI pide confirmar dos veces y aquí se vuelve a comprobar el disco justo antes.
// Formato: una partición FAT32. GPT para PCs con UEFI (lo que pide Windows 11) o, si se pide, MBR activa,
// que arranca también en PCs antiguos con BIOS; en ese caso se comprueba el código de arranque antes de decir «listo».
// Si install.wim pasa de 4 GB (límite de FAT32) se parte en install.swm con DISM, como documenta Microsoft.
public static partial class IsoBuild
{
    public record UsbDrive(int Number, string Name, long Bytes, string Serial, string[] Letters);
    public record UsbDone(bool Ok, string Message, string? Letter, double Minutes);

    const long Fat32Max = 32L << 30;          // Format-Volume no crea FAT32 de más de 32 GB
    const long FileMax = (4L << 30) - 1;      // tamaño máximo de un archivo en FAT32
    const long MinUsb = 7L << 30, MaxUsb = 256L << 30;

    public static List<UsbDrive> UsbList()
    {
        // BusType USB + medio extraíble (Win32_DiskDrive): deja fuera discos externos con datos.
        try
        {
            var removable = RemovableUsbIndexes();
            var list = new List<UsbDrive>();
            foreach (var d in Wmi(StorageNs, "SELECT Number, FriendlyName, BusType, IsBoot, IsSystem, Size, SerialNumber FROM MSFT_Disk"))
            {
                if (d["Number"] is null) continue;
                var f = Facts(d, removable);
                if (Eligible(f)) list.Add(new(f.Number, (d["FriendlyName"] as string ?? "").Trim(), f.Bytes, Serial(d), Letters(f.Number)));
            }
            return list;
        }
        catch { return []; }
    }

    /// <summary>Tamaño de la partición: toda la memoria menos 16 MB de margen, hasta el máximo que Windows formatea en FAT32.</summary>
    internal static long UsbPartitionBytes(long diskBytes) => Math.Min(diskBytes - (16L << 20), Fat32Max - (1L << 20));

    /// <summary>Respuesta automática del USB: null si no se marcó nada (la memoria queda como la ISO).</summary>
    /// El nombre de la cuenta solo cuenta con «cuenta local»; vacío = Windows lo pide al instalar.
    internal static string? UsbUnattend(bool skipChecks, bool localAccount, string? user = null) =>
        skipChecks || localAccount ? Unattend(new Options("", "", 0, [], false, localAccount, localAccount ? user : null, skipChecks)) : null;

    public static UsbDone ToUsb(string iso, int number, string serial, bool legacy, Action<Progress> report, bool skipChecks = false, bool localAccount = false, string? user = null)
    {
        if (PathGuard.IsoProblem(iso, true) is { } problem) return new(false, problem, null, 0);
        if (localAccount && UserError(user) is { } ue) return new(false, ue, null, 0);
        if (number is < 0 or > 128 || string.IsNullOrWhiteSpace(serial)) throw new ArgumentException(nameof(number));
        if (Busy) return new(false, "Vigia ya está trabajando con una ISO.", null, 0);
        Busy = true; _cancel = false;
        var sw = System.Diagnostics.Stopwatch.StartNew();
        bool isoMounted = false;
        const int N = 4;
        try
        {
            if (!File.Exists(iso) || !iso.EndsWith(".iso", StringComparison.OrdinalIgnoreCase)) return UFail("No encuentro la ISO.");
            // 0. el disco tiene que seguir siendo la misma memoria USB que eligió el usuario
            var d = UsbList().FirstOrDefault(x => x.Number == number && x.Serial == serial);
            if (d is null) return UFail("Esa memoria USB ya no está o cambió. Vuelve a elegirla.");
            var isoRoot = Path.GetPathRoot(Path.GetFullPath(iso))?.TrimEnd('\\', ':');
            if (isoRoot is { Length: 1 } && d.Letters.Contains(isoRoot, StringComparer.OrdinalIgnoreCase))
                return UFail("La ISO está dentro de esa misma memoria USB. Cópiala antes a otro disco.");

            // 1. revisar la ISO antes de borrar nada
            report(new("Revisando la ISO", 1, N, null));
            var root = Mount(iso); isoMounted = true;
            var src = root.EndsWith('\\') ? root : root + "\\";
            if (!File.Exists(Path.Combine(src, "efi", "boot", "bootx64.efi"))) return UFail("Esa ISO no arranca en UEFI (no trae efi\\boot\\bootx64.efi).");
            if (legacy && (!File.Exists(Path.Combine(src, "bootmgr")) || !File.Exists(Path.Combine(src, "boot", "bcd"))))
                return UFail("Esa ISO no arranca en PCs antiguos (no trae bootmgr ni boot\\bcd). Pásala para PC moderno (UEFI).");
            var wim = Wim(src) ?? throw new Exception("La ISO no trae sources\\install.wim.");
            var files = Directory.EnumerateFiles(src, "*", SearchOption.AllDirectories).ToList();
            long total = files.Sum(f => new FileInfo(f).Length);
            var big = files.Where(f => new FileInfo(f).Length > FileMax).ToList();
            if (big.Any(f => !f.Equals(wim, StringComparison.OrdinalIgnoreCase) || f.EndsWith(".esd", StringComparison.OrdinalIgnoreCase)))
                return UFail($"La ISO trae un archivo de más de 4 GB que no se puede partir: {Path.GetFileName(big[0])}.");
            var size = UsbPartitionBytes(d.Bytes);
            if (total + (256L << 20) > size) return UFail($"No cabe: la ISO ocupa {total / 1_073_741_824.0:0.0} GB.");
            Check();

            // 2. borrar y preparar la memoria (aquí se pierde lo que tenía)
            report(new($"Preparando {d.Name}", 2, N, null));
            char letter;
            ulong offset;
            try { letter = PrepareUsb(number, serial, legacy, size, out offset); }
            catch (Exception ex) { return UFail($"No pude preparar la memoria: {ex.Message}"); }

            var dst = $"{letter}:\\";

            // 3. copiar todo menos install.wim cuando no cabe en FAT32
            long done = 0;
            var wimBig = new FileInfo(wim).Length > FileMax;
            var copy = files.Where(f => !(wimBig && f.Equals(wim, StringComparison.OrdinalIgnoreCase))).ToList();
            long copyTotal = copy.Sum(f => new FileInfo(f).Length);
            foreach (var f in copy)
            {
                Check();
                var to = Path.Combine(dst, Path.GetRelativePath(src, f));
                Directory.CreateDirectory(Path.GetDirectoryName(to)!);
                CopyFile(f, to, n => { done += n; report(new("Copiando Windows a la memoria", 3, N, 100.0 * done / Math.Max(1, copyTotal))); });
                File.SetAttributes(to, FileAttributes.Normal);
            }

            // 4. partir la imagen grande en trozos de 3,8 GB
            if (wimBig)
            {
                report(new("Partiendo la imagen de Windows", 4, N, null));
                Directory.CreateDirectory(Path.Combine(dst, "sources"));
                Must(Dism($"/Split-Image /ImageFile:\"{wim}\" /SWMFile:\"{Path.Combine(dst, "sources", "install.swm")}\" /FileSize:3800",
                    p => report(new("Partiendo la imagen de Windows", 4, N, p))), "partir la imagen");
            }
            // opciones de Windows 11, solo si se marcaron: la misma respuesta automática que la ISO a medida (nunca toca discos)
            if (UsbUnattend(skipChecks, localAccount, user) is { } ua)
                File.WriteAllText(Path.Combine(dst, "autounattend.xml"), ua, new System.Text.UTF8Encoding(false));
            FlushVolume(letter);
            Unmount(iso); isoMounted = false;

            // PCs antiguos: el primer sector del disco y el de la partición tienen que traer código de arranque
            if (legacy)
            {
                var why = BiosBootProblem(ReadDisk(number, 0, 512), ReadDisk(number, offset, 512));
                if (why is not null) return UFail($"Windows ya está copiado, pero la memoria no arrancaría en un PC antiguo: {why}. En un PC con UEFI sí arranca.");
            }
            return new(true, $"Listo: {d.Name} ({letter}:) ya sirve para instalar Windows{(legacy ? ", también en PCs antiguos" : "")}. Arranca el PC desde el USB (en MSI, F11 al encender).", letter.ToString(), sw.Elapsed.TotalMinutes);
        }
        catch (OperationCanceledException) { return UFail("Cancelado. La memoria quedó a medias: vuelve a pasarla antes de usarla."); }
        catch (Exception ex) { return UFail(ex.Message); }
        finally
        {
            if (isoMounted) try { Unmount(iso); } catch { }
            Busy = false; _proc = null;
        }

        UsbDone UFail(string m) => new(false, m, null, sw.Elapsed.TotalMinutes);
    }
}
