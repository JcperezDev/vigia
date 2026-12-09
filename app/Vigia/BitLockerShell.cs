using System.Runtime.InteropServices;

namespace Vigia;

/// <summary>
/// BitLocker de una unidad tal como lo ve el Explorador (propiedad System.Volume.BitLockerProtection). No pide
/// administrador, a diferencia de Win32_EncryptableVolume. Valores del esquema de Windows (propsys.dll): 1 activado,
/// 2 apagado, 3 cifrando, 4 descifrando, 5 en pausa, 6 bloqueado, 7 no se puede activar, 8 esperando activación.
/// null = no se pudo leer.
/// </summary>
public static class BitLockerShell
{
    public static int? Read(string drive)
    {
        try
        {
            if (PSGetPropertyKeyFromName("System.Volume.BitLockerProtection", out var key) != 0) return null;
            var iid = typeof(IShellItem2).GUID;
            if (SHCreateItemFromParsingName(drive.TrimEnd('\\') + "\\", IntPtr.Zero, ref iid, out var item) != 0 || item is null) return null;
            try { return item.GetInt32(ref key, out var v) == 0 ? v : null; }
            finally { Marshal.ReleaseComObject(item); }
        }
        catch (Exception e) when (e is COMException or InvalidCastException or ArgumentException) { return null; }
    }

    /// <summary>Para avisos de BIOS: si hay datos cifrados (o puede pedir la clave), «on»; apagado, «off».</summary>
    public static string ForBios(int? v) => v switch
    {
        1 or 3 or 4 or 5 or 6 or 8 => "on",
        0 or 2 or 7 => "off",
        _ => "unknown",
    };

    [StructLayout(LayoutKind.Sequential)] public struct PropertyKey { public Guid FormatId; public uint PropertyId; }

    [DllImport("propsys.dll", CharSet = CharSet.Unicode)]
    static extern int PSGetPropertyKeyFromName(string name, out PropertyKey key);
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    static extern int SHCreateItemFromParsingName(string path, IntPtr bindContext, ref Guid iid,
        [MarshalAs(UnmanagedType.Interface)] out IShellItem2? item);

    [ComImport, Guid("7e9fb0d3-919f-4307-ab2e-9b1860310c93"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellItem2
    {
        // IShellItem
        void BindToHandler(); void GetParent(); void GetDisplayName(); void GetAttributes(); void Compare();
        // IShellItem2 (en orden de la vtable)
        void GetPropertyStore(); void GetPropertyStoreWithCreateObject(); void GetPropertyStoreForKeys();
        void GetPropertyDescriptionList(); void Update(); void GetProperty(); void GetCLSID(); void GetFileTime();
        [PreserveSig] int GetInt32(ref PropertyKey key, out int value);
    }
}
