using System.Diagnostics;
using System.Globalization;
using System.Management;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace Vigia;

/// <summary>
/// BIOS: Vigia escribe solo con botón, aceptación de riesgos, copia y catálogo exacto.
/// Los cambios se aplican al reiniciar; los ajustes protegidos quedan en solo lectura.
/// </summary>
public static class Bios
{
    public record Firmware(string Board, string Vendor, string Version, string Maker, string? Date, int? AgeMonths, bool Uefi, string? SupportUrl);
    public record Gpu(string Name, string Brand, string? Driver, string? Date);
    public record Disk(string Name, string Media, string Bus, double? Gb);
    /// <summary>Lo que lee la pantalla BIOS y drivers. AmdCpu: el procesador es AMD (su página de drivers trae el chipset).</summary>
    public record View(Firmware Fw, List<Rig.Check> Checks, List<Gpu> Gpus, List<Disk> Disks, bool AmdCpu, BiosSetupView? Setup = null, BiosMaxItem[]? Max = null);

    public static View GetWithSetup()
    {
        var view = Get();
        var setup = BiosSetup.Live.Get();
        bool below = false;
        try { below = Rig.BelowLabel(Rig.ReadRamModules()); } catch { }
        return view with { Setup = setup, Max = BiosMax.For(view.Checks, setup, view.Fw.Vendor, view.AmdCpu, below) };
    }

    [DllImport("kernel32.dll")] static extern bool GetFirmwareType(out uint type);

    public static bool Uefi() => GetFirmwareType(out var t) && t == 2;

    public static View Get()
    {
        string maker = "", product = "", ver = "", biosMaker = ""; DateTime? date = null;
        try { using var s = new ManagementObjectSearcher("SELECT Manufacturer, Product FROM Win32_BaseBoard"); foreach (var o in s.Get()) { maker = ((o["Manufacturer"] as string) ?? "").Trim(); product = ((o["Product"] as string) ?? "").Trim(); } } catch { }
        try
        {
            using var s = new ManagementObjectSearcher("SELECT SMBIOSBIOSVersion, Manufacturer, ReleaseDate FROM Win32_BIOS");
            foreach (var o in s.Get())
            {
                ver = ((o["SMBIOSBIOSVersion"] as string) ?? "").Trim(); biosMaker = ((o["Manufacturer"] as string) ?? "").Trim();
                if (o["ReleaseDate"] is string rd && rd.Length >= 8 && DateTime.TryParseExact(rd[..8], "yyyyMMdd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d)) date = d;
            }
        }
        catch { }
        var vendor = Rig.Vendor(maker);
        int? age = date is { } dd ? (DateTime.Today.Year - dd.Year) * 12 + DateTime.Today.Month - dd.Month : null;
        var uefi = Uefi();
        var fw = new Firmware(product, maker, ver, biosMaker, date?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), age, uefi, SupportUrl(vendor, product));

        var amd = Rig.Cpu().Contains("AMD", StringComparison.OrdinalIgnoreCase);
        var games = NeedSecure();
        var list = new List<Rig.Check>
        {
            Rig.Ram(maker),
            Rig.ReBar(maker),
            Mode(uefi),
            SecureBoot(vendor, uefi, games),
            Tpm(vendor, amd, games),
            Virt(vendor, amd),
        };
        if (!amd && IntelUcode(vendor, maker) is { } uc) list.Add(uc);
        if (age is { } a)
            list.Add(a >= 12
                ? new("bios-age", "warn", "Versión de la BIOS", $"Tienes la {ver}, de hace {Months(a)}. Las versiones nuevas suelen traer arreglos de estabilidad para la RAM y el procesador.",
                      FlashHow(vendor, maker), null, null)
                : new("bios-age", "ok", "Versión de la BIOS", $"Tienes la {ver}, de hace {Months(a)}. Está reciente.", null, null, null));
        list.InsertRange(0, BiosWatch.Note(fw, list));   // qué cambió desde la última vez (solo lectura)
        return new(fw, list, Gpus(), Health.DiskList(), amd);
    }

    /// <summary>Gráficas reales (fuera los adaptadores virtuales ROOT\) con la marca por el ID de fabricante PCI.</summary>
    public static List<Gpu> Gpus()
    {
        var l = new List<Gpu>();
        try
        {
            using var s = new ManagementObjectSearcher("SELECT Name, PNPDeviceID, DriverVersion, DriverDate FROM Win32_VideoController");
            foreach (var o in s.Get())
            {
                var pnp = (o["PNPDeviceID"] as string) ?? "";
                if (pnp.StartsWith("ROOT\\", StringComparison.OrdinalIgnoreCase)) continue;
                var d = (o["DriverDate"] as string) ?? "";
                l.Add(new(((o["Name"] as string) ?? "").Trim(), Brand(pnp), (o["DriverVersion"] as string)?.Trim(), d.Length >= 8 ? $"{d[..4]}-{d[4..6]}-{d[6..8]}" : null));
            }
        }
        catch { }
        return l;
    }

    /// <summary>Marca por ID PCI y gráficas/discos leídos de la máquina (solo lectura).</summary>
    public static string SelfTest()
    {
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        Check(Brand(@"PCI\VEN_10DE&DEV_2689&SUBSYS_51001462") == "nvidia" && Brand(@"PCI\VEN_1002&DEV_13C0") == "amd"
              && Brand(@"PCI\ven_8086&dev_a780") == "intel" && Brand(@"ROOT\BasicDisplay") == "", "bios: marca de la gráfica por el ID PCI, sin mirar el nombre");
        var g = Gpus();
        Check(g.All(x => x.Name.Length > 0), $"bios: {g.Count} gráfica(s) leída(s), ninguna virtual sin nombre");
        var d = Health.DiskList();
        Check(d.Count > 0 && d.All(x => x.Name.Length > 0), $"bios: {d.Count} disco(s) leído(s) para el informe");
        // Secure Boot y TPM: no se da por hecho Valorant
        Check(NeedSecure(["VALORANT", "Call of Duty", "Fortnite", "Raft"]) == "Valorant, Call of Duty" && NeedSecure(["Fortnite", "Call of Duty: Modern Warfare 2 (2009)", "Battlefield 4"]) == ""
              && NeedSecure(["Battlefield™ 6", "League of Legends", "Call of Duty®: Black Ops 7"]) == "League of Legends, Battlefield 6, Call of Duty", "bios: juegos que piden Secure Boot y TPM, solo los de este PC");
        var sb = SecureBootCheck("msi", true, false, "");
        Check(sb is { Level: "info", How: { } sh } && sh.Contains("Settings → Security") && sb.Detail.StartsWith("Desactivado. Ninguno de los juegos"), "bios: Secure Boot apagado sin juegos que lo pidan → dato, no aviso, con la ruta para activarlo");
        Check(SecureBootCheck("asus", true, false, "Valorant") is { Level: "warn" } w1 && w1.Detail.EndsWith("Valorant.") && !w1.Detail.Contains("Battlefield"), "bios: Secure Boot apagado con Valorant → aviso que nombra solo ese juego");
        Check(SecureBootCheck("gigabyte", true, true, "Valorant, Call of Duty") is { Level: "ok", How: { } h1 } && h1.StartsWith("No lo apagues") && h1.Contains("Valorant, Call of Duty")
              && SecureBootCheck("x", true, true, "") is { Level: "ok", How: { } h2 } && h2.StartsWith("Apagarlo no da FPS"), "bios: Secure Boot encendido → dice cómo se apaga y qué se pierde, nunca como mejora");
        Check(SecureBootCheck("msi", false, false, "Valorant").How == "Primero hace falta el arranque UEFI.", "bios: Secure Boot sin UEFI → primero UEFI");
        Check(TpmCheck("msi", true, true, "2.0", "Valorant", "on") is { Level: "ok", How: { } t1 } && t1.StartsWith("No lo apagues: este disco está cifrado con BitLocker") && !t1.Contains("Supr"), "bios: TPM con BitLocker en C: → solo se dice que no se apague, sin ruta");
        Check(TpmCheck("msi", true, true, "2.0", "", "off") is { Level: "ok", How: { } t2 } && t2.StartsWith("Apagarlo no da FPS") && t2.Contains("BitLocker") && t2.Contains("AMD fTPM switch")
              && TpmCheck("asus", false, true, "", "Valorant", "unknown") is { Detail: "Activado. Lo piden Windows 11 y, en este PC, Valorant." }, "bios: TPM encendido → cómo se apaga, con el aviso de BitLocker delante");
        Check(TpmCheck("asrock", true, false, "", "", "unknown") is { Level: "info" } && TpmCheck("asrock", true, false, "", "Call of Duty", "unknown") is { Level: "warn" } t3 && t3.Detail.EndsWith("Call of Duty.")
              && TpmCheck("x", true, null, "", "Valorant", "unknown") is { Level: "info", How: null }, "bios: TPM apagado → aviso solo si un juego de este PC lo pide; sin lectura no se afirma");
        // Microcódigo de Intel (Raptor Lake-S): la revisión va en los 4 bytes altos del valor del registro
        byte[] Rev(uint r) => [0, 0, 0, 0, .. BitConverter.GetBytes(r)];
        const string rpl = "Intel64 Family 6 Model 183 Stepping 1";
        Check(IntelUcode(rpl, Rev(0x129), "msi", "MSI") is { Level: "warn", How: { } u1 } w2 && w2.Detail.Contains("0x129") && u1.Contains("M-FLASH")
              && IntelUcode(rpl, Rev(0x12B), "msi", "MSI") is { Level: "ok" } && IntelUcode(rpl, Rev(0x12F), "asus", "ASUS") is { Level: "ok" } o1 && o1.Detail.Contains("0x12F"), "bios: microcódigo de Intel anterior al 0x12B → aviso; 0x12B o posterior → bien");
        Check(IntelUcode("Intel64 Family 6 Model 191 Stepping 2", Rev(0x37), "msi", "MSI") is null && IntelUcode("AMD64 Family 26 Model 68 Stepping 0", Rev(0xB404023), "msi", "MSI") is null
              && IntelUcode(rpl, [1, 2, 3], "msi", "MSI") is null && IntelUcode(rpl, Rev(0), "msi", "MSI") is null && IntelUcode(null, null, "msi", "MSI") is null, "bios: microcódigo → no opina de otros procesadores ni con un dato raro");
        return string.Join(Environment.NewLine, log);
    }

    public static string Brand(string pnp) =>
        pnp.Contains("VEN_10DE", StringComparison.OrdinalIgnoreCase) ? "nvidia"
        : pnp.Contains("VEN_1002", StringComparison.OrdinalIgnoreCase) ? "amd"
        : pnp.Contains("VEN_8086", StringComparison.OrdinalIgnoreCase) ? "intel" : "";

    static string Months(int m) => m < 1 ? "menos de un mes" : m == 1 ? "1 mes" : m < 24 ? $"{m} meses" : $"{m / 12} años";

    static Rig.Check Mode(bool uefi) => uefi
        ? new("uefi", "ok", "Modo de arranque", "UEFI, sin CSM. Es lo que piden Resizable BAR, Secure Boot y Windows 11.", null, null, null)
        : new("uefi", "warn", "Modo de arranque", "Legacy (CSM). Así no funcionan Resizable BAR ni Secure Boot.",
              "Pasar a UEFI necesita convertir el disco a GPT antes (mbr2gpt de Windows) o el PC no arranca. Si no lo has hecho nunca, pide ayuda.", null, null);

    static string FlashHow(string vendor, string maker) =>
        $"Actualizarla lo haces tú: descárgala solo de la web de {Brand(vendor, maker)}, cópiala a un USB en FAT32 y usa {Flash(vendor)} desde la BIOS. No apagues el PC mientras se instala.";

    /// <summary>Juegos cuyo antitrampas exige Secure Boot y TPM 2.0: Vanguard (Riot), Javelin (Battlefield 6) y Ricochet (Call of Duty).</summary>
    internal static readonly (string Name, Regex Rx)[] SecureGames =
    [
        ("Valorant", new(@"valorant", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)),
        ("League of Legends", new(@"league of legends", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)),
        ("Battlefield 6", new(@"battlefield\W*6", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)),
        ("Call of Duty", new(@"^call of duty\W*$|black ops\W*7|warzone", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)),
    ];

    /// <summary>Los juegos de este PC que no abren sin Secure Boot y TPM, separados por comas; vacío si no hay ninguno (o no se pudo mirar).</summary>
    internal static string NeedSecure()
    {
        try { return NeedSecure(GameLibrary.List().Games.Select(g => g.Name).ToArray()); }
        catch { return ""; }
    }
    internal static string NeedSecure(IReadOnlyCollection<string> installed) =>
        string.Join(", ", SecureGames.Where(g => installed.Any(g.Rx.IsMatch)).Select(g => g.Name));

    static Rig.Check SecureBoot(string vendor, bool uefi, string games)
    {
        int on = 0;
        try { on = Convert.ToInt32(Registry.GetValue(@"HKEY_LOCAL_MACHINE\SYSTEM\CurrentControlSet\Control\SecureBoot\State", "UEFISecureBootEnabled", 0) ?? 0); } catch { }
        return SecureBootCheck(vendor, uefi, on == 1, games);
    }

    /// <summary>No da por hecho que se juegue a Valorant: nombra los juegos de este PC que lo piden; sin ninguno, apagado es un dato y no un aviso.
    /// Encendido, dice cómo se apaga y qué se pierde. Solo guía: Secure Boot no se puede cambiar desde Windows.</summary>
    internal static Rig.Check SecureBootCheck(string vendor, bool uefi, bool on, string games)
    {
        var where = vendor switch
        {
            "msi" => "Supr al encender, F7, Settings → Security → Secure Boot → «Enabled».",
            "asus" => "Supr al encender, F7, Boot → Secure Boot → OS Type: «Windows UEFI mode».",
            "gigabyte" => "Supr al encender, Boot → Secure Boot → «Enabled».",
            "asrock" => "F2 al encender, Security → Secure Boot → «Enabled».",
            _ => "búscalo en la pestaña Boot o Security de la BIOS.",
        };
        if (on) return games.Length > 0
            ? new("secureboot", "ok", "Secure Boot", $"Activado. En este PC lo necesita: {games}.",
                  $"No lo apagues: no da FPS y sin él no abre {games}. Por si algún día lo necesitas, es este mismo ajuste de la BIOS puesto al revés: {where}", null, null)
            : new("secureboot", "ok", "Secure Boot", "Activado. Lo piden los antitrampas de Valorant, Battlefield 6 y Call of Duty.",
                  $"Apagarlo no da FPS. Si lo necesitas apagado para arrancar otro sistema, es este mismo ajuste de la BIOS puesto al revés: {where}", null, null);
        var how = uefi ? $"Se activa en la BIOS: {where} Guarda con F10." : "Primero hace falta el arranque UEFI.";
        return games.Length > 0
            ? new("secureboot", "warn", "Secure Boot", $"Desactivado. Sin él no abre: {games}.", how, null, null)
            : new("secureboot", "info", "Secure Boot", "Desactivado. Ninguno de los juegos que Vigia encontró en este PC lo pide. Lo exigen Valorant, League of Legends, Battlefield 6 y Call of Duty.", how, null, null);
    }

    static Rig.Check Tpm(string vendor, bool amd, string games)
    {
        bool? on = null; string spec = "";
        try
        {
            using var s = new ManagementObjectSearcher(new ManagementScope(@"root\CIMV2\Security\MicrosoftTpm"), new ObjectQuery("SELECT IsEnabled_InitialValue, IsActivated_InitialValue, SpecVersion FROM Win32_Tpm"));
            // «apagado» solo si la consulta terminó: sin permisos falla a mitad y eso es «no se pudo leer»
            bool got = false;
            foreach (var o in s.Get())
            {
                got = (o["IsEnabled_InitialValue"] as bool? ?? false) && (o["IsActivated_InitialValue"] as bool? ?? false);
                spec = ((o["SpecVersion"] as string) ?? "").Split(',')[0].Trim();
            }
            on = got;
        }
        catch { }
        var bitlocker = "unknown";
        if (on == true) try { bitlocker = BiosSetup.ReadBitLockerNow(); } catch { }
        return TpmCheck(vendor, amd, on, spec, games, bitlocker);
    }

    /// <summary>Igual que Secure Boot. Encendido y con BitLocker cifrando C:, lo único que se dice es que no se apague: la llave del disco está en el TPM.</summary>
    internal static Rig.Check TpmCheck(string vendor, bool amd, bool? on, string spec, string games, string bitlocker)
    {
        var name = amd ? "fTPM" : "PTT";
        if (on is null) return new("tpm", "info", "TPM", "No se pudo leer.", null, null, null);
        var where = (vendor, amd) switch
        {
            ("msi", true) => "Supr al encender, F7, Settings → Security → Trusted Computing → «AMD fTPM switch»: AMD CPU fTPM.",
            ("msi", false) => "Supr al encender, F7, Settings → Security → Trusted Computing → «Security Device Support»: Enabled, y PTT.",
            ("asus", _) => $"Supr al encender, F7, Advanced → {(amd ? "AMD fTPM configuration" : "PCH-FW Configuration")} → Firmware TPM.",
            ("gigabyte", _) => $"Supr al encender, Settings → Miscellaneous → {(amd ? "AMD CPU fTPM" : "Intel Platform Trust Technology (PTT)")}: Enabled.",
            ("asrock", _) => $"F2 al encender, Security → {(amd ? "AMD fTPM switch" : "Intel PTT")}: Enabled.",
            _ => $"busca «{name}» o «TPM» en la pestaña Security de la BIOS.",
        };
        if (on == true)
        {
            var detail = (games.Length > 0, spec.Length > 0) switch
            {
                (true, true) => $"Activado (versión {spec}). Lo piden Windows 11 y, en este PC, {games}.",
                (true, false) => $"Activado. Lo piden Windows 11 y, en este PC, {games}.",
                (false, true) => $"Activado (versión {spec}). Lo piden Windows 11 y Vanguard de Valorant.",
                _ => "Activado. Lo piden Windows 11 y Vanguard de Valorant.",
            };
            var how = bitlocker == "on" ? "No lo apagues: este disco está cifrado con BitLocker y su llave está en el TPM. Sin la clave de recuperación te quedas sin tus datos."
                : games.Length > 0 ? $"No lo apagues: no da FPS y sin él no abre {games}. Por si algún día lo necesitas, es este mismo ajuste de la BIOS puesto al revés; antes comprueba que BitLocker no esté cifrando el disco: {where}"
                : $"Apagarlo no da FPS y Windows 11 lo pide. Si aun así lo vas a apagar, es este mismo ajuste de la BIOS puesto al revés; antes comprueba que BitLocker no esté cifrando el disco: {where}";
            return new("tpm", "ok", "TPM", detail, how, null, null);
        }
        var act = $"Se activa en la BIOS ({name}): {where} Guarda con F10.";
        return games.Length > 0
            ? new("tpm", "warn", "TPM", $"Apagado. Sin él no hay Windows 11 oficial ni abre: {games}.", act, null, null)
            : new("tpm", "info", "TPM", "Apagado. Windows 11 lo pide para instalarse y actualizarse. Ninguno de los juegos que Vigia encontró en este PC lo necesita.", act, null, null);
    }

    /// <summary>
    /// Core de 13.ª y 14.ª generación de sobremesa (Raptor Lake-S, familia 6 modelo 183): Intel arregló con el microcódigo 0x12B
    /// (septiembre de 2024) las peticiones de voltaje que los volvían inestables. Vale el que carga la BIOS («Previous Update
    /// Revision»; el que pone Windows después no cuenta). Solo lectura del registro; en cualquier otro procesador no sale.
    /// </summary>
    static Rig.Check? IntelUcode(string vendor, string maker)
    {
        try
        {
            using var k = Registry.LocalMachine.OpenSubKey(@"HARDWARE\DESCRIPTION\System\CentralProcessor\0");
            return IntelUcode(k?.GetValue("Identifier") as string, (k?.GetValue("Previous Update Revision") ?? k?.GetValue("Update Revision")) as byte[], vendor, maker);
        }
        catch { return null; }
    }

    internal const uint UcodeFixed = 0x12B;
    internal static Rig.Check? IntelUcode(string? identifier, byte[]? revision, string vendor, string maker)
    {
        if (identifier is null || revision is not { Length: 8 } || !Regex.IsMatch(identifier, @"Family 6 Model 183\b")) return null;
        var rev = BitConverter.ToUInt32(revision, 4);
        if (rev == 0) return null;
        var hex = $"0x{rev:X}";
        return rev >= UcodeFixed
            ? new("intel-ucode", "ok", "Microcódigo de Intel", $"Tu BIOS carga el {hex}. Ya trae el arreglo de Intel para los Core de 13.ª y 14.ª generación que se volvían inestables.", null, null, null)
            : new("intel-ucode", "warn", "Microcódigo de Intel", $"Tu BIOS carga el {hex}, anterior al 0x12B con el que Intel arregló los Core de 13.ª y 14.ª generación que se volvían inestables. El arreglo llega con una BIOS nueva.",
                  FlashHow(vendor, maker), null, null);
    }

    static Rig.Check Virt(string vendor, bool amd)
    {
        bool fw = false, hv = false;
        try { using var s = new ManagementObjectSearcher("SELECT VirtualizationFirmwareEnabled FROM Win32_Processor"); foreach (var o in s.Get()) fw = o["VirtualizationFirmwareEnabled"] as bool? ?? false; } catch { }
        try { using var s = new ManagementObjectSearcher("SELECT HypervisorPresent FROM Win32_ComputerSystem"); foreach (var o in s.Get()) hv = o["HypervisorPresent"] as bool? ?? false; } catch { }
        var name = amd ? "SVM Mode" : "Intel Virtualization Technology";
        if (fw || hv) return new("virt", "info", "Virtualización", hv
            ? "Activada y en uso: Hyper-V está encendido. Le resta algo de rendimiento al PC, sobre todo en juegos. Si no usas máquinas virtuales, WSL, Docker ni el emulador de Android, en Ajustes › Rendimiento puedes decirle al arranque que no lo cargue; se deshace igual y hace falta reiniciar."
            : "Activada en la BIOS. Sirve para máquinas virtuales, WSL y emuladores de Android; no resta rendimiento mientras no la uses.", null, null, null);
        var where = vendor switch
        {
            "msi" => $"Supr al encender, F7, OC → {(amd ? "Advanced CPU Configuration → SVM Mode" : "CPU Features → Intel Virtualization Tech")}: Enabled.",
            "asus" => $"Supr al encender, F7, Advanced → CPU Configuration → {name}: Enabled.",
            "gigabyte" => $"Supr al encender, Tweaker → Advanced CPU Settings → {name}: Enabled.",
            "asrock" => $"F2 al encender, Advanced → CPU Configuration → {name}: Enabled.",
            _ => $"busca «{name}» en la BIOS.",
        };
        return new("virt", "info", "Virtualización", "Apagada. Solo hace falta para máquinas virtuales, WSL o emuladores de Android; para jugar no cambia nada.", $"Si la necesitas: {where} Guarda con F10.", null, null);
    }

    static string Brand(string vendor, string maker) => vendor switch { "msi" => "MSI", "asus" => "ASUS", "gigabyte" => "Gigabyte", "asrock" => "ASRock", _ => maker.Length > 0 ? maker : "tu placa" };
    static string Flash(string vendor) => vendor switch { "msi" => "M-FLASH", "asus" => "EZ Flash", "gigabyte" => "Q-Flash", "asrock" => "Instant Flash", _ => "la opción de actualizar" };

    /// <summary>Página de soporte de la placa en la web del fabricante. Solo dominios de la lista de Support.</summary>
    static string? SupportUrl(string vendor, string product)
    {
        var model = product.Split('(')[0].Trim();
        if (model.Length == 0) return null;
        var q = Uri.EscapeDataString(model);
        return vendor switch
        {
            "msi" => $"https://www.msi.com/Motherboard/{Uri.EscapeDataString(string.Join('-', model.Split(' ', StringSplitOptions.RemoveEmptyEntries)))}/support",
            "asus" => $"https://www.asus.com/searchresult?searchType=support&searchKey={q}",
            "gigabyte" => $"https://www.gigabyte.com/Search?kw={q}",
            "asrock" => $"https://www.asrock.com/search/index.asp?Keyword={q}",
            _ => null,
        };
    }

    /// <summary>Reinicia y entra directo a la BIOS (solo UEFI). Lo pide el usuario con un botón de dos pasos.</summary>
    public static RestorePoint.Result RebootToFirmware()
    {
        if (!Uefi()) return new(false, "Tu PC arranca en modo Legacy: entra pulsando Supr o F2 justo al encender.", false);
        var (exit, output) = Tweaks.Run("shutdown.exe", "/r /fw /t 5");
        return exit == 0 ? new(true, "Reiniciando en 5 segundos…", false) : new(false, output.Trim(), false);
    }
}
