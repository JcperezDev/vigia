using System.Diagnostics;
using System.Text.Json;

namespace Vigia;

/// <summary>Open: la pidió el clic en el aviso de Windows; la interfaz abre Novedades aunque ya la hubiera enseñado.</summary>
/// <param name="News">novedades.json de la versión nueva (título y cambios en cada idioma), si la release lo trae.</param>
public record UpdateInfo(string Current, string? Latest, bool Available, string? Notes, bool PuenteFound, string? Error, long? Size = null, bool Open = false, string? News = null);

/// <summary>
/// Mira si hay una versión nueva en JcperezDev/vigia. Vigia solo pregunta; quien descarga, comprueba la firma
/// e instala es Puente. Instalada con el Puente nuevo, Vigia vive en %ProgramFiles%\Vigia\versiones\x.y.z y Puente
/// en %ProgramFiles%\Vigia\Puente.exe (solo administradores lo cambian). La instalación vieja usaba
/// %LOCALAPPDATA%\Programs\Vigia-Puente\Puente.exe.
/// </summary>
public static class Updates
{
    const string Api = "https://api.github.com/repos/JcperezDev/vigia/releases/latest";

    /// <summary>%ProgramFiles%\Vigia si este Vigia.exe corre desde ahí (versiones\x.y.z); si no, null.</summary>
    public static string? InstallRoot
    {
        get
        {
            var root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Vigia");
            var me = Path.GetFullPath(AppContext.BaseDirectory).TrimEnd('\\');
            var parent = Path.GetDirectoryName(me);
            return parent is not null && Path.GetFileName(parent).Equals("versiones", StringComparison.OrdinalIgnoreCase)
                && string.Equals(Path.GetDirectoryName(parent), root, StringComparison.OrdinalIgnoreCase) ? root : null;
        }
    }

    /// <summary>¿Corre desde la instalación vieja de %LOCALAPPDATA%\Programs\Vigia?</summary>
    public static bool Legacy => InstallRoot is null && string.Equals(Path.GetFullPath(AppContext.BaseDirectory).TrimEnd('\\'),
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Vigia"), StringComparison.OrdinalIgnoreCase);

    static readonly string LegacyPuente = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Vigia-Puente", "Puente.exe");
    /// <summary>
    /// ¿Es una instalación real (la nueva en Program Files o la vieja en Programs)? Una copia compilada en otra carpeta
    /// (repo, pruebas) no toca el inicio de Windows ni deshace ajustes por su cuenta: eso solo lo hace la Vigia instalada.
    /// </summary>
    public static bool Installed => InstallRoot is not null || Legacy;
    /// <summary>El instalador de la carpeta: Vigia-Setup.exe desde Puente 2.0.11; Puente.exe si aún es uno de antes.</summary>
    public static string PuentePath => InstallRoot is { } r
        ? (Path.Combine(r, "Vigia-Setup.exe") is var now && (File.Exists(now) || !File.Exists(Path.Combine(r, "Puente.exe"))) ? now : Path.Combine(r, "Puente.exe"))
        : LegacyPuente;
    /// <summary>Con la instalación nueva, Puente está en la carpeta protegida y no se baja ni se reemplaza desde Vigia.</summary>
    public static bool Protected => InstallRoot is { } r
        && ProtectedBy(InstallTrust.Problem(r, TrustMaxFiles), VigiaStartup.StartupPolicy.ProtectionProblem(r));

    /// <summary>La carpeta cuenta como protegida solo si pasan las dos revisiones: la de Vigia y la del instalador.
    /// Con una sola, Vigia abría el instalador instalado y este abortaba con «unsafe-install-acl» en cada intento.</summary>
    internal static bool ProtectedBy(string? trustProblem, string? policyProblem) => trustProblem is null && policyProblem is null;
    /// <summary>Tope de archivos al revisar la carpeta de Archivos de programa. Una versión ya trae unos 350 y conviven dos
    /// o tres: con el tope viejo (200) la 0.21.0 se daba por «sin proteger» e intentaba bajar Puente donde no puede escribir.</summary>
    internal const int TrustMaxFiles = 20000;

    /// <summary>
    /// Puente abre la versión nueva así antes de activarla: tienen que estar la interfaz, las traducciones y los
    /// catálogos, y la carpeta tiene que estar protegida si es la de Archivos de programa. 0 = bien.
    /// </summary>
    public static int InstallCheck()
    {
        try
        {
            var ui = Path.Combine(AppContext.BaseDirectory, "wwwroot");
            if (!File.Exists(Path.Combine(ui, "index.html")) || !File.Exists(Path.Combine(ui, "app.js"))) return 10;
            // el español es el idioma base (los textos de la interfaz): no tiene archivo propio, solo los otros cuatro
            foreach (var l in new[] { "en", "pt", "fr", "de" })
                if (!File.Exists(Path.Combine(ui, "i18n", l + ".json"))) return 11;
            if (Tweaks.List().Count == 0) return 12;
            if (AppCatalog.Catalog is null) return 13;
            if (InstallRoot is { } r && InstallTrust.Problem(AppContext.BaseDirectory, 2000) is not null) return 14;
            return 0;
        }
        catch { return 1; }
    }

    public static Version Current
    {
        get
        {
            var v = typeof(Updates).Assembly.GetName().Version ?? new Version(0, 0, 0);
            return new Version(v.Major, v.Minor, Math.Max(v.Build, 0));
        }
    }

    /// <summary>Lo que ve el usuario cuando falla la red: nunca el texto técnico de Windows (va al log de .NET, no a la pantalla).</summary>
    public static string Friendly(Exception e)
    {
        // con internet bien, GitHub corta a las 60 consultas por hora desde una misma conexión: antes salía «no hay conexión»
        for (Exception? x = e; x is not null; x = x.InnerException)
            if (x is HttpRequestException { StatusCode: System.Net.HttpStatusCode.Forbidden or System.Net.HttpStatusCode.TooManyRequests })
                return "GitHub pidió esperar un rato (muchas consultas seguidas); vuelve a probar en unos minutos";
        for (Exception? x = e; x is not null; x = x.InnerException)
            if (x is HttpRequestException or System.Net.Sockets.SocketException or TimeoutException or TaskCanceledException or IOException)
                return "no hay conexión con GitHub ahora mismo";
        return e.Message;
    }

    /// <summary>Vigia Dev (Canal.Dev) no busca ni instala versiones: se reemplaza compilando otra vez (tools/dev.sh).</summary>
    public static bool UpdatesAllowed => !Canal.Dev;

    /// <summary>Solo Vigia Dev: VIGIA_TEST_UPDATE_TAG=v9.9.9 finge que GitHub tiene esa versión, sin red, para probar el aviso.
    /// En Vigia (la pública) no existe: nadie puede hacerle creer que hay versión nueva con una variable.</summary>
    internal static string? TestTag => Canal.Dev && Environment.GetEnvironmentVariable("VIGIA_TEST_UPDATE_TAG") is { Length: > 0 } t ? t : null;

    /// <summary>Aviso de Windows (como Bitwarden): hay versión nueva, no la estás viendo en la ventana y en esta sesión
    /// no se avisó de esa versión. Con un error de red no se avisa de nada.</summary>
    internal static bool ShouldNotify(UpdateInfo u, bool userSees, string? notified) =>
        u.Available && u.Error is null && u.Latest is { Length: > 0 } v && !userSees && v != notified;

    public static UpdateInfo DevInfo() => new(Current.ToString(), null, false, null, false,
        "Esta es la Vigia de pruebas: no se actualiza sola. Se cambia compilando otra vez en el PC de desarrollo.");

    public static async Task<UpdateInfo> CheckAsync()
    {
        if (TestTag is string tt) return FromTag(Current.ToString(), tt, "(prueba)", null);
        var first = await CheckOnceAsync(1);
        if (first.Error is null) return first;
        await Task.Delay(3000);   // un corte de un segundo no debería verse: se mira otra vez antes de avisar
        var second = await CheckOnceAsync(2);
        if (second.Error is not null) UiMessage.Note($"actualizaciones: no se pudo mirar ({second.Error})");
        return second;
    }

    /// <summary>Lee «v1.2.3», «1.2.3», «1.2», «1.2.3-beta» o «1.2.3-rc.1». Devuelve false si no tiene esa forma (sin excepción).
    /// pre = true si trae sufijo de prueba. No usa la versión del ensamblado (4 números) para nada de esto.</summary>
    internal static bool TryParseTag(string? tag, out Version v, out bool pre)
    {
        v = new Version(0, 0, 0); pre = false;
        var m = System.Text.RegularExpressions.Regex.Match(tag?.Trim() ?? "", @"^[vV]?(\d{1,5})\.(\d{1,5})(?:\.(\d{1,5}))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$");
        if (!m.Success) return false;
        v = new Version(int.Parse(m.Groups[1].Value), int.Parse(m.Groups[2].Value), m.Groups[3].Success ? int.Parse(m.Groups[3].Value) : 0);
        pre = m.Groups[4].Success;
        return true;
    }

    public static string SelfTest()
    {
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        Check(TryParseTag("v1.2.3", out var a, out var p1) && a == new Version(1, 2, 3) && !p1, "v1.2.3");
        Check(TryParseTag("1.2.3", out var b, out var p2) && b == new Version(1, 2, 3) && !p2, "1.2.3");
        Check(TryParseTag("0.20", out var c, out _) && c == new Version(0, 20, 0), "0.20 = 0.20.0");
        Check(TryParseTag("1.2.3-beta", out var d, out var p3) && d == new Version(1, 2, 3) && p3, "1.2.3-beta es de prueba");
        Check(TryParseTag("1.2.3-rc.1", out _, out var p4) && p4, "1.2.3-rc.1 es de prueba");
        Check(!TryParseTag("latest", out _, out _) && !TryParseTag("", out _, out _) && !TryParseTag(null, out _, out _) && !TryParseTag("1.2.3.4.5", out _, out _), "versiones raras se rechazan sin excepción");
        Check(TryParseTag("0.20.18", out var n, out _) && TryParseTag("0.20.9", out var o, out _) && n > o, "0.20.18 > 0.20.9 (no por texto)");
        // «se bugueó buscando»: con 403 de la API salía «no hay conexión»; ahora lo dice y mira la página pública
        Check(Friendly(new HttpRequestException("x", null, System.Net.HttpStatusCode.Forbidden)).Contains("esperar"), "límite de GitHub (403) no se llama «sin conexión»");
        Check(Friendly(new HttpRequestException("x")).Contains("conexión"), "sin red sigue diciendo «sin conexión»");
        // «no hay nada en los registros»: el fallo deja en ui.log el tipo, el código y el cupo de GitHub
        Check(Tech(new HttpRequestException("x", new System.Net.Sockets.SocketException(11001))).Contains("SocketException HostNotFound"),
            "el registro dice la causa real de un fallo de red (no solo «sin conexión»)");
        Check(Tech(new HttpRequestException("x", null, System.Net.HttpStatusCode.Forbidden)).Contains("HTTP 403"), "el registro dice el código HTTP");
        Check(Tech(new TaskCanceledException("t")).Contains("tiempo agotado"), "el registro distingue un tiempo agotado");
        {
            using var r = new HttpResponseMessage(System.Net.HttpStatusCode.Forbidden);
            r.Headers.TryAddWithoutValidation("X-RateLimit-Remaining", "0"); r.Headers.TryAddWithoutValidation("X-RateLimit-Limit", "60");
            r.Headers.TryAddWithoutValidation("X-RateLimit-Reset", "1793736000");
            var ans = Answer(r);
            Check(ans.Contains("HTTP 403") && ans.Contains("quedan 0/60") && ans.Contains("se renueva"), "el registro anota el cupo que queda en GitHub (" + ans + ")");
        }
        Check(TagFromLocation("https://github.com/JcperezDev/vigia/releases/tag/v0.21.12") == "v0.21.12", "página pública: lee la versión de la redirección");
        Check(TagFromLocation("https://evil.example/JcperezDev/vigia/releases/tag/v9.9.9") is null && TagFromLocation(null) is null
            && TagFromLocation("https://github.com/JcperezDev/vigia/releases") is null, "página pública: otra dirección no cuenta");
        // la misma comprobación que hace Puente antes de activar una versión, sobre esta compilación de verdad
        { var ic = InstallCheck(); Check(ic == 0, "--install-check de esta compilación = 0 (devolvió " + ic + ")"); }
        // Puente: la firma se comprueba sobre bytes en memoria; nada sin firma válida, vacío o gigante
        var fake = System.Text.Encoding.UTF8.GetBytes("MZ no es Puente");
        Check(!PuenteSigOk(fake, ""), "Puente sin firma: no");
        Check(!PuenteSigOk(fake, "esto no es base64!"), "Puente con firma rota: no");
        Check(!PuenteSigOk(fake, Convert.ToBase64String(new byte[64])), "Puente con firma de otra cosa: no");
        Check(!PuenteSigOk([], Convert.ToBase64String(new byte[64])), "Puente vacío: no");
        Check(!PuenteSigOk(new byte[MaxPuenteBytes + 1], Convert.ToBase64String(new byte[64])), "Puente demasiado grande: no");
        // la carpeta de Archivos de programa guarda la versión actual y la anterior: el tope de la revisión tiene que cubrirlas de sobra
        var appFiles = Directory.EnumerateFileSystemEntries(AppContext.BaseDirectory, "*", SearchOption.AllDirectories).Count();
        Check(TrustMaxFiles >= 4 * appFiles, $"la revisión de la carpeta protegida cubre varias versiones ({appFiles} archivos por versión, tope {TrustMaxFiles})");
        // «Actualizar» nunca escribe en Archivos de programa: o abre el Puente protegido o baja uno a una carpeta temporal
        Check(PuentePlan(true, true, true, false) == "instalado", "carpeta protegida y con Puente: se abre ese Puente, no se baja nada");
        Check(PuentePlan(true, false, true, false) == "temporal" && PuentePlan(true, true, false, false) == "temporal",
            "carpeta sin proteger (o sin Puente): Puente se baja a una carpeta temporal y él la repara");
        Check(PuentePlan(false, false, false, true) == "antiguo" && PuentePlan(false, false, false, false) == "local", "instalación vieja y copias sueltas: como antes");
        // Vigia y el instalador deciden con la misma regla: si el instalador va a rechazar la carpeta, no se abre el instalado
        Check(ProtectedBy(null, null), "carpeta protegida: lo es si la revisión de Vigia y la del instalador dan bien");
        Check(!ProtectedBy(null, "unsafe-ancestor-acl C:\\ | owner X") && !ProtectedBy("dueño X", null),
            "carpeta protegida: si una de las dos revisiones falla no lo es, y se baja el instalador nuevo");
        Check(InProgramFiles(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Vigia", "Puente.exe.nuevo"))
            && !InProgramFiles(Path.Combine(Path.GetTempPath(), "Vigia-Puente-x", "Puente.exe")), "se distingue Archivos de programa de la carpeta temporal");
        if (!Elevation.IsAdmin)
        {
            var pf = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Vigia-prueba-" + Guid.NewGuid().ToString("N"), "Puente.exe");
            var r = EnsurePuenteAsync(pf, fresh: true).GetAwaiter().GetResult();
            Check(r is not null && !File.Exists(pf) && !File.Exists(pf + ".nuevo") && !Directory.Exists(Path.GetDirectoryName(pf)),
                "sin administrador no se intenta escribir Puente en Archivos de programa (nada de «acceso denegado»)");
        }
        using (var k = System.Security.Cryptography.ECDsa.Create(System.Security.Cryptography.ECCurve.NamedCurves.nistP256))
        {   // clave de usar y tirar, solo para ver que una firma buena sí pasa y que cambiar un byte la rompe
            var pub = Convert.ToBase64String(k.ExportSubjectPublicKeyInfo());
            var good = Convert.ToBase64String(k.SignData(fake, System.Security.Cryptography.HashAlgorithmName.SHA256));
            Check(PuenteSigOk(fake, good, [pub]), "Puente con firma buena: sí");
            var bad = (byte[])fake.Clone(); bad[^1] ^= 1;
            Check(!PuenteSigOk(bad, good, [pub]), "Puente con un byte cambiado: no");
            Check(!PuenteSigOk(fake, good), "firma de otra clave contra la clave de Vigia: no");
            Check(PuenteSigOk(fake, good, [PublicKey, pub]), "relevo de clave: con la vieja y la nueva de confianza, una firma de la nueva pasa");
            Check(!PuenteSigOk(fake, good, [PublicKey]), "sin la clave nueva en la lista, esa misma firma no pasa");
            // claves de relevo: puede no haber ninguna; si las hay, cada una es una clave pública P-256 de verdad y no
            // repite la actual (tools/signing/preparar-relevo.js las pone igual aquí y en Puente)
            Check(NextKeys.All(n => n != PublicKey && (ValidP256(n) || Ed25519Firma.IsEd25519Spki(n))) && NextKeys.Distinct().Count() == NextKeys.Length,
                NextKeys.Length == 0 ? "esta versión no trae claves de relevo (no hay rotación en curso)"
                                     : $"claves de relevo válidas ({NextKeys.Length}), distintas de la actual");
            Check(!ValidP256("no-es-una-clave") && ValidP256(pub), "una clave de relevo mal pegada se detecta");
        }
        {
            UpdateInfo nueva = new("2.0.10", "2.0.11", true, null, true, null);
            Check(ShouldNotify(nueva, userSees: false, notified: null), "aviso al iniciar: versión nueva y Vigia en la bandeja: avisa");
            Check(!ShouldNotify(nueva, userSees: true, notified: null), "aviso al iniciar: con la ventana delante no avisa (sale en Novedades)");
            Check(!ShouldNotify(nueva, userSees: false, notified: "2.0.11"), "aviso al iniciar: de la misma versión, una vez por sesión");
            Check(ShouldNotify(nueva with { Latest = "2.0.12" }, userSees: false, notified: "2.0.11"), "aviso al iniciar: sale otra versión: vuelve a avisar");
            Check(!ShouldNotify(nueva with { Available = false }, userSees: false, notified: null), "aviso al iniciar: al día: no avisa");
            Check(!ShouldNotify(nueva with { Error = "sin red" }, userSees: false, notified: null), "aviso al iniciar: sin red: no avisa");
            Check(Canal.Dev || TestTag is null, "aviso al iniciar: en Vigia la variable de prueba no hace nada");
            Check(NewsUrlOk("https://github.com/JcperezDev/vigia/releases/download/v0.21.26/novedades.json"), "novedades: se baja de las releases de Vigia");
            Check(!NewsUrlOk("http://github.com/JcperezDev/vigia/releases/download/v0.21.26/novedades.json")
                && !NewsUrlOk("https://example.com/JcperezDev/vigia/releases/download/v1/novedades.json")
                && !NewsUrlOk("https://github.com/otro/vigia/releases/download/v1/novedades.json"), "novedades: ni sin https, ni de otro sitio, ni de otro repo");
        }
        return string.Join(Environment.NewLine, log);
    }

    static async Task<UpdateInfo> CheckOnceAsync(int attempt)
    {
        var cur = Current.ToString();
        var sw = System.Diagnostics.Stopwatch.StartNew();
        string? answer = null;   // lo que contestó GitHub (código y cupo), para el registro si algo falla
        try
        {
            using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(20) };
            http.DefaultRequestHeaders.UserAgent.ParseAdd("Vigia/" + cur);
            http.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");
            using var res = await http.GetAsync(Api);
            answer = Answer(res);
            if (res.StatusCode == System.Net.HttpStatusCode.NotFound) return new(cur, null, false, null, File.Exists(PuentePath), null);
            if (res.StatusCode is System.Net.HttpStatusCode.Forbidden or System.Net.HttpStatusCode.TooManyRequests
                && await TagFromPageAsync() is string ptag)   // límite de la API: la página pública dice igual cuál es la última
            {
                UiMessage.Note($"actualizaciones: la API contestó {answer}; la versión ({ptag}) se leyó de la página pública");
                return FromTag(cur, ptag, null, null);
            }
            res.EnsureSuccessStatusCode();
            using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
            var tag = doc.RootElement.TryGetProperty("tag_name", out var tn) ? tn.GetString() ?? "" : "";
            var pre = doc.RootElement.TryGetProperty("prerelease", out var pr) && pr.ValueKind == JsonValueKind.True;
            var notes = doc.RootElement.TryGetProperty("body", out var b) ? b.GetString() : null;
            // versión con forma rara o de prueba (-beta, -rc.1): en el canal estable no se ofrece
            if (!TryParseTag(tag, out var latest, out var tagPre) || pre || tagPre)
                return new(cur, null, false, null, File.Exists(PuentePath), null);
            long? size = null;   // lo que baja Puente: el zip de la app
            string? newsUrl = null;   // novedades.json: lo nuevo de esa versión en cada idioma (desde 0.21.26)
            if (doc.RootElement.TryGetProperty("assets", out var assets) && assets.ValueKind == JsonValueKind.Array)
                foreach (var a in assets.EnumerateArray())
                {
                    if (a.TryGetProperty("name", out var n) && n.GetString() is string nm && nm.EndsWith("-win-x64.zip", StringComparison.OrdinalIgnoreCase)
                        && a.TryGetProperty("size", out var sz) && sz.TryGetInt64(out var bytes)) size ??= bytes;
                    if (a.TryGetProperty("name", out var n2) && n2.GetString() == "novedades.json"
                        && a.TryGetProperty("browser_download_url", out var du) && du.GetString() is string u && NewsUrlOk(u)) newsUrl = u;
                }
            var info = FromTag(cur, tag, notes, size);
            return info.Available && newsUrl is not null ? info with { News = await NewsAsync(http, newsUrl) } : info;
        }
        catch (Exception e)
        {
            // la pantalla dice algo corto; aquí queda la causa real (antes no quedaba nada y no se podía saber qué pasó)
            UiMessage.Note($"actualizaciones: intento {attempt} falló a los {sw.ElapsedMilliseconds} ms: {Tech(e)}" + (answer is null ? "" : $" · GitHub contestó {answer}"));
            return new(cur, null, false, null, File.Exists(PuentePath), Friendly(e));
        }
    }

    /// <summary>Solo se baja de las releases de GitHub del repo público.</summary>
    internal static bool NewsUrlOk(string u) =>
        Uri.TryCreate(u, UriKind.Absolute, out var x) && x.Scheme == Uri.UriSchemeHttps && x.Host == "github.com"
        && x.AbsolutePath.StartsWith("/JcperezDev/vigia/releases/download/", StringComparison.OrdinalIgnoreCase);

    /// <summary>
    /// Lo nuevo de la versión que se ofrece, en cada idioma, para que Novedades no salga en español con la app en otro.
    /// Solo texto (la pantalla lo pinta como texto). Si falla o no es JSON, Novedades usa las notas de la release, como antes.
    /// </summary>
    static async Task<string?> NewsAsync(HttpClient http, string url)
    {
        try
        {
            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(8));
            using var res = await http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, cts.Token);
            if (!res.IsSuccessStatusCode || res.Content.Headers.ContentLength is > 256 * 1024) return null;
            var s = await res.Content.ReadAsStringAsync(cts.Token);
            if (s.Length > 256 * 1024) return null;
            using var d = JsonDocument.Parse(s);
            return d.RootElement.ValueKind == JsonValueKind.Object ? s : null;
        }
        catch (Exception e) { UiMessage.Note("actualizaciones: novedades.json no se pudo leer: " + Tech(e)); return null; }
    }

    /// <summary>Código HTTP y cupo que queda (GitHub da 60 consultas por hora sin cuenta). Sin datos personales.</summary>
    internal static string Answer(HttpResponseMessage res)
    {
        string? H(string n) => res.Headers.TryGetValues(n, out var v) ? v.FirstOrDefault() : null;
        var s = $"HTTP {(int)res.StatusCode}";
        if (H("X-RateLimit-Remaining") is { } left) s += $", quedan {left}/{H("X-RateLimit-Limit") ?? "?"} consultas";
        if (H("X-RateLimit-Reset") is { } r && long.TryParse(r, out var unix))
            s += $", se renueva a las {DateTimeOffset.FromUnixTimeSeconds(unix).ToLocalTime():HH:mm}";
        if (res.Headers.RetryAfter?.Delta is { } ra) s += $", pide esperar {(int)ra.TotalSeconds} s";
        return s;
    }

    /// <summary>La cadena de errores técnica (tipo, código y texto corto de cada nivel), solo para ui.log.</summary>
    internal static string Tech(Exception e)
    {
        var parts = new List<string>();
        for (Exception? x = e; x is not null && parts.Count < 4; x = x.InnerException)
        {
            var code = x switch
            {
                HttpRequestException { StatusCode: { } sc } => $" HTTP {(int)sc}",
                HttpRequestException h when h.HttpRequestError != HttpRequestError.Unknown => " " + h.HttpRequestError,
                System.Net.Sockets.SocketException so => " " + so.SocketErrorCode,
                TaskCanceledException => " (tiempo agotado o cancelado)",
                _ => "",
            };
            var msg = (x.Message ?? "").ReplaceLineEndings(" ");
            parts.Add($"{x.GetType().Name}{code}: {(msg.Length > 160 ? msg[..160] + "…" : msg)}");
        }
        return string.Join(" ← ", parts);
    }

    // en la carpeta vieja (la ponía un Puente anterior) se ofrece «actualizar» aunque sea la misma versión:
    // Puente la pasa a Archivos de programa sin tocar tus ajustes
    static UpdateInfo FromTag(string cur, string tag, string? notes, long? size) =>
        TryParseTag(tag, out var latest, out var pre) && !pre
            ? new(cur, latest.ToString(), latest > Current || (Legacy && latest >= Current), notes, File.Exists(PuentePath), null, size)
            : new(cur, null, false, null, File.Exists(PuentePath), null);

    const string LatestPage = "https://github.com/JcperezDev/vigia/releases/latest";

    /// <summary>Plan B cuando la API dice «espera»: la página pública redirige a …/releases/tag/vX.Y.Z. Solo se lee esa
    /// dirección (sin seguirla); lo que baja e instala sigue siendo Puente con su firma.</summary>
    static async Task<string?> TagFromPageAsync()
    {
        try
        {
            using var h = new HttpClientHandler { AllowAutoRedirect = false };
            using var http = new HttpClient(h) { Timeout = TimeSpan.FromSeconds(15) };
            http.DefaultRequestHeaders.UserAgent.ParseAdd("Vigia/" + Current);
            using var res = await http.SendAsync(new HttpRequestMessage(HttpMethod.Head, LatestPage));
            return TagFromLocation(res.Headers.Location?.ToString());
        }
        catch { return null; }
    }

    internal static string? TagFromLocation(string? loc)
    {
        var m = System.Text.RegularExpressions.Regex.Match(loc ?? "", @"^(?:https://github\.com)?/JcperezDev/vigia/releases/tag/([^/?#]{1,40})$");
        return m.Success ? Uri.UnescapeDataString(m.Groups[1].Value) : null;
    }

    /// <summary>De dónde sale el Puente que abre «Actualizar» o «Reparar».</summary>
    /// <remarks>Vigia corre sin permisos de administrador y nunca escribe en Archivos de programa. Si la carpeta instalada
    /// está protegida se abre su Puente; si no (o no se pudo comprobar, o falta Puente), se baja uno firmado a una carpeta
    /// temporal nueva y se abre ese: pide UAC, instala o repara la carpeta y la deja protegida. Así un fallo de esta
    /// revisión nunca vuelve a dejar el botón en «acceso denegado».</remarks>
    internal static string PuentePlan(bool installRoot, bool protectedOk, bool puenteExists, bool legacy) =>
        installRoot ? (protectedOk && puenteExists ? "instalado" : "temporal") : legacy ? "antiguo" : "local";

    /// <summary>Deja listo el Puente que se va a abrir y devuelve su ruta, o el error.</summary>
    public static async Task<(string? Path, string? Error)> PreparePuenteAsync()
    {
        var plan = PuentePlan(InstallRoot is not null, Protected, File.Exists(PuentePath), Legacy);
        if (plan == "instalado") return (PuentePath, null);
        if (plan != "temporal") return await EnsurePuenteAsync(fresh: true) is string e ? (null, e) : (PuentePath, null);
        // solo la etiqueta (primera palabra): sin rutas ni nombres de cuenta
        if (InstallRoot is { } r && VigiaStartup.StartupPolicy.ProtectionProblem(r) is { } why)
            UiMessage.Note($"actualizaciones: el instalador no aceptaría la carpeta ({why.Split(' ')[0]}); se baja el instalador publicado");
        return await TempPuenteAsync();
    }

    /// <summary>Baja el Puente publicado y firmado a una carpeta temporal nueva (nunca a Archivos de programa).</summary>
    internal static async Task<(string? Path, string? Error)> TempPuenteAsync()
    {
        // las de veces anteriores sobran (si una está en uso, se queda)
        foreach (var pat in new[] { "Vigia-Puente-*", "Vigia-Setup-*" })
            try { foreach (var d in Directory.GetDirectories(Path.GetTempPath(), pat)) try { Directory.Delete(d, true); } catch { } } catch { }
        // se guarda como Vigia-Setup.exe: es el nombre que enseña el aviso de permisos de Windows
        var dest = Path.Combine(Path.GetTempPath(), "Vigia-Setup-" + Guid.NewGuid().ToString("N"), "Vigia-Setup.exe");
        if (await EnsurePuenteAsync(dest, fresh: true) is string err) return (null, err);
        // nunca un Puente más viejo que el instalado, aunque esté firmado
        if (File.Exists(PuentePath) && FileVer(dest) is { } got && FileVer(PuentePath) is { } have && got < have)
            return (null, $"El instalador publicado ({got}) es más viejo que el que tienes ({have}); no lo abrí.");
        return (dest, null);
    }

    /// <summary>Prueba real sin abrir nada: baja Puente como lo haría «Actualizar» en una carpeta sin proteger.</summary>
    internal static int TempPuenteProbe(string outFile)
    {
        var (path, err) = TempPuenteAsync().GetAwaiter().GetResult();
        var lines = new List<string> { "admin=" + Elevation.IsAdmin, "error=" + (err ?? "-"), "path=" + (path ?? "-") };
        if (path is not null)
        {
            lines.Add("pf=" + InProgramFiles(path));
            lines.Add("ver=" + FileVer(path));
            lines.Add("sha256=" + Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(File.ReadAllBytes(path))).ToLowerInvariant());
            lines.Add("nuevo=" + File.Exists(PuentePath + ".nuevo"));
            try { Directory.Delete(Path.GetDirectoryName(path)!, true); } catch { }
        }
        File.WriteAllLines(outFile, lines);
        return err is null ? 0 : 1;
    }

    /// <summary>¿Esa ruta cae dentro de Archivos de programa?</summary>
    static bool InProgramFiles(string path)
    {
        var full = Path.GetFullPath(path);
        return new[] { Environment.SpecialFolder.ProgramFiles, Environment.SpecialFolder.ProgramFilesX86 }
            .Select(Environment.GetFolderPath).Where(d => !string.IsNullOrEmpty(d))
            .Any(d => full.StartsWith(Path.GetFullPath(d).TrimEnd('\\') + "\\", StringComparison.OrdinalIgnoreCase));
    }

    const string PuenteUrl = "https://github.com/JcperezDev/vigia/releases/latest/download/Puente.exe";
    // la misma clave pública que lleva Puente: solo se instala un Puente firmado por nosotros
    const string PublicKey = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE2sn60BucOhX4a3HZt59BBg3gWbZ77dyDNEdmP0/+cFAaUg7jSEjaywk5q54fPIZKzpuUtQlsS01dcTNdbv0muA==";
    // claves de relevo, las mismas que lleva Puente (ver Puente/Program.cs): hoy vacío
    static readonly string[] NextKeys = ["MCowBQYDK2VwAyEAEkn3rbxCd87kBztyUZQePT8Sj5O8K2eCBKeVpO94Big="];

    /// <summary>Si falta Puente, lo baja de GitHub y comprueba la firma antes de dejarlo en su carpeta. Devuelve null si está listo.</summary>
    /// <param name="fresh">Para actualizar: se baja y se comprueba otra vez aunque ya exista, así nunca se abre un Puente
    /// que alguien haya cambiado en su carpeta (en la carpeta antigua de AppData cualquier programa tuyo puede escribir).</param>
    /// <remarks>La firma se comprueba sobre los bytes en memoria y a disco solo van esos mismos bytes: entre comprobar y
    /// usar no hay un archivo en %TEMP% que otro programa pueda cambiar. Con tope de tamaño para no llenar la memoria.</remarks>
    public static async Task<string?> EnsurePuenteAsync(string? dest = null, bool fresh = false)
    {
        if (dest is null && Protected) return File.Exists(PuentePath) ? null : "Falta el instalador en la carpeta de Vigia. Descarga Vigia-Setup.exe de la página de Vigia y ábrelo.";
        // en Archivos de programa solo escriben los administradores: si no quedó protegida, no se intenta (fallaría con «acceso denegado»)
        if (dest is null && InstallRoot is not null && !Elevation.IsAdmin)
            return "La carpeta de Vigia no quedó bien protegida. Descarga Vigia-Setup.exe de la página de Vigia y ábrelo para repararla.";
        dest ??= PuentePath;
        // sin administrador no se intenta escribir en Archivos de programa: fallaría con «acceso denegado»
        if (!Elevation.IsAdmin && InProgramFiles(dest)) return "Para eso hacen falta permisos de administrador: lo hace el instalador de Vigia.";
        if (!fresh && File.Exists(dest)) return null;
        var dir = Path.GetDirectoryName(dest)!;
        var tmp = dest + ".nuevo";
        try
        {
            using var http = new HttpClient { Timeout = TimeSpan.FromMinutes(5), MaxResponseContentBufferSize = MaxPuenteBytes };
            http.DefaultRequestHeaders.UserAgent.ParseAdd("Vigia/" + Current);
            byte[] exe = [];
            string sig = "";
            for (int i = 1; ; i++)   // si se corta la conexión, se intenta hasta 3 veces
            {
                try
                {
                    exe = await http.GetByteArrayAsync(PuenteUrl);
                    sig = await http.GetStringAsync(PuenteUrl + ".sig");
                    break;
                }
                catch (Exception e) when (i < 3 && Friendly(e) != e.Message) { await Task.Delay(TimeSpan.FromSeconds(3 * i)); }
            }
            if (!PuenteSigOk(exe, sig)) return "La firma del instalador no coincide: no lo instalé.";
            // nunca se cambia un Puente por uno más viejo, aunque esté firmado (una versión vieja puede tener fallos ya arreglados)
            Directory.CreateDirectory(dir);
            await File.WriteAllBytesAsync(tmp, exe);
            if (File.Exists(dest) && FileVer(tmp) is { } got && FileVer(dest) is { } have && got < have)
                return $"El instalador publicado ({got}) es más viejo que el que tienes ({have}); no lo cambié.";
            // lo que queda en disco tiene que ser exactamente lo que se comprobó
            if (!File.ReadAllBytes(tmp).AsSpan().SequenceEqual(exe)) return "El instalador cambió en disco antes de usarlo: no lo instalé.";
            File.Move(tmp, dest, true);
            return null;
        }
        catch (Exception e) { return $"No pude bajar el instalador: {Friendly(e)}"; }
        finally { try { File.Delete(tmp); } catch { } }
    }

    /// <summary>Puente pesa unos pocos MB; nada de lo que se publique debería pasar de esto.</summary>
    internal const long MaxPuenteBytes = 64L * 1024 * 1024;

    static bool ValidP256(string b64)
    {
        try
        {
            using var ec = System.Security.Cryptography.ECDsa.Create();
            ec.ImportSubjectPublicKeyInfo(Convert.FromBase64String(b64), out _);
            return ec.KeySize == 256;
        }
        catch (Exception e) when (e is FormatException or System.Security.Cryptography.CryptographicException) { return false; }
    }

    /// <param name="keys">Solo para la autocomprobación; por defecto la clave de Vigia y las de relevo.</param>
    internal static bool PuenteSigOk(byte[] exe, string sig, IReadOnlyList<string>? keys = null)
    {
        if (exe.Length == 0 || exe.Length > MaxPuenteBytes) return false;
        // clave Ed25519 (B, agente de Bitwarden): la firma es una declaración firmada con el SHA-256 de Puente (Ed25519.cs)
        if (Ed25519Firma.LooksLikeSig(sig))
        {
            var h = Ed25519Firma.Sha256Hex(exe);
            return (keys ?? [PublicKey, .. NextKeys]).Any(k => Ed25519Firma.RawFromSpki(k) is { } raw && Ed25519Firma.VerifyHash(h, sig, raw));
        }
        byte[] s;
        try { s = Convert.FromBase64String(sig.Trim()); } catch (FormatException) { return false; }
        foreach (var k in keys ?? [PublicKey, .. NextKeys])
        {
            if (Ed25519Firma.IsEd25519Spki(k)) continue;
            using var ec = System.Security.Cryptography.ECDsa.Create();
            ec.ImportSubjectPublicKeyInfo(Convert.FromBase64String(k), out _);
            if (ec.VerifyData(exe, s, System.Security.Cryptography.HashAlgorithmName.SHA256)) return true;
        }
        return false;
    }

    static Version? FileVer(string path)
    {
        var v = FileVersionInfo.GetVersionInfo(path);
        return v.FileMajorPart + v.FileMinorPart + v.FileBuildPart > 0 ? new Version(v.FileMajorPart, v.FileMinorPart, v.FileBuildPart) : null;
    }

    /// <summary>Puente que sabe borrar también los datos al desinstalar (--purge).</summary>
    internal static readonly Version PurgeSince = new(2, 0, 18);

    /// <summary>
    /// Qué ofrece «Desinstalar» en Configuración: solo en la Vigia instalada en Archivos de programa, con su instalador
    /// en la carpeta. purge = ese instalador ya sabe borrar también los datos.
    /// </summary>
    public static (bool can, bool purge) UninstallInfo() =>
        InstallRoot is not null && File.Exists(PuentePath) ? (true, FileVer(PuentePath) is { } v && v >= PurgeSince) : (false, false);

    /// <summary>
    /// Abre el instalador de la carpeta para quitar Vigia. Ya lo confirmaste en la pantalla (--yes); Vigia corre como
    /// administrador, así que no sale otro UAC. El instalador cierra Vigia, quita la carpeta y, con purge, los datos.
    /// </summary>
    public static string? StartUninstall(bool purge)
    {
        var (can, canPurge) = UninstallInfo();
        if (!can) return "Esta copia de Vigia no está instalada: no hay nada que desinstalar desde aquí.";
        if (purge && !canPurge) return "El instalador de esta versión no sabe borrar los datos. Actualiza Vigia y vuelve a intentarlo.";
        try
        {
            var psi = new ProcessStartInfo(PuentePath) { UseShellExecute = true, WorkingDirectory = Path.GetDirectoryName(PuentePath)! };
            psi.ArgumentList.Add("--uninstall"); psi.ArgumentList.Add("--yes");
            if (purge) psi.ArgumentList.Add("--purge");
            Process.Start(psi)?.Dispose();
            return null;
        }
        catch (System.ComponentModel.Win32Exception) { return "No pude abrir el instalador de Vigia."; }
    }

    /// <summary>Abre Puente para que espere a que Vigia se cierre, la actualice y la vuelva a abrir.</summary>
    public static bool StartPuente(bool repair = false, string? path = null)
    {
        var p = path ?? PuentePath;
        if (!File.Exists(p)) return false;
        try
        {
            // Puente abre sin permisos y pide el de administrador (UAC) él mismo, solo para instalar o reparar
            Process.Start(new ProcessStartInfo(p, $"{(repair ? "--repair" : "--update")} --wait {Environment.ProcessId}")
            { UseShellExecute = true, WorkingDirectory = Path.GetDirectoryName(p)! })?.Dispose();
            return true;
        }
        catch (System.ComponentModel.Win32Exception) { return false; }
    }
}
