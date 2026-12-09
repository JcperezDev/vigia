using System.ComponentModel;
using System.Runtime.InteropServices;

namespace Vigia;

// Funciones de Windows para lo que antes hacían powercfg.exe, sc.exe y «cmd /c mklink»: Vigia no lanza consolas para sus tareas.

/// <summary>Planes de energía e hibernación con las funciones de Windows (powrprof), sin lanzar powercfg.exe.</summary>
internal static class PowerNative
{
    [DllImport("powrprof.dll")] static extern uint PowerGetActiveScheme(IntPtr root, out IntPtr guid);
    [DllImport("powrprof.dll")] static extern uint PowerSetActiveScheme(IntPtr root, ref Guid scheme);
    [DllImport("powrprof.dll")] static extern uint PowerDuplicateScheme(IntPtr root, ref Guid source, ref IntPtr dest);
    [DllImport("powrprof.dll")] static extern uint PowerDeleteScheme(IntPtr root, ref Guid scheme);
    [DllImport("powrprof.dll")] static extern uint PowerWriteFriendlyName(IntPtr root, ref Guid scheme, IntPtr sub, IntPtr setting, byte[] buf, uint size);
    [DllImport("powrprof.dll")] static extern uint PowerWriteDescription(IntPtr root, ref Guid scheme, IntPtr sub, IntPtr setting, byte[] buf, uint size);
    [DllImport("powrprof.dll")] static extern uint PowerReadFriendlyName(IntPtr root, ref Guid scheme, IntPtr sub, IntPtr setting, byte[]? buf, ref uint size);
    [DllImport("powrprof.dll")] static extern uint PowerEnumerate(IntPtr root, IntPtr scheme, IntPtr sub, uint access, uint index, byte[]? buf, ref uint size);
    [DllImport("powrprof.dll")] static extern uint CallNtPowerInformation(int level, ref byte input, uint inSize, IntPtr output, uint outSize);
    [DllImport("kernel32.dll")] static extern IntPtr LocalFree(IntPtr p);

    const uint AccessScheme = 16, NoMoreItems = 259;
    const int SystemReserveHiberFile = 10;

    public static Guid? Active()
    {
        if (PowerGetActiveScheme(IntPtr.Zero, out var p) != 0) return null;
        try { return Marshal.PtrToStructure<Guid>(p); } finally { LocalFree(p); }
    }

    public static void SetActive(Guid scheme)
    {
        var r = PowerSetActiveScheme(IntPtr.Zero, ref scheme);
        if (r != 0) throw new Win32Exception((int)r, "Windows no dejó activar el plan de energía");
    }

    /// <summary>Copia de un plan; null si Windows no tiene ese plan (p. ej. Máximo rendimiento en muchas ediciones).</summary>
    public static Guid? Duplicate(Guid source)
    {
        var dest = IntPtr.Zero;
        if (PowerDuplicateScheme(IntPtr.Zero, ref source, ref dest) != 0 || dest == IntPtr.Zero) return null;
        try { return Marshal.PtrToStructure<Guid>(dest); } finally { LocalFree(dest); }
    }

    public static void Rename(Guid scheme, string name, string description)
    {
        static byte[] Z(string s) => System.Text.Encoding.Unicode.GetBytes(s + "\0");
        var n = Z(name); var d = Z(description);
        var r = PowerWriteFriendlyName(IntPtr.Zero, ref scheme, IntPtr.Zero, IntPtr.Zero, n, (uint)n.Length);
        if (r != 0) throw new Win32Exception((int)r, "Windows no dejó poner el nombre al plan de energía");
        PowerWriteDescription(IntPtr.Zero, ref scheme, IntPtr.Zero, IntPtr.Zero, d, (uint)d.Length);
    }

    /// <summary>Borra un plan. Windows no deja borrar el que está activo: devuelve false.</summary>
    public static bool Delete(Guid scheme) => PowerDeleteScheme(IntPtr.Zero, ref scheme) == 0;

    public static string? Name(Guid scheme)
    {
        uint n = 0; PowerReadFriendlyName(IntPtr.Zero, ref scheme, IntPtr.Zero, IntPtr.Zero, null, ref n);
        if (n == 0) return null;
        var b = new byte[n];
        return PowerReadFriendlyName(IntPtr.Zero, ref scheme, IntPtr.Zero, IntPtr.Zero, b, ref n) == 0 ? System.Text.Encoding.Unicode.GetString(b).TrimEnd('\0') : null;
    }

    /// <summary>Todos los planes que tiene este Windows.</summary>
    public static List<Guid> Schemes()
    {
        var list = new List<Guid>();
        for (uint i = 0; i < 256; i++)
        {
            uint size = 16; var b = new byte[16];
            var r = PowerEnumerate(IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, AccessScheme, i, b, ref size);
            if (r == NoMoreItems || r != 0) break;
            list.Add(new Guid(b));
        }
        return list;
    }

    /// <summary>Encender o apagar la hibernación (crea o quita hiberfil.sys), como «powercfg /hibernate». Necesita administrador.</summary>
    public static void SetHibernate(bool on)
    {
        Privilege.Enable("SeCreatePagefilePrivilege");
        byte v = on ? (byte)1 : (byte)0;
        var st = CallNtPowerInformation(SystemReserveHiberFile, ref v, 1, IntPtr.Zero, 0);
        if (st != 0) throw new Exception(on ? $"Windows no dejó encender la hibernación (0x{st:X8})." : $"Windows no dejó apagar la hibernación (0x{st:X8}).");
    }
}

/// <summary>Activar un privilegio del proceso (lo tiene el administrador, pero viene apagado).</summary>
internal static class Privilege
{
    [StructLayout(LayoutKind.Sequential)] struct Luid { public uint Low; public int High; }
    [StructLayout(LayoutKind.Sequential)] struct TokenPrivileges { public uint Count; public Luid Luid; public uint Attributes; }
    [DllImport("advapi32.dll", SetLastError = true)] static extern bool OpenProcessToken(IntPtr process, uint access, out IntPtr token);
    [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool LookupPrivilegeValueW(string? system, string name, out Luid luid);
    [DllImport("advapi32.dll", SetLastError = true)] static extern bool AdjustTokenPrivileges(IntPtr token, bool disableAll, ref TokenPrivileges state, uint len, IntPtr prev, IntPtr retLen);
    [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);

    public static void Enable(string name)
    {
        if (!OpenProcessToken(GetCurrentProcess(), 0x0020 | 0x0008, out var t)) throw new Win32Exception();   // ADJUST_PRIVILEGES | QUERY
        try
        {
            if (!LookupPrivilegeValueW(null, name, out var luid)) throw new Win32Exception();
            var tp = new TokenPrivileges { Count = 1, Luid = luid, Attributes = 2 };   // SE_PRIVILEGE_ENABLED
            if (!AdjustTokenPrivileges(t, false, ref tp, 0, IntPtr.Zero, IntPtr.Zero) || Marshal.GetLastWin32Error() != 0)
                throw new Win32Exception(Marshal.GetLastWin32Error(), $"Falta el permiso {name} (hace falta administrador)");
        }
        finally { CloseHandle(t); }
    }
}

/// <summary>Tipo de inicio de un servicio con el Administrador de servicios (advapi32), sin lanzar sc.exe.</summary>
internal static class ServiceNative
{
    [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr OpenSCManagerW(string? machine, string? db, uint access);
    [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr OpenServiceW(IntPtr scm, string name, uint access);
    [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern bool ChangeServiceConfigW(IntPtr svc, uint type, uint start, uint error, string? path, string? group, IntPtr tag, string? deps, string? user, string? pass, string? display);
    [DllImport("advapi32.dll", SetLastError = true, EntryPoint = "ChangeServiceConfig2W")] static extern bool SetDelayed(IntPtr svc, uint level, ref int delayed);
    [DllImport("advapi32.dll")] static extern bool CloseServiceHandle(IntPtr h);

    const uint NoChange = 0xFFFFFFFF, ScConnect = 0x0001, SvcChangeConfig = 0x0002, SvcQueryConfig = 0x0001, DelayedInfo = 3;

    /// <summary>Modos como los de sc.exe: auto, delayed-auto, demand, disabled. «auto» quita el retraso, como hacía sc.exe;
    /// con <paramref name="keepDelay"/> el retraso se deja como esté (igual que escribir solo «Start» en el registro).</summary>
    public static void SetStart(string name, string mode, bool keepDelay = false)
    {
        uint start = mode switch { "auto" or "delayed-auto" => 2, "demand" => 3, "disabled" => 4, _ => throw new InvalidOperationException($"Inicio no admitido: {mode}") };
        var scm = OpenSCManagerW(null, null, ScConnect);
        if (scm == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error(), "No se pudo abrir el Administrador de servicios");
        try
        {
            var svc = OpenServiceW(scm, name, SvcChangeConfig | SvcQueryConfig);
            if (svc == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error(), $"No se pudo abrir el servicio {name}");
            try
            {
                if (!ChangeServiceConfigW(svc, NoChange, start, NoChange, null, null, IntPtr.Zero, null, null, null, null))
                    throw new Win32Exception(Marshal.GetLastWin32Error(), $"No se pudo cambiar el servicio {name}");
                if (start == 2 && !keepDelay)
                {
                    int d = mode == "delayed-auto" ? 1 : 0;
                    if (!SetDelayed(svc, DelayedInfo, ref d)) throw new Win32Exception(Marshal.GetLastWin32Error(), $"No se pudo cambiar el retraso del servicio {name}");
                }
            }
            finally { CloseServiceHandle(svc); }
        }
        finally { CloseServiceHandle(scm); }
    }
}

/// <summary>Unión de carpetas (junction) con DeviceIoControl, como «mklink /J», sin lanzar cmd.exe.</summary>
internal static class Junction
{
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern Microsoft.Win32.SafeHandles.SafeFileHandle CreateFileW(string name, uint access, uint share, IntPtr sa, uint disposition, uint flags, IntPtr template);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool DeviceIoControl(Microsoft.Win32.SafeHandles.SafeFileHandle h, uint code, byte[] inBuf, int inSize, IntPtr outBuf, int outSize, out int returned, IntPtr overlapped);

    public static void Create(string link, string target)
    {
        target = Path.GetFullPath(target);
        Directory.CreateDirectory(link);
        var sub = System.Text.Encoding.Unicode.GetBytes(@"\??\" + target);
        var print = System.Text.Encoding.Unicode.GetBytes(target);
        int dataLen = 8 + sub.Length + 2 + print.Length + 2;
        var buf = new byte[8 + dataLen];
        BitConverter.GetBytes(0xA0000003u).CopyTo(buf, 0);                 // IO_REPARSE_TAG_MOUNT_POINT
        BitConverter.GetBytes((ushort)dataLen).CopyTo(buf, 4);
        BitConverter.GetBytes((ushort)0).CopyTo(buf, 8);                    // nombre real: desde 0
        BitConverter.GetBytes((ushort)sub.Length).CopyTo(buf, 10);
        BitConverter.GetBytes((ushort)(sub.Length + 2)).CopyTo(buf, 12);   // nombre visible: tras el real y su cero
        BitConverter.GetBytes((ushort)print.Length).CopyTo(buf, 14);
        sub.CopyTo(buf, 16);
        print.CopyTo(buf, 16 + sub.Length + 2);
        using var h = CreateFileW(link, 0x40000000, 0, IntPtr.Zero, 3, 0x02000000 | 0x00200000, IntPtr.Zero);   // GENERIC_WRITE, OPEN_EXISTING, BACKUP_SEMANTICS | OPEN_REPARSE_POINT
        if (h.IsInvalid) throw new Win32Exception(Marshal.GetLastWin32Error());
        if (!DeviceIoControl(h, 0x000900A4, buf, buf.Length, IntPtr.Zero, 0, out _, IntPtr.Zero))   // FSCTL_SET_REPARSE_POINT
            throw new Win32Exception(Marshal.GetLastWin32Error());
    }
}
