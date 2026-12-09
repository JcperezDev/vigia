using System.Collections.Concurrent;
using System.Globalization;
using System.Management;
using System.Net;
using System.Runtime.InteropServices;
using System.Security.Cryptography.X509Certificates;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using Microsoft.Win32;
using Microsoft.Win32.SafeHandles;

namespace Vigia;

/// <summary>
/// Drivers de la gráfica (NVIDIA, AMD) y del chipset de AMD, directo de la web de cada marca.
/// Reglas: abrir la vista no se conecta a nada; «Buscar» solo lee la versión publicada; instalar va siempre con
/// botón, lista previa, firma comprobada de la marca y punto de restauración. El instalador es el oficial y la
/// persona elige dentro de él. La interfaz manda solo el id («nvidia-gpu», «amd-gpu», «amd-chipset»), nunca una URL.
/// </summary>
public static class Drivers
{
    public record Item(string Id, string Brand, string Kind, string Name, string? Installed, string? InstalledDate,
        string? Latest, string? LatestDate, string? Size, string State, string Note, bool CanInstall);
    public record View(List<Item> Items, bool Checked, string? CheckedAt, bool Busy);
    public record Progress(string Id, string Stage, long Done, long Total, bool Ok, string Message);

    /// <summary>Lo que se descargaría: solo sale de la consulta a la marca, nunca de la interfaz.</summary>
    internal record Offer(string Id, string Url, string File, string Publisher, string Version, string? Referer);

    // ------------------------------------------------------------------ marcas, hosts y firmas permitidas
    /// <summary>
    /// Lo mismo para los tres cuando no hay nada que hacer: la insignia «Al día» y las dos versiones de la tarjeta
    /// ya dicen qué tienes y qué publicó la marca, así que cada driver repetía la misma idea con otras palabras.
    /// </summary>
    const string AlDia = "No hay nada que actualizar.";

    internal const string NvPublisher = "NVIDIA Corporation";
    internal const string AmdPublisher = "Advanced Micro Devices";   // así firma AMD sus instaladores (comprobado en el de chipset y el de Adrenalin)
    static readonly Regex NvUrl = new(@"^https://(us|international)\.download\.nvidia\.com/Windows/[0-9]{3}\.[0-9]{2}/[0-9]{3}\.[0-9]{2}-[a-z0-9\-]+\.exe$", RegexOptions.CultureInvariant);
    static readonly Regex AmdChipsetUrl = new(@"^https://drivers\.amd\.com/drivers/amd_chipset_software_([0-9]+(\.[0-9]+){1,3})\.exe$", RegexOptions.CultureInvariant);
    static readonly Regex AmdGpuUrl = new(@"^https://drivers\.amd\.com/drivers/installer/[0-9.]+/(whql|beta)/amd-software-adrenalin-edition-[0-9.]+-minimalsetup-[0-9]+_web\.exe$", RegexOptions.CultureInvariant);

    internal const string NvSeries = "https://www.nvidia.com/Download/API/lookupValueSearch.aspx?TypeID=2";
    internal const string NvProducts = "https://www.nvidia.com/Download/API/lookupValueSearch.aspx?TypeID=3";
    internal const string NvLookup = "https://gfwsl.geforce.com/services_toolkit/services/com/nvidia/services/AjaxDriverService.php?func=DriverManualLookup&psid={0}&pfid={1}&osID=57&languageCode=1033&isWHQL=1&dch=1&sort1=0&numberOfResults=1";
    // Una página de Radeon actual trae la versión «Recommended» del driver unificado y el instalador que detecta la gráfica.
    internal const string AmdGpuPage = "https://www.amd.com/en/support/downloads/drivers.html/graphics/radeon-rx/radeon-rx-9000-series/amd-radeon-rx-9070-xt.html";
    internal const string AmdChipsetPage = "https://www.amd.com/en/support/downloads/drivers.html/chipsets/{0}/{1}.html";

    /// <summary>Solo se descarga de estos hosts (también tras una redirección).</summary>
    internal static bool HostAllowed(Uri u) => u.Scheme == Uri.UriSchemeHttps && u.Host is "us.download.nvidia.com" or "international.download.nvidia.com" or "drivers.amd.com";

    internal static bool UrlFor(string id, string url) => id switch
    {
        "nvidia-gpu" => NvUrl.IsMatch(url),
        "amd-gpu" => AmdGpuUrl.IsMatch(url),
        "amd-chipset" => AmdChipsetUrl.IsMatch(url),
        _ => false,
    };

    public static readonly IReadOnlySet<string> Ids = new HashSet<string>(StringComparer.Ordinal) { "nvidia-gpu", "amd-gpu", "amd-chipset" };

    static readonly ConcurrentDictionary<string, Offer> Offers = new();
    static readonly ConcurrentDictionary<string, DateTime> RestorePoints = new();
    static List<Item>? _last; static string? _checkedAt;
    static CancellationTokenSource? _dl;
    static string? _ready;   // id cuyo instalador está descargado y con la firma comprobada

    public static string Dir => Path.Combine(Settings.Dir, "drivers");
    static string Day(DateTime d) => d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    // ------------------------------------------------------------------ lo instalado (sin red)
    internal record Local(string? NvName, string? NvVersion, string? NvDate, string? AmdName, string? AmdDriver, string? AmdDate,
        string? AmdSoftware, bool AmdCpu, string? Socket, string? Chipset, string? ChipsetPkg, string? ChipsetDate, bool Laptop);

    internal static Local ReadLocal()
    {
        string? nvName = null, nvVer = null, nvDate = null, amdName = null, amdDrv = null, amdDate = null;
        foreach (var g in Bios.Gpus())
        {
            if (g.Brand == "nvidia" && nvName is null) { nvName = g.Name; nvVer = NvDrs.NvVersion(g.Driver); nvDate = g.Date; }
            if (g.Brand == "amd" && amdName is null) { amdName = g.Name; amdDrv = g.Driver; amdDate = g.Date; }
        }
        string cpu = "", board = "";
        try { using var s = new ManagementObjectSearcher("SELECT Name, Manufacturer FROM Win32_Processor"); foreach (var o in s.Get()) { cpu = $"{o["Manufacturer"]} {o["Name"]}".Trim(); break; } } catch { }
        try { using var s = new ManagementObjectSearcher("SELECT Product FROM Win32_BaseBoard"); foreach (var o in s.Get()) { board = ((o["Product"] as string) ?? "").Trim(); break; } } catch { }
        var laptop = false;
        try { using var s = new ManagementObjectSearcher("SELECT Name FROM Win32_Battery"); laptop = s.Get().Count > 0; } catch { }
        var amdCpu = cpu.Contains("AMD", StringComparison.OrdinalIgnoreCase);
        var socket = amdCpu && !laptop ? SocketOf(cpu) : null;
        var chipset = socket is null ? null : ChipsetOf(board, socket);
        var (pkg, _) = Uninstall("AMD Chipset Software");
        string? chipDate = null;
        if (amdCpu)
            try
            {
                // sin el paquete de AMD, la fecha más nueva de sus drivers de sistema (PSP, SMBus, GPIO…) dice de cuándo son
                using var s = new ManagementObjectSearcher("SELECT DriverDate FROM Win32_PnPSignedDriver WHERE DeviceClass = 'SYSTEM' AND DriverProviderName LIKE 'Advanced Micro Devices%'");
                DateTime? max = null;
                foreach (var o in s.Get())
                    if (o["DriverDate"] is string d && d.Length >= 8 && DateTime.TryParseExact(d[..8], "yyyyMMdd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var dt) && (max is null || dt > max)) max = dt;
                if (max is { } m) chipDate = Day(m);
            }
            catch { }
        return new(nvName, nvVer, nvDate, amdName, amdDrv, amdDate, amdName is null ? null : RadeonSoftware(), amdCpu, socket, chipset, pkg, chipDate, laptop);
    }

    /// <summary>Ryzen de escritorio: 7000/8000/9000 van en AM5; 1000–5000 en AM4. Portátiles y Threadripper: sin chipset aquí.</summary>
    internal static string? SocketOf(string cpu)
    {
        if (cpu.Contains("Threadripper", StringComparison.OrdinalIgnoreCase)) return null;
        var m = Regex.Match(cpu, @"Ryzen\s+[3579]\s+(?:PRO\s+)?([1-9])[0-9]{3}([A-Z0-9]*)", RegexOptions.IgnoreCase);
        if (!m.Success) return null;
        var suffix = m.Groups[2].Value.ToUpperInvariant();
        if (suffix.StartsWith('U') || suffix.StartsWith('H')) return null;   // de portátil
        return m.Groups[1].Value[0] >= '7' ? "am5" : "am4";
    }

    internal static string ChipsetOf(string board, string socket)
    {
        var m = Regex.Match(board, @"\b(X870E|X870|B850|B840|X670E|X670|B650E|B650|A620|X570|B550|A520|X470|B450|X370|B350|A320)\b", RegexOptions.IgnoreCase);
        var c = m.Success ? m.Value.ToLowerInvariant() : socket == "am5" ? "b650" : "b550";
        var am5 = c is "x870e" or "x870" or "b850" or "b840" or "x670e" or "x670" or "b650e" or "b650" or "a620";
        return am5 == (socket == "am5") ? c : socket == "am5" ? "b650" : "b550";
    }

    static (string? Version, string? Name) Uninstall(string name)
    {
        foreach (var root in new[] { @"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall", @"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall" })
            try
            {
                using var k = Registry.LocalMachine.OpenSubKey(root);
                if (k is null) continue;
                foreach (var sub in k.GetSubKeyNames())
                {
                    using var e = k.OpenSubKey(sub);
                    if (e?.GetValue("DisplayName") is string dn && dn.StartsWith(name, StringComparison.OrdinalIgnoreCase))
                        return ((e.GetValue("DisplayVersion") as string)?.Trim(), dn);
                }
            }
            catch { }
        return (null, null);
    }

    /// <summary>Versión de AMD Software (la escribe su instalador en la clave de la gráfica). Sin él, null.</summary>
    static string? RadeonSoftware()
    {
        try
        {
            using var c = Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}");
            if (c is null) return null;
            foreach (var sub in c.GetSubKeyNames())
            {
                if (!Regex.IsMatch(sub, "^[0-9]{4}$")) continue;
                try
                {
                    using var k = c.OpenSubKey(sub);
                    if (k?.GetValue("RadeonSoftwareVersion") is string v && v.Trim().Length > 0) return v.Trim();
                }
                catch { }
            }
        }
        catch { }
        return null;
    }

    /// <summary>Radeon antiguas (HD, R5/R7/R9, RX 400/500, Vega): AMD las lleva en otra rama; no se compara.</summary>
    internal static bool AmdLegacy(string name) =>
        Regex.IsMatch(name, @"Radeon\s*(\(TM\)\s*)?(HD|R[579]\b|RX\s*[45][0-9]{2}\b|RX\s*Vega|Vega|Pro\s*W?[0-9])", RegexOptions.IgnoreCase);

    /// <summary>La lista sin conectarse a nada: lo que hay instalado.</summary>
    public static View List()
    {
        if (_last is { } l) return new(l, true, _checkedAt, _dl is not null);
        var loc = ReadLocal();
        var items = new List<Item>();
        if (loc.NvName is { } nv)
            items.Add(new("nvidia-gpu", "nvidia", "gpu", nv, loc.NvVersion, loc.NvDate, null, null, null, "idle", "", false));
        if (loc.AmdName is { } amd)
            items.Add(new("amd-gpu", "amd", "gpu", amd, loc.AmdSoftware ?? loc.AmdDriver, loc.AmdDate, null, null, null, AmdLegacy(amd) ? "unknown" : "idle",
                AmdLegacy(amd) ? "Esta gráfica va con otra rama de drivers de AMD: Vigia no la compara. Abre la página de AMD." : "", false));
        if (loc.Chipset is { } ch)
            items.Add(new("amd-chipset", "amd", "chipset", $"Chipset AMD {ch.ToUpperInvariant()}", loc.ChipsetPkg, loc.ChipsetDate, null, null, null, "idle",
                loc.ChipsetPkg is null ? "No tienes el paquete de chipset de AMD; tus drivers de chipset son los de Windows." : "", false));
        return new(items, false, null, _dl is not null);
    }

    // ------------------------------------------------------------------ lo publicado (red, solo con el botón)
    /// <summary>Para descargar, sin descompresión: con ella .NET quita el tamaño anunciado y no se podría comprobar.</summary>
    static HttpClient Http(bool download = false)
    {
        var h = new HttpClientHandler { AllowAutoRedirect = false, AutomaticDecompression = download ? DecompressionMethods.None : DecompressionMethods.All };
        var c = new HttpClient(h) { Timeout = TimeSpan.FromSeconds(25) };
        c.DefaultRequestHeaders.UserAgent.ParseAdd("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Vigia/" + Updates.Current);
        return c;
    }

    static async Task<string> GetText(HttpClient http, string url, string? referer = null)
    {
        for (var hop = 0; hop < 4; hop++)
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            if (referer is not null) req.Headers.Referrer = new Uri(referer);
            using var res = await http.SendAsync(req);
            if ((int)res.StatusCode is >= 300 and < 400 && res.Headers.Location is { } loc)
            {
                var next = loc.IsAbsoluteUri ? loc : new Uri(new Uri(url), loc);
                if (next.Scheme != Uri.UriSchemeHttps || !(next.Host.EndsWith("nvidia.com") || next.Host.EndsWith("geforce.com") || next.Host.EndsWith("amd.com")))
                    throw new InvalidOperationException("redirección fuera de la marca");
                url = next.ToString(); continue;
            }
            res.EnsureSuccessStatusCode();
            return await res.Content.ReadAsStringAsync();
        }
        throw new InvalidOperationException("demasiadas redirecciones");
    }

    internal record NvProduct(int Series, int Product, string Name);

    internal static string NvNorm(string s) => Regex.Replace(s.Replace("NVIDIA", "", StringComparison.OrdinalIgnoreCase), @"\s+", " ").Trim().ToLowerInvariant();

    /// <summary>Busca la gráfica en la lista de NVIDIA: nombre exacto; en portátil, la serie «(Notebooks)».</summary>
    internal static NvProduct? NvMatch(string gpu, string seriesXml, string productsXml, bool laptop)
    {
        var notebook = new HashSet<int>();
        foreach (var v in XDocument.Parse(seriesXml).Descendants("LookupValue"))
            if (((string?)v.Element("Name") ?? "").Contains("Notebook", StringComparison.OrdinalIgnoreCase) && int.TryParse((string?)v.Element("Value"), out var id)) notebook.Add(id);
        var want = NvNorm(gpu);
        NvProduct? first = null;
        foreach (var v in XDocument.Parse(productsXml).Descendants("LookupValue"))
        {
            if (!int.TryParse((string?)v.Attribute("ParentID"), out var ps) || !int.TryParse((string?)v.Element("Value"), out var pf)) continue;
            var name = ((string?)v.Element("Name") ?? "").Trim();
            if (NvNorm(name) != want) continue;
            var p = new NvProduct(ps, pf, name);
            if (notebook.Contains(ps) == laptop) return p;
            first ??= p;
        }
        return first;
    }

    internal record NvDriver(string Version, string? Date, string Url, string? Size, bool Beta);

    internal static NvDriver? NvParse(string json)
    {
        using var doc = JsonDocument.Parse(json);
        if (!doc.RootElement.TryGetProperty("IDS", out var ids) || ids.ValueKind != JsonValueKind.Array || ids.GetArrayLength() == 0) return null;
        var d = ids[0].GetProperty("downloadInfo");
        string? S(string k) => d.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.String ? Uri.UnescapeDataString(v.GetString()!) : null;
        var ver = S("Version"); var url = S("DownloadURL");
        if (ver is null || url is null || !Regex.IsMatch(ver, @"^[0-9]{3}\.[0-9]{2}$")) return null;
        string? date = null;
        if (S("ReleaseDateTime") is { } rd && DateTime.TryParseExact(rd, ["ddd MMM dd, yyyy", "ddd MMM d, yyyy"], CultureInfo.InvariantCulture, DateTimeStyles.None, out var dt)) date = Day(dt);
        return new(ver, date, url, S("DownloadURLFileSize"), S("IsBeta") == "1");
    }

    internal record AmdEntry(string Title, string Revision, string? Size, string? Date, string? Url);

    /// <summary>Las fichas de una página de drivers de AMD: título, «Revision Number», «File Size», «Release Date» y el .exe que sigue.</summary>
    internal static List<AmdEntry> AmdParse(string html)
    {
        html = Regex.Replace(html, @"<script\b.*?</script>|<style\b.*?</style>", "", RegexOptions.Singleline | RegexOptions.IgnoreCase);
        // los enlaces se dejan como fichas «@url» en el mismo orden que el texto
        html = Regex.Replace(html, @"<a\b[^>]*href=""(https://drivers\.amd\.com/[^""]+\.exe)""[^>]*>", m => $"\n@{m.Groups[1].Value}\n", RegexOptions.IgnoreCase);
        var t = WebUtility.HtmlDecode(Regex.Replace(html, "<[^>]+>", "\n")).Replace("\u200b", "")
            .Split('\n').Select(s => s.Trim()).Where(s => s.Length > 0).ToList();
        var l = new List<AmdEntry>();
        for (var i = 1; i < t.Count - 1; i++)
        {
            if (t[i] != "Revision Number") continue;
            var title = t[i - 1]; var rev = t[i + 1] == "File Size" ? "" : t[i + 1];
            string? size = null, date = null, url = null;
            for (var j = i + 1; j < Math.Min(t.Count, i + 40); j++)
            {
                if (t[j] == "Revision Number") break;
                if (t[j] == "File Size" && j + 1 < t.Count) size = t[j + 1];
                if (t[j] == "Release Date" && j + 1 < t.Count && Regex.IsMatch(t[j + 1], @"^\d{4}-\d{2}-\d{2}$")) date = t[j + 1];
                if (t[j].StartsWith('@')) { url = t[j][1..]; break; }
            }
            l.Add(new(title, rev, size, date, url));
        }
        return l;
    }

    internal static int Cmp(string a, string b) =>
        Version.TryParse(a, out var x) && Version.TryParse(b, out var y) ? x.CompareTo(y) : string.CompareOrdinal(a, b);

    /// <summary>AMD Software «25.10.30.02» frente a Adrenalin «26.10.1»: se comparan año y mes.</summary>
    internal static int? AmdYm(string? v) =>
        v is not null && Regex.Match(v, @"^(\d{2})\.(\d{1,2})\b") is { Success: true } m ? int.Parse(m.Groups[1].Value) * 100 + int.Parse(m.Groups[2].Value) : null;

    public static async Task<View> CheckAsync()
    {
        var loc = ReadLocal();
        var items = new List<Item>();
        Offers.Clear();
        using var http = Http();
        if (loc.NvName is { } nv) items.Add(await CheckNv(http, nv, loc));
        if (loc.AmdName is { } amd) { await Task.Delay(600); items.Add(await CheckAmdGpu(http, amd, loc)); }
        if (loc.Chipset is { } ch) { await Task.Delay(600); items.Add(await CheckChipset(http, ch, loc)); }
        _last = items; _checkedAt = DateTime.Now.ToString("HH:mm", CultureInfo.InvariantCulture);
        return new(items, true, _checkedAt, _dl is not null);
    }

    static async Task<Item> CheckNv(HttpClient http, string name, Local loc)
    {
        var baseItem = new Item("nvidia-gpu", "nvidia", "gpu", name, loc.NvVersion, loc.NvDate, null, null, null, "unknown", "", false);
        try
        {
            var series = await GetText(http, NvSeries); await Task.Delay(400);
            var products = await GetText(http, NvProducts);
            if (NvMatch(name, series, products, loc.Laptop) is not { } p)
                return baseItem with { Note = "NVIDIA no tiene esta gráfica en su buscador de drivers. Abre su página." };
            await Task.Delay(400);
            var d = NvParse(await GetText(http, string.Format(CultureInfo.InvariantCulture, NvLookup, p.Series, p.Product)));
            if (d is null || d.Beta || !UrlFor("nvidia-gpu", d.Url))
                return baseItem with { Note = "La respuesta de NVIDIA no trae un driver estable reconocible. No se ofrece nada." };
            var newer = loc.NvVersion is null || Cmp(d.Version, loc.NvVersion) > 0;
            if (newer) Offers["nvidia-gpu"] = new("nvidia-gpu", d.Url, Path.GetFileName(new Uri(d.Url).LocalPath), NvPublisher, d.Version, null);
            return baseItem with
            {
                Latest = d.Version, LatestDate = d.Date, Size = d.Size, State = newer ? "new" : "ok", CanInstall = newer,
                // Cuando hay uno nuevo la tarjeta ya muestra las dos versiones y de dónde sale: repetirlo en prosa no aporta.
                Note = newer ? "" : AlDia,
            };
        }
        catch (Exception e) { return baseItem with { Note = $"No se pudo consultar a NVIDIA: {Why(e)}" }; }
    }

    static async Task<Item> CheckAmdGpu(HttpClient http, string name, Local loc)
    {
        var installed = loc.AmdSoftware ?? loc.AmdDriver;
        var baseItem = new Item("amd-gpu", "amd", "gpu", name, installed, loc.AmdDate, null, null, null, "unknown", "", false);
        if (AmdLegacy(name)) return baseItem with { Note = "Esta gráfica va con otra rama de drivers de AMD: Vigia no la compara. Abre la página de AMD." };
        try
        {
            var all = AmdParse(await GetText(http, AmdGpuPage));
            var rec = all.FirstOrDefault(e => Regex.IsMatch(e.Revision, @"^Adrenalin [0-9.]+ WHQL \(Recommended\)$"));
            var tool = all.FirstOrDefault(e => e.Title == "Auto-Detect and Install" && e.Url is not null && UrlFor("amd-gpu", e.Url));
            if (rec is null || tool?.Url is null) return baseItem with { Note = "La página de AMD no trae una versión recomendada reconocible. No se ofrece nada." };
            var latest = Regex.Match(rec.Revision, @"[0-9.]+").Value;
            int? have = AmdYm(loc.AmdSoftware), want = AmdYm(latest);
            bool newer; string note;
            // frases enteras (no se pegan trozos): así cada una tiene su traducción
            if (have is not null && want is not null)
            {
                newer = want > have;
                note = newer ? "AMD tiene una versión recomendada más nueva. Se instala con la herramienta oficial de AMD, que detecta tu gráfica y te deja elegir."
                    : AlDia;
            }
            else
            {
                // sin AMD Software (driver de Windows Update) solo se puede comparar la fecha
                newer = loc.AmdDate is null || rec.Date is null || string.CompareOrdinal(rec.Date, loc.AmdDate) > 0;
                note = newer ? "No tienes AMD Software: tu driver es el que puso Windows y el de AMD es más reciente. Se instala con la herramienta oficial de AMD, que detecta tu gráfica y te deja elegir."
                    : "No tienes AMD Software: tu driver es el que puso Windows y es igual o más reciente que el de AMD.";
            }
            if (newer) Offers["amd-gpu"] = new("amd-gpu", tool.Url, Path.GetFileName(new Uri(tool.Url).LocalPath), AmdPublisher, latest, "https://www.amd.com/");
            return baseItem with
            {
                Latest = latest, LatestDate = rec.Date, Size = tool.Size, State = newer ? "new" : "ok", CanInstall = newer,
                Note = note,
            };
        }
        catch (Exception e) { return baseItem with { Note = $"No se pudo consultar a AMD: {Why(e)}" }; }
    }

    static async Task<Item> CheckChipset(HttpClient http, string chipset, Local loc)
    {
        var baseItem = new Item("amd-chipset", "amd", "chipset", $"Chipset AMD {chipset.ToUpperInvariant()}", loc.ChipsetPkg, loc.ChipsetDate, null, null, null, "unknown", "", false);
        try
        {
            var page = string.Format(CultureInfo.InvariantCulture, AmdChipsetPage, loc.Socket, chipset);
            var e = AmdParse(await GetText(http, page)).FirstOrDefault(x => x.Title == "AMD Chipset Drivers" && x.Url is not null && UrlFor("amd-chipset", x.Url));
            if (e?.Url is null || AmdChipsetUrl.Match(e.Url).Groups[1].Value != e.Revision)
                return baseItem with { Note = "La página de AMD no trae un paquete de chipset reconocible. No se ofrece nada." };
            var newer = loc.ChipsetPkg is null || Cmp(e.Revision, loc.ChipsetPkg) > 0;
            if (newer) Offers["amd-chipset"] = new("amd-chipset", e.Url, Path.GetFileName(new Uri(e.Url).LocalPath), AmdPublisher, e.Revision, "https://www.amd.com/");
            return baseItem with
            {
                Latest = e.Revision, LatestDate = e.Date, Size = e.Size, State = newer ? "new" : "ok", CanInstall = newer,
                Note = loc.ChipsetPkg is null ? "No tienes el paquete de chipset de AMD; tus drivers de chipset son los de Windows. El paquete de AMD trae los suyos y sus planes de energía."
                    : newer ? "AMD tiene un paquete de chipset más nuevo." : AlDia,
            };
        }
        catch (Exception x) { return baseItem with { Note = $"No se pudo consultar a AMD: {Why(x)}" }; }
    }

    static string Why(Exception e) => e is HttpRequestException h && h.StatusCode is { } c ? $"la web respondió {(int)c}"
        : e is TaskCanceledException ? "tardó demasiado" : "sin conexión o respuesta inesperada";

    // ------------------------------------------------------------------ descargar y comprobar la firma
    public static void Cancel() => _dl?.Cancel();

    public static async Task DownloadAsync(string id, Action<Progress> report)
    {
        if (!Ids.Contains(id) || !Offers.TryGetValue(id, out var o) || !UrlFor(id, o.Url)) { report(new(id, "error", 0, 0, false, "Primero pulsa «Comprobar de nuevo».")); return; }
        if (_dl is not null) { report(new(id, "error", 0, 0, false, "Ya hay una descarga en marcha.")); return; }
        var cts = new CancellationTokenSource(); _dl = cts; _ready = null;
        var final = Path.Combine(Dir, o.File); var part = final + ".part";
        try
        {
            Directory.CreateDirectory(Dir);
            // lo de antes se borra: solo se guarda el instalador de esta vez (y solo dentro de la carpeta de Vigia)
            foreach (var f in Directory.EnumerateFiles(Dir)) if (!string.Equals(f, final, StringComparison.OrdinalIgnoreCase)) TryDelete(f);
            if (!File.Exists(final))
            {
                using var http = Http(download: true); http.Timeout = Timeout.InfiniteTimeSpan;
                var url = new Uri(o.Url);
                HttpResponseMessage? res = null;
                for (var hop = 0; ; hop++)
                {
                    if (!HostAllowed(url) || hop > 3) throw new InvalidOperationException("La descarga no viene de la web de la marca.");
                    var req = new HttpRequestMessage(HttpMethod.Get, url);
                    if (o.Referer is not null) req.Headers.Referrer = new Uri(o.Referer);
                    res = await http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, cts.Token);
                    if ((int)res.StatusCode is >= 300 and < 400 && res.Headers.Location is { } loc) { url = loc.IsAbsoluteUri ? loc : new Uri(url, loc); res.Dispose(); continue; }
                    break;
                }
                using (res)
                {
                    res.EnsureSuccessStatusCode();
                    var total = res.Content.Headers.ContentLength ?? 0;
                    if (total <= 0 || total > 3L << 30) throw new InvalidOperationException("La web no dijo el tamaño del archivo o es demasiado grande.");
                    var free = new DriveInfo(Path.GetPathRoot(Path.GetFullPath(Dir))!).AvailableFreeSpace;
                    if (free < total * 2 + (2L << 30)) throw new InvalidOperationException($"Falta espacio en el disco: hacen falta unos {(total * 2 + (2L << 30)) >> 30} GB libres.");
                    await using (var src = await res.Content.ReadAsStreamAsync(cts.Token))
                    await using (var dst = new FileStream(part, FileMode.Create, FileAccess.Write, FileShare.None, 1 << 16, true))
                    {
                        var buf = new byte[1 << 16]; long done = 0; var last = DateTime.MinValue;
                        int n;
                        while ((n = await src.ReadAsync(buf, cts.Token)) > 0)
                        {
                            await dst.WriteAsync(buf.AsMemory(0, n), cts.Token); done += n;
                            if (done > total) throw new InvalidOperationException("La descarga es más grande de lo anunciado.");
                            if ((DateTime.UtcNow - last).TotalMilliseconds > 400) { last = DateTime.UtcNow; report(new(id, "download", done, total, true, "")); }
                        }
                        if (done != total) throw new InvalidOperationException("La descarga quedó incompleta.");
                        report(new(id, "download", done, total, true, ""));
                    }
                    File.Move(part, final, true);
                }
            }
            report(new(id, "verify", 0, 0, true, "Comprobando la firma…"));
            using (var fs = new FileStream(final, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                var v = Verify(fs, final, o.Publisher);
                if (v is not null) { fs.Dispose(); TryDelete(final); report(new(id, "error", 0, 0, false, v)); return; }
            }
            _ready = id;
            report(new(id, "ready", 0, 0, true, $"Descargado y firmado por {o.Publisher}."));
        }
        catch (OperationCanceledException) { TryDelete(part); report(new(id, "cancelled", 0, 0, false, "Descarga cancelada.")); }
        catch (Exception e) { TryDelete(part); report(new(id, "error", 0, 0, false, e is InvalidOperationException ? e.Message : $"No se pudo descargar: {Why(e)}")); }
        finally { _dl = null; cts.Dispose(); }
    }

    static void TryDelete(string f) { try { File.Delete(f); } catch { } }

    /// <summary>
    /// Tras cerrarse el instalador: relee lo instalado (sin red) y dice si cambió la versión.
    /// <paramref name="exit"/> es el código con el que terminó el instalador cuando Vigia lo corrió por detrás; NVIDIA
    /// documenta 0 (listo) y 1 (listo, pide reinicio); cualquier otro es un fallo suyo. Sin código (instalador con
    /// ventana propia, como los de AMD) manda lo único que hay: si la versión cambió o no.
    /// </summary>
    /// <summary>
    /// Lo que pasa después de abrir el instalador, para la ventana y para la prueba de consola: espera a que acabe
    /// de verdad y dice qué quedó instalado.
    ///
    /// Que se cierre el archivo que Vigia abrió no quiere decir que la instalación acabó: el paquete se descomprime en
    /// otra carpeta y lanza desde allí el instalador de verdad, elevado, que ya no cuelga de Vigia. Así que se espera
    /// por lo que de verdad importa: que cambie la versión instalada; y mientras quede un instalador de la marca
    /// trabajando, se sigue esperando, hasta un cuarto de hora.
    /// </summary>
    internal static async Task<Progress> AfterLaunchAsync(string id, string? before, System.Diagnostics.Process proc, Action<Progress> report)
    {
        int? exit = null;
        // todo el instalador, no solo el archivo abierto: el de chipset de AMD se extrae, abre otro y se cierra
        try
        {
            using (proc)
            {
                await InstallerWait.TreeAsync(proc);
                // el código solo vale cuando Vigia lo corrió por detrás: NVIDIA documenta 0 y 1 como «listo»
                if (Quiet(id) && proc.HasExited) exit = proc.ExitCode;
            }
        }
        catch { }
        Item? after = null;
        var hasta = DateTime.UtcNow.AddMinutes(15);
        DateTime? sinInstaladores = null;
        var aviso = false;
        while (true)
        {
            await Task.Delay(4000);
            after = List().Items.FirstOrDefault(i => i.Id == id);
            if (after?.Installed is { } ahora && !string.Equals(ahora, before, StringComparison.OrdinalIgnoreCase)) break;
            if (Installing())
            {
                sinInstaladores = null;
                if (!aviso) { aviso = true; report(Working(id)); }   // para que el dueño no crea que se colgó
            }
            // sin instaladores vivos se dan 40 segundos de cortesía: Windows tarda en publicar la versión nueva
            else sinInstaladores ??= DateTime.UtcNow;
            if (sinInstaladores is { } t && DateTime.UtcNow - t > TimeSpan.FromSeconds(40)) break;
            if (DateTime.UtcNow > hasta) break;
        }
        return Finished(id, before, after, exit);
    }

    /// <summary>
    /// La instalación va para largo pero sigue viva: así el dueño no se queda mirando una tarjeta quieta.
    /// La pantalla se puede apagar unos segundos cuando entra el driver de la gráfica, y eso no es un fallo.
    /// </summary>
    internal static Progress Working(string id) =>
        new(id, "launched", 0, 0, false, "Sigue instalando. Puede tardar unos minutos y la pantalla parpadear; no apagues el PC.");

    internal static Progress Finished(string id, string? before, Item? after, int? exit = null)
    {
        var now = after?.Installed;
        var cambio = now is not null && !string.Equals(now, before, StringComparison.OrdinalIgnoreCase);
        // Vale igual si lo que quedó puesto es justo la versión que se ofrecía: así una reinstalación de la misma
        // versión (el dueño vuelve a pulsar «Actualizar») se cuenta como bien hecha y no como un fallo.
        if (!cambio && now is not null && Offers.TryGetValue(id, out var of) && string.Equals(now, of.Version, StringComparison.OrdinalIgnoreCase))
            cambio = true;
        if (exit is int c && c != 0 && c != 1 && !cambio)
            return new(id, "done", 0, 0, false, $"El instalador falló (código {c}) y no cambió nada. Tienes el punto de restauración por si acaso.");
        if (after is null) return new(id, "done", 0, 0, false, "El instalador terminó. No se pudo releer la versión.");
        if (cambio)
        {
            // si la versión ya era esa, lo que hubo fue una reinstalación: no se le dice «actualizado» al dueño
            var hecho = string.Equals(now, before, StringComparison.OrdinalIgnoreCase) ? $"Instalado otra vez: tienes {now}" : $"Actualizado: ahora tienes {now}";
            return new(id, "done", 0, 0, true, (ExitSaysReboot(id) ? exit : null) switch
            {
                1 => $"{hecho}. Reinicia el PC para que entre del todo.",
                0 => $"{hecho}.",
                _ => $"{hecho}. Si lo pidió, reinicia el PC.",
            });
        }
        // Ya no se le echa la culpa al dueño: aquí se llega después de esperar a que el instalador acabe de verdad y a que
        // Windows publique la versión, así que si sigue igual es que no entró, no que él lo cancelara.
        return new(id, "done", 0, 0, false, "El instalador terminó sin cambiar la versión. Vuelve a pulsar «Actualizar» si quieres intentarlo otra vez.");
    }

    // ------------------------------------------------------------------ punto de restauración y abrir el instalador
    /// <summary>Lo crea el proceso con permisos (Vigia como administrador o el ayudante). Solo para un id con instalador listo.</summary>
    public static RestorePoint.Result CreateRestorePoint(string id) =>
        Ids.Contains(id) ? RestorePoint.CreateEnsuring($"Vigia: antes del driver ({id})") : new(false, "Driver desconocido.");

    /// <summary>La ventana se entera de que hay punto (lo hizo ella o el ayudante) y solo entonces deja abrir el instalador.</summary>
    public static void MarkRestorePoint(string id) { if (Ids.Contains(id)) RestorePoints[id] = DateTime.UtcNow; }

    internal static bool HasRestorePoint(string id, DateTime now) => RestorePoints.TryGetValue(id, out var t) && now - t < TimeSpan.FromMinutes(30);

    public static Progress Launch(string id) => Launch(id, out _, null);

    /// <summary>
    /// Lo que se le pasa al instalador de NVIDIA para que no pregunte nada. Switches documentados por NVIDIA para su
    /// Installer 2.0: «-s» sin ninguna ventana, «-n» para no reiniciar aunque lo pida (Vigia avisa al usuario), y el
    /// nombre del paquete cuando solo se quiere el driver. Sin nombre de paquete entra lo que trae el paquete, que en
    /// los drivers de hoy incluye la NVIDIA App. El usuario elige una sola cosa: con App o sin App; lo demás (la ruta
    /// donde se descomprime y la instalación «Express») se decide aquí, no en pantallas que tenga que ir pulsando.
    /// </summary>
    internal static string NvArgs(string? mode) => mode == "driver" ? "-s -n Display.Driver" : "-s -n";

    /// <summary>
    /// Lo que se le pasa a cada instalador para que no pregunte nada.
    ///
    /// NVIDIA: «-s -n» y, si el usuario quiere solo el driver, el paquete Display.Driver (ver <see cref="NvArgs"/>).
    /// Chipset de AMD: «/S», la instalación desatendida que AMD documenta en las notas de su paquete.
    /// Gráfica de AMD: «-install», el switch con el que se instala sin ventanas.
    ///
    /// En la gráfica de AMD no hay nada que preguntar: AMD no publica forma de elegir «solo el driver» ni «mínima»
    /// desde la línea de comandos para los paquetes Adrenalin de casa, así que entra lo que su instalador elige solo.
    /// Vigia no ofrece una elección que luego no pueda cumplir.
    /// </summary>
    internal static string Args(string id, string? mode) => id switch
    {
        "nvidia-gpu" => NvArgs(mode),
        "amd-chipset" => "/S",
        "amd-gpu" => "-install",
        _ => "",
    };

    /// <summary>Instaladores que corren sin que el usuario toque nada: los tres.</summary>
    internal static bool Quiet(string id) => Args(id, null).Length > 0;

    /// <summary>
    /// ¿Esto que corre es un instalador de driver de NVIDIA o AMD?
    ///
    /// Hace falta porque esperar al proceso que Vigia abrió no basta: el paquete se descomprime en otra carpeta y
    /// lanza desde allí el instalador de verdad, elevado, que ya no cuelga de Vigia. El primero muere en segundos y,
    /// si Vigia se cree que ahí acabó todo, relee la versión vieja y le dice al dueño que no se instaló nada mientras
    /// se está instalando. Nombres como «setup» son de cualquiera, así que esos solo cuentan si la ruta es de la marca.
    /// </summary>
    internal static bool IsInstallerProcess(string name, string? path, string? company)
    {
        var n = (name ?? "").ToLowerInvariant();
        if (n is "amdsetup" or "amdsoftwareinstaller" or "amd_chipset_software" or "atisetup" or "amdinst" or "nvidia installer" or "nvidia-installer") return true;
        if (n is not ("setup" or "install" or "installer")) return false;
        // «setup.exe» es de cualquiera, y NVIDIA lo descomprime en una carpeta de Windows con un nombre al azar
        // (C:\WINDOWS\Temp\<guid>\setup.exe), así que la ruta no dice de quién es: lo dice el fabricante del archivo.
        var marca = (company ?? "") + " " + (path ?? "");
        if (marca.Contains("nvidia", StringComparison.OrdinalIgnoreCase)
            || marca.Contains("advanced micro devices", StringComparison.OrdinalIgnoreCase)
            || marca.Contains("amd_chipset", StringComparison.OrdinalIgnoreCase)
            || marca.Contains("amd-software", StringComparison.OrdinalIgnoreCase)) return true;
        // Medido en el PC del dueño: el instalador que NVIDIA abre va elevado, y desde Vigia (que no lo está) no se
        // puede leer ni su archivo ni su fabricante: salen vacíos. Si no se puede comprobar, cuenta por el nombre;
        // esto solo se mira justo después de que el dueño pulsó «Actualizar», así que esperar de más no estorba, y
        // dar por terminada una instalación que sigue en marcha sí estorba.
        return string.IsNullOrEmpty(company) && string.IsNullOrEmpty(path);
    }

    /// <summary>¿Queda algún instalador de driver trabajando en el PC?</summary>
    internal static bool Installing()
    {
        try
        {
            foreach (var p in System.Diagnostics.Process.GetProcesses())
            {
                using (p)
                {
                    string? ruta = null, fabricante = null;
                    // de un proceso elevado no siempre se puede leer el archivo; entonces solo decide el nombre
                    try
                    {
                        ruta = p.MainModule?.FileName;
                        if (ruta is not null) fabricante = System.Diagnostics.FileVersionInfo.GetVersionInfo(ruta).CompanyName;
                    }
                    catch { }
                    if (IsInstallerProcess(p.ProcessName, ruta, fabricante)) return true;
                }
            }
        }
        catch { }
        return false;
    }

    /// <summary>
    /// Marcas cuyo instalador dice con su código de salida si hace falta reiniciar. NVIDIA lo documenta (0 listo,
    /// 1 listo pero hay que reiniciar); AMD no, así que con AMD se sigue diciendo «si lo pidió, reinicia».
    /// </summary>
    internal static bool ExitSaysReboot(string id) => id == "nvidia-gpu";

    /// <summary>Abre el instalador comprobado; <paramref name="proc"/> sirve para esperar a que termine y releer la versión.</summary>
    public static Progress Launch(string id, out System.Diagnostics.Process? proc, string? mode)
    {
        proc = null;
        if (!Ids.Contains(id) || _ready != id || !Offers.TryGetValue(id, out var o)) return new(id, "error", 0, 0, false, "Primero descarga el driver.");
        if (!HasRestorePoint(id, DateTime.UtcNow)) return new(id, "error", 0, 0, false, "Sin punto de restauración no se instala.");
        var path = Path.Combine(Dir, o.File);
        try
        {
            // el archivo queda abierto sin permiso de escritura ni borrado para nadie más: lo comprobado es lo que se abre
            using var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
            if (Verify(fs, path, o.Publisher) is { } bad) return new(id, "error", 0, 0, false, bad);
            var si = new System.Diagnostics.ProcessStartInfo(path) { UseShellExecute = true, WorkingDirectory = Dir };
            if (Quiet(id)) si.Arguments = Args(id, mode);
            proc = System.Diagnostics.Process.Start(si);
            RestorePoints.TryRemove(id, out _); _ready = null;
            return new(id, "launched", 0, 0, true, Quiet(id)
                ? "Instalando por detrás, sin pantallas que tengas que pulsar. La pantalla puede parpadear un momento; Vigia te avisa al acabar."
                : "Instalando… termina los pasos en la ventana del instalador; Vigia te avisa al acabar.");
        }
        catch (System.ComponentModel.Win32Exception w) when (w.NativeErrorCode == 1223) { return new(id, "error", 0, 0, false, "Cancelaste el permiso de Windows. No se instaló nada."); }
        catch (Exception e) { return new(id, "error", 0, 0, false, $"No se pudo abrir el instalador: {e.Message}"); }
    }

    // ------------------------------------------------------------------ firma Authenticode
    [StructLayout(LayoutKind.Sequential)]
    struct WINTRUST_FILE_INFO { public uint cbStruct; [MarshalAs(UnmanagedType.LPWStr)] public string pcwszFilePath; public IntPtr hFile; public IntPtr pgKnownSubject; }

    [StructLayout(LayoutKind.Sequential)]
    struct WINTRUST_DATA
    {
        public uint cbStruct; public IntPtr pPolicyCallbackData; public IntPtr pSIPClientData; public uint dwUIChoice; public uint fdwRevocationChecks;
        public uint dwUnionChoice; public IntPtr pFile; public uint dwStateAction; public IntPtr hWVTStateData; public IntPtr pwszURLReference;
        public uint dwProvFlags; public uint dwUIContext; public IntPtr pSignatureSettings;
    }

    [DllImport("wintrust.dll", ExactSpelling = true, CharSet = CharSet.Unicode)]
    static extern int WinVerifyTrust(IntPtr hwnd, [MarshalAs(UnmanagedType.LPStruct)] Guid action, ref WINTRUST_DATA data);

    static readonly Guid GenericVerifyV2 = new("00AAC56B-CD44-11d0-8CC2-00C04FC295EE");

    /// <summary>WinVerifyTrust sobre el archivo ya abierto (con revocación de la cadena) y la organización del firmante.
    /// null = bien; si no, el motivo para la persona.</summary>
    internal static string? Verify(FileStream fs, string path, string publisher)
    {
        var code = Trust(path, fs.SafeFileHandle);
        if (code != 0) return $"La firma del archivo no es válida (código 0x{code:X8}). Se borró y no se instala.";
        var org = SignerOrg(path);
        return org == publisher ? null : $"El archivo no está firmado por {publisher} (firmante: {org ?? "ninguno"}). Se borró y no se instala.";
    }

    internal static int Trust(string path, SafeFileHandle? handle)
    {
        var fi = new WINTRUST_FILE_INFO { cbStruct = (uint)Marshal.SizeOf<WINTRUST_FILE_INFO>(), pcwszFilePath = path, hFile = handle?.DangerousGetHandle() ?? IntPtr.Zero };
        var pFile = Marshal.AllocHGlobal(Marshal.SizeOf<WINTRUST_FILE_INFO>());
        try
        {
            Marshal.StructureToPtr(fi, pFile, false);
            var wd = new WINTRUST_DATA
            {
                cbStruct = (uint)Marshal.SizeOf<WINTRUST_DATA>(), dwUIChoice = 2 /*NONE*/, fdwRevocationChecks = 1 /*WHOLECHAIN*/,
                dwUnionChoice = 1 /*FILE*/, pFile = pFile, dwStateAction = 1 /*VERIFY*/, dwProvFlags = 0x80 /*CHAIN_EXCLUDE_ROOT*/,
            };
            var r = WinVerifyTrust(IntPtr.Zero, GenericVerifyV2, ref wd);
            wd.dwStateAction = 2; /*CLOSE*/ WinVerifyTrust(IntPtr.Zero, GenericVerifyV2, ref wd);
            return r;
        }
        finally { Marshal.DestroyStructure<WINTRUST_FILE_INFO>(pFile); Marshal.FreeHGlobal(pFile); }
    }

    internal static string? SignerOrg(string path)
    {
        try
        {
#pragma warning disable SYSLIB0057
            using var c = new X509Certificate2(X509Certificate.CreateFromSignedFile(path));
#pragma warning restore SYSLIB0057
            return OrgOf(c.Subject);
        }
        catch { return null; }
    }

    internal static string? OrgOf(string subject)
    {
        var m = Regex.Match(subject, @"(?:^|,\s*)O=(?:""([^""]*)""|([^,]*))");
        return m.Success ? (m.Groups[1].Success ? m.Groups[1].Value : m.Groups[2].Value).Trim() : null;
    }

    // ------------------------------------------------------------------ autotest (sin red, sin descargar)
    public static string SelfTest()
    {
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");

        Check(SocketOf("AMD Ryzen 9 9900X 12-Core Processor") == "am5" && SocketOf("AMD Ryzen 7 5800X3D 8-Core Processor") == "am4"
            && SocketOf("AMD Ryzen 7 7840HS w/ Radeon 780M Graphics") is null && SocketOf("AMD Ryzen Threadripper 7980X") is null
            && SocketOf("Intel(R) Core(TM) i7-14700K") is null, "zócalo: AM5/AM4 por la serie; portátil, Threadripper e Intel fuera");
        Check(ChipsetOf("MAG B650 TOMAHAWK WIFI (MS-7D75)", "am5") == "b650" && ChipsetOf("ROG STRIX X870E-E GAMING WIFI", "am5") == "x870e"
            && ChipsetOf("B550 AORUS ELITE", "am4") == "b550" && ChipsetOf("Placa rara", "am5") == "b650" && ChipsetOf("X570 algo", "am5") == "b650",
            "chipset: se lee del nombre de la placa y nunca cruza de zócalo");

        const string series = "<LookupValueSearch><LookupValues><LookupValue ParentID=\"1\"><Name>GeForce RTX 40 Series</Name><Value>127</Value></LookupValue><LookupValue ParentID=\"1\"><Name>GeForce RTX 40 Series (Notebooks)</Name><Value>129</Value></LookupValue><LookupValue ParentID=\"1\"><Name>GeForce 10 Series</Name><Value>101</Value></LookupValue><LookupValue ParentID=\"1\"><Name>GeForce 10 Series (Notebooks)</Name><Value>102</Value></LookupValue></LookupValues></LookupValueSearch>";
        const string products = "<LookupValueSearch><LookupValues><LookupValue ParentID=\"127\"><Name>NVIDIA GeForce RTX 4070 Ti SUPER</Name><Value>1040</Value></LookupValue><LookupValue ParentID=\"127\"><Name>NVIDIA GeForce RTX 4070 Ti</Name><Value>1001</Value></LookupValue><LookupValue ParentID=\"101\"><Name>GeForce GTX 1080</Name><Value>815</Value></LookupValue><LookupValue ParentID=\"102\"><Name>GeForce GTX 1080</Name><Value>819</Value></LookupValue></LookupValues></LookupValueSearch>";
        Check(NvMatch("NVIDIA GeForce RTX 4070 Ti SUPER", series, products, false) is { Series: 127, Product: 1040 }
            && NvMatch("NVIDIA GeForce RTX 4070 Ti", series, products, false) is { Product: 1001 }, "NVIDIA: nombre exacto (Ti no se confunde con Ti SUPER)");
        Check(NvMatch("NVIDIA GeForce GTX 1080", series, products, false) is { Product: 815 } && NvMatch("NVIDIA GeForce GTX 1080", series, products, true) is { Product: 819 },
            "NVIDIA: en portátil se elige la serie de portátiles");
        Check(NvMatch("NVIDIA GeForce RTX 9999", series, products, false) is null, "NVIDIA: gráfica que no está en la lista: nada");

        const string nvJson = "{ \"Success\" : \"1\", \"IDS\" : [{ \"downloadInfo\": { \"Version\" : \"621.14\", \"IsBeta\" : \"0\", \"ReleaseDateTime\" : \"Wed Nov 04, 2026\", \"DownloadURL\" : \"https://us.download.nvidia.com/Windows/621.14/621.14-desktop-win10-win11-64bit-international-dch-whql.exe\", \"DownloadURLFileSize\" : \"1.04 GB\" } }] }";
        var nd = NvParse(nvJson);
        Check(nd is { Version: "621.14", Date: "2026-11-04", Beta: false, Size: "1.04 GB" } && UrlFor("nvidia-gpu", nd.Url), "NVIDIA: versión, fecha, tamaño y enlace de la respuesta");
        Check(NvParse("{\"Success\":\"0\"}") is null && NvParse("{ \"IDS\" : [{ \"downloadInfo\": { \"Version\" : \"x\", \"DownloadURL\" : \"https://us.download.nvidia.com/a.exe\" } }] }") is null,
            "NVIDIA: respuesta vacía o con versión rara: nada");

        Check(!UrlFor("nvidia-gpu", "https://evil.example/Windows/621.14/621.14-desktop.exe") && !UrlFor("nvidia-gpu", "http://us.download.nvidia.com/Windows/621.14/621.14-desktop-win11.exe")
            && !UrlFor("amd-chipset", "https://drivers.amd.com/drivers/amd_chipset_software_8.09.28.1124.exe.evil") && !UrlFor("amd-gpu", "https://drivers.amd.com/drivers/whql-amd-software-adrenalin-edition-26.10.1-win11-a.exe")
            && !UrlFor("otro", "https://drivers.amd.com/drivers/amd_chipset_software_8.09.28.1124.exe"), "enlaces: solo https, host y nombre esperados por cada driver");
        Check(HostAllowed(new Uri("https://drivers.amd.com/x.exe")) && !HostAllowed(new Uri("https://drivers.amd.com.evil.net/x.exe")) && !HostAllowed(new Uri("http://drivers.amd.com/x.exe")),
            "descarga: también tras una redirección, solo los hosts de la marca");

        const string amdHtml = "<div><h3>AMD Chipset Drivers</h3><p>Revision Number</p><p>8.09.28.1124</p><p>File Size</p><p>79 MB</p><p>Release Date</p><p>2026-10-21</p>"
            + "<a href=\"https://drivers.amd.com/drivers/amd_chipset_software_8.09.28.1124.exe\" class=\"btn\">Download</a></div>"
            + "<div><h3>AMD RAID Installer</h3><p>Revision Number</p><p>8.03.24.733</p><p>Release Date</p><p>2026-04-16</p><a href=\"https://drivers.amd.com/drivers/raid.exe\">Download</a></div>"
            + "<div><h3>Auto-Detect and Install</h3><p>Revision Number</p><p>File Size</p><p>46 MB</p><p>Release Date</p><p>2026-10-30</p><a href=\"https://drivers.amd.com/drivers/installer/26.20/beta/amd-software-adrenalin-edition-26.10.2-minimalsetup-261029_web.exe\">Download</a></div>"
            + "<div><h3>AMD Software: Adrenalin Edition</h3><p>Revision Number</p><p>Adrenalin 26.10.1 WHQL (Recommended)</p><p>File Size</p><p>941 MB</p><p>Release Date</p><p>2026-10-20</p></div>";
        var ae = AmdParse(amdHtml);
        Check(ae.Count == 4 && ae[0] is { Title: "AMD Chipset Drivers", Revision: "8.09.28.1124", Date: "2026-10-21", Size: "79 MB" } && ae[0].Url!.EndsWith("8.09.28.1124.exe")
            && ae[1].Url!.EndsWith("raid.exe"), "AMD: cada ficha con su versión, fecha y su propio enlace");
        Check(ae[2] is { Title: "Auto-Detect and Install", Revision: "" } && UrlFor("amd-gpu", ae[2].Url!) && ae[3].Revision == "Adrenalin 26.10.1 WHQL (Recommended)" && ae[3].Url is null,
            "AMD: herramienta de detección y versión recomendada");

        Check(Cmp("621.14", "621.01") > 0 && Cmp("8.09.28.1124", "7.01.08.129") > 0 && Cmp("621.01", "621.01") == 0, "versiones: se comparan por números");
        Check(AmdYm("25.10.30.02") == 2510 && AmdYm("26.10.1") == 2610 && AmdYm(null) is null && AmdYm("x") is null, "AMD Software: año y mes");
        Check(AmdLegacy("Radeon RX 580 Series") && AmdLegacy("AMD Radeon(TM) R7 Graphics") && AmdLegacy("Radeon RX Vega") && !AmdLegacy("AMD Radeon RX 7800 XT")
            && !AmdLegacy("AMD Radeon(TM) Graphics") && !AmdLegacy("AMD Radeon RX 9070 XT"), "Radeon antiguas: otra rama, no se comparan");

        Check(OrgOf("CN=NVIDIA Corporation, OU=2-J, O=NVIDIA Corporation, L=Santa Clara, S=California, C=US") == NvPublisher
            && OrgOf("CN=Advanced Micro Devices, O=Advanced Micro Devices, S=California, C=US") == AmdPublisher
            && OrgOf("CN=\"Advanced Micro Devices, Inc.\", O=\"Advanced Micro Devices, Inc.\", C=US") == "Advanced Micro Devices, Inc."
            && OrgOf("CN=Otro, O=NVIDIA Corporation Fake, C=US") != NvPublisher && OrgOf("CN=x") is null, "firmante: la organización exacta del certificado");

        // instalación por detrás: switches documentados por NVIDIA para su Installer 2.0 (-s sin ventanas, -n sin reiniciar)
        Check(NvArgs("app") == "-s -n", "NVIDIA: con la App entra lo que trae el paquete, sin ventanas y sin reiniciar solo");
        Check(NvArgs("driver") == "-s -n Display.Driver", "NVIDIA: «solo el driver» pide el paquete Display.Driver y nada más");
        Check(NvArgs(null) == "-s -n" && NvArgs("cualquiera") == "-s -n", "NVIDIA: sin elección se instala lo que trae el paquete");
        Check(!NvArgs("app").Contains("-clean") && !NvArgs("driver").Contains("-clean"),
            "NVIDIA: no se borran los ajustes del usuario (nada de -clean sin que lo pida)");
        Check(Quiet("nvidia-gpu") && Quiet("amd-gpu") && Quiet("amd-chipset"), "los tres instaladores corren sin pantallas que el usuario tenga que pulsar");
        Check(Args("amd-chipset", null) == "/S", "chipset de AMD: «/S», la instalación desatendida que AMD documenta");
        Check(Args("amd-gpu", null) == "-install", "gráfica de AMD: «-install», sin ventanas");
        Check(Args("amd-gpu", "driver") == "-install" && Args("amd-chipset", "driver") == "-install".Replace("-install", "/S"),
            "en AMD no hay elección de componentes: el modo no cambia nada (AMD no lo permite por línea de comandos)");
        Check(Args("lo-que-sea", null) == "" && !Quiet("lo-que-sea"), "un instalador que no se conoce no se corre a ciegas: abre su ventana");
        Check(ExitSaysReboot("nvidia-gpu") && !ExitSaysReboot("amd-gpu") && !ExitSaysReboot("amd-chipset"),
            "solo NVIDIA documenta el reinicio en su código de salida");
        // el instalador de verdad se descomprime en otra carpeta y se eleva: hay que reconocerlo aunque no cuelgue de Vigia
        Check(IsInstallerProcess("setup", @"C:\WINDOWS\Temp\497977f9-ace5-46a1-83ef-c112c6113af5\setup.exe", "NVIDIA Corporation"),
            "el setup que NVIDIA descomprime en la carpeta de Windows cuenta, aunque la ruta no diga NVIDIA");
        Check(IsInstallerProcess("setup", @"C:\AMD\amd-software-adrenalin\Setup.exe", "Advanced Micro Devices, Inc."),
            "el setup que AMD descomprime también cuenta");
        Check(IsInstallerProcess("AMDSetup", null, null) && IsInstallerProcess("amd_chipset_software", null, null) && IsInstallerProcess("atisetup", null, null),
            "los instaladores de AMD se reconocen por el nombre aunque no se pueda leer su archivo");
        // así se ve de verdad el instalador de NVIDIA desde Vigia: elevado, sin ruta ni fabricante legibles
        Check(IsInstallerProcess("setup", null, null) && IsInstallerProcess("setup", "", ""),
            "un instalador elevado, del que no se puede leer el archivo, cuenta igual: es el caso real de NVIDIA");
        Check(!IsInstallerProcess("notepad", null, null) && !IsInstallerProcess("chrome", "", ""),
            "no se cuenta cualquier programa del que no se pueda leer el archivo, solo los que se llaman como un instalador");
        Check(!IsInstallerProcess("setup", @"C:\Users\yo\Downloads\setup.exe", "Otra Empresa"),
            "un «setup.exe» cualquiera del dueño no se confunde con un driver instalándose");
        Check(!IsInstallerProcess("chrome", @"C:\Program Files\NVIDIA Corporation\chrome.exe", "NVIDIA Corporation") && !IsInstallerProcess("", null, null),
            "solo cuentan los nombres de instalador, no todo lo que viva en una carpeta de la marca");
        Check(Working("nvidia-gpu") is { Stage: "launched", Ok: false, Message: var wm } && wm.Contains("parpadear") && !wm.Contains("cancel"),
            "mientras instala se avisa de que tarda, sin acusar al dueño de haber cancelado");
        // códigos con los que termina el instalador de NVIDIA: 0 listo, 1 listo pero hay que reiniciar, otro es fallo suyo
        var itNv = new Item("nvidia-gpu", "nvidia", "gpu", "RTX", "621.24", null, "621.47", null, null, "new", "", true);
        // reinstalar la misma versión: la versión no cambia, pero queda puesta la que se ofrecía, así que está bien hecho
        Offers["nvidia-gpu"] = new("nvidia-gpu", "https://es.download.nvidia.com/x.exe", "x.exe", NvPublisher, "621.47", null);
        Check(Finished("nvidia-gpu", "621.47", itNv with { Installed = "621.47" }, 0) is { Ok: true, Message: var rm } && rm.Contains("otra vez") && !rm.Contains("Actualizado"),
            "volver a instalar la misma versión no es un fallo: se dice que quedó instalada otra vez");
        Check(Finished("nvidia-gpu", "621.24", itNv with { Installed = "621.24" }, 0) is { Ok: false, Message: var rn } && rn.Contains("sin cambiar la versión"),
            "si quedó la vieja y no la ofrecida, sigue siendo un fallo");
        Offers.TryRemove("nvidia-gpu", out _);
        Check(Finished("nvidia-gpu", "621.24", itNv with { Installed = "621.47" }, 0) is { Ok: true, Message: var q0 } && !q0.Contains("einicia"),
            "NVIDIA: terminó con 0 y la versión cambió: listo, sin pedir reinicio");
        Check(Finished("nvidia-gpu", "621.24", itNv with { Installed = "621.47" }, 1) is { Ok: true, Message: var q1 } && q1.Contains("Reinicia"),
            "NVIDIA: terminó con 1: hay que reiniciar, y se dice claro");
        Check(Finished("nvidia-gpu", "621.24", itNv, 3) is { Ok: false, Message: var q3 } && q3.Contains("3") && q3.Contains("punto de restauración"),
            "NVIDIA: código raro y nada cambió: se dice que falló y que hay punto de restauración");
        Check(Finished("nvidia-gpu", "621.24", itNv with { Installed = "621.47" }, 3) is { Ok: true },
            "NVIDIA: si la versión cambió, manda la versión y no el código");
        Check(Finished("amd-gpu", "26.11.2", itNv with { Id = "amd-gpu", Installed = "26.11.2" }) is { Ok: false, Message: var qa }
                && !qa.Contains("cancelaste") && qa.Contains("sin cambiar la versión"),
            "si la versión no cambió se dice tal cual, sin acusar al dueño de haberlo cancelado");
        Check(Finished("amd-gpu", "26.11.2", itNv with { Id = "amd-gpu", Installed = "26.12.1" }, 0) is { Ok: true, Message: var qb } && qb.Contains("Si lo pidió"),
            "AMD: su código no dice nada del reinicio, así que se avisa con prudencia");
        Check(Finished("amd-chipset", "8.09.28", itNv with { Id = "amd-chipset", Installed = "8.09.28" }, 7) is { Ok: false, Message: var qc } && qc.Contains("7") && !qc.Contains("NVIDIA"),
            "chipset de AMD: si falla se dice el código, sin nombrar a NVIDIA");

        // archivo sin firma: WinVerifyTrust lo rechaza
        var tmp = Path.Combine(Path.GetTempPath(), $"vigia-drv-{Guid.NewGuid():N}.exe");
        try
        {
            File.WriteAllBytes(tmp, [0x4D, 0x5A, 0, 0]);
            using var fs = new FileStream(tmp, FileMode.Open, FileAccess.Read, FileShare.Read);
            Check(Verify(fs, tmp, NvPublisher) is { } why && why.Contains("firma"), "un .exe sin firma no pasa");
        }
        finally { TryDelete(tmp); }
        // archivo de Windows firmado por Microsoft: la firma vale, pero no es de la marca
        var notepad = Path.Combine(Environment.SystemDirectory, "notepad.exe");
        if (File.Exists(notepad) && Trust(notepad, null) == 0)
            Check(SignerOrg(notepad) is { } o && o != NvPublisher && o != AmdPublisher, "firmado por otra empresa: no pasa como NVIDIA ni AMD");

        // sin descarga ni punto de restauración no se abre nada
        Offers.Clear(); _ready = null; RestorePoints.Clear();
        Check(Launch("nvidia-gpu") is { Ok: false, Stage: "error" }, "abrir el instalador sin descargar: no");
        var it0 = new Item("nvidia-gpu", "nvidia", "gpu", "RTX", "621.01", null, null, null, null, "idle", "", false);
        Check(Finished("nvidia-gpu", "621.01", it0 with { Installed = "621.14" }) is { Ok: true, Stage: "done", Message: var fm } && fm.Contains("621.14")
            && Finished("nvidia-gpu", "621.01", it0) is { Ok: false, Message: var fm2 } && fm2.Contains("sin cambiar")
            && Finished("nvidia-gpu", "621.01", null) is { Ok: false }, "al cerrarse el instalador: dice la versión nueva solo si cambió");
        Offers["nvidia-gpu"] = new("nvidia-gpu", nd!.Url, "no-existe.exe", NvPublisher, "621.14", null); _ready = "nvidia-gpu";
        Check(Launch("nvidia-gpu") is { Ok: false, Message: var m1 } && m1.Contains("punto de restauración"), "abrir el instalador sin punto de restauración: no");
        MarkRestorePoint("nvidia-gpu");
        Check(HasRestorePoint("nvidia-gpu", DateTime.UtcNow) && !HasRestorePoint("nvidia-gpu", DateTime.UtcNow.AddMinutes(31)) && !HasRestorePoint("amd-gpu", DateTime.UtcNow),
            "el punto de restauración vale 30 minutos y solo para ese driver");
        MarkRestorePoint("cualquier-cosa");
        Check(!RestorePoints.ContainsKey("cualquier-cosa") && CreateRestorePoint("x") is { Ok: false }, "ids desconocidos: ni punto ni instalador");
        // protección del sistema apagada: Vigia la activa sola y vuelve a crear el punto (Windows simulado, no se toca el PC)
        var rpCalls = new List<string>(); var rpOn = false;
        RestorePoint.CreateForTest = d => { rpCalls.Add("crear"); return rpOn ? new(true, "Punto de restauración creado.") : new(false, "La protección del sistema está apagada en C:.", Off: true); };
        RestorePoint.EnableForTest = () => { rpCalls.Add("activar"); rpOn = true; return new(true, "Protección del sistema activada en C:."); };
        RestorePoint.PolicyForTest = false;
        try
        {
            Check(CreateRestorePoint("nvidia-gpu") is { Ok: true, Enabled: true } && string.Join(",", rpCalls) == "crear,activar,crear",
                "protección apagada: la activa sola y crea el punto");
            rpCalls.Clear();
            Check(CreateRestorePoint("nvidia-gpu") is { Ok: true, Enabled: false } && string.Join(",", rpCalls) == "crear", "protección encendida: solo crea el punto");
            rpCalls.Clear(); rpOn = false;
            RestorePoint.EnableForTest = () => { rpCalls.Add("activar"); return new(false, "Windows no activó la protección del sistema (código 5)."); };
            Check(CreateRestorePoint("nvidia-gpu") is { Ok: false, Off: true, Message: var rpm } && rpm.Contains("código 5") && string.Join(",", rpCalls) == "crear,activar",
                "si Windows no la activa: no se instala y se dice por qué");
            rpCalls.Clear(); RestorePoint.PolicyForTest = true;
            Check(CreateRestorePoint("nvidia-gpu") is { Ok: false, Off: true, Message: var rpp } && rpp.Contains("directiva") && string.Join(",", rpCalls) == "crear",
                "directiva del equipo: no se activa");
            rpCalls.Clear(); RestorePoint.PolicyForTest = false;
            RestorePoint.CreateForTest = d => { rpCalls.Add("crear"); return new(false, "Windows no creó el punto de restauración (código 7)."); };
            Check(CreateRestorePoint("nvidia-gpu") is { Ok: false, Off: false } && string.Join(",", rpCalls) == "crear", "otro fallo (no es la protección apagada): no se activa nada");
        }
        finally { RestorePoint.CreateForTest = null; RestorePoint.EnableForTest = null; RestorePoint.PolicyForTest = null; }
        Offers.Clear(); _ready = null; RestorePoints.Clear();
        return string.Join(Environment.NewLine, log);
    }
}
