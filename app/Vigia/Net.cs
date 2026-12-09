using System.Diagnostics;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace Vigia;

/// <summary>
/// Red: qué adaptador sale a internet, cuánto tarda y cuánto varía la conexión (ping real al router y a internet),
/// qué DNS responde más rápido desde aquí, y qué ajustes de red dejó tocados otro programa.
/// Medir no necesita permisos y no cambia nada. Cambiar el DNS o devolver un ajuste a como viene en Windows sí
/// (lo hace el ayudante con permisos) y siempre guarda antes lo que había.
/// No se promete menos ping: un DNS más rápido solo acelera abrir webs y conectar, no la partida.
/// </summary>
public static class Net
{
    public sealed record Adapter(string Kind, string Name, string Description, int Index, string Guid, long LinkMbps,
        string? Ipv4, string? Gateway, string[] Dns, string[] DnsV6, bool DnsManual, bool DnsPrivate, bool Dhcp = false);
    public sealed record Stats(string Target, string Label, int Sent, int Lost, double? Median, double? P95, double? Max, double? Jitter);
    public sealed record Measure(Adapter? Adapter, Stats? Gateway, Stats? Internet, string Verdict, string Level, string[] Notes);
    public sealed record DnsRow(string Id, string Name, string Primary, string? Secondary, double? Median, int Fails, int Tries, bool Current);
    public sealed record DnsBench(DnsRow[] Rows, string? Best, string Note);
    public sealed record Check(string Id, string Level, string Title, string Detail, string? Fix);
    public sealed record Info(Adapter? Adapter, Check[] Checks, DnsUndo? Undo, string? DnsName, DnsSet[]? Manual = null);
    /// <summary>Un DNS puesto a mano en una conexión (IPv4 o IPv6). Private = de tu propia red (router, Pi-hole…): «Quitar DNS» no lo toca.</summary>
    public sealed record DnsSet(string Guid, string Name, bool V6, string[] Servers, bool Private);
    /// <summary>Copia del DNS de antes. Cleared = lo que quitó «Quitar DNS» en todas las conexiones (null en un cambio normal).</summary>
    public sealed record DnsUndo(string At, string Adapter, string[]? Manual, DnsSet[]? Cleared = null);
    public sealed record Done(bool Ok, string Message);

    // DNS públicos conocidos (solo los de uso general, sin filtros raros). El id es lo único que manda la interfaz.
    internal static readonly (string Id, string Name, string P, string S)[] Providers =
    [
        ("cloudflare", "Cloudflare", "1.1.1.1", "1.0.0.1"),
        ("google", "Google", "8.8.8.8", "8.8.4.4"),
        ("quad9", "Quad9", "9.9.9.9", "149.112.112.112"),
        ("opendns", "OpenDNS", "208.67.222.222", "208.67.220.220"),
        ("adguard", "AdGuard", "94.140.14.14", "94.140.15.15"),
        ("controld", "Control D", "76.76.2.0", "76.76.10.0"),
    ];
    /// <summary>Nombre del DNS público que usa la conexión (si es uno de la lista); null si es el del router o el del proveedor.</summary>
    internal static string? KnownDns(string[] dns) =>
        dns.Length == 0 ? null : Providers.FirstOrDefault(p => p.P == dns[0] || p.S == dns[0]).Name;
    static readonly string[] Domains = ["google.com", "microsoft.com", "cloudflare.com", "wikipedia.org"];

    // ---------- adaptador ----------
    static bool Virtual(string text) => Regex.IsMatch(text,
        "Hyper-V|Virtual|VMware|VirtualBox|VPN|TAP-|WireGuard|Tailscale|ZeroTier|Radmin|Hamachi|NordLynx|Wintun|OpenVPN|Loopback|Bluetooth|WAN Miniport|Npcap|Tunnel|Pseudo",
        RegexOptions.IgnoreCase);

    /// <summary>Puntuación del adaptador que sale a internet: puerta de enlace, físico, no VPN; desempata la métrica.</summary>
    internal static int Score(bool up, bool gateway, bool isVirtual, bool physical) =>
        !up ? -1 : (gateway ? 1000 : 0) + (isVirtual ? 0 : 500) + (physical ? 50 : 0);

    public static Adapter? ReadAdapter()
    {
        NetworkInterface? best = null; var bestScore = -1;
        int? routeIdx = null;
        try { if (GetBestInterface(BitConverter.ToUInt32(IPAddress.Parse("1.1.1.1").GetAddressBytes(), 0), out var bi) == 0) routeIdx = (int)bi; } catch { }
        foreach (var i in NetworkInterface.GetAllNetworkInterfaces())
        {
            if (i.NetworkInterfaceType is NetworkInterfaceType.Loopback or NetworkInterfaceType.Tunnel) continue;
            IPInterfaceProperties p; try { p = i.GetIPProperties(); } catch { continue; }
            var gw = p.GatewayAddresses.Any(g => g.Address.AddressFamily == AddressFamily.InterNetwork && !g.Address.Equals(IPAddress.Any));
            var phys = i.NetworkInterfaceType is NetworkInterfaceType.Ethernet or NetworkInterfaceType.Wireless80211 or NetworkInterfaceType.GigabitEthernet;
            var s = Score(i.OperationalStatus == OperationalStatus.Up, gw, Virtual(i.Description + " " + i.Name), phys);
            int idx = -1; try { idx = p.GetIPv4Properties()?.Index ?? -1; } catch { }
            if (s >= 0 && routeIdx == idx) s += 100;   // la ruta que Windows usa de verdad hacia internet
            if (s > bestScore) { best = i; bestScore = s; }
        }
        if (best is null || bestScore < 1000) return null;
        var ip = best.GetIPProperties();
        var guid = best.Id;
        var v4 = ip.UnicastAddresses.FirstOrDefault(a => a.Address.AddressFamily == AddressFamily.InterNetwork)?.Address.ToString();
        var gwIp = ip.GatewayAddresses.Select(g => g.Address).FirstOrDefault(a => a.AddressFamily == AddressFamily.InterNetwork)?.ToString();
        var dns = ip.DnsAddresses.Where(a => a.AddressFamily == AddressFamily.InterNetwork).Select(a => a.ToString()).ToArray();
        var dns6 = ip.DnsAddresses.Where(a => a.AddressFamily == AddressFamily.InterNetworkV6 && !a.IsIPv6SiteLocal).Select(a => a.ToString()).ToArray();
        var manual = ManualDns(guid);
        var kind = best.NetworkInterfaceType == NetworkInterfaceType.Wireless80211 ? "wifi" : Virtual(best.Description + " " + best.Name) ? "other" : "ethernet";
        int index = -1; try { index = ip.GetIPv4Properties()?.Index ?? -1; } catch { }
        var dhcp = false; try { dhcp = ip.GetIPv4Properties()?.IsDhcpEnabled ?? false; } catch { }
        return new(kind, best.Name, best.Description, index, guid, best.Speed > 0 ? best.Speed / 1_000_000 : 0, v4, gwIp, dns, dns6,
            manual.Length > 0, manual.Length > 0 && manual.All(IsPrivate), dhcp);
    }

    /// <summary>DNS puestos a mano en ese adaptador (vacío = los da el router por DHCP).</summary>
    static string[] ManualDns(string guid)
    {
        if (!Regex.IsMatch(guid, @"^\{[0-9A-Fa-f-]{36}\}$")) return [];
        try
        {
            using var k = Registry.LocalMachine.OpenSubKey($@"SYSTEM\CurrentControlSet\Services\Tcpip\Parameters\Interfaces\{guid}");
            return SplitDns(k?.GetValue("NameServer") as string);
        }
        catch { return []; }
    }
    internal static string[] SplitDns(string? v) =>
        (v ?? "").Split([',', ' ', ';', '\0'], StringSplitOptions.RemoveEmptyEntries).Where(x => IPAddress.TryParse(x, out var a) && a.AddressFamily == AddressFamily.InterNetwork).ToArray();

    internal static bool IsPrivate(string ip)
    {
        if (!IPAddress.TryParse(ip, out var a) || a.AddressFamily != AddressFamily.InterNetwork) return false;
        var b = a.GetAddressBytes();
        return b[0] == 10 || b[0] == 127 || (b[0] == 172 && b[1] is >= 16 and <= 31) || (b[0] == 192 && b[1] == 168) || (b[0] == 169 && b[1] == 254) || (b[0] == 100 && b[1] is >= 64 and <= 127);
    }

    // ---------- ping ----------
    internal static Stats Summarize(string target, string label, IReadOnlyList<double?> rtts)
    {
        var ok = rtts.Where(x => x is not null).Select(x => x!.Value).OrderBy(x => x).ToList();
        double? Pct(double q) => ok.Count == 0 ? null : ok[Math.Min(ok.Count - 1, (int)Math.Ceiling(q * ok.Count) - 1)];
        var pairs = rtts.Zip(rtts.Skip(1)).Where(p => p.First is not null && p.Second is not null).Select(p => Math.Abs(p.First!.Value - p.Second!.Value)).ToList();
        double? med = ok.Count == 0 ? null : ok.Count % 2 == 1 ? ok[ok.Count / 2] : (ok[ok.Count / 2 - 1] + ok[ok.Count / 2]) / 2;
        return new(target, label, rtts.Count, rtts.Count - ok.Count, R(med), R(Pct(0.95)), R(ok.Count == 0 ? null : ok[^1]), R(pairs.Count > 0 ? pairs.Average() : null));
    }
    static double? R(double? v) => v is null ? null : Math.Round(v.Value, 1);

    static Stats PingMany(string host, string label, int n, int gapMs)
    {
        var rtts = new List<double?>(n);
        using var ping = new Ping();
        var buf = new byte[32];
        for (var i = 0; i < n; i++)
        {
            var t0 = Stopwatch.GetTimestamp();
            try
            {
                var r = ping.Send(host, 1000, buf);
                var el = Stopwatch.GetElapsedTime(t0).TotalMilliseconds;
                // RoundtripTime viene en ms enteros (0 en red local): por debajo de 1 ms vale más el reloj
                rtts.Add(r.Status != IPStatus.Success ? null : r.RoundtripTime > 0 ? r.RoundtripTime : Math.Min(el, 1));
            }
            catch { rtts.Add(null); }
            Thread.Sleep(gapMs);
        }
        return Summarize(host, label, rtts);
    }

    /// <summary>Veredicto llano a partir de lo medido. Umbrales prudentes: solo se habla de lo que se ve.</summary>
    internal static (string Level, string Verdict, List<string> Notes) Judge(string kind, Stats? gw, Stats? inet)
    {
        var notes = new List<string>();
        double Loss(Stats? s) => s is { Sent: > 0 } ? 100.0 * s.Lost / s.Sent : 0;
        if (inet is null || inet.Lost == inet.Sent)
            return ("bad", "No hay respuesta de internet", gw is { Median: not null } ? ["El router sí responde: el corte está en el router o en tu proveedor."] : ["Ni el router responde: revisa el cable o el Wi‑Fi."]);
        var gwBad = gw is not null && (Loss(gw) >= 2 || (gw.Jitter ?? 0) > (kind == "wifi" ? 8 : 3) || (gw.P95 ?? 0) > (kind == "wifi" ? 30 : 10));
        var netBad = Loss(inet) >= 2 || (inet.Jitter ?? 0) > 10;
        if (gwBad)
        {
            notes.Add(kind == "wifi"
                ? "Entre tu PC y el router la conexión se corta o varía: es el Wi‑Fi. Con cable o en 5 GHz suele desaparecer."
                : "Entre tu PC y el router la conexión se corta o varía, y por cable eso no debería pasar: revisa el cable y el puerto.");
            return ("warn", "Tu red de casa da tirones", notes);
        }
        if (netBad)
        {
            notes.Add("Hasta el router va bien; los cortes o la variación vienen después (router, proveedor o alguien descargando en casa).");
            return ("warn", "La conexión varía después del router", notes);
        }
        if ((inet.Median ?? 0) > 80) notes.Add("Sin cortes, pero la espera hasta internet es alta: depende de tu proveedor y de lo lejos que esté el servidor.");
        return ("ok", "Conexión estable", notes);
    }

    public static Measure RunMeasure(int samples = 40)
    {
        var a = ReadAdapter();
        if (a is null) return new(null, null, null, "No hay ninguna conexión activa", "bad", ["Conecta el cable o el Wi‑Fi y vuelve a medir."]);
        samples = Math.Clamp(samples, 10, 100);
        var tGw = a.Gateway is null ? Task.FromResult<Stats?>(null) : Task.Run<Stats?>(() => PingMany(a.Gateway, "Router", samples, 50));
        var tNet = Task.Run<Stats?>(() =>
        {
            var s = PingMany("1.1.1.1", "Internet", samples, 50);
            return s.Lost == s.Sent ? PingMany("8.8.8.8", "Internet", samples, 50) : s;
        });
        Task.WaitAll(tGw, tNet);
        var (lv, verdict, notes) = Judge(a.Kind, tGw.Result, tNet.Result);
        return new(a, tGw.Result, tNet.Result, verdict, lv, notes.ToArray());
    }

    // ---------- DNS ----------
    /// <summary>Pregunta DNS mínima (registro A) para medir cuánto tarda un servidor. Sin librerías ni PowerShell.</summary>
    internal static byte[] DnsQuery(ushort id, string name)
    {
        var b = new List<byte> { (byte)(id >> 8), (byte)id, 0x01, 0x00, 0, 1, 0, 0, 0, 0, 0, 0 };
        foreach (var label in name.Split('.'))
        {
            var l = Encoding.ASCII.GetBytes(label);
            if (l.Length is 0 or > 63) throw new ArgumentException("nombre no válido");
            b.Add((byte)l.Length); b.AddRange(l);
        }
        b.AddRange([0, 0, 1, 0, 1]);
        return b.ToArray();
    }
    /// <summary>¿Es la respuesta a esa pregunta? (mismo id, bit de respuesta, código 0 = bien o 3 = no existe).</summary>
    internal static bool DnsAnswerOk(byte[] r, int len, ushort id) =>
        len >= 12 && r[0] == (byte)(id >> 8) && r[1] == (byte)id && (r[2] & 0x80) != 0 && (r[3] & 0x0F) is 0 or 3;

    static double? AskOnce(string server, string name)
    {
        try
        {
            using var u = new UdpClient(AddressFamily.InterNetwork);
            u.Client.ReceiveTimeout = 1500;
            var id = (ushort)Random.Shared.Next(1, 65535);
            var q = DnsQuery(id, name);
            var ep = new IPEndPoint(IPAddress.Parse(server), 53);
            var t0 = Stopwatch.GetTimestamp();
            u.Send(q, q.Length, ep);
            var from = new IPEndPoint(IPAddress.Any, 0);
            var deadline = t0 + Stopwatch.Frequency * 3 / 2;
            while (Stopwatch.GetTimestamp() < deadline)
            {
                var r = u.Receive(ref from);
                if (from.Address.Equals(ep.Address) && DnsAnswerOk(r, r.Length, id)) return Stopwatch.GetElapsedTime(t0).TotalMilliseconds;
            }
        }
        catch { }
        return null;
    }

    static (double? Median, int Fails, int Tries) Bench(string server)
    {
        foreach (var d in Domains) AskOnce(server, d);   // calentar: la primera vez el servidor puede no tenerlo guardado
        var t = new List<double>(); var fails = 0; var tries = 0;
        for (var round = 0; round < 3; round++)
            foreach (var d in Domains)
            {
                tries++;
                if (AskOnce(server, d) is double ms) t.Add(ms); else fails++;
                Thread.Sleep(30);
            }
        t.Sort();
        double? med = t.Count == 0 ? null : t.Count % 2 == 1 ? t[t.Count / 2] : (t[t.Count / 2 - 1] + t[t.Count / 2]) / 2;
        return (R(med), fails, tries);
    }

    public static DnsBench RunDns()
    {
        var a = ReadAdapter();
        var rows = new List<DnsRow>();
        var current = a?.Dns ?? [];
        if (current.Length > 0)
        {
            var (m, f, n) = Bench(current[0]);
            var known = Providers.FirstOrDefault(p => p.P == current[0] || p.S == current[0]);
            rows.Add(new("current", known.Name is { } kn ? kn : IsPrivate(current[0]) ? "El de tu router" : "El de tu proveedor", current[0], current.Length > 1 ? current[1] : null, m, f, n, true));
        }
        foreach (var p in Providers)
        {
            if (current.Contains(p.P)) continue;
            var (m, f, n) = Bench(p.P);
            rows.Add(new(p.Id, p.Name, p.P, p.S, m, f, n, false));
        }
        var cur = rows.FirstOrDefault(r => r.Current);
        var best = rows.Where(r => !r.Current && r.Median is not null && r.Fails * 4 <= r.Tries).OrderBy(r => r.Median).FirstOrDefault();
        string note; string? bestId = null;
        if (a?.DnsPrivate == true && a.DnsManual)
            note = "Usas un DNS de tu red (por ejemplo un bloqueador de anuncios): mejor no cambiarlo.";
        else if (best is null) note = "Ningún DNS respondió bien desde aquí.";
        else if (cur?.Median is double cm && best.Median is double bm && cm - bm < 5)
            note = "Tu DNS ya es de los más rápidos. No hace falta cambiarlo.";
        else { bestId = best.Id; note = $"{best.Name} es el más rápido desde tu conexión: las webs abren antes; el ping no cambia."; }
        var bestRow = rows.FirstOrDefault(r => r.Id == bestId);
        NetGame.SaveLast(new(DateTime.UtcNow, "web", "navegar", cur?.Name, cur?.Median, bestRow?.Name, bestRow?.Median, bestId is not null, note));
        return new(rows.ToArray(), bestId, note);
    }

    // ---------- ajustes de red que dejó otro programa ----------
    const string IfRoot = @"SYSTEM\CurrentControlSet\Services\Tcpip\Parameters\Interfaces";
    const string Ip6Key = @"SYSTEM\CurrentControlSet\Services\Tcpip6\Parameters";
    const string MmKey = @"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile";
    const string DoKey = @"SOFTWARE\Policies\Microsoft\Windows\DeliveryOptimization";

    /// <summary>IPv6 apagado del todo (0xFF) o casi: Microsoft recomienda no hacerlo y algunas cosas de Xbox y VPN fallan.</summary>
    internal static bool Ipv6Off(int? v) => v is int x && (x & 0x11) == 0x11 && (x & 0xFF) != 0x20;
    internal static string AutoTuneName(int? v) => v switch { 0 => "apagado", 1 => "muy limitado", 2 => "limitado", 3 => "normal", 4 => "experimental", _ => "desconocido" };

    static List<string> NagleIfaces() => NagleScan().Select(x => x.Iface).ToList();

    /// <summary>Interfaces con TcpAckFrequency o TCPNoDelay puestos. <c>Ack</c>: TcpAckFrequency=1 (acuse de cada paquete,
    /// el único de los dos que tcpip.sys de Windows 10/11 todavía lee); <c>NoDelay</c>: TCPNoDelay (valor de XP; ni tcpip.sys,
    /// ni afd.sys ni netio.sys de Windows 11 contienen ese nombre, así que no hace nada).</summary>
    static List<(string Iface, bool Ack, bool NoDelay)> NagleScan()
    {
        var r = new List<(string, bool, bool)>();
        try
        {
            using var root = Registry.LocalMachine.OpenSubKey(IfRoot);
            foreach (var n in root?.GetSubKeyNames() ?? [])
            {
                using var k = root!.OpenSubKey(n);
                var ack = k?.GetValue("TcpAckFrequency");
                var nd = k?.GetValue("TCPNoDelay") is not null;
                if (ack is not null || nd) r.Add((n, ack is int a && a == 1, nd));
            }
        }
        catch { }
        return r;
    }

    /// <summary>Texto del ajuste «Nagle» según lo que hay puesto. Público para el selftest.</summary>
    internal static Check NagleCheck(int ifaces, bool ack, bool noDelay)
    {
        const string t = "Acuse TCP inmediato (TcpAckFrequency)";
        if (ifaces == 0) return new("nagle", "ok", t, "Como viene en Windows.", null);
        var parts = new List<string>();
        if (ack) parts.Add("Lo puso otro programa: Windows confirma cada paquete TCP al instante. Valorant, Fortnite y CS2 van por UDP, así que en ellos no cambia nada; tampoco hace daño.");
        else parts.Add("Otro programa puso TcpAckFrequency con un valor distinto de 1: Windows lo trata casi como el normal.");
        if (noDelay) parts.Add("También dejó TCPNoDelay, que Windows 10 y 11 ya no leen.");
        return new("nagle", "info", t, string.Join(" ", parts), "nagle");
    }

    static int? AutoTuning()
    {
        try
        {
            using var s = new System.Management.ManagementObjectSearcher(@"root\StandardCimv2", "SELECT SettingName, AutoTuningLevelLocal FROM MSFT_NetTCPSetting WHERE SettingName='Internet'");
            foreach (var o in s.Get()) if (o["AutoTuningLevelLocal"] is { } v) return Convert.ToInt32(v);
        }
        catch { }
        return null;
    }

    static List<string> QosPolicies()
    {
        var r = new List<string>();
        try
        {
            using var s = new System.Management.ManagementObjectSearcher(@"root\StandardCimv2", "SELECT Name FROM MSFT_NetQosPolicySettingData");
            foreach (var o in s.Get()) if (o["Name"] is string n) r.Add(n);
        }
        catch { }
        return r;
    }

    static int? Dw(RegistryKey root, string sub, string name)
    {
        try { using var k = root.OpenSubKey(sub); return k?.GetValue(name) is int v ? v : null; } catch { return null; }
    }

    public static Check[] Checks()
    {
        var r = new List<Check>();
        var at = AutoTuning();
        r.Add(at is null or 3
            ? new("autotune", "ok", "Ajuste automático de TCP", at is null ? "No se pudo leer." : "Normal, como viene en Windows.", null)
            : new("autotune", "warn", "Ajuste automático de TCP", $"Está en «{AutoTuneName(at)}»: otro programa lo cambió y frena las descargas grandes (juegos, actualizaciones). Lo normal es «normal».", "autotune"));
        var ip6 = Dw(Registry.LocalMachine, Ip6Key, "DisabledComponents");
        r.Add(Ipv6Off(ip6)
            ? new("ipv6", "warn", "IPv6", "Apagado por otro programa. No baja el ping y Microsoft recomienda no apagarlo: algunas funciones de Xbox, VPN y redes nuevas fallan sin él.", "ipv6")
            : new("ipv6", "ok", "IPv6", "Como viene en Windows.", null));
        var nagle = NagleScan();
        r.Add(NagleCheck(nagle.Count, nagle.Any(x => x.Ack), nagle.Any(x => x.NoDelay)));
        var nti = Dw(Registry.LocalMachine, MmKey, "NetworkThrottlingIndex");
        if (nti is not null && nti != 10)
            r.Add(new("throttle", "info", "Límite de red multimedia", "Otro programa lo cambió. No hace daño y su efecto en el ping no está demostrado; Vigia no lo toca.", null));
        var dom = Dw(Registry.LocalMachine, DoKey, "DODownloadMode");
        if (dom is not null)
            r.Add(new("dopt", "info", "Descargas de Windows Update entre equipos", dom == 0 ? "Una directiva apaga que Windows comparta actualizaciones con otros PC. Está bien así; por eso Configuración dice «administrado por tu organización»." : "Una directiva fija cómo comparte Windows las actualizaciones.", null));
        var qos = QosPolicies();
        if (qos.Count > 0)
            r.Add(new("qos", "info", "Prioridad de tráfico (QoS)", $"Hay {qos.Count} {(qos.Count == 1 ? "regla" : "reglas")} de otro programa ({string.Join(", ", qos.Take(3))}). En casa casi ningún router las respeta; Vigia no las toca.", null));
        return r.ToArray();
    }

    public static Info Read() { var a = ReadAdapter(); return new(a, Checks(), LoadUndo(), a is null ? null : KnownDns(a.Dns), ManualAll()); }

    // ---------- DNS puestos a mano en todas las conexiones ----------
    const string If6Root = @"SYSTEM\CurrentControlSet\Services\Tcpip6\Parameters\Interfaces";
    internal static string[] SplitDns6(string? v) =>
        (v ?? "").Split([',', ' ', ';', '\0'], StringSplitOptions.RemoveEmptyEntries).Where(x => IPAddress.TryParse(x, out var a) && a.AddressFamily == AddressFamily.InterNetworkV6).ToArray();
    /// <summary>IPv6 de la propia red: único local (fc00::/7), de enlace (fe80::/10), antiguo de sitio o el propio equipo.</summary>
    internal static bool IsPrivate6(string ip) =>
        IPAddress.TryParse(ip, out var a) && a.AddressFamily == AddressFamily.InterNetworkV6
        && (a.IsIPv6LinkLocal || a.IsIPv6SiteLocal || IPAddress.IsLoopback(a) || (a.GetAddressBytes()[0] & 0xFE) == 0xFC);

    /// <summary>De lo leído en el registro (conexión, IPv6, valor NameServer), solo lo que tiene DNS puestos a mano.</summary>
    internal static DnsSet[] ParseManual(IEnumerable<(string Guid, bool V6, string? Ns)> raw, Func<string, string?> name) =>
        raw.Where(r => Regex.IsMatch(r.Guid, @"^\{[0-9A-Fa-f-]{36}\}$"))
           .Select(r => (r.Guid, r.V6, S: r.V6 ? SplitDns6(r.Ns) : SplitDns(r.Ns)))
           .Where(r => r.S.Length > 0)
           .Select(r => new DnsSet(r.Guid, name(r.Guid) ?? "Conexión que no está conectada ahora", r.V6, r.S, r.S.All(s => r.V6 ? IsPrivate6(s) : IsPrivate(s))))
           .OrderBy(d => d.Name, StringComparer.CurrentCultureIgnoreCase).ThenBy(d => d.V6).ToArray();

    /// <summary>Lo que se quita con «Quitar DNS»: todo lo puesto a mano menos los DNS de tu propia red.</summary>
    internal static DnsSet[] ClearPlan(DnsSet[] all) => all.Where(d => !d.Private).ToArray();

    /// <summary>Solo lectura (no pide permisos): DNS puestos a mano en cada conexión, IPv4 e IPv6, también las que no están conectadas.</summary>
    public static DnsSet[] ManualAll()
    {
        var raw = new List<(string, bool, string?)>();
        foreach (var (root, v6) in new[] { (IfRoot, false), (If6Root, true) })
        {
            try
            {
                using var k = Registry.LocalMachine.OpenSubKey(root);
                foreach (var n in k?.GetSubKeyNames() ?? [])
                    try { using var s = k!.OpenSubKey(n); raw.Add((n, v6, s?.GetValue("NameServer") as string)); } catch { }
            }
            catch { }
        }
        var names = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        try { foreach (var i in NetworkInterface.GetAllNetworkInterfaces()) names.TryAdd(i.Id, i.Name); } catch { }
        return ParseManual(raw, g => names.TryGetValue(g, out var v) ? v : null);
    }

    [System.Runtime.InteropServices.StructLayout(System.Runtime.InteropServices.LayoutKind.Sequential)]
    struct DnsIfSettings
    {
        public uint Version; public ulong Flags; public IntPtr Domain, NameServer, SearchList;
        public uint RegistrationEnabled, RegisterAdapterName, EnableLLMNR, QueryAdapterName; public IntPtr ProfileNameServer;
    }
    [System.Runtime.InteropServices.DllImport("iphlpapi.dll")] static extern uint SetInterfaceDnsSettings(Guid iface, ref DnsIfSettings s);
    const ulong DnsSettingIpv6 = 0x1, DnsSettingNameServer = 0x2;

    /// <summary>Texto que se le da a Windows: direcciones válidas de esa familia, escritas como Windows las escribe, o vacío (= las del router).</summary>
    internal static string DnsValue(string[]? servers, bool v6)
    {
        var l = servers ?? [];
        if (l.Length > 8 || l.Any(s => !IPAddress.TryParse(s, out var a) || a.AddressFamily != (v6 ? AddressFamily.InterNetworkV6 : AddressFamily.InterNetwork) || (!v6 && s != a.ToString())))
            throw new ArgumentException("dirección no válida");
        return string.Join(",", l);
    }

    /// <summary>Pone (o quita, con vacío) los DNS de una conexión con la función de Windows; sin netsh ni consolas.
    /// Si la conexión no está (Windows no la encuentra), se escribe su valor en el registro, que es donde Windows lo guarda.</summary>
    static string? SetIfDns(string guid, bool v6, string value)
    {
        if (!System.Guid.TryParse(guid, out var g)) return "conexión no válida";
        var ns = System.Runtime.InteropServices.Marshal.StringToHGlobalUni(value);
        uint rc;
        try
        {
            var s = new DnsIfSettings { Version = 1, Flags = DnsSettingNameServer | (v6 ? DnsSettingIpv6 : 0), NameServer = ns };
            rc = SetInterfaceDnsSettings(g, ref s);
        }
        catch (Exception e) { return e.Message; }
        finally { System.Runtime.InteropServices.Marshal.FreeHGlobal(ns); }
        if (rc == 0) return null;
        try
        {
            using var k = Registry.LocalMachine.OpenSubKey($@"{(v6 ? If6Root : IfRoot)}\{guid}", true);
            if (k is null) return $"código {rc}";
            k.SetValue("NameServer", value, RegistryValueKind.String);
            return null;
        }
        catch (Exception e) { return $"código {rc}: {e.Message}"; }
    }

    static void Flush() { try { DnsFlushResolverCache(); } catch { } }

    /// <summary>
    /// «Quitar DNS»: en todas las conexiones (IPv4 e IPv6) vuelven los DNS del router, como viene Windows.
    /// Antes guarda lo que había; «Volver al DNS de antes» lo pone otra vez. Los DNS de tu propia red no se tocan.
    /// </summary>
    public static Done ClearDns()
    {
        if (!IsAdmin()) return new(false, "Hace falta abrir Vigia como administrador.");
        var all = ManualAll(); var plan = ClearPlan(all);
        if (plan.Length == 0)
            return new(true, all.Length > 0 ? "No hay DNS que quitar: los que tienes son de tu propia red y Vigia no los toca." : "No hay DNS puestos a mano: ya está como viene Windows.");
        var a = ReadAdapter();
        try
        {
            Directory.CreateDirectory(Settings.Dir);
            File.WriteAllText(UndoPath, JsonSerializer.Serialize(new DnsUndo(DateTime.Now.ToString("s"), a?.Guid ?? "", a is null ? null : ManualDns(a.Guid), plan), Program.Json));
        }
        catch { return new(false, "No se pudo guardar el DNS de antes, así que no se cambió nada."); }
        var errs = plan.Select(d => (d, e: SetIfDns(d.Guid, d.V6, ""))).Where(x => x.e is not null).ToList();
        Flush();
        var left = ClearPlan(ManualAll()).Where(d => plan.Any(p => p.Guid.Equals(d.Guid, StringComparison.OrdinalIgnoreCase) && p.V6 == d.V6)).ToArray();
        if (left.Length == 0)
            return new(true, plan.Length == 1 ? "Listo: se quitó el DNS puesto a mano y vuelve a darlo tu router." : $"Listo: se quitaron los DNS puestos a mano en {plan.Length} sitios y vuelve a darlos tu router.");
        var who = string.Join(", ", left.Select(d => d.Name).Distinct());
        return errs.Count > 0 ? new(false, $"Windows no dejó quitar el DNS de {who} ({errs[0].e}).") : new(false, $"Windows no dejó quitar el DNS de {who}.");
    }

    // ---------- cambios (ayudante con permisos) ----------
    static string UndoPath => Path.Combine(Settings.Dir, "red-dns-antes.json");
    static DnsUndo? LoadUndo()
    {
        try { return JsonSerializer.Deserialize<DnsUndo>(File.ReadAllText(UndoPath), Program.Json); } catch { return null; }
    }

    static bool IsAdmin()
    {
        using var id = System.Security.Principal.WindowsIdentity.GetCurrent();
        return new System.Security.Principal.WindowsPrincipal(id).IsInRole(System.Security.Principal.WindowsBuiltInRole.Administrator);
    }

    /// <summary>netsh sin ventana, con argumentos sueltos (nada de la interfaz llega como texto de comando).</summary>
    static (int Code, string Out) Netsh(params string[] args)
    {
        var psi = new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "netsh.exe")) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true };
        foreach (var a in args) psi.ArgumentList.Add(a);
        using var p = Process.Start(psi)!;
        var o = p.StandardOutput.ReadToEnd() + p.StandardError.ReadToEnd();
        if (!p.WaitForExit(20000)) { try { p.Kill(); } catch { } return (-1, "tardó demasiado"); }
        return (p.ExitCode, o.Trim());
    }

    /// <summary>Argumentos de netsh para poner DNS fijos en un adaptador (por número, nunca por nombre).</summary>
    internal static List<string[]> DnsArgs(int index, string[]? servers)
    {
        if (index <= 0) throw new ArgumentException("adaptador no válido");
        var name = "name=" + index.ToString(System.Globalization.CultureInfo.InvariantCulture);
        if (servers is null || servers.Length == 0) return [["interface", "ipv4", "set", "dnsservers", name, "source=dhcp"]];
        if (servers.Any(s => !IPAddress.TryParse(s, out var a) || a.AddressFamily != AddressFamily.InterNetwork || s != a.ToString())) throw new ArgumentException("dirección no válida");
        var l = new List<string[]> { new[] { "interface", "ipv4", "set", "dnsservers", name, "source=static", "address=" + servers[0], "register=primary", "validate=no" } };
        for (var i = 1; i < servers.Length; i++) l.Add(["interface", "ipv4", "add", "dnsservers", name, "address=" + servers[i], "index=" + (i + 1), "validate=no"]);
        return l;
    }

    static Done RunAll(List<string[]> cmds)
    {
        foreach (var c in cmds)
        {
            var (code, o) = Netsh(c);
            if (code != 0) return new(false, "Windows no dejó hacer el cambio: " + (o.Length > 160 ? o[..160] : o));
        }
        try { Process.Start(new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "ipconfig.exe"), "/flushdns") { UseShellExecute = false, CreateNoWindow = true })?.WaitForExit(10000); } catch { }
        return new(true, "");
    }

    public static Done SetDns(string providerId)
    {
        if (!IsAdmin()) return new(false, "Hace falta abrir Vigia como administrador.");
        var auto = providerId == "auto";   // «Volver a automático»: el DNS lo vuelve a dar el router (DHCP)
        var pr = Providers.FirstOrDefault(p => p.Id == providerId);
        if (pr.Id is null && !auto) return new(false, "Ese DNS no está en la lista.");
        var a = ReadAdapter();
        if (a is null || a.Index <= 0) return new(false, "No hay ninguna conexión activa.");
        if (a.DnsManual && a.DnsPrivate) return new(false, "Tienes un DNS propio en tu red; Vigia no lo cambia.");
        if (auto && !a.DnsManual) return new(true, "Ya está en automático.");
        // lo que había (DHCP o la lista puesta a mano), una sola vez: si ya hay copia, se conserva la primera
        if (LoadUndo() is not { } prev || prev.Adapter != a.Guid)
        {
            try
            {
                Directory.CreateDirectory(Settings.Dir);
                File.WriteAllText(UndoPath, JsonSerializer.Serialize(new DnsUndo(DateTime.Now.ToString("s"), a.Guid, a.DnsManual ? ManualDns(a.Guid) : null), Program.Json));
            }
            catch { return new(false, "No se pudo guardar el DNS de antes, así que no se cambió nada."); }
        }
        var d = RunAll(DnsArgs(a.Index, auto ? null : [pr.P, pr.S]));
        if (!d.Ok) return d;
        var after = ReadAdapter();
        if (auto)
            return after is { DnsManual: false } ? new(true, "Listo: el DNS vuelve a darlo tu router.")
                : new(false, "Se mandó el cambio pero Windows sigue mostrando el DNS puesto a mano. Prueba a desconectar y conectar la red.");
        var okNow = after?.Dns.FirstOrDefault() == pr.P;
        return new(okNow, okNow
            ? $"Listo: ahora usas {pr.Name}." + (a.DnsV6.Length > 0 ? " Tu red también da DNS por IPv6; Windows puede seguir usándolos para algunas webs." : "")
            : "Se mandó el cambio pero Windows sigue mostrando el DNS anterior. Prueba a desconectar y conectar la red.");
    }

    public static Done UndoDns()
    {
        if (!IsAdmin()) return new(false, "Hace falta abrir Vigia como administrador.");
        if (LoadUndo() is not { } u) return new(false, "No hay un DNS anterior guardado.");
        if (u.Cleared is { Length: > 0 } cl)
        {
            // lo que quitó «Quitar DNS», en cada conexión tal cual estaba
            string[] vals;
            try { vals = cl.Select(d => DnsValue(d.Servers, d.V6)).ToArray(); } catch (ArgumentException) { return new(false, "La copia del DNS de antes está dañada; no se cambió nada."); }
            var bad = cl.Zip(vals).Select(p => (p.First, e: SetIfDns(p.First.Guid, p.First.V6, p.Second))).Where(x => x.e is not null).ToList();
            Flush();
            if (bad.Count > 0) return new(false, $"Windows no dejó volver a poner el DNS de {string.Join(", ", bad.Select(b => b.First.Name).Distinct())} ({bad[0].e}).");
            try { File.Delete(UndoPath); } catch { }
            return new(true, "Listo: vuelves a tener los DNS que tenías puestos.");
        }
        var a = ReadAdapter();
        if (a is null || a.Guid != u.Adapter) return new(false, "La conexión de entonces no está activa ahora. Conéctala y vuelve a intentarlo.");
        var d = RunAll(DnsArgs(a.Index, u.Manual));
        if (!d.Ok) return d;
        try { File.Delete(UndoPath); } catch { }
        return new(true, u.Manual is null ? "Listo: el DNS vuelve a darlo tu router." : "Listo: vuelves a tener los DNS que tenías puestos.");
    }

    // ---------- vaciar la caché de DNS y renovar la IP ----------
    [System.Runtime.InteropServices.DllImport("dnsapi.dll")] static extern bool DnsFlushResolverCache();
    [System.Runtime.InteropServices.DllImport("iphlpapi.dll")] static extern int GetInterfaceInfo(IntPtr pIfTable, ref int dwOutBufLen);
    [System.Runtime.InteropServices.DllImport("iphlpapi.dll")] static extern int IpRenewAddress(IntPtr adapterInfo);
    const int MapSize = 4 + 128 * 2;   // IP_ADAPTER_INDEX_MAP: ULONG Index + WCHAR Name[128]

    /// <summary>Lo mismo que «ipconfig /flushdns»: Windows olvida las direcciones que tenía apuntadas. No pide permisos.</summary>
    public static Done FlushDns()
    {
        bool ok; try { ok = DnsFlushResolverCache(); } catch { ok = false; }
        return ok ? new(true, "Listo: caché de DNS limpia.")
            : new(false, "Windows no dejó vaciar la caché de DNS.");
    }

    /// <summary>En la tabla de GetInterfaceInfo, dónde empieza el adaptador con ese número (-1 si no está).</summary>
    internal static int FindIndexMap(byte[] table, int len, int index)
    {
        if (len < 4 || index <= 0) return -1;
        var n = BitConverter.ToInt32(table, 0);
        for (var i = 0; i < n; i++)
        {
            var off = 4 + i * MapSize;
            if (off + MapSize > len) return -1;
            if (BitConverter.ToInt32(table, off) == index) return off;
        }
        return -1;
    }

    /// <summary>
    /// Lo mismo que «ipconfig /renew» solo en la conexión que usas: pide al router que confirme tu dirección.
    /// No suelta la dirección antes (sin «/release»), así que normalmente no corta nada. Necesita administrador.
    /// </summary>
    public static Done RenewIp()
    {
        if (!IsAdmin()) return new(false, "Hace falta abrir Vigia como administrador.");
        var a = ReadAdapter();
        if (a is null || a.Index <= 0) return new(false, "No hay ninguna conexión activa.");
        if (!a.Dhcp) return new(false, "Tu dirección está puesta a mano; no la da el router, así que no hay nada que renovar.");
        var size = 0;
        GetInterfaceInfo(IntPtr.Zero, ref size);
        if (size <= 0 || size > 1 << 20) return new(false, "Windows no dio la lista de conexiones.");
        var buf = System.Runtime.InteropServices.Marshal.AllocHGlobal(size);
        var busy = false;   // si el router no contesta, la llamada sigue usando la memoria: no se libera
        try
        {
            if (GetInterfaceInfo(buf, ref size) != 0) return new(false, "Windows no dio la lista de conexiones.");
            var table = new byte[size]; System.Runtime.InteropServices.Marshal.Copy(buf, table, 0, size);
            var off = FindIndexMap(table, size, a.Index);
            if (off < 0) return new(false, "Windows no encontró tu conexión para renovarla.");
            var t = Task.Run(() => IpRenewAddress(buf + off));
            if (!t.Wait(40000)) { busy = true; return new(false, "El router no contestó a tiempo. Tu conexión sigue como estaba."); }
            if (t.Result != 0) return new(false, $"El router no renovó la dirección (código {t.Result}). Tu conexión sigue como estaba.");
        }
        finally { if (!busy) System.Runtime.InteropServices.Marshal.FreeHGlobal(buf); }
        var after = ReadAdapter();
        var ip = after?.Ipv4 ?? "—";
        return new(true, ip == a.Ipv4 ? $"Listo: el router confirmó tu dirección ({ip})." : $"Listo: el router te dio otra dirección ({a.Ipv4} → {ip}).");
    }

    /// <summary>Devuelve un ajuste de red a como viene en Windows, con copia en Copias (lo de registro).</summary>
    public static Done Fix(string id)
    {
        if (!IsAdmin()) return new(false, "Hace falta abrir Vigia como administrador.");
        switch (id)
        {
            case "autotune":
            {
                var before = AutoTuning();
                if (before is null or 3) return new(true, "Ya estaba normal.");
                var (code, o) = Netsh("interface", "tcp", "set", "global", "autotuninglevel=normal");
                return code == 0 && AutoTuning() == 3
                    ? new(true, $"Listo: vuelve a «normal» (estaba en «{AutoTuneName(before)}»).")
                    : new(false, "Windows no dejó cambiarlo: " + (o.Length > 160 ? o[..160] : o));
            }
            case "ipv6":
            {
                var path = @"HKLM\" + Ip6Key;
                if (!Ipv6Off(Dw(Registry.LocalMachine, Ip6Key, "DisabledComponents"))) return new(true, "Ya estaba como viene en Windows.");
                if (Backups.Save("net-ipv6", "Encender IPv6", [Backups.Item.Reg(path, "DisabledComponents", "IPv6")]) is null)
                    return new(false, "No se pudo guardar la copia, así que no se cambió nada.");
                try { using var k = Registry.LocalMachine.OpenSubKey(Ip6Key, true); k?.DeleteValue("DisabledComponents", false); }
                catch (Exception e) { return new(false, "No se pudo cambiar: " + e.Message); }
                return new(true, "Listo. Reinicia el PC para que IPv6 vuelva. En Copias está «Encender IPv6» por si quieres volver atrás.");
            }
            case "nagle":
            {
                var ifs = NagleIfaces().Where(n => Regex.IsMatch(n, @"^\{[0-9A-Fa-f-]{36}\}$")).ToList();
                if (ifs.Count == 0) return new(true, "Ya estaba como viene en Windows.");
                var items = ifs.SelectMany(n => new[] { Backups.Item.Reg($@"HKLM\{IfRoot}\{n}", "TcpAckFrequency", "Nagle"), Backups.Item.Reg($@"HKLM\{IfRoot}\{n}", "TCPNoDelay", "Nagle") }).ToList();
                if (Backups.Save("net-nagle", "Quitar el ajuste Nagle", items) is null)
                    return new(false, "No se pudo guardar la copia, así que no se cambió nada.");
                try
                {
                    foreach (var n in ifs)
                    {
                        using var k = Registry.LocalMachine.OpenSubKey($@"{IfRoot}\{n}", true);
                        k?.DeleteValue("TcpAckFrequency", false); k?.DeleteValue("TCPNoDelay", false);
                    }
                }
                catch (Exception e) { return new(false, "No se pudo cambiar: " + e.Message); }
                return new(true, "Listo: como viene en Windows. Vale al reconectar la red o al reiniciar; en Copias está para volver atrás.");
            }
            default: return new(false, "Ese ajuste no está en la lista.");
        }
    }

    /// <summary>Qué copias de red se pueden restaurar (BackupGuard): solo esos valores y con valores válidos.</summary>
    internal static string? RestoreRule(string path, string name, JsonObject snap, bool isSealed)
    {
        var gone = (bool?)snap["existed"] != true;
        bool Dword(int min, int max) => (string?)snap["type"] == "dword" && int.TryParse((string?)snap["value"], out var v) && v >= min && v <= max;
        if (string.Equals(path, @"HKLM\" + Ip6Key, StringComparison.OrdinalIgnoreCase) && string.Equals(name, "DisabledComponents", StringComparison.OrdinalIgnoreCase))
            return gone || (isSealed && Dword(0, 255)) ? null : "esa copia de IPv6 no es de Vigia";
        if (path.StartsWith(@"HKLM\" + IfRoot + @"\", StringComparison.OrdinalIgnoreCase) && Regex.IsMatch(path[(IfRoot.Length + 6)..], @"^\{[0-9A-Fa-f-]{36}\}$")
            && (string.Equals(name, "TcpAckFrequency", StringComparison.OrdinalIgnoreCase) || string.Equals(name, "TCPNoDelay", StringComparison.OrdinalIgnoreCase)))
            return gone || (isSealed && Dword(0, 255)) ? null : "esa copia de red no es de Vigia";
        return "no";
    }

    [System.Runtime.InteropServices.DllImport("iphlpapi.dll")] static extern int GetBestInterface(uint dwDestAddr, out uint pdwBestIfIndex);

    // ---------- pruebas ----------
    public static string SelfTest()
    {
        var sb = new StringBuilder();
        void Ck(bool ok, string what) => sb.AppendLine((ok ? "OK   " : "FAIL ") + what);

        var s = Summarize("x", "x", [10, 12, null, 11, 30, 10]);
        Ck(s.Sent == 6 && s.Lost == 1 && s.Median == 11 && s.Max == 30 && s.P95 == 30, "red: mediana, p95, máximo y pérdidas del ping");
        Ck(s.Jitter == Math.Round((2 + 19 + 20) / 3.0, 1), "red: variación (jitter) = media de la diferencia entre respuestas seguidas, saltando las perdidas");
        Ck(Summarize("x", "x", [null, null]).Median is null, "red: sin respuestas no se inventa una cifra");
        var e = Summarize("x", "x", [1, 1, 1, 1]);
        Ck(Judge("ethernet", e, Summarize("y", "y", [20, 21, 20, 22])).Level == "ok", "red: cable estable = «Conexión estable»");
        Ck(Judge("wifi", Summarize("g", "g", [2, 40, 3, null, 50, 2]), Summarize("y", "y", [20, 60, 22, 80])).Verdict == "Tu red de casa da tirones", "red: cortes hasta el router = problema de la red de casa");
        Ck(Judge("ethernet", e, Summarize("y", "y", [20, 60, 20, 70, null])).Verdict == "La conexión varía después del router", "red: router bien y fuera mal = después del router");
        Ck(Judge("ethernet", e, Summarize("y", "y", [null, null])).Level == "bad", "red: sin respuesta de internet");
        Ck(Score(true, true, false, true) > Score(true, true, true, false) && Score(true, false, false, true) < Score(true, true, true, false) && Score(false, true, false, true) < 0,
            "red: se elige el adaptador con salida y físico antes que una VPN; uno apagado nunca");
        Ck(IsPrivate("192.168.1.1") && IsPrivate("10.0.0.2") && IsPrivate("172.20.1.1") && !IsPrivate("172.32.0.1") && !IsPrivate("1.1.1.1") && !IsPrivate("nada"), "red: DNS de la red de casa vs. públicos");
        Ck(SplitDns("1.1.1.1,8.8.8.8").Length == 2 && SplitDns("1.1.1.1 9.9.9.9").Length == 2 && SplitDns("").Length == 0 && SplitDns("fe80::1,x").Length == 0, "red: lectura de los DNS puestos a mano");
        var q = DnsQuery(0x1234, "google.com");
        Ck(q.Length == 12 + 12 + 4 && q[0] == 0x12 && q[1] == 0x34 && q[12] == 6 && q[^3] == 1 && q[^1] == 1, "red: pregunta DNS bien formada (registro A)");
        var ans = new byte[12]; ans[0] = 0x12; ans[1] = 0x34; ans[2] = 0x81; ans[3] = 0x80;
        Ck(DnsAnswerOk(ans, 12, 0x1234) && !DnsAnswerOk(ans, 12, 0x1235) && !DnsAnswerOk(ans, 11, 0x1234), "red: solo cuenta la respuesta a esa pregunta");
        ans[3] = 0x82; Ck(!DnsAnswerOk(ans, 12, 0x1234), "red: un servidor que falla (código 2) no cuenta como rápido");
        var threw = false; try { DnsQuery(1, "a..b"); } catch (ArgumentException) { threw = true; }
        Ck(threw, "red: nombre vacío no se manda");
        var da = DnsArgs(12, ["1.1.1.1", "1.0.0.1"]);
        Ck(da.Count == 2 && da[0].Contains("name=12") && da[0].Contains("address=1.1.1.1") && da[1].Contains("index=2"), "red: DNS fijos por número de adaptador, nunca por nombre");
        Ck(DnsArgs(7, null)[0].Contains("source=dhcp"), "red: volver atrás sin DNS a mano = los del router");
        threw = false; try { DnsArgs(7, ["1.1.1.1 & calc"]); } catch (ArgumentException) { threw = true; }
        var threw2 = false; try { DnsArgs(0, ["1.1.1.1"]); } catch (ArgumentException) { threw2 = true; }
        Ck(threw && threw2, "red: dirección o adaptador raros no llegan a netsh");
        Ck(Ipv6Off(0xFF) && Ipv6Off(0x11) && !Ipv6Off(0x20) && !Ipv6Off(null) && !Ipv6Off(0), "red: IPv6 apagado (0xFF) sí; «preferir IPv4» (0x20) no es apagarlo");
        Ck(Providers.All(p => IPAddress.TryParse(p.P, out _) && IPAddress.TryParse(p.S, out _)) && Providers.Select(p => p.Id).Distinct().Count() == Providers.Length && Providers.All(p => p.Id != "auto"), "red: lista de DNS válida («auto» no es un DNS)");
        Ck(KnownDns(["9.9.9.9", "149.112.112.112"]) == "Quad9" && KnownDns(["1.0.0.1"]) == "Cloudflare" && KnownDns(["192.168.0.1"]) is null && KnownDns([]) is null, "red: nombre del DNS en uso solo si es uno conocido");
        var g1 = "{11111111-1111-1111-1111-111111111111}"; var g2 = "{22222222-2222-2222-2222-222222222222}"; var g3 = "{33333333-3333-3333-3333-333333333333}";
        var pm = ParseManual([(g1, false, "208.67.222.222,208.67.220.220"), (g1, true, "2606:4700:4700::1111 fe80::1"), (g2, false, "192.168.0.53"), (g3, false, ""), (g3, true, null), ("..\\x", false, "1.1.1.1"), (g2, true, "fd00::1")],
            g => g == g1 ? "Ethernet" : null);
        Ck(pm.Length == 4 && pm.Count(d => d.Guid == g1) == 2 && pm.Single(d => d.Guid == g1 && d.V6).Servers.Length == 2 && pm.All(d => d.Guid != g3)
            && pm.Single(d => d.Guid == g2 && !d.V6).Private && pm.Single(d => d.Guid == g2 && d.V6).Private && !pm.Single(d => d.Guid == g1 && !d.V6).Private
            && pm.Single(d => d.Guid == g2 && !d.V6).Name.Contains("no está conectada"), "red: DNS puestos a mano en todas las conexiones, IPv4 e IPv6 (también las desconectadas)");
        // Windows deja el valor con caracteres nulos al final (visto en una VM): sin cortarlos se perdía el último DNS y el IPv6 entero
        Ck(SplitDns("9.9.9.9,192.168.77.53\0\0\0").SequenceEqual(["9.9.9.9", "192.168.77.53"]) && SplitDns6("2620:fe::fe\0\0").SequenceEqual(["2620:fe::fe"]),
            "red: los DNS se leen enteros aunque Windows los guarde con nulos al final");
        var cp = ClearPlan(pm);
        Ck(cp.Length == 2 && cp.All(d => d.Guid == g1) && cp.All(d => !d.Private), "red: «Quitar DNS» quita todos los públicos puestos a mano y no toca los de tu propia red");
        threw = false; try { DnsValue(["1.1.1.1 & calc"], false); } catch (ArgumentException) { threw = true; }
        threw2 = false; try { DnsValue(["2606:4700:4700::1111"], false); } catch (ArgumentException) { threw2 = true; }
        Ck(threw && threw2 && DnsValue([], false) == "" && DnsValue(null, true) == "" && DnsValue(["2606:4700:4700::1111", "fe80::1"], true) == "2606:4700:4700::1111,fe80::1",
            "red: a Windows solo le llegan direcciones válidas de su familia (vacío = las del router)");
        var cu = JsonSerializer.Deserialize<DnsUndo>(JsonSerializer.Serialize(new DnsUndo("t", g1, null, cp), Program.Json), Program.Json);
        Ck(cu?.Cleared is { Length: 2 } c2 && c2[0].Servers.SequenceEqual(cp[0].Servers) && JsonSerializer.Deserialize<DnsUndo>("{\"at\":\"t\",\"adapter\":\"x\",\"manual\":null}", Program.Json)?.Cleared is null,
            "red: la copia de «Quitar DNS» guarda cada conexión y las copias viejas se siguen leyendo");
        Ck(IsAdmin() || !ClearDns().Ok, "red: quitar DNS sin permisos no hace nada");
        JsonObject Sn(bool ex, string type, string v) => new() { ["existed"] = ex, ["type"] = type, ["value"] = v };
        Ck(RestoreRule(@"HKLM\" + Ip6Key, "DisabledComponents", Sn(false, "", ""), false) is null && RestoreRule(@"HKLM\" + Ip6Key, "DisabledComponents", Sn(true, "dword", "255"), false) is not null
            && RestoreRule(@"HKLM\" + Ip6Key, "DisabledComponents", Sn(true, "dword", "255"), true) is null, "red: la copia de IPv6 solo vuelve a apagarlo si la selló Vigia");
        Ck(RestoreRule(@"HKLM\" + IfRoot + @"\{00000000-0000-0000-0000-000000000000}", "TCPNoDelay", Sn(true, "dword", "1"), true) is null
            && RestoreRule(@"HKLM\" + IfRoot + @"\..\x", "TCPNoDelay", Sn(true, "dword", "1"), true) is not null
            && RestoreRule(@"HKLM\" + IfRoot + @"\{00000000-0000-0000-0000-000000000000}", "NameServer", Sn(true, "string", "x"), true) is not null, "red: copias de Nagle solo en interfaces válidas y solo esos dos valores");
        Ck(Fix("borrar-todo").Ok == false, "red: un ajuste fuera de la lista no se toca");
        var tb = new byte[4 + 2 * MapSize]; BitConverter.GetBytes(2).CopyTo(tb, 0); BitConverter.GetBytes(7).CopyTo(tb, 4); BitConverter.GetBytes(12).CopyTo(tb, 4 + MapSize);
        Ck(FindIndexMap(tb, tb.Length, 12) == 4 + MapSize && FindIndexMap(tb, tb.Length, 7) == 4 && FindIndexMap(tb, tb.Length, 9) == -1 && FindIndexMap(tb, tb.Length - 1, 12) == -1 && FindIndexMap(tb, tb.Length, 0) == -1,
            "red: «Renovar IP» solo toca la conexión que usas (por número) y no lee fuera de la tabla");
        Ck(IsAdmin() || !RenewIp().Ok, "red: renovar la IP sin permisos no hace nada");
        var nOk = NagleCheck(0, false, false); var nBoth = NagleCheck(1, true, true); var nOld = NagleCheck(1, false, true);
        Ck(nOk.Level == "ok" && nOk.Fix is null && nBoth.Level == "info" && nBoth.Fix == "nagle" && nBoth.Detail.Contains("UDP") && nBoth.Detail.Contains("ya no leen")
            && !nOld.Detail.Contains("UDP") && nOld.Detail.Contains("ya no leen"), "red: Nagle no se pinta como problema; dice qué valor hace algo y cuál Windows ya no lee");

        // en este PC: solo lectura (adaptador y ajustes)
        var a = ReadAdapter();
        sb.AppendLine($"     (en este PC) adaptador={(a is null ? "ninguno" : a.Kind + " " + a.LinkMbps + " Mb/s, DNS " + (a.DnsManual ? "a mano" : "del router"))} · ajustes: "
            + string.Join(" · ", Checks().Select(c => c.Id + "=" + c.Level)));
        return sb.ToString();
    }
}
