using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace Vigia;

/// <summary>Un fallo guardado para enviar: ya viene tapado y recortado.</summary>
public sealed record Fallo(string Cuando, string Donde, string Error, string? Pila);

/// <summary>Lo que se cuenta de un día de uso: nada de archivos, carpetas ni nombres.</summary>
public sealed class Uso
{
    public string Desde { get; set; } = DateTime.UtcNow.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    /// <summary>Cuántas veces se abrió Vigia.</summary>
    public int Veces { get; set; }
    public int Minutos { get; set; }
    /// <summary>Pantallas abiertas y cuántas veces (monitor, limpieza…).</summary>
    public Dictionary<string, int> Pantallas { get; set; } = [];
    /// <summary>Funciones usadas y cuántas veces (el nombre del comando de la interfaz).</summary>
    public Dictionary<string, int> Acciones { get; set; } = [];
}

/// <summary>
/// «Datos de uso»: una vez al día Vigia envía qué pantallas y funciones usas, cuánto tiempo la tuviste abierta, tu
/// versión de Windows y la de Vigia; y cuando algo falla, el error. Nunca archivos, carpetas, nombre de usuario ni del
/// PC: todo pasa por <see cref="Limpia"/>. Va encendido al instalar (decisión del dueño) y se apaga en Configuración:
/// apagado no se cuenta ni se guarda nada.
///
/// El destino es una tabla de Supabase (<see cref="Api"/>) con la clave pública de abajo, que SOLO puede insertar: con
/// ella no se puede leer ni borrar lo enviado (comprobado: leer y borrar dan 401). La identifica un número al azar de
/// la instalación, para no contar diez veces a la misma persona; no dice quién es y se puede borrar apagando y
/// volviendo a encender. El canal dev nunca envía.
/// </summary>
public static partial class Reportes
{
    public const string Api = "https://rbmahodjwxdkbcmeanhp.supabase.co/rest/v1/reportes";
    /// <summary>Clave pública (publishable): va dentro de la app a propósito; solo sirve para insertar en la tabla.</summary>
    public const string Clave = "sb_publishable_XJTuor3gSI4wgka7AyNZ-Q_tW_RJ4y4";

    public const int MaxErrores = 20;
    public const int MaxTexto = 1200;
    public const int MaxPila = 1500;
    /// <summary>La tabla rechaza «datos» de 8 KB o más; se corta mucho antes.</summary>
    public const int MaxClaves = 60;

    /// <summary>Lo pone Program al cargar los ajustes y al cambiarlos. Apagado: no se cuenta ni se guarda nada.</summary>
    public static bool Enabled { get; set; }
    /// <summary>Comandos que no son una función que la persona usa (latido, leer/guardar ajustes, contar pantallas).</summary>
    static readonly HashSet<string> NoCuenta = ["pong", "uso", "settingsGet", "settingsSet", "telVista", "_memAuto", "_fpsFinished", "_latFinished", "_pawn"];

    static readonly object Candado = new();
    static DateTime _abierta;
    static string UsoFile => Path.Combine(Settings.Dir, "uso.json");
    static string ErroresFile => Path.Combine(Settings.Dir, "errores.json");

    [GeneratedRegex(@"^[A-Za-z][A-Za-z0-9]{0,39}$")]
    private static partial Regex NombreRx();
    /// <summary>Cualquier ruta de Windows (C:\…, \\servidor\…, %CARPETA%\…) se sustituye entera.</summary>
    [GeneratedRegex(@"[A-Za-z]:\\[^\s""'<>|]*|\\\\[^\s""'<>|]+|%[A-Za-z_]+%\\[^\s""'<>|]*")]
    private static partial Regex RutaRx();

    public static bool On(Settings cfg) => cfg.Reportes && !Canal.Dev;

    // ---------- contar ----------

    public static void Abierta()
    {
        _abierta = DateTime.UtcNow;
        if (!Enabled) return;
        Cambiar(u => u.Veces++);
    }

    public static void Cerrada()
    {
        if (!Enabled || _abierta == default) return;
        var min = (int)Math.Round((DateTime.UtcNow - _abierta).TotalMinutes);
        _abierta = default;
        if (min > 0) Cambiar(u => u.Minutos += Math.Min(min, 24 * 60));
    }

    public static void Pantalla(string? id)
    {
        if (!Enabled || id is null || !NombreRx().IsMatch(id)) return;
        Cambiar(u => Suma(u.Pantallas, id));
    }

    public static void Accion(string? cmd)
    {
        if (!Enabled || cmd is null || !NombreRx().IsMatch(cmd) || NoCuenta.Contains(cmd)) return;
        Cambiar(u => Suma(u.Acciones, cmd));
    }

    static void Suma(Dictionary<string, int> d, string k)
    {
        if (!d.ContainsKey(k) && d.Count >= MaxClaves) return;
        d[k] = d.TryGetValue(k, out var n) ? n + 1 : 1;
    }

    /// <summary>Guarda el fallo para el próximo envío. No abre red ni ventanas: se puede llamar desde un cierre.</summary>
    public static void Error(string donde, Exception? e)
    {
        if (!Enabled || e is null) return;
        try
        {
            var f = new Fallo(DateTime.UtcNow.ToString("s", CultureInfo.InvariantCulture), Limpia(donde, 60),
                              Limpia(e.GetType().Name + ": " + e.Message, MaxTexto), Limpia(e.StackTrace ?? "", MaxPila) is { Length: > 0 } p ? p : null);
            lock (Candado)
            {
                var lista = LeerErrores();
                lista.Add(f);
                if (lista.Count > MaxErrores) lista.RemoveRange(0, lista.Count - MaxErrores);
                Directory.CreateDirectory(Settings.Dir);
                File.WriteAllText(ErroresFile, JsonSerializer.Serialize(lista, Program.Json));
            }
        }
        catch { }
    }

    /// <summary>Tapa el usuario, el PC y cualquier ruta, deja una sola línea y recorta.</summary>
    internal static string Limpia(string? s, int max)
    {
        if (string.IsNullOrEmpty(s)) return "";
        s = SupportReport.Redact(s, Environment.UserName, Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), Environment.MachineName);
        s = RutaRx().Replace(s, "<ruta>");
        return SupportReport.OneLine(s, max);
    }

    // ---------- lo que se envía ----------

    static string Id(Settings cfg)
    {
        if (cfg.ReportId is { Length: 36 }) return cfg.ReportId;
        cfg.ReportId = Guid.NewGuid().ToString();
        try { cfg.Save(); } catch { }
        return cfg.ReportId;
    }

    static string Windows()
    {
        const string k = @"SOFTWARE\Microsoft\Windows NT\CurrentVersion";
        string Reg(string name)
        {
            try { using var r = Registry.LocalMachine.OpenSubKey(k); return (r?.GetValue(name)?.ToString() ?? "").Trim(); }
            catch { return ""; }
        }
        var build = Reg("CurrentBuild");
        var ubr = Reg("UBR");
        var txt = (Environment.OSVersion.Version.Build >= 22000 ? "11" : "10") + (build.Length > 0 ? " " + build : "") + (ubr.Length > 0 ? "." + ubr : "");
        return txt.Length > 40 ? txt[..40] : txt;
    }

    static string Idioma(Settings cfg) =>
        cfg.Lang is { Length: > 0 } l && l != "auto" ? l : CultureInfo.CurrentUICulture.TwoLetterISOLanguageName;

    static object Fila(Settings cfg, string tipo, object datos) => new
    {
        tipo,
        instalacion = Id(cfg),
        version = Updates.Current,
        windows = Windows(),
        idioma = Idioma(cfg),
        datos,
    };

    static object FilaUso(Settings cfg, Uso u) => Fila(cfg, "uso", new
    {
        desde = u.Desde,
        veces = u.Veces,
        minutos = u.Minutos,
        pantallas = u.Pantallas,
        acciones = u.Acciones,
        admin = Elevation.IsAdmin,
    });

    static object FilaError(Settings cfg, Fallo f) => Fila(cfg, "error", new { cuando = f.Cuando, donde = f.Donde, error = f.Error, pila = f.Pila });

    /// <summary>Las filas que se enviarían ahora mismo (uso pendiente + fallos guardados).</summary>
    static List<object> Filas(Settings cfg, out bool conUso)
    {
        var filas = new List<object>();
        foreach (var f in LeerErrores()) filas.Add(FilaError(cfg, f));
        var u = LeerUso();
        conUso = cfg.ReportesEnviado != Hoy && (u.Veces > 0 || u.Minutos > 0 || u.Pantallas.Count > 0 || u.Acciones.Count > 0);
        if (conUso) filas.Add(FilaUso(cfg, u));
        return filas;
    }

    /// <summary>Exactamente lo que sale del PC, palabra por palabra: lo que enseña el botón «Ver».</summary>
    public static string Vista(Settings cfg)
    {
        try
        {
            var filas = Filas(cfg, out _);
            return JsonSerializer.Serialize(filas, new JsonSerializerOptions(Program.Json) { WriteIndented = true });
        }
        catch (Exception e) { return "[]  // no se pudo leer lo pendiente: " + e.GetType().Name; }
    }

    static string Hoy => DateTime.UtcNow.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    /// <summary>Envía lo pendiente. Devuelve una palabra con lo que pasó (para ui.log); nunca lanza.</summary>
    public static async Task<string> EnviarAsync(Settings cfg)
    {
        if (!On(cfg)) return "apagado";
        try
        {
            List<object> filas;
            bool conUso;
            int errores;
            lock (Candado)
            {
                filas = Filas(cfg, out conUso);
                errores = filas.Count - (conUso ? 1 : 0);
            }
            if (filas.Count == 0) return "nada";
            var json = JsonSerializer.Serialize(filas, Program.Json);
            using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(20) };
            http.DefaultRequestHeaders.UserAgent.ParseAdd("Vigia/" + Updates.Current);
            http.DefaultRequestHeaders.TryAddWithoutValidation("apikey", Clave);
            http.DefaultRequestHeaders.TryAddWithoutValidation("Authorization", "Bearer " + Clave);
            http.DefaultRequestHeaders.TryAddWithoutValidation("Prefer", "return=minimal");
            using var res = await http.PostAsync(Api, new StringContent(json, new UTF8Encoding(false), "application/json"));
            if (!res.IsSuccessStatusCode) return "no se pudo (" + (int)res.StatusCode + ")";
            lock (Candado)
            {
                if (errores > 0) QuitarErrores(errores);
                if (conUso) { File.WriteAllText(UsoFile, JsonSerializer.Serialize(new Uso(), Program.Json)); cfg.ReportesEnviado = Hoy; cfg.Save(); }
            }
            return $"enviado ({errores} errores{(conUso ? " + uso" : "")})";
        }
        catch (Exception e) { return "no se pudo (" + e.GetType().Name + ")"; }
    }

    // ---------- archivos ----------

    static Uso LeerUso()
    {
        try
        {
            var u = JsonSerializer.Deserialize<Uso>(File.ReadAllText(UsoFile), Program.Json) ?? new();
            u.Pantallas = Limpiar(u.Pantallas);
            u.Acciones = Limpiar(u.Acciones);
            return u;
        }
        catch { return new(); }
    }

    /// <summary>Lo leído del disco también se revisa: nombres raros o de más, fuera.</summary>
    static Dictionary<string, int> Limpiar(Dictionary<string, int>? d) =>
        (d ?? []).Where(p => NombreRx().IsMatch(p.Key) && p.Value > 0).Take(MaxClaves).ToDictionary(p => p.Key, p => p.Value);

    static void Cambiar(Action<Uso> cambio)
    {
        try
        {
            lock (Candado)
            {
                var u = LeerUso();
                cambio(u);
                Directory.CreateDirectory(Settings.Dir);
                File.WriteAllText(UsoFile, JsonSerializer.Serialize(u, Program.Json));
            }
        }
        catch { }
    }

    static List<Fallo> LeerErrores()
    {
        try
        {
            var l = JsonSerializer.Deserialize<List<Fallo>>(File.ReadAllText(ErroresFile), Program.Json) ?? [];
            return l.Count > MaxErrores ? l.GetRange(l.Count - MaxErrores, MaxErrores) : l;
        }
        catch { return []; }
    }

    static void QuitarErrores(int cuantos)
    {
        try
        {
            var l = LeerErrores();
            l.RemoveRange(0, Math.Min(cuantos, l.Count));
            File.WriteAllText(ErroresFile, JsonSerializer.Serialize(l, Program.Json));
        }
        catch { }
    }

    // ---------- lo que se eligió al instalar ----------

    /// <summary>Lo deja el instalador en %ProgramFiles%\Vigia al instalar por primera vez: {"reportes":false,"fecha":"…"}
    /// si se pulsó «No mandar datos». Solo un administrador lo puede escribir.</summary>
    public const string InstaladorArchivo = "privacidad.json";

    /// <summary>
    /// Aplica a los ajustes lo que se eligió en el instalador. Solo apaga, y una vez por instalación (por su fecha):
    /// si después lo enciendes en Configuración, se queda encendido. Devuelve true si cambió algo.
    /// </summary>
    public static bool AplicaInstalador(Settings cfg, string? json)
    {
        if (json is null || json.Length > 4096) return false;
        try
        {
            using var d = JsonDocument.Parse(json);
            var r = d.RootElement;
            if (r.ValueKind != JsonValueKind.Object || !r.TryGetProperty("reportes", out var on) || on.ValueKind != JsonValueKind.False) return false;
            if (!r.TryGetProperty("fecha", out var f) || f.ValueKind != JsonValueKind.String || f.GetString() is not { Length: > 0 and <= 40 } fecha) return false;
            if (cfg.ReportesInstalador == fecha) return false;
            cfg.Reportes = false;
            cfg.ReportesInstalador = fecha;
            return true;
        }
        catch (JsonException) { return false; }
    }

    /// <summary>Al abrir Vigia instalada: si en el instalador se dijo «No mandar datos», se apaga antes de contar nada.</summary>
    public static void LeeInstalador()
    {
        try
        {
            if (Updates.InstallRoot is not { } root) return;
            var f = new FileInfo(Path.Combine(root, InstaladorArchivo));
            if (!f.Exists || f.Length > 4096) return;
            var cfg = Settings.Load();
            if (!AplicaInstalador(cfg, File.ReadAllText(f.FullName))) return;
            cfg.Save();
            Olvidar();
        }
        catch { }
    }

    /// <summary>Borra lo guardado (al apagar el interruptor): ni cuentas ni fallos esperando.</summary>
    public static void Olvidar()
    {
        try
        {
            lock (Candado)
            {
                foreach (var f in new[] { UsoFile, ErroresFile }) if (File.Exists(f)) File.Delete(f);
            }
        }
        catch { }
    }

    /// <summary>
    /// Prueba de consola: manda UNA fila marcada como prueba al destino real y devuelve lo que contestó el servidor.
    /// Exige VIGIA_DATA (carpeta de datos aparte) para no tocar los datos de nadie, y no mira el canal ni el
    /// interruptor: sirve para comprobar que la tabla acepta lo que la app envía. No se puede lanzar desde la ventana.
    /// </summary>
    public static async Task<string> PruebaEnvioAsync()
    {
        if (Environment.GetEnvironmentVariable("VIGIA_DATA") is not { Length: > 0 })
            return "no: esta prueba exige VIGIA_DATA (una carpeta de datos aparte)";
        var cfg = new Settings { Reportes = true, Lang = "es", ReportId = Guid.NewGuid().ToString() };
        var fila = Fila(cfg, "uso", new { desde = Hoy, veces = 1, minutos = 1, pantallas = new { prueba = 1 }, acciones = new { prueba = 1 }, admin = Elevation.IsAdmin, prueba = true });
        var json = JsonSerializer.Serialize(new[] { fila }, Program.Json);
        try
        {
            using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(20) };
            http.DefaultRequestHeaders.UserAgent.ParseAdd("Vigia/" + Updates.Current);
            http.DefaultRequestHeaders.TryAddWithoutValidation("apikey", Clave);
            http.DefaultRequestHeaders.TryAddWithoutValidation("Authorization", "Bearer " + Clave);
            http.DefaultRequestHeaders.TryAddWithoutValidation("Prefer", "return=minimal");
            using var res = await http.PostAsync(Api, new StringContent(json, new UTF8Encoding(false), "application/json"));
            var cuerpo = (await res.Content.ReadAsStringAsync()).Trim();
            return $"POST {(int)res.StatusCode} {res.StatusCode} · instalacion {cfg.ReportId} · {json.Length} bytes" + (cuerpo.Length > 0 ? " · " + OneLineCorto(cuerpo) : "");
        }
        catch (Exception e) { return "no se pudo (" + e.GetType().Name + "): " + e.Message; }
    }

    static string OneLineCorto(string s) => SupportReport.OneLine(s, 300);

    public static string SelfTest()
    {
        var log = new List<string>();
        void check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        var antes = Enabled;
        // la prueba escribe en los archivos de verdad: se guarda una copia y se devuelve al final, para que
        // nadie pierda sus ajustes ni lo que estaba esperando por pasar el selftest
        var tocados = new[] { Path.Combine(Settings.Dir, "settings.json"), UsoFile, ErroresFile };
        var copia = tocados.Select(f => File.Exists(f) ? File.ReadAllBytes(f) : null).ToArray();
        try
        {
            check(Api.StartsWith("https://", StringComparison.Ordinal) && Clave.StartsWith("sb_publishable_", StringComparison.Ordinal)
                  && !Clave.Contains("service_role", StringComparison.OrdinalIgnoreCase) && Clave.Length < 80,
                  "datos de uso: la clave que va en la app es la pública (solo puede insertar)");
            check(!On(new Settings { Reportes = false }), "datos de uso: apagado en Configuración no envía nada");
            check(Canal.Dev ? !On(new Settings { Reportes = true }) : On(new Settings { Reportes = true }),
                  Canal.Dev ? "datos de uso: el canal dev nunca envía" : "datos de uso: la versión pública envía si está encendido");

            var sucio = $@"No se pudo abrir C:\Users\{Environment.UserName}\AppData\Local\Vigia\x.dll en {Environment.MachineName} (\\casa\compartido\y.txt)";
            var limpio = Limpia(sucio, MaxTexto);
            check(!limpio.Contains(Environment.UserName, StringComparison.OrdinalIgnoreCase) && !limpio.Contains(Environment.MachineName, StringComparison.OrdinalIgnoreCase)
                  && !limpio.Contains(":\\", StringComparison.Ordinal) && !limpio.Contains(@"\\casa", StringComparison.Ordinal) && limpio.Contains("<ruta>", StringComparison.Ordinal),
                  "datos de uso: ni archivos, ni carpetas, ni el nombre del usuario o del PC");
            check(Limpia(new string('x', 5000), MaxTexto).Length <= MaxTexto + 1 && Limpia("a\r\n b", 50) == "a b", "datos de uso: cada texto va en una línea y recortado");
            check(Limpia(null, 10) == "" && Limpia("", 10) == "", "datos de uso: sin texto no falla");

            Enabled = false;
            Olvidar();
            Pantalla("monitor"); Accion("cleanRun"); Abierta();
            check(LeerUso().Pantallas.Count == 0 && LeerUso().Acciones.Count == 0 && LeerUso().Veces == 0 && !File.Exists(UsoFile),
                  "datos de uso: apagado no cuenta ni escribe nada en el disco");
            Enabled = true;
            Pantalla("monitor"); Pantalla("monitor"); Pantalla("no vale"); Pantalla("");
            Accion("cleanRun"); Accion("pong"); Accion("settingsGet");
            var u = LeerUso();
            check(u.Pantallas.Count == 1 && u.Pantallas["monitor"] == 2 && u.Acciones.Count == 1 && u.Acciones.ContainsKey("cleanRun"),
                  "datos de uso: cuenta pantallas y funciones, y no cuenta el latido ni los nombres raros");
            for (int i = 0; i < MaxClaves + 10; i++) Accion("f" + i);
            check(LeerUso().Acciones.Count <= MaxClaves, $"datos de uso: no guarda más de {MaxClaves} funciones distintas");

            Error("prueba", new InvalidOperationException($@"roto en C:\Users\{Environment.UserName}\cosa.txt"));
            var fallos = LeerErrores();
            check(fallos.Count == 1 && fallos[0].Error.StartsWith("InvalidOperationException:", StringComparison.Ordinal)
                  && !fallos[0].Error.Contains(":\\", StringComparison.Ordinal), "datos de uso: guarda el error tapado para enviarlo luego");
            for (int i = 0; i < MaxErrores + 5; i++) Error("prueba", new Exception("n" + i));
            check(LeerErrores().Count == MaxErrores, $"datos de uso: la cola de errores no pasa de {MaxErrores}");

            var cfg = new Settings { Reportes = true, Lang = "es" };
            var vista = Vista(cfg);
            using var doc = JsonDocument.Parse(vista);
            var filas = doc.RootElement.EnumerateArray().ToList();
            check(filas.Count == MaxErrores + 1 && filas.All(f => f.GetProperty("tipo").GetString() is "uso" or "error"),
                  "datos de uso: lo que se ve en «Ver» es la lista de filas que se enviarían");
            var fila = filas[^1];
            check(fila.GetProperty("tipo").GetString() == "uso" && fila.GetProperty("instalacion").GetString()!.Length == 36
                  && fila.GetProperty("version").GetString()!.Length is > 0 and <= 20 && fila.GetProperty("windows").GetString()!.Length <= 40
                  && fila.GetProperty("idioma").GetString() == "es",
                  "datos de uso: cada fila cabe en la tabla (version, windows, idioma)");
            check(filas.All(f => JsonSerializer.Serialize(f.GetProperty("datos")).Length < 8000), "datos de uso: «datos» nunca llega al tope de la tabla (8 KB)");
            check(!vista.Contains(Environment.UserName, StringComparison.OrdinalIgnoreCase) && !vista.Contains(Environment.MachineName, StringComparison.OrdinalIgnoreCase),
                  "datos de uso: en lo que se envía no sale tu nombre de usuario ni el del PC");
            var id1 = cfg.ReportId;
            check(id1 is { Length: 36 } && Guid.TryParse(id1, out _) && Vista(cfg).Contains(id1, StringComparison.Ordinal),
                  "datos de uso: la instalación es un número al azar, el mismo en cada envío");

            Olvidar();
            check(!File.Exists(UsoFile) && !File.Exists(ErroresFile) && Vista(new Settings()) == "[]", "datos de uso: al apagarlo se borra lo que estaba guardado");

            const string noDatos = "{\"reportes\":false,\"fecha\":\"2026-12-09T03:00:00.0000000Z\"}";
            var ins = new Settings { Reportes = true };
            check(AplicaInstalador(ins, noDatos) && !ins.Reportes && ins.ReportesInstalador == "2026-12-09T03:00:00.0000000Z",
                  "datos de uso: «No mandar datos» del instalador lo apaga");
            ins.Reportes = true;
            check(!AplicaInstalador(ins, noDatos) && ins.Reportes, "datos de uso: la elección del instalador se aplica una vez; si luego lo enciendes, se queda encendido");
            check(AplicaInstalador(ins, noDatos.Replace("03:00", "04:00")) && !ins.Reportes, "datos de uso: una instalación nueva con «No mandar datos» lo vuelve a apagar");
            var sigue = new Settings { Reportes = false };
            check(!AplicaInstalador(sigue, "{\"reportes\":true,\"fecha\":\"x\"}") && !sigue.Reportes, "datos de uso: el instalador nunca enciende lo que apagaste");
            var raro = new Settings { Reportes = true };
            check(!AplicaInstalador(raro, "no es json") && !AplicaInstalador(raro, "[]") && !AplicaInstalador(raro, "{\"reportes\":false}")
                  && !AplicaInstalador(raro, null) && raro.Reportes, "datos de uso: un archivo del instalador roto no cambia nada");
        }
        finally
        {
            Enabled = antes;
            Olvidar();
            for (int i = 0; i < tocados.Length; i++)
            {
                try
                {
                    if (copia[i] is null) { if (File.Exists(tocados[i])) File.Delete(tocados[i]); }
                    else File.WriteAllBytes(tocados[i], copia[i]!);
                }
                catch { }
            }
        }
        bool devueltos = true;
        for (int i = 0; i < tocados.Length; i++)
        {
            var ahora = File.Exists(tocados[i]) ? File.ReadAllBytes(tocados[i]) : null;
            if (copia[i] is null ? ahora is not null : ahora is null || !ahora.SequenceEqual(copia[i]!)) devueltos = false;
        }
        check(devueltos, "datos de uso: el selftest deja los ajustes y lo pendiente como estaban");
        return string.Join(Environment.NewLine, log);
    }
}
