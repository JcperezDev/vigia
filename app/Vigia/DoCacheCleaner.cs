using System.Runtime.InteropServices;
using Microsoft.Win32;

namespace Vigia;

// Windows avisa del progreso por aquí; Vigia solo contesta «sigue» (nunca deja un puntero vacío al limpiador).
// Tienen que ser públicos y de primer nivel: .NET solo deja pasarle a Windows por COM tipos visibles desde fuera
// (dentro de una clase interna fallaba con «The specified type must be visible from COM» y no se limpiaba nada).
[ComVisible(true), Guid("6E793361-73C6-11D0-8469-00AA00442901"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IEmptyVolumeCacheCallBack
{
    [PreserveSig] int ScanProgress(ulong spaceUsed, uint flags, [MarshalAs(UnmanagedType.LPWStr)] string? status);
    [PreserveSig] int PurgeProgress(ulong freed, ulong toBeFreed, uint flags, [MarshalAs(UnmanagedType.LPWStr)] string? status);
}

[ComVisible(true), ClassInterface(ClassInterfaceType.None)]
public sealed class DoCacheProgress : IEmptyVolumeCacheCallBack
{
    public int ScanProgress(ulong spaceUsed, uint flags, string? status) => 0;
    public int PurgeProgress(ulong freed, ulong toBeFreed, uint flags, string? status) => 0;
}

/// <summary>Caché de Optimización de distribución con el limpiador que Windows registra para ella (el mismo que usa su
/// «Liberar espacio»), por COM y sin PowerShell. Lo que borra y lo que deja (archivos fijados, descargas en curso) lo decide Windows.</summary>
static class DoCacheCleaner
{
    internal const string Key = @"SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer\VolumeCaches\Delivery Optimization Files";

    [ComImport, Guid("8FCE5227-04DA-11d1-A004-00805F8ABE06"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IEmptyVolumeCache
    {
        [PreserveSig] int Initialize(IntPtr hkRegKey, [MarshalAs(UnmanagedType.LPWStr)] string volume, out IntPtr displayName, out IntPtr description, out uint flags);
        [PreserveSig] int GetSpaceUsed(out ulong used, IntPtr callback);
        [PreserveSig] int Purge(ulong toFree, IntPtr callback);
        [PreserveSig] int ShowProperties(IntPtr hwnd);
        [PreserveSig] int Deactivate(out uint flags);
    }

    /// <summary>El CLSID del limpiador tal como lo registra Windows; null si no está.</summary>
    internal static Guid? Clsid()
    {
        try
        {
            using var k = Registry.LocalMachine.OpenSubKey(Key);
            return k?.GetValue(null) is string s && Guid.TryParse(s, out var g) ? g : null;
        }
        catch { return null; }
    }

    /// <summary>purge = false: solo pregunta cuánto ocupa (no borra). true: limpia. Devuelve (ok, bytes que decía ocupar, error).
    /// Corre en su propio hilo STA con tiempo máximo; si Windows tarda más, se le deja terminar solo.</summary>
    internal static (bool Ok, ulong Used, string? Error) Run(bool purge, TimeSpan max)
    {
        (bool, ulong, string?) res = (false, 0, "Windows no respondió a tiempo.");
        var th = new Thread(() => res = Core(purge)) { IsBackground = true, Name = "DoCacheCleaner" };
        th.SetApartmentState(ApartmentState.STA);
        th.Start();
        return th.Join(max) ? res : (false, 0, "Windows no respondió a tiempo.");
    }

    /// <summary>El aviso de progreso, listo para pasárselo a Windows (hay que soltarlo con Marshal.Release).</summary>
    internal static IntPtr Callback() => Marshal.GetComInterfaceForObject(new DoCacheProgress(), typeof(IEmptyVolumeCacheCallBack));

    static (bool, ulong, string?) Core(bool purge)
    {
        if (Clsid() is not { } clsid) return (false, 0, "Windows no tiene el limpiador de Optimización de distribución.");
        object? o = null; IntPtr cb = IntPtr.Zero;
        try
        {
            o = Activator.CreateInstance(Type.GetTypeFromCLSID(clsid, true)!);
            var vc = (IEmptyVolumeCache)o!;
            using var key = Registry.LocalMachine.OpenSubKey(Key)!;
            var volume = Path.GetPathRoot(Environment.GetFolderPath(Environment.SpecialFolder.Windows)) ?? @"C:\";
            var hr = vc.Initialize(key.Handle.DangerousGetHandle(), volume, out var dn, out var ds, out _);
            if (dn != IntPtr.Zero) Marshal.FreeCoTaskMem(dn);
            if (ds != IntPtr.Zero) Marshal.FreeCoTaskMem(ds);
            if (hr == 1) return (true, 0, null);   // S_FALSE: no hay nada que limpiar
            if (hr < 0) return (false, 0, $"Windows no dejó preparar la limpieza (0x{hr:X8}).");
            cb = Callback();
            ulong used = 0;
            if (vc.GetSpaceUsed(out var u, cb) >= 0) used = u;
            int ph = 0;
            if (purge) ph = vc.Purge(used > 0 ? used : ulong.MaxValue, cb);
            vc.Deactivate(out _);
            return ph < 0 ? (false, used, $"Windows no pudo limpiar (0x{ph:X8}).") : (true, used, null);
        }
        catch (Exception ex) { return (false, 0, $"{ex.Message} (0x{ex.HResult:X8})"); }
        finally
        {
            if (cb != IntPtr.Zero) Marshal.Release(cb);
            if (o is not null && Marshal.IsComObject(o)) Marshal.FinalReleaseComObject(o);
        }
    }
}
