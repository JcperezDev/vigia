using System.Diagnostics;
using System.Net;
using System.Security.Cryptography;
using System.Text.Json;

namespace Vigia;

/// <summary>
/// Velocidad de descarga y subida. Solo corre cuando el usuario pulsa «Medir velocidad»; nunca sola ni en segundo plano.
/// Baja y sube datos de relleno (bytes al azar): no manda nada del PC ni se guarda nada. Cada fase tiene tope de tiempo
/// y de datos para no gastar de más con una línea muy rápida.
///
/// Mide contra servidores del propio proveedor cuando los hay. Los medidores de internet (Speedtest y compañía) usan un
/// servidor dentro del proveedor, a pocos milisegundos; si se mide contra uno lejano la cifra sale baja aunque la línea
/// esté perfecta, y la subida es la que más se hunde porque TCP tarda en llenar un tubo largo. Medido en la línea del
/// dueño (Claro, República Dominicana): contra Cloudflare (Atlanta, 34 ms) la subida tocaba techo en 25 Mb/s; contra los
/// servidores de Netflix dentro de Claro (Santo Domingo, pocos ms) daba 53 Mb/s, que es lo que decía Speedtest (48).
/// Por eso se piden primero los servidores cercanos a Netflix (la misma lista pública que usa fast.com, sin cuenta ni
/// clave) y Cloudflare queda como respaldo si esa lista no responde. El nombre del servidor usado se muestra al lado de
/// la cifra, porque una velocidad sin saber contra qué se midió no significa nada.
///
/// La cifra sale de lo que pasa por la conexión después del primer segundo (el arranque de TCP no cuenta).
/// No hace ping mientras mide (se quitó por orden del dueño): solo bajada y subida. Medir no cambia nada en la red.
/// </summary>
public static class NetSpeed
{
    public sealed record Result(bool Ok, double? DownMbps, double? UpMbps, long DownBytes, long UpBytes, string? Server, string? Error);
    public sealed record Live(string Phase, double? Mbps);

    const string Base = "https://speed.cloudflare.com";
    // Lista pública de servidores cercanos de Netflix (fast.com). El token es el mismo que lleva la página, no es de nadie.
    const string FastApi = "https://api.fast.com/netflix/speedtest/v2?https=true&token=YXNkZmFzZGxmbnNkYWZoYXNkZmhrYWxm&urlCount=5";
    const int DownChunk = 25_000_000;   // lo máximo que da el servidor por pedido (más devuelve 403)
    const int UpChunk = 10_000_000;
    // Con 34 ms de ida y vuelta, 3 flujos de subida se quedaban en la mitad de la línea: cada flujo espera confirmación
    // antes de seguir llenando. Con 6 el tubo se llena. Bajar de 6 vuelve a dar cifras cortas.
    const int DownStreams = 6, UpStreams = 6;
    const long DownCap = 250_000_000, UpCap = 150_000_000;
    static readonly TimeSpan PhaseTime = TimeSpan.FromSeconds(8);
    const double WarmSeconds = 1.0;
    static int busy;

    public static async Task<Result> Run(IProgress<Live>? live = null)
    {
        if (Interlocked.Exchange(ref busy, 1) == 1) return new(false, null, null, 0, 0, null, "Ya se está midiendo la velocidad.");
        try
        {
            using var handler = new SocketsHttpHandler { MaxConnectionsPerServer = 8, PooledConnectionLifetime = TimeSpan.FromMinutes(1),
                AutomaticDecompression = DecompressionMethods.None };
            using var http = new HttpClient(handler) { Timeout = Timeout.InfiniteTimeSpan };
            http.DefaultRequestHeaders.UserAgent.ParseAdd("Vigia/" + Updates.Current);

            var near = await Nearby(http);
            string? server = near?.Name;
            int turn = 0;
            // Reparte los flujos entre los servidores cercanos que haya (uno por flujo, dando la vuelta).
            string NextUrl() => near is null ? "" : near.Urls[Interlocked.Increment(ref turn) % near.Urls.Count];

            var down = await Phase("down", DownStreams, DownCap, live, async (add, ct) =>
            {
                var buf = new byte[81920];
                while (!ct.IsCancellationRequested)
                {
                    var url = near is null ? $"{Base}/__down?bytes={DownChunk}" : DownUrl(NextUrl(), DownChunk);
                    using var res = await http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, ct);
                    res.EnsureSuccessStatusCode();
                    if (server == null && res.Headers.TryGetValues("colo", out var c)) server = Colo(c.FirstOrDefault());
                    await using var s = await res.Content.ReadAsStreamAsync(ct);
                    int n;
                    while ((n = await s.ReadAsync(buf, ct)) > 0) add(n);
                }
            });
            if (down.Bytes == 0 && near is not null)
            {   // los servidores cercanos no sirvieron: se repite contra Cloudflare antes de dar error
                near = null; server = null;
                down = await Phase("down", DownStreams, DownCap, live, async (add, ct) =>
                {
                    var buf = new byte[81920];
                    while (!ct.IsCancellationRequested)
                    {
                        using var res = await http.GetAsync($"{Base}/__down?bytes={DownChunk}", HttpCompletionOption.ResponseHeadersRead, ct);
                        res.EnsureSuccessStatusCode();
                        if (server == null && res.Headers.TryGetValues("colo", out var c)) server = Colo(c.FirstOrDefault());
                        await using var s = await res.Content.ReadAsStreamAsync(ct);
                        int n;
                        while ((n = await s.ReadAsync(buf, ct)) > 0) add(n);
                    }
                });
            }
            if (down.Bytes == 0)
                return new(false, null, null, 0, 0, null, "No se pudo llegar al servidor de velocidad. Revisa la conexión o prueba más tarde.");

            var up = await Phase("up", UpStreams, UpCap, live, async (add, ct) =>
            {
                while (!ct.IsCancellationRequested)
                {
                    using var body = new Filler(UpChunk, add);
                    using var res = await http.PostAsync(near is null ? $"{Base}/__up" : NextUrl(), body, ct);
                    res.EnsureSuccessStatusCode();
                }
            });
            return new(true, down.Mbps, up.Bytes > 0 ? up.Mbps : null, down.Bytes, up.Bytes, server,
                up.Bytes > 0 ? null : "La descarga se midió, pero la subida no llegó al servidor.");
        }
        catch (Exception ex)
        {
            Debug.WriteLine("velocidad: " + ex.Message);
            return new(false, null, null, 0, 0, null, "No se pudo medir la velocidad. Revisa la conexión o prueba más tarde.");
        }
        finally
        {
            Interlocked.Exchange(ref busy, 0);
        }
    }

    sealed record PhaseResult(long Bytes, double? Mbps);

    internal sealed record Near(string Name, IReadOnlyList<string> Urls);

    /// <summary>
    /// Servidores de medición cercanos, de la lista pública de Netflix (la que usa fast.com: sin cuenta ni clave).
    /// Devuelve solo los que están en el mismo país que la línea; si no hay ninguno del país, devuelve null y se mide
    /// contra Cloudflare. Nunca se manda nada del PC: solo se piden las direcciones donde bajar y subir relleno.
    /// </summary>
    internal static async Task<Near?> Nearby(HttpClient http)
    {
        try
        {
            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(6));
            var json = await http.GetStringAsync(FastApi, cts.Token);
            using var doc = JsonDocument.Parse(json);
            if (!doc.RootElement.TryGetProperty("targets", out var tg) || tg.ValueKind != JsonValueKind.Array) return null;
            string? pais = null, ciudad = null;
            var urls = new List<string>();
            foreach (var t in tg.EnumerateArray())
            {
                if (!t.TryGetProperty("url", out var u) || u.GetString() is not { Length: > 0 } url) continue;
                var loc = t.TryGetProperty("location", out var l) ? l : default;
                var c = loc.ValueKind == JsonValueKind.Object && loc.TryGetProperty("country", out var cc) ? cc.GetString() : null;
                if (c is null) continue;
                pais ??= c;
                if (c != pais) continue;   // la lista viene de cerca a lejos: en cuanto cambia el país, se corta
                ciudad ??= loc.TryGetProperty("city", out var ci) ? ci.GetString() : null;
                urls.Add(url);
            }
            if (urls.Count == 0 || pais is null) return null;
            var quien = Provider(urls[0]);
            var donde = string.IsNullOrEmpty(ciudad) ? pais : $"{ciudad}, {pais}";
            return new(quien is null ? donde : $"{quien} · {donde}", urls);
        }
        catch (Exception ex)
        {
            Debug.WriteLine("velocidad-cercanos: " + ex.Message);
            return null;
        }
    }

    /// <summary>Nombre del proveedor sacado del nombre del servidor, para decirle al usuario contra qué se midió.</summary>
    internal static string? Provider(string url)
    {
        var host = Uri.TryCreate(url, UriKind.Absolute, out var u) ? u.Host : url;
        var p = host.Split('.').FirstOrDefault()?.Split('-') ?? [];
        // ipv4-c001-jbq001-claro-codetel-isp -> «claro»; los que acaban en «-ix» son puntos neutros, no proveedores
        var nombre = p.Skip(3).FirstOrDefault(x => x.Length > 2 && x != "isp" && x != "ix" && !x.All(char.IsDigit));
        return nombre is null ? null : char.ToUpperInvariant(nombre[0]) + nombre[1..];
    }

    /// <summary>Pide un trozo de ese tamaño al servidor cercano (su dirección lleva ya los permisos en la consulta).</summary>
    internal static string DownUrl(string url, int bytes)
    {
        var i = url.IndexOf('?');
        return i < 0 ? $"{url}/range/0-{bytes - 1}" : $"{url[..i]}/range/0-{bytes - 1}{url[i..]}";
    }

    /// <summary>«MIA» a secas no dice nada: se muestra como el sitio de Cloudflare que atendió.</summary>
    internal static string? Colo(string? colo) => string.IsNullOrWhiteSpace(colo) ? null : $"Cloudflare · {colo.Trim()}";

    /// <summary>Varios flujos a la vez hasta el tope de tiempo o de datos; cuenta los bytes cada 250 ms.</summary>
    static async Task<PhaseResult> Phase(string name, int streams, long cap, IProgress<Live>? live,
        Func<Action<int>, CancellationToken, Task> worker)
    {
        long bytes = 0;
        using var cts = new CancellationTokenSource(PhaseTime);
        var sw = Stopwatch.StartNew();
        var samples = new List<(double T, long B)> { (0, 0) };
        live?.Report(new(name, null));
        void Add(int n) { if (Interlocked.Add(ref bytes, n) >= cap) cts.Cancel(); }
        var tasks = Enumerable.Range(0, streams).Select(_ => Task.Run(async () =>
        {
            try { await worker(Add, cts.Token); }
            catch (OperationCanceledException) { }
            catch (Exception ex) { if (!cts.IsCancellationRequested) Debug.WriteLine($"velocidad {name}: {ex.Message}"); }
        })).ToArray();
        var all = Task.WhenAll(tasks);
        while (!all.IsCompleted)
        {
            await Task.WhenAny(all, Task.Delay(250));
            samples.Add((sw.Elapsed.TotalSeconds, Interlocked.Read(ref bytes)));
            live?.Report(new(name, Rate(samples, WarmSeconds)));
        }
        cts.Cancel();
        return new(Interlocked.Read(ref bytes), Rate(samples, WarmSeconds));
    }

    /// <summary>Tramo estable que se busca dentro de la fase, en segundos.</summary>
    const double WindowSeconds = 3.0;

    /// <summary>
    /// Mb/s a partir de muestras (segundos, bytes acumulados): lo que pasó después del arranque dividido por ese tiempo.
    /// Si la fase fue corta (línea muy rápida que llegó al tope), el arranque que se descarta es solo el 30 % del total.
    ///
    /// Cuando hay fase de sobra, la cifra sale del mejor tramo seguido de 3 s en vez del promedio de toda la fase. El
    /// promedio castiga la línea por cosas que no son la línea: lo que tarda en arrancar cada flujo, el hueco cuando un
    /// flujo termina su trozo y pide otro, y un bache de un segundo del servidor. Medido en la línea del dueño, con
    /// promedio la misma línea daba entre 34 y 50 Mb/s de subida según la corrida; eso no es medir, es sortear. El tramo
    /// de 3 s es lo que la línea sostiene de verdad, y es lo que miran los medidores de internet.
    /// </summary>
    public static double? Rate(IReadOnlyList<(double T, long B)> s, double warm)
    {
        if (s.Count < 2) return null;
        var end = s[^1];
        if (end.T <= 0 || end.B <= 0) return null;
        var w = Math.Min(warm, end.T * 0.3);
        var start = s.LastOrDefault(x => x.T <= w);
        var dt = end.T - start.T;
        if (dt < 0.2) return null;
        var media = (end.B - start.B) * 8 / dt / 1e6;
        return Math.Max(media, Window(s, w) ?? 0);
    }

    /// <summary>
    /// El mejor tramo seguido de 3 s después del arranque, en Mb/s. Null si la fase no llegó a durar tanto: entonces
    /// manda el promedio, que es lo único que hay.
    /// </summary>
    static double? Window(IReadOnlyList<(double T, long B)> s, double warm)
    {
        double mejor = 0;
        for (int i = 0; i < s.Count; i++)
        {
            if (s[i].T < warm) continue;
            for (int j = i + 1; j < s.Count; j++)
            {
                var dt = s[j].T - s[i].T;
                if (dt < WindowSeconds) continue;
                mejor = Math.Max(mejor, (s[j].B - s[i].B) * 8 / dt / 1e6);
                break;   // el primer tramo que llega a 3 s; alargarlo solo mete baches
            }
        }
        return mejor > 0 ? mejor : null;
    }

    /// <summary>Cuerpo de subida: bytes al azar (no se comprimen) escritos en bloques y contados al salir.</summary>
    sealed class Filler(int length, Action<int> sent) : HttpContent
    {
        static readonly byte[] Block = RandomNumberGenerator.GetBytes(64 * 1024);
        protected override async Task SerializeToStreamAsync(Stream stream, TransportContext? context, CancellationToken ct)
        {
            for (int left = length; left > 0;)
            {
                int n = Math.Min(left, Block.Length);
                await stream.WriteAsync(Block.AsMemory(0, n), ct);
                sent(n); left -= n;
            }
        }
        protected override Task SerializeToStreamAsync(Stream stream, TransportContext? context) =>
            SerializeToStreamAsync(stream, context, CancellationToken.None);
        protected override bool TryComputeLength(out long len) { len = length; return true; }
    }

    public static string SelfTest()
    {
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        // 1 s de arranque lento (1 MB) y luego 12,5 MB/s durante 4 s = 100 Mb/s
        var s = new List<(double, long)> { (0, 0), (0.5, 300_000), (1.0, 1_000_000), (3.0, 26_000_000), (5.0, 51_000_000) };
        var r = Rate(s, 1.0);
        Check(r is > 99.9 and < 100.1, $"velocidad: el primer segundo no cuenta ({r:0.0} Mb/s, se esperaban 100)");
        // línea muy rápida que llega al tope en 1 s: descarta solo el 30 % del principio
        var f = Rate(new List<(double, long)> { (0, 0), (0.25, 10_000_000), (0.5, 40_000_000), (0.75, 70_000_000), (1.0, 100_000_000) }, 1.0);
        Check(f is > 900 and < 1000, $"velocidad: fase corta sigue dando cifra ({f:0} Mb/s)");
        Check(Rate(new List<(double, long)> { (0, 0) }, 1.0) == null && Rate(new List<(double, long)> { (0, 0), (8, 0) }, 1.0) == null,
            "velocidad: sin datos no inventa cifra");
        // 100 Mb/s sostenidos con un bache de un segundo en medio: la cifra es lo que la línea sostiene, no el promedio
        var bache = new List<(double, long)> { (0, 0), (1.0, 1_000_000), (2.0, 13_500_000), (3.0, 26_000_000), (4.0, 38_500_000),
            (5.0, 39_000_000), (6.0, 51_500_000), (7.0, 64_000_000), (8.0, 76_500_000) };
        var b = Rate(bache, 1.0);
        Check(b is > 95 and < 105, $"velocidad: un bache de un segundo no hunde la cifra ({b:0.0} Mb/s, la línea sostiene 100)");
        var prom = (bache[^1].Item2 - 1_000_000) * 8 / 7.0 / 1e6;
        Check(b > prom, $"velocidad: el mejor tramo manda sobre el promedio ({b:0.0} > {prom:0.0} Mb/s)");
        // una línea que de verdad va a 50 no se infla a 100 por mirar tramos
        var lenta = new List<(double, long)> { (0, 0), (1.0, 500_000), (2.0, 6_750_000), (3.0, 13_000_000), (4.0, 19_250_000),
            (5.0, 25_500_000), (6.0, 31_750_000), (7.0, 38_000_000), (8.0, 44_250_000) };
        var l = Rate(lenta, 1.0);
        Check(l is > 48 and < 52, $"velocidad: mirar tramos no infla una línea de 50 ({l:0.0} Mb/s)");
        Check(Window(new List<(double, long)> { (0, 0), (1.0, 1_000_000), (2.0, 13_500_000) }, 1.0) is null,
            "velocidad: sin 3 s de muestras no hay tramo y manda el promedio");
        Check(DownCap <= 250_000_000 && UpCap <= 150_000_000 && PhaseTime <= TimeSpan.FromSeconds(10),
            "velocidad: topes de datos (250 MB bajada, 150 MB subida) y de tiempo (8 s por fase)");
        Check((PhaseTime + PhaseTime).TotalSeconds <= 18, "velocidad: tarda unos 16 s (bajada y subida)");
        // Con 34 ms de ida y vuelta, 3 flujos de subida daban la mitad de la línea del dueño (25 de 48 Mb/s).
        Check(UpStreams >= 6 && DownStreams >= 6, $"velocidad: flujos suficientes para llenar la línea ({DownStreams} bajada, {UpStreams} subida)");
        Check(Provider("https://ipv4-c001-jbq001-claro-codetel-isp.1.oca.nflxvideo.net/speedtest?x=1") == "Claro",
            "velocidad: del nombre del servidor sale el proveedor (Claro)");
        Check(Provider("https://ipv4-c114-mia006-ix.1.oca.nflxvideo.net/speedtest") is null,
            "velocidad: un punto neutro («-ix») no se hace pasar por proveedor");
        Check(DownUrl("https://x.net/speedtest?p=abc", 25_000_000) == "https://x.net/speedtest/range/0-24999999?p=abc",
            "velocidad: el trozo se pide sin perder los permisos de la dirección");
        Check(DownUrl("https://x.net/speedtest", 1_000) == "https://x.net/speedtest/range/0-999", "velocidad: dirección sin consulta también vale");
        Check(Colo("MIA") == "Cloudflare · MIA" && Colo(" ") is null, "velocidad: se dice contra qué servidor se midió");
        Check(typeof(Result).GetProperty("Lat") is null && typeof(NetSpeed).GetNestedType("Pinger", System.Reflection.BindingFlags.NonPublic) is null,
            "velocidad: no hace ping mientras mide (se quitó: ni medición ni dato en el resultado)");
        return string.Join(Environment.NewLine, log);
    }
}
