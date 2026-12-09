using System.Management;
using System.Net;
using System.Net.NetworkInformation;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;

namespace Vigia;

/// <summary>Una sugerencia: qué pasa (con lo medido), por qué importa y qué hacer. Go = sección de Vigia que ayuda.</summary>
/// Why y Do van frase a frase: la interfaz traduce cada frase por separado.
/// <summary>Fix: lo que Vigia puede arreglar con un botón ("tweak:id", "hz:pantalla:hz", "trim", "sched", "hpet", "powermode"). Null si no se puede desde Windows.</summary>
/// <summary>Acts: botones que llevan justo a donde se arregla lo que Vigia no puede tocar: "view:sección", "tool:id" (Herramientas),
/// "page:clave" (página fija de Windows o del fabricante, ver Pages), "board" (soporte de tu placa), "lat:30" (medir drivers; "lat:30:otra" cuando ya hay medición: el botón dice «Medir otra vez»), "reboot".</summary>
public sealed record Suggestion(string Id, string Level, string Title, IReadOnlyList<string> Why, IReadOnlyList<string> Do, string? Go, IReadOnlyList<string> Facts, string? Fix = null, string? FixLabel = null,
    IReadOnlyList<string>? Acts = null, bool Unknown = false);
public sealed record PingStats(string Target, int Sent, int Lost, double? Avg, double? Min, double? Max, double? Jitter);
/// <summary>Lo que se sabe del Wi-Fi conectado sin pedir ubicación: sin nombre de la red, sin BSSID y sin redes vecinas.</summary>
public sealed record WifiFacts(int Quality, int? Rssi, double? FreqGhz, string Band, string Phy, double RxMbps);
public sealed record NetFacts(string Kind, string Adapter, long LinkMbps, WifiFacts? Wifi, PingStats? Gateway, PingStats? Internet, IReadOnlyList<string> SpareEthernet);
public sealed record SuggestCoverage(string Id, string State);
public sealed record SuggestReport(IReadOnlyList<Suggestion> Items, NetFacts? Net, long Ts, IReadOnlyList<SuggestCoverage>? Coverage = null);

/// <summary>
/// Sugerencias de solo lectura. Mira la conexión, la pantalla, la RAM, los discos y el plan de energía y propone
/// cambios con su motivo. No cambia nada ni corre en segundo plano: solo cuando se abre la sección o se pide.
/// </summary>
public static partial class Suggestions
{
    static string Ms(double? v) => v is null ? "—" : v < 1 ? "<1 ms" : $"{Math.Round(v.Value)} ms";
    static string P(int n, string one, string many) => $"{n} {(n == 1 ? one : many)}";

    /// <summary>Lo último que se midió del ratón y del mando al pulsar «Analizar» (ver Drift.Sense).</summary>
    public static volatile IReadOnlyList<Suggestion> Input = [];

    /// <summary>Cambia lo del ratón y del mando por lo recién medido y vuelve a ordenar.</summary>
    public static SuggestReport WithInput(SuggestReport r, IReadOnlyList<Suggestion> input)
    {
        Input = input;
        var order = new Dictionary<string, int> { ["bad"] = 0, ["warn"] = 1, ["info"] = 2, ["ok"] = 3 };
        var items = r.Items.Where(i => !i.Id.StartsWith("in-")).Concat(input).OrderBy(i => order.GetValueOrDefault(i.Level, 9)).ToList();
        return r with { Items = items };
    }

    public static SuggestReport Run(Telemetry tel, bool measureNetwork = true)
    {
        var items = new List<Suggestion>();
        NetFacts? net = null;
        var coverage = new List<SuggestCoverage>();
        void Block(string id, Func<IEnumerable<Suggestion>> read) => Collect(id, read, items, coverage);
        if (!measureNetwork) coverage.Add(new("net", "unknown"));
        else Block("net", () => { net = Environment.GetEnvironmentVariable("VIGIA_FAKE_NET") == "wifi" ? FakeWifi() : ReadNet(); return Network(net); });
        Block("disks", () => Disks(tel));
        Block("disk-upkeep", DiskUpkeep);
        Block("power", Power);
        List<Rig.Check> rig = [];
        Block("rig", () => { rig = Rig.Checks(); return ForGames(items, rig); });
        Block("camera", Camera);
        Block("battery", Battery);
        Block("power-mode", LaptopMode);
        Block("plan", PlanRisks);
        Block("usage", () => Usage(tel.Read()));
        Block("input-lag", InputLag);
        List<StartItem>? startup = null;
        bool servicesKnown = false;
        Block("startup", () => { startup = Startup.List(out servicesKnown); return StartupCount(startup); });
        Block("services", () => startup is null || !servicesKnown ? throw new InvalidOperationException() : ServicesFor(startup.Count(i => i.Group == "Servicios" && i.Enabled)));
        AuditBlocks(Block, net);
        Block("passing", () => Passing(items, rig, tel.Read().Drives.Select(d => (d.Letter, d.FreeGb, d.TotalGb))));
        items.AddRange(Input);
        var order = new Dictionary<string, int> { ["bad"] = 0, ["warn"] = 1, ["info"] = 2, ["ok"] = 3 };
        return new(items.OrderBy(i => order.GetValueOrDefault(i.Level, 9)).ToList(), net, DateTimeOffset.Now.ToUnixTimeMilliseconds(), coverage);
    }

    // Materializar antes de añadir: una enumeración que falla no deja resultados parciales como si fueran completos.
    internal static void Collect(string id, Func<IEnumerable<Suggestion>> read, List<Suggestion> items, List<SuggestCoverage> coverage)
    {
        try
        {
            var got = read().ToList();
            items.AddRange(got);
            coverage.Add(new(id, got.Any(i => i.Unknown) ? "unknown" : "ok"));
        }
        catch { coverage.Add(new(id, "error")); }
    }

    /// <summary>
    /// La tecla de la cámara según la marca del portátil (manuales y FAQ oficiales de MSI, ASUS y Lenovo). En esas marcas
    /// la tecla desconecta la cámara del todo, así que Windows deja de verla y ningún botón de Windows la vuelve a encender.
    /// </summary>
    internal static string CameraKey(string? maker)
    {
        var m = (maker ?? "").ToLowerInvariant();
        if (m.Contains("micro-star") || m.StartsWith("msi")) return "En los MSI suele ser Fn + F6 (en algunos, F4 o F6 sola). También se puede encender desde MSI Center.";
        if (m.StartsWith("asus")) return "En los ASUS suele ser F10 o Fn + F10. Al pulsarla sale «Cámara encendida» en la pantalla.";
        if (m.StartsWith("lenovo")) return "En los Lenovo suele ser F8 o Fn + F8. Algunos tienen además un interruptor en el lateral o se enciende en Lenovo Vantage.";
        return "Suele ser una de las teclas F, a veces junto con Fn. Algunos portátiles tienen un interruptor en el lateral.";
    }

    internal static IEnumerable<Suggestion> CameraFor(bool laptop, IReadOnlyList<(string Name, int Code)> cameras, bool denied, IReadOnlyList<string> readFacts, string? maker = null)
    {
        if (!laptop) yield break;
        if (cameras.Count == 0)
        {
            // Sugerencia, no «para arreglar»: muchos la apagan a propósito y Vigia no puede encenderla.
            yield return new("camera-missing", "info", "Windows no ve ninguna cámara",
                ["Lo más común es que esté apagada con la tecla de la cámara: así Windows deja de verla del todo. Si no la usas, no pasa nada."],
                ["Pulsa la tecla con el dibujo de una cámara.", CameraKey(maker), "Después pulsa «Buscar la cámara otra vez».",
                 "Si sigue sin verla, revisa en la BIOS si la cámara está deshabilitada. Vigia no toca la BIOS, solo te lo dice.", "Después de descartar todo eso, podría ser el flex o el módulo; requiere revisión técnica."], null,
                [.. readFacts, "Cámaras presentes: 0"], Acts: ["recheck:camera", "tool:devmgmt"]);
            yield break;
        }
        for (var i = 0; i < cameras.Count; i++)
        {
            var c = cameras[i];
            var facts = new List<string>(readFacts) { $"Cámara: {c.Name}", $"Código del dispositivo: {c.Code}" };
            if (c.Code == 22)
                yield return new($"camera-disabled-{i}", "warn", "La cámara está deshabilitada en Windows", [], ["Abre el Administrador de dispositivos y habilítala si quieres usarla. Vigia no la habilita por ti."], null, facts, Acts: ["tool:devmgmt"]);
            else if (c.Code == 28)
                yield return new($"camera-driver-{i}", "warn", "La cámara está sin driver", [], ["Busca el driver en las actualizaciones opcionales de Windows."], null, facts, Acts: ["page:wu-drivers", "board"]);
            else if (c.Code != 0)
                yield return new($"camera-error-{i}", "warn", $"La cámara da error (código {c.Code})", [], ["Prueba actualizar o reinstalar el driver desde las actualizaciones opcionales."], null, facts, Acts: ["tool:devmgmt", "page:wu-drivers"]);
        }
        if (cameras.Any(c => c.Code == 0))
            yield return denied
                ? new("camera-privacy", "warn", "Windows tiene bloqueado el acceso a la cámara", [], ["Abre Privacidad de la cámara y revisa el permiso si quieres usarla."], null, [.. readFacts, "Cámara presente sin error"], Acts: ["page:camera-privacy"])
                : new("ok-camera", "ok", "La cámara aparece sin errores", ["Windows la ve sin error y el permiso general no está bloqueado. Esto no prueba la imagen ni las apps."], [], null, [.. readFacts, "Cámara presente sin error"]);
    }

    static IEnumerable<Suggestion> Camera()
    {
        try
        {
            var facts = new List<string>();
            var laptop = HasBattery();
            string? maker = null;
            using (var q = new ManagementObjectSearcher("SELECT Manufacturer FROM Win32_ComputerSystem"))
            using (var rows = q.Get())
                foreach (ManagementObject row in rows) using (row) maker = row["Manufacturer"]?.ToString()?.Trim();
            facts.Add($"Fabricante: {maker ?? "—"}");
            using (var q = new ManagementObjectSearcher("SELECT ChassisTypes FROM Win32_SystemEnclosure"))
            using (var rows = q.Get())
                foreach (ManagementObject row in rows)
                    using (row)
                    {
                        var types = row["ChassisTypes"] as ushort[] ?? [];
                        facts.Add($"Tipos de chasis: {string.Join(",", types)}");
                        laptop |= types.Any(t => t is 8 or 9 or 10 or 14 or 31 or 32);
                    }
            if (!laptop) return [];
            var cameras = new List<(string, int)>();
            using (var q = new ManagementObjectSearcher("SELECT Name, ConfigManagerErrorCode FROM Win32_PnPEntity WHERE Present=TRUE AND (PNPClass='Camera' OR PNPClass='Image' OR Service='usbvideo')"))
            using (var rows = q.Get())
                foreach (ManagementObject row in rows)
                    using (row) cameras.Add((row["Name"]?.ToString() ?? "", Convert.ToInt32(row["ConfigManagerErrorCode"] ?? throw new InvalidOperationException())));
            const string path = @"SOFTWARE\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\webcam";
            using var machine = Microsoft.Win32.Registry.LocalMachine.OpenSubKey(path);
            using var user = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(path);
            var global = machine?.GetValue("Value") as string;
            var local = user?.GetValue("Value") as string;
            facts.Add($"Permiso global de cámara: {global ?? "—"}");
            facts.Add($"Permiso de cámara del usuario: {local ?? "—"}");
            return CameraFor(laptop, cameras, string.Equals(global, "Deny", StringComparison.OrdinalIgnoreCase) || string.Equals(local, "Deny", StringComparison.OrdinalIgnoreCase), facts, maker).ToList();
        }
        catch { return [new("camera-unknown", "info", "No pude revisar la cámara", ["Faltan datos de Windows para completar esta revisión."], [], null, [], Unknown: true)]; }
    }

    // ======================= red =======================

    // Una comparación puntual de DNS no describe permanentemente este PC. Red conserva sus mediciones.
    internal static IEnumerable<Suggestion> Dns(NetGame.Last? last, DateTime now) => [];

    /// <summary>Decide qué sugerir con lo medido. Separado de la medición para poder probarlo con datos inventados.</summary>
    public static List<Suggestion> Network(NetFacts n)
    {
        var res = new List<Suggestion>();
        if (n.Kind == "none") return res;
        var gw = n.Gateway; var inet = n.Internet;
        bool LostAny(PingStats? p) => p is { Sent: > 0 } && p.Lost > 0;
        double LossPct(PingStats? p) => p is { Sent: > 0 } ? 100.0 * p.Lost / p.Sent : 0;

        var facts = new List<string>();
        if (n.Wifi is { } wf)
        {
            facts.Add($"Señal Wi-Fi: {wf.Quality} %" + (wf.Rssi is { } r ? $" ({r} dBm)" : ""));
            if (wf.Band.Length > 0) facts.Add($"Banda: {wf.Band}");
            if (wf.RxMbps > 0) facts.Add($"Velocidad entre tu PC y el router: {Math.Round(wf.RxMbps)} Mbps");
        }
        else if (n.LinkMbps > 0) facts.Add($"Velocidad entre tu PC y el router: {(n.LinkMbps >= 1000 ? $"{n.LinkMbps / 1000.0:0.#} Gbps" : $"{n.LinkMbps} Mbps")}");
        if (gw is { Sent: > 0 }) facts.Add($"Router: contestó {gw.Sent - gw.Lost} de {gw.Sent} veces, tarda {Ms(gw.Avg)} (lo más lento: {Ms(gw.Max)})");
        if (inet is { Sent: > 0 }) facts.Add($"Internet: contestó {inet.Sent - inet.Lost} de {inet.Sent} veces, tarda {Ms(inet.Avg)} (lo más lento: {Ms(inet.Max)})");

        if (n.Kind == "wifi")
        {
            var w = n.Wifi;
            var weak = w is not null && (w.Quality < 60 || w.Rssi is < -70);
            var gwBad = LostAny(gw) || gw?.Jitter > 5 || gw?.Max > 40 || gw?.Avg > 10;
            var netBad = LossPct(inet) >= 5 || inet?.Jitter > 15;

            if (gwBad || weak)
            {
                var why = new List<string>();
                if (LostAny(gw)) why.Add($"Entre tu PC y el router se perdieron {gw!.Lost} de {gw.Sent} respuestas.");
                if (gw?.Max > 40 || gw?.Jitter > 5) why.Add($"La espera hasta el router salta de {Ms(gw!.Min)} a {Ms(gw.Max)}; por cable se queda por debajo de 1 ms y casi no varía.");
                if (weak) why.Add($"La señal llega al {w!.Quality} %: con paredes o distancia, el Wi-Fi reenvía paquetes y eso se nota como tirones.");
                why.Add("En juegos en línea eso es lag y saltos aunque el PC vaya fluido.");
                var todo = new List<string> { "Conecta el PC al router con un cable de red (Cat 6 sirve).", "Si el router está lejos, un adaptador por el enchufe (Powerline) o un repetidor con puerto de red cerca del PC." };
                if (n.SpareEthernet.Count > 0) todo.Add($"Tu PC ya tiene puerto de red: {n.SpareEthernet[0]}.");
                res.Add(new("net-cable", "warn", "Tu Wi-Fi no es estable: usa cable de red", why, todo, null, facts, Acts: ["view:net"]));
            }
            else if (netBad)
                res.Add(new("net-isp", "info", "La conexión falla después del router",
                    [$"Tu Wi-Fi responde bien hasta el router, pero hacia internet se perdió el {Math.Round(LossPct(inet))} % o la espera varía {Ms(inet!.Jitter)}.", "El cable no lo arregla: el problema está en el router o en tu proveedor."],
                    ["Reinicia el router, revisa si alguien en casa está descargando o viendo vídeo en alta calidad y, si sigue, llama a tu proveedor con estos datos."], null, facts, Acts: ["view:net"]));
            else
                res.Add(new("net-ok", "ok", "Tu Wi-Fi está estable",
                    ["En la prueba no se perdió nada y la espera casi no varió."],
                    ["Para jugar en línea el cable sigue siendo lo más fiable, pero ahora mismo no te hace falta."], null, facts));

            if (w is { Band: "2,4 GHz" })
                res.Add(new("net-5ghz", "info", "Estás en la banda de 2,4 GHz",
                    ["Es la banda más llena: la comparten las redes vecinas, el Bluetooth y hasta el microondas.", "La de 5 GHz da más velocidad y menos espera."],
                    ["Si tu router tiene 5 GHz, conéctate a esa red (a veces se llama igual con «5G» al final).", "Llega menos lejos, así que sirve si estás cerca del router."], null,
                    [$"Banda: {w.Band}"], Acts: ["page:wifi"]));
        }
        else if (n.Kind == "ethernet")
        {
            var gwBad = LostAny(gw) || gw?.Jitter > 2 || gw?.Avg > 3;
            var netBad = LossPct(inet) >= 5 || inet?.Jitter > 15;
            if (n.LinkMbps is > 0 and < 1000)
                res.Add(new("net-link", "warn", "Tu cable de red va más lento de lo que puede",
                    [$"Tu PC y el router se están hablando a {n.LinkMbps} Mbps, cuando pueden ir a 1000 (diez veces más).", "Casi siempre es el cable: viejo, doblado o mal enchufado.", "Si tu internet contratado es de menos de 100 Mbps, al navegar no lo notas; al descargar juegos o pasar archivos, sí."],
                    ["Desenchufa el cable de los dos lados y vuelve a meterlo hasta que haga clic.", "Si sigue igual, cámbialo por uno que diga «Cat 6» (o «Cat 5e») impreso en el cable.", "Prueba también otro puerto del router."], null, facts, Acts: ["tool:network", "view:net"]));
            if (gwBad)
                res.Add(new("net-lan", "warn", "Tu red de casa pierde paquetes",
                    [LostAny(gw) ? $"Aun por cable, entre tu PC y el router se perdieron {gw!.Lost} de {gw.Sent} respuestas." : $"Aun por cable, la espera hasta el router varía {Ms(gw!.Jitter)}.", "Por cable eso no debería pasar."],
                    ["Revisa que el cable esté bien encajado en los dos lados, prueba otro cable y otro puerto del router, y reinicia el router."], null, facts, Acts: ["tool:network", "view:net"]));
            else if (netBad)
                res.Add(new("net-isp", "info", "La conexión falla después del router",
                    [$"Hasta el router todo va bien, pero hacia internet se perdió el {Math.Round(LossPct(inet))} % o la espera varía {Ms(inet!.Jitter)}.", "El problema está en el router o en tu proveedor, no en tu PC."],
                    ["Reinicia el router, revisa si alguien en casa está descargando y, si sigue, llama a tu proveedor con estos datos."], null, facts, Acts: ["view:net"]));
            else if (n.LinkMbps is 0 or >= 1000)
                res.Add(new("net-ok", "ok", "Conexión por cable estable", ["En la prueba no se perdió nada y la espera casi no varió."], ["Nada que hacer."], null, facts));
        }
        return res;
    }

    static NetFacts ReadNet()
    {
        var all = NetworkInterface.GetAllNetworkInterfaces();
        static bool Virtual(NetworkInterface i) => Regex.IsMatch(i.Description + " " + i.Name,
            "Hyper-V|Virtual|VMware|VirtualBox|VPN|TAP-|WireGuard|Tailscale|ZeroTier|Loopback|Bluetooth|WAN Miniport|Npcap", RegexOptions.IgnoreCase);
        var real = all.Where(i => !Virtual(i) && i.NetworkInterfaceType is NetworkInterfaceType.Ethernet or NetworkInterfaceType.Wireless80211 or NetworkInterfaceType.GigabitEthernet).ToList();

        NetworkInterface? main = null;
        if (GetBestInterface(BitConverter.ToUInt32(IPAddress.Parse("1.1.1.1").GetAddressBytes(), 0), out var best) == 0)
            main = all.FirstOrDefault(i => { try { return i.GetIPProperties().GetIPv4Properties()?.Index == best; } catch { return false; } });
        main ??= real.FirstOrDefault(i => i.OperationalStatus == OperationalStatus.Up && i.GetIPProperties().GatewayAddresses.Any());
        if (main is null || main.OperationalStatus != OperationalStatus.Up) return new("none", "", 0, null, null, null, []);

        var kind = main.NetworkInterfaceType == NetworkInterfaceType.Wireless80211 ? "wifi" : Virtual(main) ? "other" : "ethernet";
        var gwIp = main.GetIPProperties().GatewayAddresses.Select(g => g.Address).FirstOrDefault(a => a.AddressFamily == System.Net.Sockets.AddressFamily.InterNetwork);
        var spare = kind == "wifi"
            ? real.Where(i => i.NetworkInterfaceType != NetworkInterfaceType.Wireless80211 && i.OperationalStatus != OperationalStatus.Up).Select(i => i.Description).ToList()
            : new List<string>();

        var tGw = gwIp is null ? Task.FromResult<PingStats?>(null) : Task.Run<PingStats?>(() => PingMany(gwIp.ToString(), 20));
        var tNet = Task.Run<PingStats?>(() => { var p = PingMany("1.1.1.1", 20); return p.Lost == p.Sent ? PingMany("8.8.8.8", 20) : p; });
        var link = main.Speed > 0 ? main.Speed / 1_000_000 : 0;
        WifiFacts? wifi = null;
        if (kind == "wifi")
        {
            if (Wlan.SignalOn) wifi = Wlan.Read(main.Id, link);
            else LocationGuard.Trace("wifi: lectura de señal apagada en esta versión (sin consultas WLAN)");
        }
        Task.WaitAll(tGw, tNet);
        return new(kind, main.Description, link, wifi, tGw.Result, tNet.Result, spare);
    }

    static PingStats PingMany(string host, int n)
    {
        var rtts = new List<double?>();
        using var ping = new Ping();
        var buf = new byte[32];
        for (var i = 0; i < n; i++)
        {
            var t0 = System.Diagnostics.Stopwatch.GetTimestamp();
            try
            {
                var r = ping.Send(host, 1000, buf);
                var el = System.Diagnostics.Stopwatch.GetElapsedTime(t0).TotalMilliseconds;
                // RoundtripTime viene en ms enteros (0 en red local); por debajo de 1 ms vale más el reloj
                rtts.Add(r.Status != IPStatus.Success ? null : r.RoundtripTime > 0 ? r.RoundtripTime : Math.Min(el, 1));
            }
            catch { rtts.Add(null); }
            Thread.Sleep(50);
        }
        var ok = rtts.Where(x => x is not null).Select(x => x!.Value).ToList();
        double? jitter = null;
        var pairs = rtts.Zip(rtts.Skip(1)).Where(p => p.First is not null && p.Second is not null).Select(p => Math.Abs(p.First!.Value - p.Second!.Value)).ToList();
        if (pairs.Count > 0) jitter = pairs.Average();
        return new(host, n, n - ok.Count, ok.Count > 0 ? ok.Average() : null, ok.Count > 0 ? ok.Min() : null, ok.Count > 0 ? ok.Max() : null, jitter);
    }

    [DllImport("iphlpapi.dll")] static extern int GetBestInterface(uint dwDestAddr, out uint pdwBestIfIndex);

    /// <summary>
    /// Señal y banda del Wi-Fi conectado con la API nativa (no depende del idioma de Windows, a diferencia de netsh),
    /// SIN pedir ubicación. Desde Windows 11 24H2, WlanQueryInterface con current_connection, WlanGetNetworkBssList,
    /// WlanGetAvailableNetworkList y WlanScan dan el BSSID (sirve para ubicar el equipo), así que Windows exige permiso de
    /// ubicación y, si está apagada, avisa «Location has been turned off» señalando a la app. Aquí solo se usan
    /// consultas sin BSSID: calidad en tiempo real, RSSI y canal. Por eso ya no se sabe el nombre de la red ni cuántas
    /// redes vecinas comparten canal: no hacen falta para recomendar cable o 5 GHz.
    /// </summary>
    internal static class Wlan
    {
        [DllImport("wlanapi.dll")] static extern uint WlanOpenHandle(uint ver, IntPtr res, out uint neg, out IntPtr h);
        [DllImport("wlanapi.dll")] static extern uint WlanCloseHandle(IntPtr h, IntPtr res);
        [DllImport("wlanapi.dll")] static extern uint WlanQueryInterface(IntPtr h, ref Guid g, int op, IntPtr res, out uint size, out IntPtr data, out int type);
        [DllImport("wlanapi.dll")] static extern void WlanFreeMemory(IntPtr p);

        // wlan_intf_opcode_channel_number, _realtime_connection_quality (Windows 11 24H2+) y _rssi
        public const int OpChannel = 8, OpRealtime = 19, OpRssi = 0x10000102;
        /// <summary>
        /// La lectura de señal no se ha comprobado aún con un Wi-Fi real conectado y la ubicación apagada, así que viene
        /// APAGADA: sin esto no se abre ni una consulta WLAN y las Sugerencias de red se basan solo en las pruebas de
        /// espera (router e internet). VIGIA_WIFI_SIGNAL=1 la enciende para esa validación (docs/informes/LOCATION_PRIVACY_FIX.md).
        /// </summary>
        public static bool SignalOn => Environment.GetEnvironmentVariable("VIGIA_WIFI_SIGNAL") == "1";

        /// <summary>Las únicas consultas permitidas. Ninguna está en la lista de Microsoft que exige ubicación.</summary>
        public static readonly int[] Allowed = [OpRealtime, OpRssi, OpChannel];

        public static WifiFacts? Read(string ifaceId, double linkMbps)
        {
            if (!Guid.TryParse(ifaceId, out var g)) return null;
            if (WlanOpenHandle(2, IntPtr.Zero, out _, out var h) != 0) { LocationGuard.Trace("wifi: el servicio WLAN no contesta"); return null; }
            try { return FromQueries(op => Query(h, g, op), linkMbps); }
            catch { return null; }
            finally { WlanCloseHandle(h, IntPtr.Zero); }
        }

        static (uint rc, byte[]? data) Query(IntPtr h, Guid g, int op)
        {
            // barrera: una consulta nueva tiene que pasar por la lista (y por la prueba) antes de usarse
            if (Array.IndexOf(Allowed, op) < 0) throw new InvalidOperationException("consulta Wi-Fi no permitida: " + op);
            var rc = WlanQueryInterface(h, ref g, op, IntPtr.Zero, out var size, out var p, out _);
            if (rc != 0 || p == IntPtr.Zero) return (rc, null);
            try { var b = new byte[Math.Min((int)size, 4096)]; Marshal.Copy(p, b, 0, b.Length); return (0, b); }
            finally { WlanFreeMemory(p); }
        }

        /// <summary>Arma los datos con las respuestas de <paramref name="q"/>. Separado de la API para probarlo sin Wi-Fi.</summary>
        public static WifiFacts? FromQueries(Func<int, (uint rc, byte[]? data)> q, double linkMbps)
        {
            int? quality = null, rssi = null; double? freq = null; var phy = "";
            // WLAN_REALTIME_CONNECTION_QUALITY: phy(4) calidad(4) rx(4) tx(4) mlo(4) enlaces(4) | enlace: id(1)+3 frecuencia MHz(4) ancho(4) rssi(4) …
            var (rcRt, rt) = q(OpRealtime);
            if (rt is { Length: >= 40 })
            {
                phy = PhyName(BitConverter.ToInt32(rt, 0));
                if (BitConverter.ToInt32(rt, 4) is var lq and >= 0 and <= 100) quality = lq;
                if (BitConverter.ToInt32(rt, 20) >= 1)
                {
                    if (BitConverter.ToInt32(rt, 28) is var mhz and >= 2400 and <= 7200) freq = mhz / 1000.0;
                    if (BitConverter.ToInt32(rt, 36) is var r and < 0 and > -120) rssi = r;
                }
            }
            var rcRssi = "-"; var rcCh = "-";
            if (rssi is null)
            {
                var (rc, d) = q(OpRssi); rcRssi = rc.ToString();
                if (d is { Length: >= 4 } && BitConverter.ToInt32(d, 0) is var r and < 0 and > -120) rssi = r;
            }
            if (freq is null)
            {
                var (rc, d) = q(OpChannel); rcCh = rc.ToString();
                if (d is { Length: >= 4 }) freq = ChannelGhz(BitConverter.ToInt32(d, 0));
            }
            // misma escala que Windows: 0 % = -100 dBm, 100 % = -50 dBm
            quality ??= rssi is { } x ? Math.Clamp(2 * (x + 100), 0, 100) : null;
            LocationGuard.Trace($"wifi: lectura sin ubicación (tiempo real rc={rcRt}, rssi rc={rcRssi}, canal rc={rcCh}, datos={(quality is null ? "no" : "sí")})");
            if (quality is null) return null;
            var band = freq is null ? "" : freq < 3 ? "2,4 GHz" : freq < 5.925 ? "5 GHz" : "6 GHz";
            return new(quality.Value, rssi, freq, band, phy, linkMbps);
        }

        /// <summary>Canal → GHz. Solo cuando falta la calidad en tiempo real (Windows anterior a 24H2): ahí 6 GHz es raro
        /// y sus canales 1–233 se confundirían con 2,4 GHz, así que se tratan como 2,4/5 GHz.</summary>
        public static double? ChannelGhz(int ch) => ch switch
        {
            >= 1 and <= 13 => 2.407 + 0.005 * ch,
            14 => 2.484,
            >= 32 and <= 177 => 5.0 + 0.005 * ch,
            _ => null
        };

        static string PhyName(int phy) => phy switch { 7 => "Wi-Fi 4", 8 => "Wi-Fi 5", 10 => "Wi-Fi 6", 11 => "Wi-Fi 7", _ => "" };
    }

    // ======================= discos =======================

    static IEnumerable<Suggestion> Disks(Telemetry tel)
    {
        var res = new List<Suggestion>();
        foreach (var d in tel.Read().Drives)
        {
            if (d.TotalGb < 20) continue;
            var pct = d.FreeGb / d.TotalGb * 100;
            var isC = d.Letter.StartsWith("C", StringComparison.OrdinalIgnoreCase);
            if (pct < 10 || (isC && d.FreeGb < 20))
                res.Add(new($"disk-space-{d.Letter[0]}", isC ? "warn" : "info", $"Queda poco espacio en {d.Letter}",
                    [$"Quedan {d.FreeGb:0.#} GB libres de {d.TotalGb:0} GB ({pct:0} %).", isC ? "Windows necesita espacio libre en C: para actualizaciones, la memoria virtual y los archivos temporales; sin él todo va más lento." : "Los SSD casi llenos escriben más despacio."],
                    ["Abre Almacenamiento y limpia lo que sobra, o mueve juegos a otro disco."], "storage",
                    [$"Libre: {d.FreeGb:0.#} GB", $"Total: {d.TotalGb:0} GB"]));
        }
        List<DiskHealth> health = [];
        try { health = Health.Scan(tel); } catch { }
        res.AddRange(DiskObservations(health));
        return res;
    }

    internal static IEnumerable<Suggestion> DiskObservations(IEnumerable<DiskHealth> health)
    {
        var res = new List<Suggestion>();
        foreach (var h in health)
        {
            var where = h.Letters.Count > 0 ? string.Join(" ", h.Letters) : h.Model;
            if (h.Level is "bad" or "warn")
                res.Add(new($"disk-health-{h.Number}", h.Level, $"Revisa el disco {where}",
                    [h.Verdict, .. h.Issues.Take(1)],
                    ["Copia lo importante de ese disco a otro sitio.", "Los detalles están en Salud de discos."], "health", [$"Disco: {h.Model}"]));
            var crc = h.Attributes.FirstOrDefault(a => a.Id == 199);
            if (crc is { Raw: > 0 })
                res.Add(new($"disk-crc-{h.Number}", "info", $"Contador histórico CRC del disco {where}",
                    [$"El disco registra {crc.Raw} errores de transmisión (CRC).", "Es un contador histórico de transmisión; por sí solo no demuestra daño ni desgaste del disco.", "Sin un historial comparable no se puede saber si aumentó ni atribuir una causa."],
                    ["Vuelve a mirar Salud de discos dentro de unos días.", "Si hay nuevos errores confirmados, revisa la conexión con ayuda técnica."], "health",
                    [$"Disco: {h.Model}", $"Errores CRC: {crc.Raw}"]));
        }
        return res;
    }

    // ======================= mantenimiento de discos =======================

    const string FsKey = @"HKLM\SYSTEM\CurrentControlSet\Control\FileSystem";
    const string DefragTask = @"\Microsoft\Windows\Defrag\ScheduledDefrag";

    /// <summary>Windows ya hace TRIM y desfragmenta solo cada semana; aquí solo se avisa si alguien lo apagó.</summary>
    static IEnumerable<Suggestion> DiskUpkeep()
    {
        using (var k = Microsoft.Win32.Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Control\FileSystem"))
            if (k?.GetValue("DisableDeleteNotification") is int v && v == 1)
                yield return new("disk-trim", "warn", "TRIM está apagado",
                    ["Sin TRIM, los SSD se van poniendo lentos al escribir."], [], null, ["DisableDeleteNotification: 1"], "trim", "Encender TRIM");
        if (!Optimize.ScheduledEnabled())
            yield return new("disk-sched", "warn", "Windows no está cuidando tus discos",
                ["Alguien apagó la tarea semanal que hace TRIM en los SSD y desfragmenta los discos mecánicos."], [], null, ["Tarea ScheduledDefrag: apagada"], "sched", "Encenderla");
    }

    /// <summary>Lo de «Tu PC para jugar» que antes estaba en Juegos: solo lo que falta, con su botón.</summary>
    static IEnumerable<Suggestion> ForGames(List<Suggestion> have, List<Rig.Check> rig)
    {
        var res = new List<Suggestion>();
        foreach (var c in rig.Where(c => c.Level is "warn" or "info"))
        {
            if (c.Key == "ram" && have.Any(h => h.Id == "ram-expo")) continue;
            if (c.Key == "tweak:power-ultimate" && (have.Any(h => h.Id == "power-saver") || HasBattery())) continue;
            // Un dato desconocido de RAM/BAR no es una recomendación para tocar la BIOS.
            var unknownBios = c.Level == "info" && c.Key is "ram" or "rebar";
            res.Add(new(c.Key.Replace(':', '-'), c.Level, c.Title, [c.Detail], unknownBios || c.How is null ? [] : [c.How], null, c.Facts ?? [], c.Fix, c.FixLabel,
                c.Fix is null && !unknownBios ? RigActs(c.Key) : null, c.Unknown));
        }
        return res;
    }

    // ======================= chequeo: lo que está bien =======================

    /// <summary>A partir de cuántos programas que arrancan con Windows se sugiere revisarlos. Cuenta solo «Programas»
    /// encendidos (Run y carpetas Inicio), como «Apagar todos» de Inicio de Windows; ni tareas ni servicios, ni Vigia.</summary>
    internal const int StartupMany = 10;

    internal static IEnumerable<Suggestion> StartupCount(IEnumerable<StartItem> list)
    {
        var progs = list.Where(s => s.Group == "Programas" && s.Enabled && !s.Missing && !s.Ours).ToList();
        if (progs.Count >= StartupMany)
            yield return new("startup-many", "info", $"{progs.Count} programas arrancan con Windows",
                ["Cada uno ocupa memoria y procesador desde que enciendes el PC, aunque no lo uses.", "Revisa cuáles no necesitas: apagarlos no los desinstala."],
                [], null, progs.Take(12).Select(p => p.Name).ToList(), Acts: ["view:startup"]);
        else
            yield return new("ok-startup", "ok", progs.Count == 1 ? "1 programa arranca con Windows" : $"{progs.Count} programas arrancan con Windows",
                ["Pocos: el arranque no va cargado."], [], null, []);
    }

    /// <summary>Lo que ya está bien, para que el chequeo lo enseñe: «Tu PC para jugar» en verde, el espacio en C:
    /// y el ratón sin aceleración. Solo lee; si algo ya salió como aviso, no se repite como «bien».</summary>
    internal static IEnumerable<Suggestion> Passing(List<Suggestion> have, IEnumerable<Rig.Check> rig, IEnumerable<(string Letter, double FreeGb, double TotalGb)> drives)
    {
        var res = new List<Suggestion>();
        foreach (var c in rig.Where(c => c.Level == "ok"))
            res.Add(new("ok-" + Regex.Replace(c.Key, "[^A-Za-z0-9]+", "-").Trim('-').ToLowerInvariant(), "ok", c.Title, [c.Detail], [], null, []));
        var cd = drives.FirstOrDefault(d => d.Letter.StartsWith("C", StringComparison.OrdinalIgnoreCase));
        if (cd.Letter is not null && cd.TotalGb >= 20 && !have.Any(h => h.Id.StartsWith("disk-space-C", StringComparison.OrdinalIgnoreCase)))
            res.Add(new("ok-disk-c", "ok", "Espacio libre en C:", [$"Quedan {cd.FreeGb:0.#} GB libres de {cd.TotalGb:0} GB."], [], null, []));
        if (!have.Any(h => h.Id == "lag-accel"))
            using (var m = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Control Panel\Mouse"))
                if ((m?.GetValue("MouseSpeed") as string) == "0")
                    res.Add(new("ok-accel", "ok", "Ratón sin aceleración", ["El puntero se mueve lo mismo que tu mano."], [], null, []));
        return res;
    }

    /// <summary>Lo de «Tu PC para jugar» que Vigia no cambia: dónde se arregla.</summary>
    internal static IReadOnlyList<string>? RigActs(string key) => key switch
    {
        "ram" or "rebar" => ["view:bios"],
        "tweak:game-mode" => ["tool:gamemode"],
        "tweak:hags" => ["tool:hags"],
        _ when key.StartsWith("tweak:power") => ["tool:power"],
        _ when key.StartsWith("hz:") => ["page:display"],
        _ => null,
    };

    /// <summary>Páginas fijas que abren los botones de las sugerencias. La interfaz solo manda la clave: nunca una dirección.</summary>
    internal static readonly IReadOnlyDictionary<string, string> Pages = new Dictionary<string, string>
    {
        ["power"] = "ms-settings:powersleep",
        ["battery"] = "ms-settings:batterysaver",
        ["wifi"] = "ms-availablenetworks:",
        ["display"] = "ms-settings:display-advanced",
        ["wu-drivers"] = "ms-settings:windowsupdate-optionalupdates",
        ["camera-privacy"] = "ms-settings:privacy-webcam",
        ["bluetooth"] = "ms-settings:bluetooth",
        ["joy"] = "joy.cpl",
        ["mousepointer"] = "ms-settings:easeofaccess-mousepointer",   // tamaño y color del puntero (Accesibilidad)
        ["gpu-nvidia"] = "https://www.nvidia.com/Download/index.aspx",
        ["gpu-amd"] = "https://www.amd.com/en/support/download/drivers.html",
        ["gpu-intel"] = "https://www.intel.com/content/www/us/en/download-center/home.html",
    };

    public static bool OpenPage(string key)
    {
        if (!Pages.TryGetValue(key, out var target)) return false;
        try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(target) { UseShellExecute = true }); return true; }
        catch { return false; }
    }

    /// <summary>Lo que se arregla con el botón de una sugerencia. Guarda copia antes de tocar.</summary>
    /// <summary>Lo que entra en «Arreglar lo posible»: ajustes del catálogo (con copia) y modo de energía. Fuera: los Hz (piden
    /// confirmar mirando la pantalla en 15 s), el HPET (toca el arranque y pide reiniciar) y los discos (TRIM y la optimización
    /// semanal): eso solo con su botón propio, nunca en lote.</summary>
    public static bool FixAllowed(string fix) =>
        fix is "powermode" || fix.StartsWith("tweak:") && System.Text.RegularExpressions.Regex.IsMatch(fix[6..], "^[a-z0-9-]{1,60}$");

    /// <summary>Un botón para todo lo arreglable: los ajustes van juntos (una copia), lo demás uno a uno con su copia propia.
    /// Lo que no está permitido se ignora: nunca instala drivers, no toca dispositivos ni el arranque.</summary>
    public static (bool Ok, string Message) FixAll(IEnumerable<string> fixes)
    {
        var list = fixes.Where(FixAllowed).Distinct().Take(40).ToList();
        if (list.Count == 0) return (false, "No hay nada que Vigia pueda arreglar solo.");
        int ok = 0; var bad = new List<string>(); var reboot = false;
        var tw = list.Where(f => f.StartsWith("tweak:")).Select(f => f[6..]).ToArray();
        if (tw.Length > 0)
        {
            var b = Tweaks.Apply(tw);
            reboot = b.NeedsReboot;
            foreach (var r in b.Results) if (r.Ok) ok++; else bad.Add(r.Error ?? r.Id);
        }
        foreach (var f in list.Where(f => !f.StartsWith("tweak:")))
        {
            var (fok, fmsg) = Fix(f);
            if (fok) ok++; else bad.Add(fmsg);
        }
        // frases enteras (no trozos sueltos) para que se puedan traducir
        if (bad.Count > 0) return (ok > 0, $"Arreglé {ok} de {ok + bad.Count}. Lo que no se pudo: {string.Join("; ", bad)}");
        if (reboot) return (true, ok == 1 ? "Arreglé 1 cosa. Todo se deshace en Copias. Algo se nota después de reiniciar."
            : $"Arreglé {ok} cosas. Todo se deshace en Copias. Algo se nota después de reiniciar.");
        return (true, ok == 1 ? "Arreglé 1 cosa. Todo se deshace en Copias." : $"Arreglé {ok} cosas. Todo se deshace en Copias.");
    }

    public static (bool Ok, string Message) Fix(string fix)
    {
        switch (fix)
        {
            case "trim":
                if (Backups.Save("ajustes", "Encender TRIM", [Backups.Item.Reg(FsKey, "DisableDeleteNotification", "TRIM")]) is null)
                    return (false, "No pude guardar la copia de seguridad; no cambié nada.");
                using (var k = Microsoft.Win32.Registry.LocalMachine.CreateSubKey(@"SYSTEM\CurrentControlSet\Control\FileSystem"))
                    k.SetValue("DisableDeleteNotification", 0, Microsoft.Win32.RegistryValueKind.DWord);
                return (true, "TRIM encendido.");
            case "sched":
                if (Backups.Save("ajustes", "Encender el cuidado semanal de los discos", [Backups.Item.Task(DefragTask, false, "Optimización semanal de discos")]) is null)
                    return (false, "No pude guardar la copia de seguridad; no cambié nada.");
                Startup.SetTask(DefragTask, true);
                return Optimize.ScheduledEnabled() ? (true, "Listo: Windows vuelve a cuidar tus discos cada semana.") : (false, "Windows no dejó encender la tarea.");
            case "hpet":
                if (!HpetForced(Bcd())) return (true, "Ya estaba bien: Windows no fuerza el reloj HPET.");
                if (Backups.Save("ajustes", "Quitar el reloj HPET forzado", [Backups.Item.Bcd("useplatformclock", "yes", "Reloj HPET forzado")]) is null)
                    return (false, "No pude guardar la copia de seguridad; no cambié nada.");
                var (bx, bo) = Tweaks.Run("bcdedit.exe", "/deletevalue {current} useplatformclock");
                if (bx != 0) return (false, $"Windows no dejó cambiarlo: {bo.Trim().Split('\n').FirstOrDefault()}");
                return HpetForced(Bcd()) ? (false, "Windows no lo cambió.") : (true, "Listo. Se nota después de reiniciar. Se deshace en Copias.");
            case "powermode":
                if (PowerGetEffectiveOverlayScheme(out var before) != 0) return (false, "No pude leer el modo de energía.");
                if (before == ModeBest) return (true, "Ya estaba en máximo rendimiento.");
                if (Backups.Save("ajustes", "Modo de energía a máximo rendimiento", [Backups.Item.Overlay(before, "Modo de energía")]) is null)
                    return (false, "No pude guardar la copia de seguridad; no cambié nada.");
                if (PowerSetActiveOverlayScheme(ModeBest) != 0) return (false, "Windows no dejó cambiar el modo de energía.");
                return PowerGetEffectiveOverlayScheme(out var after) == 0 && after == ModeBest
                    ? (true, "Listo: máximo rendimiento mientras esté enchufada. Se deshace en Copias o en Configuración.")
                    : (false, "Windows no lo cambió.");
        }
        return (false, "No sé arreglar eso.");
    }

    // ======================= energía y uso =======================

    static IEnumerable<Suggestion> Power()
    {
        using var k = Microsoft.Win32.Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Control\Power\User\PowerSchemes");
        var active = (k?.GetValue("ActivePowerScheme") as string)?.ToLowerInvariant();
        if (active == "a1841308-3541-4fab-bc81-f71556f20b4a")
            yield return new("power-saver", "warn", "El PC está en modo Ahorro de energía",
                ["En ese modo Windows baja la velocidad de la CPU para gastar menos.", "En un PC de escritorio solo te quita rendimiento."],
                [], null, ["Plan de energía: Ahorro de energía"], HasBattery() ? null : "tweak:power-ultimate", HasBattery() ? null : "Aplicar plan de energía de Vigia", HasBattery() ? ["tool:power"] : null);
    }

    [StructLayout(LayoutKind.Sequential)]
    struct PowerStatus { public byte AcLine, BatteryFlag, BatteryPercent, SaverOn; public int LifeTime, FullLifeTime; }
    [DllImport("kernel32.dll")] static extern bool GetSystemPowerStatus(out PowerStatus s);

    /// <summary>¿Tiene batería (laptop)? Sirve para no poner cosas de PC de escritorio.</summary>
    public static bool HasBattery() => Environment.GetEnvironmentVariable("VIGIA_FAKE_BATTERY") == "1"
        || (GetSystemPowerStatus(out var s) && s.BatteryFlag != 128 && s.BatteryFlag != 255);

    /// <summary>Laptop funcionando con batería: Windows y la gráfica recortan potencia.</summary>
    static IEnumerable<Suggestion> Battery()
    {
        var fake = Environment.GetEnvironmentVariable("VIGIA_FAKE_BATTERY") == "1";
        var s = default(PowerStatus);
        if (!fake && !GetSystemPowerStatus(out s)) yield break;
        if (!fake && (s.BatteryFlag == 128 || s.BatteryFlag == 255 || s.AcLine != 0)) yield break;   // sin batería, desconocido o enchufada
        var pct = fake ? 64 : s.BatteryPercent;
        yield return new("battery", "warn", "Tu laptop está sin cargador",
            ["Con batería, Windows y la gráfica bajan la potencia para que dure más.", "Por eso rinde menos y va a tirones."],
            ["Conecta el cargador para jugar."], null, pct <= 100 ? [$"Batería: {pct} %"] : [], Acts: ["page:battery"]);
    }

    // Modo de energía de Windows 11 (Configuración › Sistema › Energía y batería). Solo existe sobre el plan Equilibrado.
    const string Balanced = "381b4222-f694-41f0-9685-ff5bb260df2e";
    static readonly Guid ModeEfficiency = new("961cc777-2547-4f9d-8174-7d86181b8a7a"), ModeBest = new("ded574b5-45a0-4f42-8737-46345c09c238");
    [DllImport("powrprof.dll")] static extern uint PowerGetEffectiveOverlayScheme(out Guid mode);
    [DllImport("powrprof.dll")] static extern uint PowerSetActiveOverlayScheme(Guid mode);

    /// <summary>Vuelve el modo de energía a como estaba (Copias). Guid vacío = Equilibrado.</summary>
    internal static bool KnownOverlay(Guid g) => g == Guid.Empty || g == ModeBest || g == ModeEfficiency;

    internal static void SetOverlay(Guid g)
    {
        if (!KnownOverlay(g)) throw new InvalidOperationException("modo de energía desconocido.");
        if (PowerSetActiveOverlayScheme(g) != 0) throw new InvalidOperationException("Windows no dejó cambiar el modo de energía.");
    }

    /// <summary>Laptop enchufada con el modo de energía en Equilibrado o en Máxima eficiencia. Solo lee al revisar; el botón
    /// lo pasa a máximo rendimiento con copia (calienta más y hace más ruido, así que lo decide la persona).</summary>
    static IEnumerable<Suggestion> LaptopMode()
    {
        var fake = Environment.GetEnvironmentVariable("VIGIA_FAKE_POWERMODE");   // pruebas: "balanced" o "efficiency"
        if (fake is null)
        {
            if (!HasBattery() || !GetSystemPowerStatus(out var st) || st.AcLine != 1) yield break;   // sin cargador ya lo dice Battery()
            using var k = Microsoft.Win32.Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Control\Power\User\PowerSchemes");
            if ((k?.GetValue("ActivePowerScheme") as string)?.ToLowerInvariant() != Balanced) yield break;
            if (PowerGetEffectiveOverlayScheme(out var g) != 0) yield break;
            fake = g == ModeEfficiency ? "efficiency" : g == Guid.Empty ? "balanced" : null;
        }
        var s = LaptopModeFor(fake);
        if (s is not null) yield return s;
    }

    internal static Suggestion? LaptopModeFor(string? mode) => mode switch
    {
        "efficiency" => new("power-mode", "warn", "Tu laptop está en máxima eficiencia energética",
            ["Aunque esté enchufada, Windows baja la velocidad del procesador para gastar lo mínimo.", "Eso se nota al jugar."],
            ["Pásala a máximo rendimiento con el botón, o elige otro modo en Configuración › Sistema › Energía y batería."], null,
            ["Modo de energía enchufada: máxima eficiencia"], "powermode", "Poner máximo rendimiento", ["page:power"]),
        "balanced" => new("power-mode", "info", "Tu laptop está en modo de energía equilibrado",
            ["Enchufada, el modo de más rendimiento deja que el procesador suba antes y aguante más tiempo a tope."],
            ["Para jugar, pásala a máximo rendimiento con el botón.", "La laptop se calentará y hará más ruido; se deshace en Copias."], null,
            ["Modo de energía enchufada: equilibrado"], "powermode", "Poner máximo rendimiento", ["page:power"]),
        _ => null,
    };

    // ======================= plan de energía: valores que dañan =======================
    // Planes «de rendimiento» que circulan por internet suelen copiar los valores de enchufado a la batería. Aquí solo se leen
    // del plan activo (GUID confirmados con powercfg /qh); no se cambia nada: el botón abre Opciones de energía.
    static readonly Guid SubBattery = new("e73a048d-bf27-4f12-9731-8b2076e8891f"), CritAction = new("637ea02f-bbcb-4015-8e2c-a1c7b9c0b546");
    static readonly Guid SubButtons = new("4f971e89-eebd-4455-a8de-9e59040e7347"), LidAction = new("5ca83367-6e45-459f-a27b-476b1d01c936");
    static readonly Guid SubSleep = new("238c9fa8-0aad-41ed-83f4-97be242c8f20"), SleepAfter = new("29f6c1db-86da-48c5-9fdb-f2b67b1f44da"), AllowStandby = new("abfc2519-3608-4c2a-94ea-171b0ed546ab");
    static readonly Guid SubProc = new("54533251-82be-4824-96c1-47b60b740d00"), ProcMin = new("893dee8e-2bef-41e0-89c6-b55d0929964c"), IdleDisable = new("5d76a2ca-e8c0-402f-a133-2158492d58ad");
    [DllImport("powrprof.dll")] static extern uint PowerGetActiveScheme(IntPtr root, out IntPtr scheme);
    [DllImport("powrprof.dll")] static extern uint PowerReadACValueIndex(IntPtr root, ref Guid scheme, ref Guid sub, ref Guid setting, out uint value);
    [DllImport("powrprof.dll")] static extern uint PowerReadDCValueIndex(IntPtr root, ref Guid scheme, ref Guid sub, ref Guid setting, out uint value);
    [DllImport("kernel32.dll")] static extern IntPtr LocalFree(IntPtr p);

    /// <summary>Valores del plan activo. null = Windows no lo da (el ajuste no existe en este equipo).</summary>
    internal sealed record PlanVals(uint? CritDc, uint? LidDc, uint? SleepDc, uint? StandbyDc, uint? MinDc, uint? IdleAc, uint? IdleDc);

    static PlanVals? ReadPlan()
    {
        if (PowerGetActiveScheme(IntPtr.Zero, out var ptr) != 0 || ptr == IntPtr.Zero) return null;
        Guid g;
        try { g = Marshal.PtrToStructure<Guid>(ptr); } finally { LocalFree(ptr); }
        uint? Ac(Guid sub, Guid set) => PowerReadACValueIndex(IntPtr.Zero, ref g, ref sub, ref set, out var v) == 0 ? v : null;
        uint? Dc(Guid sub, Guid set) => PowerReadDCValueIndex(IntPtr.Zero, ref g, ref sub, ref set, out var v) == 0 ? v : null;
        return new(Dc(SubBattery, CritAction), Dc(SubButtons, LidAction), Dc(SubSleep, SleepAfter), Dc(SubSleep, AllowStandby),
            Dc(SubProc, ProcMin), Ac(SubProc, IdleDisable), Dc(SubProc, IdleDisable));
    }

    static IEnumerable<Suggestion> PlanRisks()
    {
        var fake = Environment.GetEnvironmentVariable("VIGIA_FAKE_PLAN");   // pruebas: "laptop-bad" o "idle-off"
        if (fake == "laptop-bad") return PlanRisksFor(new(0, 0, 0, 0, 100, 0, 1), true);
        if (fake == "idle-off") return PlanRisksFor(new(2, 1, 900, 1, 5, 1, 0), false);
        return ReadPlan() is { } v ? PlanRisksFor(v, HasBattery()) : [];
    }

    /// <summary>Laptop: lo que con batería pone en riesgo el trabajo o la propia laptop. Sobremesa y laptop: procesador sin reposo.</summary>
    internal static IEnumerable<Suggestion> PlanRisksFor(PlanVals v, bool laptop)
    {
        if (laptop)
        {
            var bad = new List<string>(); var info = new List<string>();
            if (v.CritDc == 0) bad.Add("Con la batería casi vacía: no hace nada");
            if (v.LidDc == 0) bad.Add("Al cerrar la tapa con batería: no hace nada");
            if (v.StandbyDc == 0) bad.Add("Suspensión con batería: apagada");
            if (v.SleepDc == 0) info.Add("Suspender con batería: nunca");
            if (v.MinDc >= 100) info.Add("Mínimo del procesador con batería: 100 %");
            if (v.IdleDc == 1) info.Add("Reposo del procesador con batería: apagado");
            if (bad.Count + info.Count > 0)
            {
                var why = new List<string>();
                if (v.CritDc == 0) why.Add("Si la batería se acaba, la laptop se apaga de golpe en vez de hibernar: pierdes lo que no hayas guardado.");
                if (v.LidDc == 0 || v.StandbyDc == 0) why.Add("Si la cierras con batería sigue encendida: en la mochila se calienta y se gasta.");
                if (info.Count > 0) why.Add("Con batería el procesador no baja nunca: la batería dura menos y la laptop se calienta más, sin ganar nada al jugar enchufada.");
                yield return new("plan-battery", bad.Count > 0 ? "warn" : "info", "Tu plan de energía no cuida la batería", why,
                    ["Abre Opciones de energía, entra en «Cambiar la configuración del plan» y pulsa «Restaurar valores predeterminados», o elige otro plan.",
                     "Pasa mucho con planes de energía bajados de internet: copian lo de enchufado a la batería."],
                    null, [.. bad, .. info], Acts: ["tool:power"]);
            }
        }
        if (v.IdleAc == 1 || (!laptop && v.IdleDc == 1))
            yield return new("plan-idle", "info", "Tu plan de energía no deja descansar al procesador",
                ["El plan tiene apagado el reposo del procesador: los núcleos no paran nunca, aunque no hagas nada.", "Gasta más luz y se calienta más. Vigia no ha medido que eso dé más FPS."],
                ["Si no lo pusiste a propósito, elige otro plan o restaura los valores del plan en Opciones de energía."],
                null, ["Reposo del procesador enchufado: apagado"], Acts: ["tool:power"]);
    }

    static IEnumerable<Suggestion> Usage(Snapshot s)
    {
        if (s.Ram.TotalGb > 0 && s.Ram.UsedGb / s.Ram.TotalGb > 0.85)
            yield return new("ram-full", "info", "La memoria está casi llena",
                [$"Están en uso {s.Ram.UsedGb:0.#} de {s.Ram.TotalGb:0} GB.", "Cuando se llena, Windows pasa cosas al disco y los juegos dan tirones."],
                ["Cierra lo que no uses (navegador con muchas pestañas, launchers) o libera memoria desde Memoria."], "mem",
                [$"RAM en uso: {s.Ram.UsedGb:0.#} / {s.Ram.TotalGb:0} GB"]);
        var days = TimeSpan.FromMilliseconds(Environment.TickCount64).TotalDays;
        if (days >= 7)
            yield return new("uptime", "info", $"El PC lleva {Math.Floor(days)} días sin reiniciar",
                ["Apagar y encender no reinicia Windows del todo (inicio rápido).", "Con el tiempo se acumulan procesos colgados y actualizaciones a medio instalar."],
                ["Guarda lo que tengas abierto y reinicia cuando termines de jugar."], null, [$"Encendido: {Math.Floor(days)} días"], Acts: ["reboot"]);
    }

    // ======================= input lag y tirones =======================

    /// <summary>
    /// Pausas del sistema: un hilo con prioridad alta mira el reloj sin parar durante 1,5 s. Si de una lectura a la
    /// siguiente pasa más de 1 ms, el hilo estuvo parado: por un driver (DPC o interrupción) o porque Windows atendió
    /// a otro programa. Es solo una pista; qué driver es lo dice Latency. Solo corre al revisar Sugerencias.
    /// </summary>
    public static (int Spikes, double MaxMs) Pauses(int ms = 1500)
    {
        int spikes = 0; double max = 0;
        var t = new Thread(() =>
        {
            var sw = System.Diagnostics.Stopwatch.StartNew();
            double f = 1000.0 / System.Diagnostics.Stopwatch.Frequency;
            long last = sw.ElapsedTicks, end = (long)(ms / f);
            while (last < end)
            {
                long now = sw.ElapsedTicks; double gap = (now - last) * f;
                if (gap > max) max = gap;
                if (gap >= 1.0) spikes++;
                last = now;
            }
        }) { IsBackground = true, Priority = ThreadPriority.Highest };
        t.Start(); t.Join();
        return (spikes, Math.Round(max, 1));
    }

    /// <summary>
    /// La prueba rápida (Pauses) solo da una pista: mide huecos de un hilo normal, que también se para cuando Windows le da
    /// el turno a otro programa, y desde ahí no se distingue una cosa de la otra. Lo que dice qué
    /// driver es y cuánto tarda es la medición de la traza del núcleo (Latency): si hay una de los últimos 7 días, manda ella.
    /// </summary>
    static IEnumerable<Suggestion> InputLag()
    {
        var res = new List<Suggestion>();
        var fake = Environment.GetEnvironmentVariable("VIGIA_FAKE_LAG") == "1";
        var (spikes, max) = fake ? (14, 4.2) : Pauses();
        Latency.Result? lat = null;
        if (Environment.GetEnvironmentVariable("VIGIA_FAKE_LAG") != "quick")
            lat = Latency.History().Where(r => DateTime.TryParse(r.At, out var at) && (DateTime.Now - at).TotalDays <= 7 && at <= DateTime.Now.AddHours(1))
                .OrderBy(r => r.At, StringComparer.Ordinal).LastOrDefault();
        res.Add(LagFor(spikes, max, lat));
        using (var m = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Control Panel\Mouse"))
            if ((m?.GetValue("MouseSpeed") as string) is { } sp && sp != "0")
                res.Add(new("lag-accel", "info", "El ratón tiene aceleración",
                    ["Con aceleración, el puntero se mueve distinto según lo rápido que muevas la mano.", "Apuntar se siente raro y cuesta repetir el mismo movimiento."],
                    [], null, ["«Mejorar la precisión del puntero»: encendido"], "tweak:mouse-raw", "Quitar la aceleración"));

        var bcd = Bcd();
        // Programas que leen el mando y lo vuelven a enviar como otro: cada paso extra suma retraso
        string[] remap = ["ds4windows", "dsx", "rewasd", "rewasdengine", "antimicrox", "antimicro", "inputmapper", "x360ce", "joytokey", "steamrelay"];
        var open = System.Diagnostics.Process.GetProcesses().Select(p => { using (p) { try { return p.ProcessName; } catch { return ""; } } })
            .Where(n => remap.Contains(n.ToLowerInvariant())).Distinct().ToList();
        if (Environment.GetEnvironmentVariable("VIGIA_FAKE_REMAP") == "1") open = ["Remap"];
        if (open.Count > 0)
            res.Add(new("lag-remap", "info", "Un programa traduce tu mando",
                ["El mando pasa primero por ese programa y luego llega al juego: es un paso más y suma retraso."],
                ["Si el juego reconoce tu mando sin él, ciérralo antes de jugar desde el Administrador de tareas.", "Si arranca solo con Windows, quítalo de Apps de inicio."],
                null, open.Select(n => n + ".exe").ToList(), Acts: ["tool:taskmgr", "tool:startupapps"]));
        if (HpetForced(bcd))
            res.Add(new("lag-hpet", "warn", "Windows usa el reloj HPET a la fuerza",
                ["Alguien activó «useplatformclock». Ese reloj es más lento de leer y causa tirones en juegos."],
                ["Quítalo con el botón: Vigia guarda copia antes.", "Se nota después de reiniciar."],
                null, ["useplatformclock: sí"], "hpet", "Quitar el HPET forzado"));
        return res;
    }
    static readonly string[] KernelOwn = ["ntoskrnl.exe", "hal.dll", "wdf01000.sys"];
    static string MsUs(double us) => us >= 1000 ? $"{us / 1000:0.0} ms" : $"{Math.Round(us)} µs";

    /// <summary>Qué decir del input lag: con la medición a fondo (lat) si la hay; si no, con la prueba rápida y sin culpar a ningún driver.</summary>
    internal static Suggestion LagFor(int spikes, double max, Latency.Result? lat)
    {
        var quick = new List<string> { $"Prueba rápida: {P(spikes, "pausa", "pausas")} de más de 1 ms en 1,5 s", $"Pausa más larga: {max:0.0} ms" };
        if (lat is null)
        {
            if (spikes < 3 && max < 3)
                return new("lag-ok", "ok", "Sin input lag del sistema", ["En la prueba rápida el procesador no se trabó."], ["Nada que hacer."], null, quick);
            return new("lag-dpc", spikes >= 3 ? "warn" : "info", spikes >= 3 ? "Tu PC se traba a ratos: input lag y tirones" : "Vigia notó una pausa del sistema",
                [$"En 1,5 s el procesador se paró {P(spikes, "vez", "veces")}, la más larga de {max:0.0} ms.",
                 "Puede ser un driver o solo otro programa ocupando el procesador: la prueba rápida no distingue."],
                ["Pulsa «Medir qué driver es»: tarda 30 s y Windows pide permiso.", "Te dice qué driver es y qué hacer con él."],
                null, quick, Acts: ["lat:30"]);
        }
        var when = DateTime.TryParse(lat.At, out var at) ? at.ToString("dd/MM HH:mm") : lat.At;
        var facts = new List<string> { $"Medido a fondo el {when} durante {lat.Seconds} s", $"Lo más largo: {MsUs(lat.MaxUs)}", $"Veces de 1 ms o más: {lat.Over1000}" };
        var worst = lat.Top.OrderByDescending(d => d.MaxUs).FirstOrDefault(d => !KernelOwn.Contains(d.Name.ToLowerInvariant()));
        if (worst is not null) facts.Add($"Driver externo más lento: {worst.Name} ({MsUs(worst.MaxUs)})");
        if (lat.MaxUs < 500)
            return new("lag-ok", "ok", "Sin input lag de drivers", [$"Medido a fondo: ningún driver tardó más de {MsUs(lat.MaxUs)}."], ["Nada que hacer."], null, facts, Acts: ["lat:30:otra"]);
        // El máximo global puede pertenecer al núcleo; no trasladarlo al driver externo más lento.
        if (worst is null || KernelOwn.Contains(worst.Name.ToLowerInvariant()) || worst.MaxUs < 500)
            return new("lag-dpc", "info", "Pico del sistema sin driver identificado",
                ["El máximo global no identifica un driver externo lento.", "Un pico de la traza no demuestra la causa de un tirón."],
                ["Si notas pausas, vuelve a medir y compara los resultados."], null, facts, Acts: ["lat:30:otra"]);
        var ex = Latency.Explain(worst.Name);
        var what = ex?.What ?? worst.Name;
        var acts = new List<string>(DriverActs(worst.Name)) { "lat:30:otra" };
        if (worst.MaxUs < 1000)
            return new("lag-dpc", "info", "Tus drivers van bien, con algún pico",
                [$"En la medición a fondo, {worst.Name} llegó a {MsUs(worst.MaxUs)} ({what}).", "Un pico de la traza no demuestra la causa de un tirón."],
                ["Si notas pausas, vuelve a medir y compara los resultados."], null, facts, Acts: acts);
        return new("lag-dpc", "warn", $"Pico medido en un driver: {what}",
            [$"En la medición a fondo, {worst.Name} llegó a tardar {MsUs(worst.MaxUs)} de una vez.", "Un pico de la traza no demuestra la causa de un tirón."],
            [ex?.Do ?? "Revisa el dispositivo y compara otra medición antes de cambiar su driver.", "Después vuelve a medir con el botón."],
            null, facts, Acts: acts);
    }

    /// <summary>Dónde se consigue el driver que sale en la medición.</summary>
    internal static IReadOnlyList<string> DriverActs(string sys)
    {
        var n = sys.ToLowerInvariant();
        if (n.StartsWith("nvlddmkm")) return ["page:gpu-nvidia"];
        if (n.StartsWith("amdkmdag") || n.StartsWith("atikmdag")) return ["page:gpu-amd"];
        if (n.StartsWith("igdkmd")) return ["page:gpu-intel"];
        if (n == "usbxhci.sys" || n == "usbport.sys" || n == "ucx01000.sys" || n == "usbhub3.sys") return ["tool:devmgmt", "board"];
        if (Latency.Explain(sys) is not null && !KernelOwn.Contains(n) && n != "dxgkrnl.sys") return ["board", "page:wu-drivers"];
        return ["page:wu-drivers", "tool:devmgmt"];
    }

    static bool HpetForced(string bcd) => bcd.Contains("useplatformclock") && Regex.IsMatch(bcd, @"useplatformclock\s+(yes|on|true|sí|si|sim|oui|ja)", RegexOptions.IgnoreCase);


    static string Bcd()
    {
        try
        {
            using var p = System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(Tweaks.Sys("bcdedit.exe"), "/enum {current}")
            { CreateNoWindow = true, UseShellExecute = false, RedirectStandardOutput = true, WindowStyle = System.Diagnostics.ProcessWindowStyle.Hidden });
            if (p is null) return "";
            var o = p.StandardOutput.ReadToEnd(); p.WaitForExit(3000); return o;
        }
        catch { return ""; }
    }

    // ======================= prueba =======================

    /// <summary>Solo para capturas y pruebas (VIGIA_FAKE_NET=wifi): un Wi-Fi inestable inventado.</summary>
    static NetFacts FakeWifi() => new("wifi", "Wi-Fi", 0, new(54, -72, 2.437, "2,4 GHz", "Wi-Fi 6", 144),
        new("192.168.0.1", 20, 2, 9.4, 2, 87, 14.2), new("1.1.1.1", 20, 2, 41, 31, 132, 19.5), ["Realtek Gaming 2.5GbE Family Controller"]);

    /// <summary>Regresión del aviso «Location has been turned off»: la lectura de Wi-Fi solo hace consultas sin BSSID,
    /// lee bien las respuestas y la traza no lleva nada que ubique el equipo. Con respuestas inventadas, sin Wi-Fi real.</summary>
    static List<string> WlanSelfTest()
    {
        var res = new List<string>();
        void Ok(bool c, string what) => res.Add($"{(c ? "OK  " : "FAIL")} ubicación: {what}");
        // las consultas que Microsoft dice que exigen ubicación nunca están permitidas
        Ok(!Wlan.Allowed.Contains(7), "current_connection (BSSID) no está entre las consultas Wi-Fi");
        Ok(Wlan.Allowed.All(o => o is Wlan.OpRealtime or Wlan.OpRssi or Wlan.OpChannel), "solo tiempo real, RSSI y canal");

        byte[] Rt(int phy, int q, int mhz, int rssi)
        {
            var b = new byte[64];
            BitConverter.GetBytes(phy).CopyTo(b, 0); BitConverter.GetBytes(q).CopyTo(b, 4); BitConverter.GetBytes(1).CopyTo(b, 20);
            BitConverter.GetBytes(mhz).CopyTo(b, 28); BitConverter.GetBytes(rssi).CopyTo(b, 36); return b;
        }
        var asked = new List<int>();
        var traceBefore = File.Exists(LocationGuard.LogPath) ? File.ReadAllText(LocationGuard.LogPath).Length : 0;
        var f = Wlan.FromQueries(op => { asked.Add(op); return op == Wlan.OpRealtime ? (0u, Rt(10, 70, 5180, -61)) : (0u, null); }, 1201);
        Ok(f is { Quality: 70, Rssi: -61, Band: "5 GHz", Phy: "Wi-Fi 6", RxMbps: 1201 }, "Windows 24H2+: calidad, RSSI y banda de la consulta en tiempo real");
        Ok(asked.SequenceEqual([Wlan.OpRealtime]), "con tiempo real no hace falta nada más");
        var log = File.Exists(LocationGuard.LogPath) ? File.ReadAllText(LocationGuard.LogPath)[traceBefore..] : "";
        Ok(log.Contains("wifi: lectura sin ubicación") && !log.Contains("5180") && !log.Contains("5,18") && !log.Contains("-61"),
            "la traza dice qué se pidió, sin frecuencia ni señal");

        asked.Clear();
        f = Wlan.FromQueries(op => { asked.Add(op); return op switch { Wlan.OpRssi => (0u, BitConverter.GetBytes(-75)), Wlan.OpChannel => (0u, BitConverter.GetBytes(6)), _ => (50u, (byte[]?)null) }; }, 144);
        Ok(f is { Quality: 50, Rssi: -75, Band: "2,4 GHz" }, "Windows anterior: RSSI y canal 6 → 50 %, 2,4 GHz");
        Ok(asked.SequenceEqual([Wlan.OpRealtime, Wlan.OpRssi, Wlan.OpChannel]), "y solo pregunta lo permitido");

        // si Windows niega algo (5 = acceso denegado) no se insiste ni se pide permiso: sin datos de Wi-Fi y ya
        asked.Clear();
        f = Wlan.FromQueries(op => { asked.Add(op); return (5u, null); }, 0);
        Ok(f is null && asked.Count == 3, "con acceso denegado devuelve sin datos y no reintenta");
        Ok(Wlan.ChannelGhz(36) is > 5.17 and < 5.19 && Wlan.ChannelGhz(14) is 2.484 && Wlan.ChannelGhz(0) is null, "canales → GHz");
        return res;
    }

    /// <summary>Comprueba las reglas de red con mediciones inventadas.</summary>
    public static string SelfTest()
    {
        var lines = new List<string>(); var ok = true;
        void Eight(bool pass, string text) { ok &= pass; lines.Add($"{(pass ? "OK  " : "FAIL")} auditoría: {text}"); }
        var devs = DeviceErrorsFor([("a",22),("b",10),("c",43),("d",28),("e",22)]).ToList();
        Eight(devs.Count == 2 && devs[0].Id == "device-error" && devs[0].Level == "warn" && devs[0].Facts.Count == 3
            && devs[1].Id == "device-disabled" && devs[1].Level == "info" && devs[1].Facts.SequenceEqual(["a", "e"]),
            "dispositivos: una tarjeta para los errores y otra para los deshabilitados, sin repetirse");
        Eight(devs.Select(d => d.Title).Distinct().Count() == devs.Count && devs[0].Title.Contains('3'), "dispositivos: ningún título repetido y dice cuántos");
        Eight(DeviceErrorsFor([("a",22)]).Single() is { Level: "info", Id: "device-disabled" } x && !x.Title.Contains("error"), "deshabilitado informa sin llamarlo error");
        Eight(!DeviceErrorsFor([("Cam",28,"Camera"),("Scan",10,"Image")]).Any(), "cámara e imagen no se repiten (tienen su tarjeta)");
        Eight(ExpectedNoDriver(@"ACPI\MSFT8000\1", 31) && ExpectedNoDriver(@"ACPI\MSFT8000\1", 28) && !ExpectedNoDriver(@"ACPI\MSFT8000\1", 43)
            && !ExpectedNoDriver(@"PCI\VEN_10DE&DEV_2684\4", 31), "Resource Hub (MSFT8000) sin driver es normal en Home/Pro; otro dispositivo con 31 sigue siendo error");
        Eight(ExpectedNoDriverFor(["Resource Hub proxy device"]).Single() is { Level: "ok", Id: "device-expected" }, "Resource Hub sale en «Todo bien», no resta salud");
        Eight(FixAllowed("tweak:game-mode") && FixAllowed("powermode") && !FixAllowed("trim") && !FixAllowed("sched") && !FixAllowed("hz:1:240") && !FixAllowed("hpet") && !FixAllowed("tweak:../x") && !FixAllowed(""),
            "«Arreglar lo posible»: ajustes y modo de energía sí; TRIM, optimización de discos, Hz, HPET y textos raros no");
        Eight(DeviceErrorsFor(Enumerable.Range(0, 12).Select(i => ($"d{i:00}", 10)).ToList()).Single().Facts is { Count: 9 } f && f[^1].StartsWith("y 4 más"), "muchos dispositivos: lista corta con «y N más»");
        Eight(!StandardDriversFor([("x","Microsoft","oem1.inf","Intel","Net")]).Any(), "OEM excluido");
        Eight(StandardDriversFor([("x","Microsoft","netbth.inf","Intel","Net")]).Single().Level == "info", "inbox válido");
        Eight(StandardDriversFor([("x","Microsoft","netbth.inf","Intel","Net"),("y","Microsoft","hdaudio.inf","Realtek","MEDIA"),("x","Microsoft","netbth.inf","Intel","Net")]).Single()
            is { Id: "driver-standard" } sd && sd.Facts.Count == 2 && sd.Title.Contains('2'), "drivers estándar: una sola tarjeta con la lista, sin duplicados");
        Eight(GpuAgeFor([], DateTime.UtcNow).Single().Unknown, "GPU sin fecha desconocida");
        Eight(!GpuAgeFor([( "GPU", DateTime.UtcNow)], DateTime.UtcNow).Any(), "GPU reciente");
        Eight(GpuAgeFor([( "NVIDIA", DateTime.UtcNow.AddYears(-2))], DateTime.UtcNow).Single().Level == "info", "fecha no demuestra obsolescencia");
        Eight(!WifiSavingFor(false,3).Any() && WifiSavingFor(true,3).Single().Level == "info", "ahorro solo Wi-Fi");
        Eight(BatteryWearFor([( "a",100d)],[("a",50d)]).Single().Level == "info", "capacidades emparejadas");
        Eight(BatteryWearFor([( "a",100d)],[("b",50d)]).Single().Unknown, "baterías no emparejadas desconocido");
        Eight(!ServicesFor(7).Any() && ServicesFor(8).Single().Go == "startup", "servicios umbral ocho");
        Eight(CommitFor(95,100,null).Any(i => i.Level == "warn") && !CommitFor(10,100,null).Any(i => i.Id == "pagefile-none"), "commit y registro desconocido separados");
        Eight(CommitFor(10,100,true).Single().Id == "pagefile-none", "pagefile vacío confirmado");
        Eight(!BluetoothFor(false,1).Any() && BluetoothFor(true,1).Single().Level == "info", "Bluetooth requiere radio apagada y emparejados");

        foreach (var code in new[] { 22, 28, 10, 43, 0 })
        {
            var cards = CameraFor(true, [("Cámara de prueba", code)], false, ["Chasis: 10"]).ToList();
            var pass = cards.Count == 1 && cards[0].Level == (code == 0 ? "ok" : "warn") && cards[0].Facts.Count > 0 && cards[0].Fix is null;
            ok &= pass; lines.Add($"{(pass ? "OK  " : "FAIL")} cámara: código {code}");
        }
        var cameraCases = new[] {
            CameraFor(true, [("Prueba", 0)], true, []).Single().Id == "camera-privacy",
            CameraFor(true, [], false, []).Single().Id == "camera-missing",
            !CameraFor(false, [], false, []).Any(),
            CameraFor(true, [], false, [], "Micro-Star International Co., Ltd.").Single() is { Level: "info", Fix: null } mc && mc.Do.Any(d => d.Contains("Fn + F6")) && mc.Acts![0] == "recheck:camera",
            CameraKey("ASUSTeK COMPUTER INC.").Contains("F10") && CameraKey("LENOVO").Contains("F8") && !CameraKey("Dell Inc.").Contains("F6") && !CameraKey(null).Contains("MSI")
        };
        foreach (var pass in cameraCases) { ok &= pass; lines.Add($"{(pass ? "OK  " : "FAIL")} cámara: privacidad, ausente o escritorio"); }
        void Check(string name, NetFacts f, string? expectId)
        {
            var got = Network(f).Select(x => x.Id).ToList();
            var pass = expectId is null ? got.Count == 0 : got.Contains(expectId);
            ok &= pass; lines.Add($"{(pass ? "OK  " : "FAIL")} {name}: {string.Join(",", got)}");
        }
        PingStats Pg(int lost, double avg, double max, double jit) => new("x", 20, lost, avg, Math.Min(avg, 1), max, jit);
        var goodW = new WifiFacts(90, -48, 5.5, "5 GHz", "Wi-Fi 6", 866);
        Check("wifi inestable", new("wifi", "w", 0, goodW, Pg(2, 6, 80, 12), Pg(2, 30, 120, 18), ["Realtek 2.5GbE"]), "net-cable");
        Check("wifi señal débil", new("wifi", "w", 0, goodW with { Quality = 40, Rssi = -78 }, Pg(0, 3, 6, 1), Pg(0, 20, 25, 2), []), "net-cable");
        Check("wifi estable", new("wifi", "w", 0, goodW, Pg(0, 3, 6, 1), Pg(0, 20, 25, 2), []), "net-ok");
        Check("wifi bien, internet mal", new("wifi", "w", 0, goodW, Pg(0, 3, 6, 1), Pg(3, 40, 300, 30), []), "net-isp");
        Check("wifi 2,4 GHz", new("wifi", "w", 0, goodW with { Band = "2,4 GHz" }, Pg(0, 3, 6, 1), Pg(0, 20, 25, 2), []), "net-5ghz");
        Check("cable a 100 Mbps", new("ethernet", "e", 100, null, Pg(0, 0.4, 1, 0.1), Pg(0, 20, 25, 2), []), "net-link");
        Check("cable estable", new("ethernet", "e", 1000, null, Pg(0, 0.4, 1, 0.1), Pg(0, 20, 25, 2), []), "net-ok");
        Check("cable con pérdidas", new("ethernet", "e", 1000, null, Pg(3, 0.4, 1, 0.1), Pg(3, 20, 25, 2), []), "net-lan");
        {
            var now = new DateTime(2026, 11, 1, 20, 0, 0, DateTimeKind.Utc);
            NetGame.Last L(bool better, int daysAgo, string game = "valorant") => new(now.AddDays(-daysAgo), game, game == "web" ? "navegar" : "Valorant", "OpenDNS", 40, better ? "Cloudflare" : null, better ? 18 : null, better, "x");
            void Dk(bool p, string n) { ok &= p; lines.Add($"{(p ? "OK  " : "FAIL")} {n}"); }
            foreach (var days in new[] { 0, 1, 2, 31 })
                foreach (var better in new[] { true, false })
                    Dk(!Dns(L(better, days, "web"), now).Any(), $"DNS puntual no genera recomendación proactiva ({days}, {better})");
            Dk(!Dns(null, now).Any(), "DNS sin medida no recomienda");
            Dk(Health.Worst("ok", "info") == "ok", "CRC informativo no degrada la salud");
            DiskHealth Disk(string level, IReadOnlyList<SmartAttr> attrs, double? life = null) => new(0, "Fixture", "HDD", "SATA", 1000, ["X:"], level,
                level == "ok" ? "Saludable" : "Vigilar", level == "ok" ? [] : ["Problema real"], null, null, life, null, null, null, null, null, null, attrs);
            var crcOnly = DiskObservations([Disk("ok", [new(199, "CRC", 123, "info", "")])]).ToList();
            Dk(crcOnly is [{ Id: "disk-crc-0", Level: "info" }] && crcOnly[0].Why.Any(w => w.Contains("histórico")) && crcOnly[0].Why.Any(w => w.Contains("Sin un historial")), "CRC aislado: solo observación sin atribuir causa ni inventar delta");
            foreach (var level in new[] { "warn", "bad" }) {
                var realFault = DiskObservations([Disk(level, [new(199, "CRC", 123, "info", ""), new(198, "Sectores", 2, level, "")], 2)]).ToList();
                Dk(realFault.Any(x => x.Id == "disk-health-0" && x.Level == level) && realFault.Any(x => x.Id == "disk-crc-0"), "CRC junto a fallo real conserva aviso y observación: " + level);
            }
            Dk(!DiskObservations([Disk("ok", [new(199, "CRC", 0, "ok", "")])]).Any(), "CRC cero no genera tarjeta");
            Dk(Health.Worst("ok", "warn") == "warn" && Health.Worst("warn", "bad") == "bad", "sectores y fallos siguen degradando la salud");

        }
        {
            // chequeo: programas que arrancan y lo que está bien (sin leer el PC)
            void Ck(bool pass, string name) { ok &= pass; lines.Add($"{(pass ? "OK  " : "FAIL")} {name}"); }
            StartItem Prog(int i, bool on = true, string group = "Programas") => new($"run:HKCU:p{i}", group, $"Programa {i}", "", "x.exe", "HKCU", on, false, null);
            var nine = Enumerable.Range(0, 9).Select(i => Prog(i)).Append(Prog(50, false)).Append(Prog(51, true, "Servicios")).Append(Prog(52, true, "Tareas programadas")).ToList();
            Ck(StartupCount(nine).Single() is { Id: "ok-startup", Level: "ok" }, "chequeo: 9 programas al arrancar = bien (apagados, tareas y servicios no cuentan)");
            var ten = StartupCount(nine.Append(Prog(9))).Single();
            Ck(ten is { Id: "startup-many", Level: "info" } && ten.Title.StartsWith("10 ") && ten.Acts!.SequenceEqual(["view:startup"]), "chequeo: 10 programas = sugerencia que lleva a Inicio de Windows");
            Rig.Check Rc(string k, string lv) => new(k, lv, "T " + k, "D " + k, null, null, null);
            var collected = new List<Suggestion>(); var cov = new List<SuggestCoverage>();
            IEnumerable<Suggestion> BrokenBlock() { yield return new("discard", "ok", "", [], [], null, []); throw new InvalidOperationException("test"); }
            Collect("broken", BrokenBlock, collected, cov);
            Ck(collected.Count == 0 && cov is [{ Id: "broken", State: "error" }], "cobertura: fallo al enumerar no conserva resultados parciales");
            Collect("unknown", () => [new("unknown", "info", "", [], [], null, [], Unknown: true)], collected, cov);
            Collect("empty", () => [], collected, cov);
            Ck(cov[1].State == "unknown" && cov[2].State == "ok", "cobertura: diferencia desconocido de bloque completado sin sugerencias");
            var modules = new List<Rig.RamModule> { new("UD5-6000", 4800, 4800, 34), new("UD5-6000", 4800, 4800, 34) };
            var lower = Rig.RamFor(modules);
            Ck(lower.Level == "info" && lower.How is null && !lower.Detail.Contains("apagado"), "RAM: velocidad inferior no demuestra EXPO/XMP apagado ni recomienda BIOS");
            Ck(Rig.RamFor([modules[0], new("KF556C36", 4800, 5600, 34)]).Unknown, "RAM: módulos mixtos no se agregan por máximo");
            Ck(Rig.RamFor([modules[0], new("UD5-6000", 0, 6000, 34)]).Unknown, "RAM: un módulo desconocido no se oculta con el mínimo positivo");
            Ck(Rig.RamFor([new("UD5-6000", 6000, 6000, 34), new("KF560C36", 6000, 6000, 34)]).Unknown, "RAM: modelos distintos no se presentan como kit nominal confirmado");
            Ck(Rig.RamFor([new("UD5-6000", 6000, 6000, 34), new("UD5-6000", 6000, 6000, 34)]).Level == "ok", "RAM: módulos iguales a velocidad nominal");
            Ck(Rig.RamFor([]).Unknown && Rig.RamFor([new("", 4800, 6000, 34)]).Unknown, "RAM: sin módulos o etiqueta no inventa perfil con Speed SMBIOS");
            var soft = ForGames([], [Rc("tweak:hags", "info"), Rc("ram", "info"), Rc("tweak:power-ultimate", "info")]).ToList();
            Ck(soft.Any(x => x.Id == "tweak-hags" && x.Level == "info") && soft.Any(x => x.Id == "ram" && x.Level == "info" && x.Acts is null), "sugerencias: conserva HAGS y RAM desconocida sin recomendar BIOS");
            Ck(ForGames([new("ram-expo", "info", "", [], [], null, [])], [Rc("ram", "info")]).Count() == 0, "sugerencias: RAM no se duplica");
            Ck(ForGames([], [Rc("tweak:game-mode", "warn") with { Facts = ["AutoGameModeEnabled = 0 (puesto sería 1)."] }]).Single().Facts.SequenceEqual(["AutoGameModeEnabled = 0 (puesto sería 1)."])
               && ForGames([], [Rc("tweak:hags", "warn")]).Single().Facts.Count == 0,
                "sugerencias: un ajuste que sale apagado lleva lo que se leyó");
            var pass = Passing([], [Rc("ram", "ok"), Rc("rebar", "warn"), Rc("tweak:game-mode", "ok")], [("C:", 705.9, 1863), ("D:", 10, 900)]).ToList();
            Ck(pass.Any(x => x.Id == "ok-ram" && x.Level == "ok") && pass.Any(x => x.Id == "ok-tweak-game-mode") && !pass.Any(x => x.Id.Contains("rebar")),
                "chequeo: lo de Tu PC para jugar en verde sale como bien, los avisos no");
            Ck(pass.Any(x => x.Id == "ok-disk-c" && x.Why[0].Contains("705,9") | x.Why[0].Contains("705.9")) && !pass.Any(x => x.Id.Contains("disk-d")), "chequeo: espacio en C: con lo medido");
            var low = Passing([new("disk-space-C", "warn", "", [], [], null, [])], [], [("C:", 5, 500)]).ToList();
            Ck(!low.Any(x => x.Id == "ok-disk-c"), "chequeo: si C: ya avisa, no sale también como bien");
            Ck(Passing([], [], [("C:", 5, 10)]).All(x => x.Id != "ok-disk-c"), "chequeo: discos de menos de 20 GB no cuentan");
            Latency.Result LatR(double max) => new("t", "2026-11-17T04:00:00", 30, "", 0, 0, 0, max, 0, 0, 0, 0, 0, 0, 0, [], [], "");
            var lagOk = LagFor(0, 0.2, LatR(271));
            Ck(lagOk.Id == "lag-ok" && lagOk.Acts is not null && string.Join(",", lagOk.Acts) == "lat:30:otra", "input lag: ya medido y bien ofrece medir otra vez, no «qué driver es»");
            var lagPico = LagFor(0, 0.2, LatR(2400));
            Ck(lagPico.Id == "lag-dpc" && lagPico.Acts is not null && string.Join(",", lagPico.Acts) == "lat:30:otra", "input lag: pico ya medido sin driver ofrece medir otra vez");
            var lagRapido = LagFor(4, 3.5, null);
            Ck(lagRapido.Id == "lag-dpc" && lagRapido.Acts is not null && string.Join(",", lagRapido.Acts) == "lat:30", "input lag: sin medición a fondo ofrece medir qué driver es");
        }
        Check("sin red", new("none", "", 0, null, null, null, []), null);
        var cable = Network(new("wifi", "w", 0, goodW, Pg(2, 6, 80, 12), Pg(2, 30, 120, 18), ["Realtek 2.5GbE"]))[0];
        var why = cable.Why.Any(x => x.Contains("2 de 20 respuestas")) && cable.Do.Any(x => x.Contains("Realtek 2.5GbE"));
        ok &= why; lines.Add($"{(why ? "OK  " : "FAIL")} el motivo dice lo medido y el puerto libre");
        foreach (var l in WlanSelfTest()) { ok &= l.StartsWith("OK"); lines.Add(l); }
        lines.Add(ok ? "PASS" : "FAIL");
        return string.Join(Environment.NewLine, lines);
    }
}
