using System.Management;
using Microsoft.Win32;

namespace Vigia;

/// <summary>
/// «Acceso controlado a carpetas» de Seguridad de Windows. Con él activo, abrir un disco físico (\\.\PhysicalDriveN), que es
/// lo que hace la librería de sensores para leer SMART y temperatura, sale como «Acceso a memoria protegida bloqueado»
/// aunque solo se lea. Vigia no lo apaga ni pide excepciones: con la protección activa no abre los discos y lee lo mismo que
/// Windows ya publica (temperatura, horas encendido, desgaste) por WMI, sin tocar el disco directamente.
/// </summary>
static class DiskGuard
{
    const string Key = @"SOFTWARE\Microsoft\Windows Defender\Windows Defender Exploit Guard\Controlled Folder Access";
    const string PolicyKey = @"SOFTWARE\Policies\Microsoft\Windows Defender\Windows Defender Exploit Guard\Controlled Folder Access";

    /// <summary>0 apagado; 1 bloquear; 2 auditar; 3 bloquear solo modificación de disco; 4 auditar solo disco (Microsoft).
    /// Cualquier valor distinto de 0 genera avisos al abrir un disco, así que todos cuentan como activo. Sin leer: se asume activo.</summary>
    internal static bool Protected()
    {
        if (Environment.GetEnvironmentVariable("VIGIA_CFA") is { Length: > 0 } force) return force != "0";   // pruebas
        foreach (var k in new[] { PolicyKey, Key })
        {
            try
            {
                using var rk = Registry.LocalMachine.OpenSubKey(k);
                if (rk?.GetValue("EnableControlledFolderAccess") is int v) return v != 0;
            }
            catch { return true; }
        }
        return false;
    }

    /// <summary>Lo que Windows sabe de cada disco sin abrirlo (MSFT_StorageReliabilityCounter): modelo → "Tipo|Sensor" → valor,
    /// con las mismas claves que la librería de sensores. Necesita permisos de administrador o SYSTEM; sin ellos sale vacío.</summary>
    internal static Dictionary<string, Dictionary<string, double>> Read()
    {
        var res = new Dictionary<string, Dictionary<string, double>>();
        try
        {
            const string ns = @"root\Microsoft\Windows\Storage";
            // Esta lectura se hace con el candado de Telemetry y en el bucle del servicio: WMI sin tope podría dejarlos colgados.
            var opt = new System.Management.EnumerationOptions { Timeout = TimeSpan.FromSeconds(10), ReturnImmediately = false };
            // Se liberan el buscador, la colección y cada objeto: los sondeos se repiten cada 30 s.
            var disks = new List<(string Model, ManagementObject Obj)>();
            using (var s = new ManagementObjectSearcher(new ManagementScope(ns), new ObjectQuery("SELECT ObjectId, DeviceId, FriendlyName FROM MSFT_PhysicalDisk"), opt))
            using (var col = s.Get())
                foreach (ManagementObject d in col) disks.Add(((d["FriendlyName"] as string)?.Trim() ?? "", d));
            // Dos discos del mismo modelo: no se publica ninguno (Salud de discos ya los da por N/D).
            var twins = disks.Select(x => x.Model).GroupBy(n => n).Where(g => g.Count() > 1).Select(g => g.Key).ToHashSet();
            foreach (var (model, d) in disks)
                using (d)
                {
                    if (model.Length == 0 || twins.Contains(model)) continue;
                    // El contador no se puede pedir por su clase (sale vacío): Windows solo lo da asociado a su disco,
                    // igual que Get-StorageReliabilityCounter.
                    using var rel = d.GetRelated("MSFT_StorageReliabilityCounter", null, null, null, null, null, false, opt);
                    foreach (ManagementObject r in rel)
                        using (r)
                        {
                            var v = res.TryGetValue(model, out var ex) ? ex : res[model] = new();
                            if (Num(r["Temperature"]) is double t && t > 0 && t < 150) v["Temperature|Temperature"] = t;
                            if (Num(r["TemperatureMax"]) is double tm && tm > 0 && tm < 150) v["Temperature|Warning Temperature"] = tm;
                            // Wear no se publica: Windows da 0 incluso a discos que por SMART van al 95 %, y 100 % de vida sería mentira.
                            if (Num(r["PowerOnHours"]) is double h && h > 0) v["Factor|Power On Hours"] = h;
                        }
                }
        }
        catch { }
        return res;
    }

    static double? Num(object? o) => o is null ? null : Convert.ToDouble(o);
}
