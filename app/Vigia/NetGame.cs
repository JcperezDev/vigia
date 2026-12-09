using System.Diagnostics;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;

namespace Vigia;

/// <summary>
/// «¿Cómo me iría con este DNS en este juego?». Para cada DNS se pregunta directamente por las direcciones de entrada del
/// juego (cuenta, tienda, buscar partida) y se mide: lo que tarda en contestar y lo que tarda en abrir conexión con el
/// servidor que ese DNS devuelve. No cambia el DNS del equipo ni nada de la red: las preguntas van a cada DNS por su IP.
/// Lo que no se promete: el ping dentro de la partida va al servidor que el juego asigna por región y no depende del DNS.
/// Si el juego publica sus direcciones de ping por región (Fortnite), también se mide el ping real a cada región.
/// </summary>
public static class NetGame
{
    public sealed record Game(string Id, string Name, string[] Hosts, (string Region, string Host)[] Pings);
    public sealed record Row(string Id, string Name, string Primary, bool Current, double? Resolve, int Fails, int Tries,
        double? Connect, string[] Ips, bool Blocks);
    public sealed record Region(string Name, double? Median, int Lost, int Sent);
    public sealed record Result(string Game, string GameName, Row[] Rows, Region[] Regions, string? Best, bool SameServer, string Verdict, string Note);

    // Direcciones comprobadas el 2026-11-01 (todas resuelven). Solo las de entrar y buscar partida, no las del juego en sí.
    internal static readonly Game[] Games =
    [
        new("valorant", "Valorant", ["auth.riotgames.com", "clientconfig.rpg.riotgames.com", "shared.na.a.pvp.net"], []),
        new("lol", "League of Legends", ["auth.riotgames.com", "clientconfig.rpg.riotgames.com"], []),
        new("fortnite", "Fortnite", ["account-public-service-prod.ol.epicgames.com", "fngw-mcp-gc-livefn.ol.epicgames.com"],
        [
            ("Norteamérica este", "ping-nae.ds.on.epicgames.com"), ("Norteamérica centro", "ping-nac.ds.on.epicgames.com"),
            ("Norteamérica oeste", "ping-naw.ds.on.epicgames.com"), ("Brasil", "ping-br.ds.on.epicgames.com"),
            ("Europa", "ping-eu.ds.on.epicgames.com"), ("Oriente Medio", "ping-me.ds.on.epicgames.com"),
            ("Asia", "ping-asia.ds.on.epicgames.com"), ("Oceanía", "ping-oce.ds.on.epicgames.com"),
        ]),
        new("cs2", "Counter-Strike 2", ["api.steampowered.com", "steamcommunity.com"], []),
        new("cod", "Call of Duty", ["profile.callofduty.com", "us.actual.battle.net"], []),
        new("ea", "Apex / EA FC", ["accounts.ea.com", "gateway.ea.com"], []),
    ];

    // ---------- respuesta DNS: sacar las IPv4 (registros A), siguiendo la compresión de nombres ----------
    internal static List<string> AnswerIps(byte[] r, int len)
    {
        var ips = new List<string>();
        if (len < 12) return ips;
        int qd = r[4] << 8 | r[5], an = r[6] << 8 | r[7], p = 12;
        int Skip(int q)
        {
            while (q < len)
            {
                int l = r[q];
                if (l == 0) return q + 1;
                if ((l & 0xC0) == 0xC0) return q + 2;
                q += l + 1;
            }
            return len;
        }
        for (var i = 0; i < qd && p < len; i++) p = Skip(p) + 4;
        for (var i = 0; i < an && p < len; i++)
        {
            p = Skip(p);
            if (p + 10 > len) break;
            int type = r[p] << 8 | r[p + 1], rd = r[p + 8] << 8 | r[p + 9];
            p += 10;
            if (type == 1 && rd == 4 && p + 4 <= len) ips.Add($"{r[p]}.{r[p + 1]}.{r[p + 2]}.{r[p + 3]}");
            p += rd;
        }
        return ips;
    }

    /// <summary>Un DNS que contesta 0.0.0.0 o una IP de casa para un juego lo está bloqueando (algunos filtran anuncios).</summary>
    internal static bool Blocked(IReadOnlyList<string> ips) => ips.Count > 0 && ips.All(i => i == "0.0.0.0" || Net.IsPrivate(i));

    static (double? Ms, List<string> Ips) Ask(string server, string name)
    {
        try
        {
            using var u = new UdpClient(AddressFamily.InterNetwork);
            u.Client.ReceiveTimeout = 1500;
            var id = (ushort)Random.Shared.Next(1, 65535);
            var q = Net.DnsQuery(id, name);
            var ep = new IPEndPoint(IPAddress.Parse(server), 53);
            var t0 = Stopwatch.GetTimestamp();
            u.Send(q, q.Length, ep);
            var from = new IPEndPoint(IPAddress.Any, 0);
            var deadline = t0 + Stopwatch.Frequency * 3 / 2;
            while (Stopwatch.GetTimestamp() < deadline)
            {
                var r = u.Receive(ref from);
                if (from.Address.Equals(ep.Address) && Net.DnsAnswerOk(r, r.Length, id))
                    return (Stopwatch.GetElapsedTime(t0).TotalMilliseconds, AnswerIps(r, r.Length));
            }
        }
        catch { }
        return (null, []);
    }

    /// <summary>Tiempo de abrir conexión (TCP 443) con ese servidor: lo mismo que hace el juego al entrar. Se cierra sin enviar nada.</summary>
    static double? Connect(string ip)
    {
        var t = new List<double>();
        for (var i = 0; i < 3; i++)
        {
            try
            {
                using var s = new Socket(AddressFamily.InterNetwork, SocketType.Stream, ProtocolType.Tcp);
                var t0 = Stopwatch.GetTimestamp();
                var ok = s.ConnectAsync(IPAddress.Parse(ip), 443).Wait(1500);
                if (ok && s.Connected) t.Add(Stopwatch.GetElapsedTime(t0).TotalMilliseconds);
            }
            catch { }
            Thread.Sleep(40);
        }
        return Median(t);
    }

    internal static double? Median(List<double> t)
    {
        if (t.Count == 0) return null;
        t.Sort();
        var m = t.Count % 2 == 1 ? t[t.Count / 2] : (t[t.Count / 2 - 1] + t[t.Count / 2]) / 2;
        return Math.Round(m, 1);
    }

    /// <summary>El mejor es el que menos tarda en total (contestar + conectar) entre los que responden bien y no bloquean.
    /// Si el tuyo queda a menos de 10 ms del mejor (dos medidas sumadas: menos es ruido), no se recomienda cambiar.</summary>
    static double? Total(Row? r) => r?.Resolve is double a && r.Connect is double b ? Math.Round(a + b, 1) : null;

    /// <summary>Lo último que se midió (navegar o un juego), para que Sugerencias lo recuerde sin volver a medir.</summary>
    public sealed record Last(DateTime At, string Game, string GameName, string? Current, double? CurrentMs, string? Best, double? BestMs, bool Better, string Verdict);
    static string LastPath => Path.Combine(Settings.Dir, "red-dns-ultima.json");
    internal static void SaveLast(Last l)
    {
        try { Directory.CreateDirectory(Settings.Dir); File.WriteAllText(LastPath, System.Text.Json.JsonSerializer.Serialize(l, Program.Json)); } catch { }
    }
    public static Last? ReadLast()
    {
        try { return File.Exists(LastPath) ? System.Text.Json.JsonSerializer.Deserialize<Last>(File.ReadAllText(LastPath), Program.Json) : null; } catch { return null; }
    }

    internal static (string? Best, string Verdict) Pick(IReadOnlyList<Row> rows, string game)
    {
        static double? Total(Row r) => r.Resolve is double a && r.Connect is double b ? a + b : null;
        bool Good(Row r) => !r.Blocks && Total(r) is not null && r.Fails * 4 <= r.Tries;
        var cur = rows.FirstOrDefault(r => r.Current);
        var best = rows.Where(r => !r.Current && Good(r)).OrderBy(r => Total(r)).FirstOrDefault();
        if (cur is not null && cur.Blocks) return (best?.Id, $"Tu DNS bloquea {game}: no te deja entrar.");
        if (best is null) return (null, cur is not null && Good(cur) ? "Ningún otro DNS respondió mejor desde aquí." : "Ningún DNS respondió bien desde aquí.");
        if (cur is not null && Good(cur) && Total(cur)!.Value <= Total(best)!.Value) return (null, $"Para {game}, tu DNS ya es el más rápido desde tu conexión. No hace falta cambiarlo.");
        if (cur is not null && Good(cur) && Total(cur)!.Value - Total(best)!.Value < 10) return (null, $"Para {game}, tu DNS ya va casi igual que el mejor. No hace falta cambiarlo.");
        return (best.Id, $"Para {game}, {best.Name} es el que antes encuentra y conecta desde tu conexión.");
    }

    public static Result Run(string gameId)
    {
        var g = Games.FirstOrDefault(x => x.Id == gameId) ?? Games[0];
        var a = Net.ReadAdapter();
        var servers = new List<(string Id, string Name, string Ip, bool Current)>();
        var current = a?.Dns ?? [];
        if (current.Length > 0)
        {
            var known = Net.Providers.FirstOrDefault(p => p.P == current[0] || p.S == current[0]);
            servers.Add(("current", known.Name ?? (Net.IsPrivate(current[0]) ? "El de tu router" : "El de tu proveedor"), current[0], true));
        }
        foreach (var p in Net.Providers) if (!current.Contains(p.P)) servers.Add((p.Id, p.Name, p.P, false));

        // el ping por región va aparte y a la vez: no depende del DNS
        var tRegions = Task.Run(() => g.Pings.AsParallel().AsOrdered().WithDegreeOfParallelism(4).Select(x => PingRegion(x.Region, x.Host)).ToArray());

        var connectCache = new Dictionary<string, double?>();
        var rows = new List<Row>();
        foreach (var s in servers)
        {
            foreach (var h in g.Hosts) Ask(s.Ip, h);   // calentar: la primera vez el DNS puede no tenerlo guardado
            var times = new List<double>(); int fails = 0, tries = 0;
            var ips = new List<string>();
            for (var round = 0; round < 3; round++)
                foreach (var h in g.Hosts)
                {
                    tries++;
                    var (ms, got) = Ask(s.Ip, h);
                    if (ms is double m) times.Add(m); else fails++;
                    if (round == 0 && got.Count > 0) ips.Add(got[0]);
                    Thread.Sleep(25);
                }
            var blocks = Blocked(ips);
            double? conn = null;
            if (!blocks && ips.Count > 0)
            {
                var c = new List<double>();
                foreach (var ip in ips.Distinct())
                {
                    if (!connectCache.TryGetValue(ip, out var v)) connectCache[ip] = v = Connect(ip);
                    if (v is double d) c.Add(d);
                }
                conn = c.Count == ips.Distinct().Count() ? Math.Round(c.Average(), 1) : null;
            }
            rows.Add(new(s.Id, s.Name, s.Ip, s.Current, Median(times), fails, tries, conn, ips.Distinct().ToArray(), blocks));
        }
        var (best, verdict) = Pick(rows, g.Name);
        var sets = rows.Where(r => r.Ips.Length > 0 && !r.Blocks).Select(r => string.Join(",", r.Ips.OrderBy(x => x))).Distinct().Count();
        var same = sets <= 1;
        var note = same
            ? $"Todos los DNS te mandan a los mismos servidores de {g.Name}: el DNS solo cambia lo que tarda en encontrarlos, no la conexión con ellos."
            : "Algunos DNS te mandan a otro servidor de entrada del juego; por eso «Conectar» cambia entre ellos.";
        note += " El ping dentro de la partida va al servidor que el juego te asigna por región y no cambia con el DNS.";
        var curRow = rows.FirstOrDefault(r => r.Current); var bestRow = rows.FirstOrDefault(r => r.Id == best);
        SaveLast(new(DateTime.UtcNow, g.Id, g.Name, curRow?.Name, Total(curRow), bestRow?.Name, Total(bestRow), best is not null, verdict));
        return new(g.Id, g.Name, rows.ToArray(), tRegions.Result, best, same, verdict, note);
    }

    static Region PingRegion(string name, string host)
    {
        var t = new List<double>(); var lost = 0; const int n = 10;
        using var ping = new Ping();
        for (var i = 0; i < n; i++)
        {
            try
            {
                var r = ping.Send(host, 1000, new byte[32]);
                if (r.Status == IPStatus.Success) t.Add(r.RoundtripTime); else lost++;
            }
            catch { lost++; }
            Thread.Sleep(60);
        }
        return new(name, Median(t), lost, n);
    }

    public static string SelfTest()
    {
        var sb = new StringBuilder();
        void Ck(bool ok, string what) => sb.AppendLine((ok ? "OK   " : "FAIL ") + what);
        // respuesta real: pregunta por a.b, un CNAME comprimido y dos A
        var q = Net.DnsQuery(0x1234, "a.b");
        var r = new List<byte>(q);
        r[2] = 0x81; r[3] = 0x80; r[7] = 3;
        r.AddRange([0xC0, 12, 0, 5, 0, 1, 0, 0, 0, 60, 0, 4, 1, (byte)'c', 0xC0, 14]);   // CNAME → c.b
        r.AddRange([0xC0, 12, 0, 1, 0, 1, 0, 0, 0, 60, 0, 4, 104, 16, 120, 50]);
        r.AddRange([0xC0, 12, 0, 1, 0, 1, 0, 0, 0, 60, 0, 4, 104, 16, 121, 50]);
        var arr = r.ToArray();
        var ips = AnswerIps(arr, arr.Length);
        Ck(ips.SequenceEqual(["104.16.120.50", "104.16.121.50"]), $"dns-juego: saca las IPv4 saltando el CNAME comprimido ({string.Join(" ", ips)})");
        Ck(AnswerIps(arr, 20).Count == 0 && AnswerIps([], 0).Count == 0, "dns-juego: respuesta cortada = sin IPs, sin romper");
        Ck(Blocked(["0.0.0.0"]) && Blocked(["127.0.0.1"]) && !Blocked(["104.16.120.50"]) && !Blocked([]), "dns-juego: 0.0.0.0 o IP de casa = el DNS bloquea el juego");
        Row R(string id, bool cur, double? res, double? con, bool blocks = false, int fails = 0) => new(id, id, "x", cur, res, fails, 9, con, ["1.1.1.1"], blocks);
        Ck(Pick([R("cur", true, 20, 50), R("a", false, 10, 50), R("b", false, 30, 50)], "X").Best == "a", "dns-juego: gana el que menos tarda en total");
        Ck(Pick([R("cur", true, 19, 50), R("a", false, 10, 50)], "X").Best is null, "dns-juego: el tuyo a menos de 10 ms del mejor = no cambiar");
        Ck(Pick([R("cur", true, 5, 50, blocks: true), R("a", false, 10, 50)], "X") is { Best: "a" } p1 && p1.Verdict.Contains("bloquea"), "dns-juego: si el tuyo bloquea el juego, se dice");
        Ck(Pick([R("cur", true, 20, 50), R("a", false, 1, 50, blocks: true), R("b", false, 1, 50, fails: 5)], "X").Best is null, "dns-juego: no recomienda uno que bloquea o falla");
        Ck(Pick([R("a", false, null, null)], "X").Best is null, "dns-juego: sin respuestas no se inventa un ganador");
        Ck(Pick([R("cur", true, 10, 50), R("a", false, 15, 50)], "X") is { Best: null } p2 && p2.Verdict.Contains("ya es el más rápido"), "dns-juego: si el tuyo es el más rápido se dice así, no «casi igual»");
        Ck(Games.All(g => g.Hosts.Length > 0 && g.Hosts.All(h => h.Contains('.'))) && Games.Select(g => g.Id).Distinct().Count() == Games.Length, "dns-juego: cada juego tiene direcciones y su id es único");
        return sb.ToString();
    }
}
