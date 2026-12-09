using System.Management;
using Microsoft.Win32;

namespace Vigia;

public static partial class Suggestions
{
    static Suggestion AuditInfo(string id, string title, string why, string action = "tool:devmgmt", bool unknown = false) =>
        new(id, "info", title, [why], [], null, [], Acts: [action], Unknown: unknown);

    const int MaxListed = 8;

    /// <summary>Los dispositivos van juntos en una tarjeta (no una por dispositivo, que se veían repetidas): los que tienen error
    /// y, aparte, los deshabilitados (código 22, apagados a propósito: no es un error). Cámara e imagen ya tienen su tarjeta.</summary>
    internal static IEnumerable<Suggestion> DeviceErrorsFor(IReadOnlyList<(string Name, int Code)> devices) =>
        DeviceErrorsFor(devices.Select(d => (d.Name, d.Code, "")).ToList());

    internal static IEnumerable<Suggestion> DeviceErrorsFor(IReadOnlyList<(string Name, int Code, string Class)> devices)
    {
        var all = devices.Where(d => d.Code != 0 && !d.Class.Equals("Camera", StringComparison.OrdinalIgnoreCase) && !d.Class.Equals("Image", StringComparison.OrdinalIgnoreCase))
            .GroupBy(d => (d.Name, d.Code)).Select(g => g.Key).OrderBy(d => d.Name, StringComparer.CurrentCultureIgnoreCase).ToList();
        var errors = all.Where(d => d.Code != 22).ToList();
        var off = all.Where(d => d.Code == 22).ToList();
        if (errors.Count > 0)
            yield return new("device-error", "warn",
                errors.Count == 1 ? "Windows informa de un dispositivo con error" : $"Windows informa de {errors.Count} dispositivos con error",
                ["El código describe el estado del dispositivo, no demuestra una avería."], [], null,
                Listed(errors.Select(d => $"{d.Name} · código {d.Code}").ToList()), Acts: ["tool:devmgmt", "page:wu-drivers"]);
        if (off.Count > 0)
            yield return new("device-disabled", "info",
                off.Count == 1 ? "Hay un dispositivo deshabilitado" : $"Hay {off.Count} dispositivos deshabilitados",
                ["Están apagados en el Administrador de dispositivos (código 22). No es una avería: si los apagaste tú y no los usas, pueden quedarse así."],
                ["Si alguno te hace falta, habilítalo en el Administrador de dispositivos. Vigia no los toca."], null,
                Listed(off.Select(d => d.Name).ToList()), Acts: ["tool:devmgmt"]);
    }

    /// <summary>«Resource Hub proxy» (ACPI\MSFT8000): la BIOS lo declara para dar acceso a GPIO/I2C/SPI desde programas, y su
    /// driver (rhproxy) solo viene en Windows IoT y Enterprise. En Home/Pro sale con código 28 o 31 sin que falte nada: no resta.
    /// Fuente: learn.microsoft.com/windows/apps/develop/devices-sensors/enable-usermode-access</summary>
    internal static bool ExpectedNoDriver(string pnpId, int code) =>
        code is 28 or 31 && pnpId.StartsWith(@"ACPI\MSFT8000\", StringComparison.OrdinalIgnoreCase);

    internal static IEnumerable<Suggestion> ExpectedNoDriverFor(IReadOnlyList<string> names)
    {
        if (names.Count > 0)
            yield return new("device-expected", "ok", "Dispositivo sin driver a propósito",
                ["Windows lo marca con un código, pero es normal en tu edición: su driver solo viene en Windows IoT y Enterprise. No te falta nada."],
                [], null, Listed(names.Distinct().ToList()));
    }

    static List<string> Listed(List<string> names) =>
        names.Count <= MaxListed ? names : [.. names.Take(MaxListed), $"y {names.Count - MaxListed} más en el Administrador de dispositivos"];

    internal static IEnumerable<Suggestion> StandardDriversFor(IEnumerable<(string Name,string Provider,string Inf,string Maker,string Class)> drivers)
    {
        string[] inbox = ["hdaudio.inf", "wdma_usb.inf", "usbaudio2.inf", "netbth.inf", "bth.inf", "bthusb.inf", "netrtwlane.inf", "netwlv64.inf"];
        var hits = drivers.Where(d => d.Provider.StartsWith("Microsoft",StringComparison.OrdinalIgnoreCase)
            && inbox.Contains(d.Inf.ToLowerInvariant()) && d.Maker.Length > 0 && !d.Maker.Contains("Microsoft",StringComparison.OrdinalIgnoreCase)
            && new[]{"MEDIA","NET","BLUETOOTH","AUDIOENDPOINT"}.Contains(d.Class.ToUpperInvariant())
            && !new[]{"virtual","vpn","hyper-v","loopback","tap-","wan miniport"}.Any(v => d.Name.Contains(v,StringComparison.OrdinalIgnoreCase)))
            .Select(d => $"{d.Name} ({d.Inf})").Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (hits.Count > 0)   // una sola tarjeta con la lista: antes salía una por dispositivo, todas iguales
            yield return new("driver-standard", "info",
                hits.Count == 1 ? "Windows usa un driver estándar" : $"Windows usa drivers estándar en {hits.Count} dispositivos",
                ["Un driver estándar es válido. El proveedor Microsoft no es motivo para reemplazarlo."],
                ["Busca una actualización oficial solo si tienes un problema con este dispositivo."], null, Listed(hits), Acts:["page:wu-drivers"]);
    }

    internal static IEnumerable<Suggestion> GpuAgeFor(IEnumerable<(string Name,DateTime Date)> gpus, DateTime now)
    {
        var measured = gpus.ToList();
        if (measured.Count == 0 || measured.Any(g => g.Date == DateTime.MinValue || g.Date > now.AddDays(1)))
        {
            yield return AuditInfo("gpu-date-unknown", "Faltan datos de Windows para completar esta revisión.", "La fecha declarada no demuestra que el driver esté obsoleto ni que necesite actualización.", "page:wu-drivers", true);
            yield break;
        }
        foreach (var (g,i) in measured.Where(g => g.Date > DateTime.MinValue && g.Date < now.AddMonths(-18)).Select((g,i)=>(g,i)))
            yield return new($"gpu-date-{i}","info","La fecha del driver gráfico supera 18 meses",
                ["La fecha declarada no demuestra que el driver esté obsoleto ni que necesite actualización."],
                ["Si tienes problemas, consulta las versiones oficiales compatibles."],null,[g.Name,g.Date.ToString("yyyy-MM-dd")],
                Acts:[g.Name.Contains("NVIDIA",StringComparison.OrdinalIgnoreCase)?"page:gpu-nvidia":g.Name.Contains("AMD",StringComparison.OrdinalIgnoreCase)?"page:gpu-amd":g.Name.Contains("Intel",StringComparison.OrdinalIgnoreCase)?"page:gpu-intel":"page:wu-drivers"]);
    }

    internal static IEnumerable<Suggestion> WifiSavingFor(bool wifi, uint? value)
    {
        if (!wifi) yield break;
        if (value is null || value > 3) { yield return AuditInfo("wifi-saving-unknown","No pude revisar el ahorro Wi-Fi","Faltan datos de Windows para completar esta revisión.","tool:power",true); yield break; }
        if (value == 3) yield return AuditInfo("wifi-saving","Wi-Fi tiene máximo ahorro en el plan activo","Se leyó el ajuste para la fuente de energía actual. Esto no mide ni demuestra latencia.","tool:power");
    }

    internal static IEnumerable<Suggestion> BatteryWearFor(IReadOnlyList<(string Id,double Capacity)> designed,IReadOnlyList<(string Id,double Capacity)> full)
    {
        if (designed.Count == 0 || designed.Any(d => d.Capacity <= 0 || !double.IsFinite(d.Capacity) || string.IsNullOrWhiteSpace(d.Id) || designed.Count(x=>x.Id==d.Id)!=1 || full.Count(f=>f.Id==d.Id)!=1 || full.Any(f=>f.Id==d.Id && (f.Capacity<=0 || !double.IsFinite(f.Capacity) || f.Capacity>d.Capacity))))
        { yield return AuditInfo("battery-wear-unknown","No pude revisar la capacidad de la batería","Faltan datos válidos y emparejados de capacidad.","tool:power",true); yield break; }
        foreach (var (d,i) in designed.Select((d,i)=>(d,i)))
            if (full.Single(f=>f.Id==d.Id).Capacity / d.Capacity < .6)
                yield return AuditInfo($"battery-wear-{i}","La batería conserva menos del 60 % de capacidad","La capacidad declarada puede variar con la calibración. No demuestra limitación del rendimiento.","tool:power");
    }

    internal static IEnumerable<Suggestion> ServicesFor(int count)
    {
        if (count >= 8) yield return new("startup-services","info","Hay varios servicios de terceros automáticos",
            ["El número de servicios no demuestra impacto en el rendimiento."], ["Revisa cada servicio antes de decidir; no los apagues en lote."],"startup",[]);
    }

    internal static IEnumerable<Suggestion> CommitFor(double used,double limit,bool? empty)
    {
        if (!double.IsFinite(used) || !double.IsFinite(limit) || limit<=0 || used<0 || used>limit)
            yield return AuditInfo("commit-unknown","No pude revisar la memoria comprometida","Faltan datos de Windows para completar esta revisión.","view:mem",true);
        else if (used/limit > .9) yield return new("memory-commit","warn","La memoria comprometida supera el 90 % del límite",
            ["Es una lectura puntual de presión de memoria, no una prueba de la causa de cierres."], ["Revisa el uso de memoria de los programas."],"mem",[]);
        if (empty == true) yield return AuditInfo("pagefile-none","No hay archivo de paginación configurado","El registro confirma una lista vacía. Esto no demuestra la causa de cierres ni garantiza una mejora al activarlo.","view:mem");
        if (empty is null) yield return AuditInfo("pagefile-unknown","No pude confirmar la configuración de paginación","Una clave ausente o ilegible no significa que esté desactivada.","view:mem",true);
    }

    internal static IEnumerable<Suggestion> BluetoothFor(bool disabled,int paired)
    {
        if (disabled && paired > 0) yield return AuditInfo("bluetooth-disabled","Bluetooth está deshabilitado y hay dispositivos emparejados","El código 22 no explica por qué se deshabilitó. Habilítalo manualmente solo si quieres usarlo.");
    }

    // Consultas locales acotadas, materializadas y liberadas; solo al pedir Sugerencias.
    static List<T> AuditQuery<T>(string scope,string query,Func<ManagementObject,T> read)
    {
        using var q = new ManagementObjectSearcher(scope,query,new System.Management.EnumerationOptions { Timeout=TimeSpan.FromSeconds(5), ReturnImmediately=false });
        using var rows = q.Get();
        var result = new List<T>();
        foreach (ManagementObject row in rows) using(row) { if (result.Count >= 2048) throw new InvalidOperationException(); result.Add(read(row)); }
        return result;
    }
    static string AuditText(ManagementObject row,string key) => row[key]?.ToString() ?? "";

    static void AuditBlocks(Action<string,Func<IEnumerable<Suggestion>>> block,NetFacts? net)
    {
        List<(string Name,int Code,string Class)>? devices = null;
        block("devices",()=> {
            var raw=AuditQuery("root\\cimv2","SELECT Name,ConfigManagerErrorCode,PNPClass,PNPDeviceID FROM Win32_PnPEntity WHERE Present=TRUE AND ConfigManagerErrorCode<>0",r=>(AuditText(r,"Name"),Convert.ToInt32(r["ConfigManagerErrorCode"] ?? throw new InvalidOperationException()),AuditText(r,"PNPClass"),AuditText(r,"PNPDeviceID")));
            var expected=raw.Where(d=>ExpectedNoDriver(d.Item4,d.Item2)).ToList();
            devices=raw.Where(d=>!ExpectedNoDriver(d.Item4,d.Item2)).Select(d=>(d.Item1,d.Item2,d.Item3)).ToList();
            return DeviceErrorsFor(devices).Concat(ExpectedNoDriverFor(expected.Select(d=>d.Item1).ToList()));
        });
        block("standard-drivers",()=>StandardDriversFor(AuditQuery("root\\cimv2","SELECT DeviceName,DriverProviderName,InfName,Manufacturer,DeviceClass FROM Win32_PnPSignedDriver WHERE DeviceClass='MEDIA' OR DeviceClass='NET' OR DeviceClass='Bluetooth' OR DeviceClass='AudioEndpoint'",r=>(AuditText(r,"DeviceName"),AuditText(r,"DriverProviderName"),AuditText(r,"InfName"),AuditText(r,"Manufacturer"),AuditText(r,"DeviceClass")))));
        block("gpu-date",()=>GpuAgeFor(AuditQuery("root\\cimv2","SELECT Name,DriverDate FROM Win32_VideoController",r=>(AuditText(r,"Name"),ManagementDateTimeConverter.ToDateTime(AuditText(r,"DriverDate")))),DateTime.Now));
        block("wifi-saving",()=> {
            if (net is null) throw new InvalidOperationException();
            if(net.Kind!="wifi") return [];
            if(PowerGetActiveScheme(IntPtr.Zero,out var ptr)!=0) throw new InvalidOperationException();
            Guid scheme; try { scheme=System.Runtime.InteropServices.Marshal.PtrToStructure<Guid>(ptr); } finally { LocalFree(ptr); }
            var sub=new Guid("19cbb8fa-5279-450e-9fac-8a3d5fedd0c1"); var setting=new Guid("12bbebe6-58d6-4636-95bb-3217ef867c1a");
            if(!GetSystemPowerStatus(out var power) || power.AcLine>1) throw new InvalidOperationException();
            uint value; var rc=power.AcLine==1?PowerReadACValueIndex(IntPtr.Zero,ref scheme,ref sub,ref setting,out value):PowerReadDCValueIndex(IntPtr.Zero,ref scheme,ref sub,ref setting,out value);
            return WifiSavingFor(true,rc==0?value:null);
        });
        block("battery-wear",()=> {
            if(!GetSystemPowerStatus(out var battery) || battery.BatteryFlag == 255) throw new InvalidOperationException();
            if(battery.BatteryFlag == 128) return [];
            var designed=AuditQuery("root\\wmi","SELECT InstanceName,DesignedCapacity FROM BatteryStaticData",r=>(AuditText(r,"InstanceName"),Convert.ToDouble(r["DesignedCapacity"] ?? throw new InvalidOperationException())));
            var full=AuditQuery("root\\wmi","SELECT InstanceName,FullChargedCapacity FROM BatteryFullChargedCapacity",r=>(AuditText(r,"InstanceName"),Convert.ToDouble(r["FullChargedCapacity"] ?? throw new InvalidOperationException())));
            return BatteryWearFor(designed,full);
        });
        block("memory-commit",()=> {
            var m=Memory.Status(); bool? empty=null;
            try
            {
                using var k=Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management");
                if(k?.GetValue("PagingFiles") is string[] files) empty=files.Length==0;
            }
            catch (System.Security.SecurityException) { }
            catch (UnauthorizedAccessException) { }
            return CommitFor(m.CommitGb,m.CommitLimitGb,empty);
        });
        block("bluetooth",()=> {
            if(devices is null) throw new InvalidOperationException();
            if(!devices.Any(d=>d.Code==22 && d.Class.Equals("Bluetooth",StringComparison.OrdinalIgnoreCase))) return [];
            // Count only: never read names, addresses or registry subkey identifiers.
            using var key=Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Services\BTHPORT\Parameters\Devices");
            if(key is null) throw new InvalidOperationException();
            return BluetoothFor(true,key.SubKeyCount);
        });
    }
}
