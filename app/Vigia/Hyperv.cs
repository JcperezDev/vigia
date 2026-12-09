using System.Management;
using Microsoft.Win32;

namespace Vigia;

/// <summary>Hyper-V: si el hipervisor de Windows arranca con el PC, quién lo está usando y cómo se apaga.
/// Apagarlo no desinstala nada: es una opción del arranque de Windows (hypervisorlaunchtype), se deshace igual
/// y hace falta reiniciar. Vigia nunca lo apaga por su cuenta: solo cuando la persona pulsa ese ajuste, y solo
/// si nada de lo que hay en el PC lo necesita.</summary>
static class Hyperv
{
    /// <summary>Lo que usa el hipervisor en este PC, en frases para la persona. Vacío = nadie lo usa.
    /// Null en la lista = Vigia no pudo comprobarlo (entonces no se apaga). Las pruebas lo sustituyen.</summary>
    internal static Func<List<string?>>? UsosOverride;
    /// <summary>Lo que devuelve «bcdedit /enum {current}». Las pruebas lo sustituyen.</summary>
    internal static Func<(int exit, string output)>? EnumOverride;

    /// <summary>¿El hipervisor está arrancado ahora mismo? Lo dice Windows, no la configuración del arranque.</summary>
    internal static bool Presente()
    {
        try
        {
            using var s = new ManagementObjectSearcher("SELECT HypervisorPresent FROM Win32_ComputerSystem");
            foreach (var o in s.Get()) return o["HypervisorPresent"] as bool? ?? false;
        }
        catch { }
        return false;
    }

    // ---------- opción de arranque ----------

    /// <summary>Valor de la opción de arranque: «off», «auto» (el de fábrica) o «» si no está puesta.
    /// Null si bcdedit no deja leer (sin permisos) o contesta algo que no reconocemos: entonces no se toca nada.</summary>
    static (bool ok, string? val)? _launch;
    internal static string? Launch()
    {
        // se lee una vez por sesión: la lista de ajustes pregunta el estado muchas veces y cada lectura lanza bcdedit
        if (EnumOverride is null && _launch is { } c) return c.val;
        var (ex, salida) = EnumOverride?.Invoke() ?? Tweaks.Run(Tweaks.Sys("bcdedit.exe"), "/enum {current}");
        var val = ex != 0 ? null : LaunchOf(salida);
        if (EnumOverride is null) _launch = (true, val);
        return val;
    }

    /// <summary>Lee el valor de la salida de bcdedit. El nombre de la opción no cambia con el idioma; el valor sí
    /// puede venir traducido, así que se reconoce por cómo empieza en los idiomas que trae Windows.</summary>
    internal static string? LaunchOf(string salida)
    {
        if (!salida.Contains("hypervisorlaunchtype", StringComparison.OrdinalIgnoreCase)) return "";   // no está puesta: Windows usa «auto»
        foreach (var raw in salida.Split('\n'))
        {
            var line = raw.Trim();
            if (!line.StartsWith("hypervisorlaunchtype", StringComparison.OrdinalIgnoreCase)) continue;
            var v = line["hypervisorlaunchtype".Length..].Trim().ToLowerInvariant();
            if (v.Length == 0) return null;
            // off: Off, Desactivado, Désactivé, Desativado, Aus / auto: Auto, Automático, Automatisch
            if (v.StartsWith("off") || v.StartsWith("des") || v.StartsWith("dés") || v.StartsWith("aus")) return "off";
            if (v.StartsWith("auto")) return "auto";
            return null;
        }
        return null;
    }

    /// <summary>Pone la opción de arranque. «» la quita y deja el valor de fábrica. Lanza con el texto de bcdedit si falla.</summary>
    internal static void SetLaunch(string valor)
    {
        if (valor is not ("off" or "auto" or "")) throw new InvalidOperationException($"hypervisorlaunchtype: {valor}");
        var args = valor.Length == 0 ? "/deletevalue {current} hypervisorlaunchtype" : $"/set {{current}} hypervisorlaunchtype {valor}";
        var (ex, salida) = Tweaks.Run(Tweaks.Sys("bcdedit.exe"), args);
        _launch = null;   // lo que había en caché ya no vale
        if (ex != 0) throw new InvalidOperationException(salida.Trim().Split('\n').FirstOrDefault()?.Trim() ?? $"bcdedit devolvió {ex}");
    }

    // ---------- quién lo usa ----------

    /// <summary>Motivo por el que no se puede apagar, o null si nadie lo necesita. Lo ve la persona en el ajuste.</summary>
    internal static string? Bloqueo()
    {
        // sin poder leer la opción de arranque no hay nada que hacer: en la app pública Vigia va como administrador
        if (UsosOverride is null && Launch() is null)
            return "Windows no dejó leer la opción de arranque del PC: abre Vigia como administrador.";
        var usos = Usos();
        if (usos.Any(u => u is null))
            return "Hyper-V está encendido y Vigia no pudo comprobar si tienes máquinas virtuales: no se apaga a ciegas.";
        if (usos.Count == 0) return null;
        return usos.Count == 1
            ? $"Algo lo está usando: {usos[0]}."
            : $"Hay cosas que lo están usando: {string.Join("; ", usos!)}.";
    }

    /// <summary>Lo que usa el hipervisor, por orden de importancia. Solo lectura.</summary>
    internal static List<string?> Usos()
    {
        if (UsosOverride is not null) return UsosOverride();
        var usos = new List<string?>();
        if (Seguridad() is { } seg) usos.Add(seg);
        usos.AddRange(Vms());
        if (Distros() is { Count: > 0 } ds) usos.Add(ds.Count == 1 ? $"WSL con la distribución {ds[0]}" : $"WSL con {ds.Count} distribuciones de Linux");
        if (Android()) usos.Add("el Subsistema de Windows para Android");
        if (Docker()) usos.Add("Docker Desktop");
        if (Sandbox()) usos.Add("Entorno aislado de Windows (Sandbox)");
        return usos;
    }

    /// <summary>Seguridad de Windows montada sobre la virtualización: integridad de memoria y Credential Guard.
    /// Si está en marcha, apagar el hipervisor la deja fuera: eso no se hace por rendimiento.</summary>
    static string? Seguridad()
    {
        try
        {
            using var s = new ManagementObjectSearcher(@"root\Microsoft\Windows\DeviceGuard", "SELECT * FROM Win32_DeviceGuard");
            foreach (ManagementObject o in s.Get())
            {
                var vbs = Convert.ToInt32(o["VirtualizationBasedSecurityStatus"] ?? 0);
                var run = (o["SecurityServicesRunning"] as uint[]) ?? [];
                if (run.Contains(2u)) return "la integridad de memoria de Windows (protege el PC de drivers maliciosos)";
                if (run.Contains(1u)) return "Credential Guard, que protege tus contraseñas de Windows";
                if (vbs == 2) return "la seguridad basada en virtualización de Windows";
            }
        }
        catch { }
        return null;
    }

    /// <summary>Máquinas virtuales de Hyper-V. Si el hipervisor está arrancado pero no se pueden enumerar,
    /// devuelve un null para que el ajuste se bloquee en vez de apagarlo a ciegas.</summary>
    static List<string?> Vms()
    {
        var r = new List<string?>();
        if (RegKey(@"SYSTEM\CurrentControlSet\Services\vmms") is null) return r;   // Hyper-V no está instalado: no hay VMs suyas
        try
        {
            int n = 0;
            using var s = new ManagementObjectSearcher(@"root\virtualization\v2", "SELECT ElementName FROM Msvm_ComputerSystem WHERE Caption = 'Virtual Machine'");
            foreach (var _ in s.Get()) n++;
            if (n > 0) r.Add(n == 1 ? "una máquina virtual de Hyper-V" : $"{n} máquinas virtuales de Hyper-V");
        }
        catch { r.Add(null); }
        return r;
    }

    /// <summary>Distribuciones de Linux instaladas en WSL (la característica sola, sin distribución, no cuenta).</summary>
    static List<string> Distros()
    {
        var r = new List<string>();
        try
        {
            using var k = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Lxss");
            foreach (var sub in k?.GetSubKeyNames() ?? [])
            {
                using var d = k!.OpenSubKey(sub);
                if (d?.GetValue("DistributionName") as string is { Length: > 0 } name) r.Add(name);
            }
        }
        catch { }
        return r;
    }

    /// <summary>El Subsistema de Windows para Android, que corre sobre el hipervisor.</summary>
    static bool Android()
    {
        try
        {
            var p = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Packages");
            return Directory.Exists(p) && Directory.EnumerateDirectories(p, "MicrosoftCorporationII.WindowsSubsystemForAndroid*").Any();
        }
        catch { return false; }
    }

    static bool Docker() => RegKey(@"SYSTEM\CurrentControlSet\Services\com.docker.service") is not null;

    static bool Sandbox()
    {
        try { return File.Exists(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "WindowsSandbox.exe")); }
        catch { return false; }
    }

    static RegistryKey? RegKey(string path) { try { return Registry.LocalMachine.OpenSubKey(path); } catch { return null; } }

    // ---------- autoprueba ----------

    internal static string SelfTest()
    {
        var sb = new System.Text.StringBuilder();
        void Check(bool ok, string what) => sb.AppendLine((ok ? "OK   " : "FAIL ") + what);

        Check(LaunchOf("identifier              {current}\r\ndescription             Windows 11\r\n") == "",
            "arranque sin la opción: Windows usa «auto»");
        Check(LaunchOf("hypervisorlaunchtype    Off") == "off" && LaunchOf("  hypervisorlaunchtype  off  ") == "off",
            "bcdedit en inglés: Off");
        Check(LaunchOf("hypervisorlaunchtype    Auto") == "auto" && LaunchOf("hypervisorlaunchtype    Automático") == "auto",
            "bcdedit: Auto y Automático");
        Check(LaunchOf("hypervisorlaunchtype    Desactivado") == "off" && LaunchOf("hypervisorlaunchtype    Désactivé") == "off"
              && LaunchOf("hypervisorlaunchtype    Desativado") == "off" && LaunchOf("hypervisorlaunchtype    Aus") == "off",
            "bcdedit traducido: español, francés, portugués y alemán");
        Check(LaunchOf("hypervisorlaunchtype    Vaya") is null, "valor que no reconocemos: no se toca nada");

        var sinPermisos = Launch2(() => (1, "Se ha denegado el acceso."));
        Check(sinPermisos is null, "bcdedit sin permisos: no se da por «todo de fábrica»");

        try
        {
            Hyperv.UsosOverride = () => [];
            Check(Bloqueo() is null, "nadie usa el hipervisor: el ajuste se puede aplicar");
            Hyperv.UsosOverride = () => ["una máquina virtual de Hyper-V"];
            Check(Bloqueo() is { } b1 && b1.Contains("una máquina virtual"), "con una VM: bloqueado y se dice cuál");
            Hyperv.UsosOverride = () => ["la integridad de memoria de Windows (protege el PC de drivers maliciosos)", "Docker Desktop"];
            Check(Bloqueo() is { } b2 && b2.Contains("integridad de memoria") && b2.Contains("Docker"), "varios usos: se nombran todos");
            Hyperv.UsosOverride = () => [null];
            Check(Bloqueo() is { } b3 && b3.Contains("no pudo comprobar"), "sin poder comprobar las VMs: no se apaga a ciegas");
        }
        finally { Hyperv.UsosOverride = null; }

        try
        {
            SetLaunch("vaya");
            Check(false, "valor no permitido: se rechaza");
        }
        catch (InvalidOperationException) { Check(true, "valor no permitido: se rechaza"); }

        return sb.ToString();
    }

    static string? Launch2(Func<(int, string)> fake)
    {
        try { EnumOverride = fake; return Launch(); }
        finally { EnumOverride = null; }
    }
}
