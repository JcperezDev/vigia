using System.ComponentModel;
using System.Management;
using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32.SafeHandles;

namespace Vigia;

// Lo que la ISO y el USB necesitan de Windows, con sus API y sin abrir PowerShell ni consolas:
// - montar la ISO: virtdisk.dll (la misma que usa el Explorador al hacer doble clic en una ISO);
// - ver y preparar discos: el proveedor de almacenamiento de Windows por WMI (MSFT_Disk, MSFT_Partition, MSFT_Volume),
//   que es lo que hay debajo de Get-Disk, Clear-Disk, New-Partition y Format-Volume;
// - leer los primeros sectores para comprobar que la memoria quedó arrancable.
public static partial class IsoBuild
{
    // ---------- montar la ISO sin letra (no aparece en el Explorador ni salta la reproducción automática) ----------
    // Sin «permanente»: Windows la desmonta sola al cerrar el handle, aunque Vigia se cierre a medias.
    static readonly Dictionary<string, SafeFileHandle> Mounted = new(StringComparer.OrdinalIgnoreCase);
    static readonly Guid MicrosoftVendor = new("EC984AEC-A0F9-47e9-901F-71415A66345B");

    static string Mount(string iso)
    {
        iso = Path.GetFullPath(iso);
        Unmount(iso);
        var t = new VirtualStorageType { DeviceId = 1 /* ISO */, VendorId = MicrosoftVendor };
        var op = new OpenParams { Version = 1 };
        int r = OpenVirtualDisk(ref t, iso, 0x000d0000 /* VIRTUAL_DISK_ACCESS_READ */, 0, ref op, out var h);
        if (r != 0) { h.Dispose(); throw new Exception($"No pude abrir la ISO: {new Win32Exception(r).Message}"); }
        try
        {
            var ap = new AttachParams { Version = 1 };
            r = AttachVirtualDisk(h, IntPtr.Zero, 0x1 /* solo lectura */ | 0x2 /* sin letra */, 0, ref ap, IntPtr.Zero);
            if (r != 0) throw new Exception($"No pude abrir la ISO: {new Win32Exception(r).Message}");
            var buf = new char[300]; int size = buf.Length * 2;
            r = GetVirtualDiskPhysicalPath(h, ref size, buf);
            if (r != 0) throw new Exception($"No pude abrir la ISO: {new Win32Exception(r).Message}");
            var phys = new string(buf).TrimEnd('\0');
            // el volumen tarda un momento en aparecer tras montar (más si el PC está ocupado): se espera hasta 10 s
            string? vol = null;
            for (int i = 0; i < 40 && vol is null; i++) { vol = VolumeOf(phys); if (vol is null) Thread.Sleep(250); }
            if (vol is null) throw new Exception("No pude abrir la ISO: Windows la montó pero no le dio unidad. Prueba otra vez.");
            lock (Mounted) Mounted[iso] = h;
            return vol;
        }
        catch { h.Dispose(); throw; }
    }

    static void Unmount(string iso)
    {
        SafeFileHandle? h;
        lock (Mounted) if (!Mounted.Remove(Path.GetFullPath(iso), out h)) return;
        try { DetachVirtualDisk(h, 0, 0); } catch { }
        h.Dispose();
    }

    /// <summary>\\?\Volume{…}\ del dispositivo (\\.\CDROMn, \\.\PhysicalDriveN) o null si aún no tiene volumen.</summary>
    static string? VolumeOf(string device)
    {
        using var dh = CreateFile(device, 0, 3, IntPtr.Zero, 3, 0, IntPtr.Zero);
        if (dh.IsInvalid || !DeviceNumber(dh, out var want)) return null;
        var name = new char[64];
        var fh = FindFirstVolume(name, name.Length);
        if (fh == new IntPtr(-1)) return null;
        try
        {
            do
            {
                var v = new string(name).TrimEnd('\0');
                using var vh = CreateFile(v.TrimEnd('\\'), 0, 3, IntPtr.Zero, 3, 0, IntPtr.Zero);
                if (!vh.IsInvalid && DeviceNumber(vh, out var got) && got.Type == want.Type && got.Number == want.Number) return v;
            } while (FindNextVolume(fh, name, name.Length));
        }
        finally { FindVolumeClose(fh); }
        return null;
    }

    static bool DeviceNumber(SafeFileHandle h, out StorageDeviceNumber n) =>
        DeviceIoControl(h, 0x2D1080 /* IOCTL_STORAGE_GET_DEVICE_NUMBER */, IntPtr.Zero, 0, out n, Marshal.SizeOf<StorageDeviceNumber>(), out _, IntPtr.Zero);

    // ---------- discos: proveedor de almacenamiento de Windows ----------
    const string StorageNs = @"root\Microsoft\Windows\Storage";
    const ushort BusUsb = 7;
    const string BasicDataGpt = "{ebd0a0a2-b9e5-4433-87c0-68b6b72699c7}";

    /// <summary>Lo que decide si un disco se puede ofrecer para borrarlo.</summary>
    internal record DiskFacts(int Number, ushort BusType, bool IsBoot, bool IsSystem, long Bytes, bool Removable);

    /// <summary>Solo memorias USB extraíbles de 7 a 256 GB que no sean el disco de arranque ni el del sistema.
    /// Los discos externos USB «fijos» (los que suelen tener datos) quedan fuera.</summary>
    internal static bool Eligible(DiskFacts d) =>
        d.BusType == BusUsb && !d.IsBoot && !d.IsSystem && d.Removable && d.Bytes is >= MinUsb and <= MaxUsb;

    static List<ManagementObject> Wmi(string ns, string query)
    {
        using var s = new ManagementObjectSearcher(new ManagementScope(ns), new ObjectQuery(query));
        return s.Get().Cast<ManagementObject>().ToList();
    }

    static HashSet<int> RemovableUsbIndexes() =>
        Wmi(@"root\cimv2", "SELECT Index, InterfaceType, MediaType FROM Win32_DiskDrive")
            .Where(m => (m["InterfaceType"] as string) == "USB" && ((m["MediaType"] as string) ?? "").StartsWith("Removable", StringComparison.OrdinalIgnoreCase))
            .Select(m => Convert.ToInt32(m["Index"])).ToHashSet();

    static DiskFacts Facts(ManagementBaseObject d, HashSet<int> removable)
    {
        var n = Convert.ToInt32(d["Number"]);
        return new(n, Convert.ToUInt16(d["BusType"] ?? 0), d["IsBoot"] is true, d["IsSystem"] is true,
                   Convert.ToInt64(d["Size"] ?? 0L), removable.Contains(n));
    }

    static string Serial(ManagementBaseObject d) => ((d["SerialNumber"] as string) ?? "").Trim();

    static string[] Letters(int number) =>
        Wmi(StorageNs, $"SELECT DriveLetter FROM MSFT_Partition WHERE DiskNumber = {number}")
            .Select(p => p["DriveLetter"] is { } v ? Convert.ToChar(v) : '\0').Where(char.IsLetter).Select(c => c.ToString()).ToArray();

    static ManagementObject Disk(int number) =>
        Wmi(StorageNs, $"SELECT * FROM MSFT_Disk WHERE Number = {number}").FirstOrDefault()
            ?? throw new Exception("Esa memoria USB ya no está. Vuelve a elegirla.");

    static ManagementObject Partition(int number, uint partition) =>
        Wmi(StorageNs, $"SELECT * FROM MSFT_Partition WHERE DiskNumber = {number} AND PartitionNumber = {partition}").FirstOrDefault()
            ?? throw new Exception("Windows no encuentra la partición que acaba de crear.");

    /// <summary>Vuelve a comprobar, justo antes de tocarla, que sigue siendo la misma memoria USB extraíble.</summary>
    static ManagementObject SameUsb(int number, string serial)
    {
        var d = Disk(number);
        if (!Eligible(Facts(d, RemovableUsbIndexes())) || Serial(d) != serial)
            throw new Exception("Esa memoria USB ya no está o cambió. Vuelve a elegirla.");
        return d;
    }

    static ManagementBaseObject Call(ManagementObject o, string method, Action<ManagementBaseObject> set)
    {
        var p = o.GetMethodParameters(method);
        set(p);
        var r = o.InvokeMethod(method, p, null);
        var rv = Convert.ToUInt32(r["ReturnValue"]);
        if (rv == 0) return r;
        string? why = null;
        try { if (r.Properties["ExtendedStatus"].Value is ManagementBaseObject es) why = es["Message"] as string; } catch { }
        var what = method switch
        {
            "Clear" => "Windows no dejó borrar la memoria",
            "Initialize" => "Windows no dejó preparar la memoria",
            "CreatePartition" => "Windows no dejó crear la partición",
            "Format" => "Windows no dejó formatear la memoria",
            _ => "Windows no dejó ponerle letra a la memoria",
        };
        throw new Exception($"{what} (código {rv}{(string.IsNullOrWhiteSpace(why) ? "" : ": " + why.Trim())}).");
    }

    /// <summary>Borra la memoria y deja una partición FAT32 «VIGIA» con letra. GPT para PCs con UEFI; MBR activa
    /// para que arranque también en PCs antiguos (BIOS) y en los UEFI. Devuelve la letra.</summary>
    static char PrepareUsb(int number, string serial, bool mbr, long size, out ulong offset)
    {
        var disk = SameUsb(number, serial);
        if (Convert.ToUInt16(disk["PartitionStyle"]) != 0)
        {
            Call(disk, "Clear", p => { p["RemoveData"] = true; p["RemoveOEM"] = true; p["ZeroOutEntireDisk"] = false; });
            disk = SameUsb(number, serial);
        }
        var want = (ushort)(mbr ? 1 : 2);
        if (Convert.ToUInt16(disk["PartitionStyle"]) == 0) Call(disk, "Initialize", p => p["PartitionStyle"] = want);
        disk = SameUsb(number, serial);
        if (Convert.ToUInt16(disk["PartitionStyle"]) != want) throw new Exception("La memoria no quedó con el tipo de partición pedido.");

        var made = Call(disk, "CreatePartition", p =>
        {
            p["Size"] = (ulong)size;
            if (mbr) { p["MbrType"] = (ushort)12; /* FAT32 LBA */ p["IsActive"] = true; }
            else p["GptType"] = BasicDataGpt;
        });
        var pn = Convert.ToUInt32(((ManagementBaseObject)made["CreatedPartition"])["PartitionNumber"]);

        // sin letra hasta tener formato: así Windows no salta con «Hay que formatear el disco»
        ManagementObject? vol = null;
        for (int i = 0; i < 40 && vol is null; i++)
        {
            vol = Partition(number, pn).GetRelated("MSFT_Volume").Cast<ManagementObject>().FirstOrDefault();
            if (vol is null) Thread.Sleep(250);
        }
        if (vol is null) throw new Exception("Windows no le dio volumen a la partición nueva.");
        Call(vol, "Format", p => { p["FileSystem"] = "FAT32"; p["FileSystemLabel"] = "VIGIA"; p["Full"] = false; p["Force"] = true; });
        Call(Partition(number, pn), "AddAccessPath", p => p["AssignDriveLetter"] = true);
        for (int i = 0; i < 40; i++)
        {
            var part = Partition(number, pn);
            offset = Convert.ToUInt64(part["Offset"]);
            if (part["DriveLetter"] is { } v && Convert.ToChar(v) is var c && char.IsLetter(c)) return c;
            Thread.Sleep(250);
        }
        throw new Exception("Windows no le puso letra a la memoria.");
    }

    /// <summary>Que lo escrito llegue a la memoria antes de decir «listo» (lo que hace «Quitar hardware de forma segura»).</summary>
    static void FlushVolume(char letter)
    {
        using var h = CreateFile($@"\\.\{letter}:", 0xC0000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero);
        if (!h.IsInvalid) FlushFileBuffers(h);
    }

    /// <summary>Lee <paramref name="count"/> bytes del disco físico desde <paramref name="offset"/> (alineado a sector).</summary>
    static byte[] ReadDisk(int number, ulong offset, int count)
    {
        using var h = CreateFile($@"\\.\PhysicalDrive{number}", 0x80000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero);
        if (h.IsInvalid) throw new Win32Exception(Marshal.GetLastWin32Error());
        using var fs = new FileStream(h, FileAccess.Read, 0);
        fs.Position = (long)offset;
        var b = new byte[count]; int got = 0;
        while (got < count) { int n = fs.Read(b, got, count - got); if (n <= 0) break; got += n; }
        return b;
    }

    /// <summary>Por qué un PC antiguo (BIOS) no arrancaría con este primer sector del disco (MBR) y de la partición; null si arranca.</summary>
    internal static string? BiosBootProblem(byte[] mbr, byte[] pbr)
    {
        static bool Signed(byte[] s) => s.Length >= 512 && s[510] == 0x55 && s[511] == 0xAA;
        if (!Signed(mbr)) return "el disco no tiene firma de arranque";
        if (mbr.AsSpan(0, 440).IndexOfAnyExcept((byte)0) < 0) return "el disco no tiene código de arranque";
        if (mbr[446] != 0x80) return "la partición no está marcada como activa";
        if (mbr[446 + 4] is not (0x0B or 0x0C)) return "la partición no es FAT32";
        if (!Signed(pbr)) return "la partición no tiene firma de arranque";
        if (Encoding.ASCII.GetString(pbr, 82, 8) != "FAT32   ") return "la partición no es FAT32";
        if (pbr.AsSpan(90, 420).IndexOfAnyExcept((byte)0) < 0) return "la partición no tiene código de arranque";
        return null;
    }

    public static string UsbSelfTest()
    {
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        const long G = 1L << 30;
        var usb = new DiskFacts(3, BusUsb, false, false, 16 * G, true);
        Check(Eligible(usb), "memoria USB extraíble de 16 GB: se ofrece");
        Check(!Eligible(usb with { IsBoot = true }) && !Eligible(usb with { IsSystem = true }), "nunca el disco de arranque ni el del sistema");
        Check(!Eligible(usb with { Removable = false }), "disco externo USB «fijo» (suele tener datos): fuera");
        Check(!Eligible(usb with { BusType = 17 }) && !Eligible(usb with { BusType = 11 }), "discos NVMe o SATA: fuera");
        Check(!Eligible(usb with { Bytes = 4 * G }) && !Eligible(usb with { Bytes = 512 * G }), "menos de 7 GB o más de 256 GB: fuera");
        Check(UsbPartitionBytes(16 * G) == 16 * G - (16L << 20) && UsbPartitionBytes(64 * G) == 32 * G - (1L << 20), "tamaño de la partición: la memoria entera hasta 32 GB");

        // sectores de arranque de ejemplo: lo que dejaría Windows en una memoria MBR activa con FAT32
        var mbr = new byte[512]; mbr[0] = 0x33; mbr[1] = 0xC0; mbr[446] = 0x80; mbr[450] = 0x0C; mbr[510] = 0x55; mbr[511] = 0xAA;
        var pbr = new byte[512]; pbr[0] = 0xEB; Encoding.ASCII.GetBytes("FAT32   ").CopyTo(pbr, 82); pbr[90] = 0x33; pbr[510] = 0x55; pbr[511] = 0xAA;
        Check(BiosBootProblem(mbr, pbr) is null, "MBR con código, partición activa FAT32 con código: arranca en PCs antiguos");
        var noCode = (byte[])mbr.Clone(); noCode[0] = 0; noCode[1] = 0;
        Check(BiosBootProblem(noCode, pbr) == "el disco no tiene código de arranque", "MBR sin código: se avisa en vez de decir «listo»");
        var inactive = (byte[])mbr.Clone(); inactive[446] = 0;
        Check(BiosBootProblem(inactive, pbr) == "la partición no está marcada como activa", "partición no activa: se avisa");
        var pbrNoCode = (byte[])pbr.Clone(); pbrNoCode[90] = 0;
        Check(BiosBootProblem(mbr, pbrNoCode) == "la partición no tiene código de arranque", "partición sin código: se avisa");
        Check(typeof(IsoBuild).GetMethod("Ps", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static) is null,
              "el USB y la ISO no pasan por PowerShell");

        // este PC de verdad: Windows responde y el disco donde está Windows nunca sale en la lista
        try
        {
            var removable = RemovableUsbIndexes();
            var disks = Wmi(StorageNs, "SELECT Number, BusType, IsBoot, IsSystem, Size FROM MSFT_Disk").Where(d => d["Number"] is not null).Select(d => Facts(d, removable)).ToList();
            Check(disks.Count > 0 && disks.Any(d => d.IsBoot || d.IsSystem) && !disks.Any(d => (d.IsBoot || d.IsSystem) && Eligible(d)),
                  $"este PC: {disks.Count} discos leídos sin PowerShell; el de Windows no se ofrece");
        }
        catch (Exception e) { Check(false, $"leer los discos de este PC: {e.Message}"); }

        // montar de verdad una ISO pequeña (sin admin, sin letra) y soltarla
        var dir = Path.Combine(Path.GetTempPath(), "vigia-iso-" + Guid.NewGuid().ToString("N")[..8]);
        var iso = dir + ".iso";
        try
        {
            Directory.CreateDirectory(Path.Combine(dir, "efi", "boot"));
            File.WriteAllText(Path.Combine(dir, "efi", "boot", "prueba.txt"), "vigia");
            dynamic img = Activator.CreateInstance(Type.GetTypeFromProgID("IMAPI2FS.MsftFileSystemImage")!)!;
            img.FileSystemsToCreate = 4; img.VolumeName = "PRUEBA";
            img.Root.AddTree(dir, false);
            var stream = (System.Runtime.InteropServices.ComTypes.IStream)img.CreateResultImage().ImageStream;
            using (var o = File.Create(iso))
            {
                var buf = new byte[1 << 16]; var got = Marshal.AllocHGlobal(4);
                try { while (true) { stream.Read(buf, buf.Length, got); int n = Marshal.ReadInt32(got); if (n <= 0) break; o.Write(buf, 0, n); } }
                finally { Marshal.FreeHGlobal(got); }
            }
            var vol = Mount(iso);
            var read = File.ReadAllText(Path.Combine(vol, "efi", "boot", "prueba.txt"));
            Check(vol.StartsWith(@"\\?\Volume{", StringComparison.Ordinal) && read == "vigia", "la ISO se monta sin letra y se lee (virtdisk, sin PowerShell)");
            Unmount(iso);
            bool gone = false;
            for (int i = 0; i < 20 && !gone; i++) { gone = !Directory.Exists(vol); if (!gone) Thread.Sleep(150); }
            Check(gone, "al terminar, la ISO se desmonta");
        }
        catch (Exception e) { Check(false, $"montar una ISO de prueba: {e.Message}"); }
        finally
        {
            try { Unmount(iso); } catch { }
            try { File.Delete(iso); } catch { }
            try { Directory.Delete(dir, true); } catch { }
        }
        return string.Join(Environment.NewLine, log);
    }

    // ---------- P/Invoke ----------
    struct VirtualStorageType { public int DeviceId; public Guid VendorId; }
    [StructLayout(LayoutKind.Sequential)] struct OpenParams { public int Version; public int RWDepth; }
    [StructLayout(LayoutKind.Sequential)] struct AttachParams { public int Version; public int Reserved; }
    struct StorageDeviceNumber { public int Type; public int Number; public int Partition; }

    [DllImport("virtdisk.dll", CharSet = CharSet.Unicode)] static extern int OpenVirtualDisk(ref VirtualStorageType type, string path, int mask, int flags, ref OpenParams p, out SafeFileHandle h);
    [DllImport("virtdisk.dll")] static extern int AttachVirtualDisk(SafeFileHandle h, IntPtr sd, int flags, int provider, ref AttachParams p, IntPtr overlapped);
    [DllImport("virtdisk.dll")] static extern int DetachVirtualDisk(SafeFileHandle h, int flags, int provider);
    [DllImport("virtdisk.dll", CharSet = CharSet.Unicode)] static extern int GetVirtualDiskPhysicalPath(SafeFileHandle h, ref int size, [Out] char[] path);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern SafeFileHandle CreateFile(string name, uint access, uint share, IntPtr sa, uint disposition, uint flags, IntPtr template);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool DeviceIoControl(SafeFileHandle h, uint code, IntPtr input, int inputLen, out StorageDeviceNumber output, int outputLen, out int returned, IntPtr overlapped);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool FlushFileBuffers(SafeFileHandle h);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr FindFirstVolume([Out] char[] name, int len);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool FindNextVolume(IntPtr h, [Out] char[] name, int len);
    [DllImport("kernel32.dll")] static extern bool FindVolumeClose(IntPtr h);
}
