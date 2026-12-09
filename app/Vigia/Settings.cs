using System.Text.Json;

namespace Vigia;

/// <summary>Preferencias de Vigia en %LOCALAPPDATA%\Vigia\settings.json.</summary>
public sealed class Settings
{
    /// <summary>«Liberar sola»: encendida al instalar (petición del dueño). La hace el servicio de sensores, sin UAC.</summary>
    public bool MemAuto { get; set; } = true;
    /// <summary>¿Instalar el driver PawnIO para los grados del procesador? null = todavía no se preguntó.</summary>
    public bool? PawnConsent { get; set; }
    public int MemAutoThreshold { get; set; } = 60;
    public int MemAutoIntervalMin { get; set; } = 5;
    /// <summary>Pedir a Windows el reloj más fino (0,5 ms) mientras Vigia está abierta. Encendido al instalar; con batería no.</summary>
    public bool TimerRes { get; set; } = true;
    /// <summary>Mirar al abrir y cada 6 h si hay versión nueva (solo pregunta a GitHub; no descarga nada).</summary>
    public bool UpdateCheck { get; set; } = true;
    /// <summary>Idioma de la interfaz: auto (el de Windows), es, en, pt, fr, de. Puente también lo lee.</summary>
    public string Lang { get; set; } = "auto";
    /// <summary>Cerrar la ventana la deja en la bandeja (en reposo) en vez de salir.</summary>
    public bool TrayOnClose { get; set; } = true;
    /// <summary>El aviso «Vigia sigue aquí» solo sale la primera vez.</summary>
    public bool TrayHintShown { get; set; }
    /// <summary>Protecciones: zonas de Windows que los ajustes no tocan. null = todavía no se eligió (vale lo de fábrica).</summary>
    public List<string>? Protect { get; set; }
    /// <summary>Versión de la licencia aceptada en la primera pantalla (null = aún no).</summary>
    public string? Terms { get; set; }
    /// <summary>«Abrir Vigia al iniciar Windows» ya se encendió de fábrica una vez (petición del dueño: activo por defecto).
    /// Después manda lo que elijas en Configuración: si lo apagas, no vuelve a encenderse solo.</summary>
    public bool AutoStartDefaultDone { get; set; }
    /// <summary>«Datos de uso»: enviar uso y errores anónimos una vez al día. Encendido al instalar (petición del dueño);
    /// se apaga en Configuración y entonces no se cuenta ni se guarda nada. Ver Reportes.cs.</summary>
    public bool Reportes { get; set; } = true;
    /// <summary>Número al azar de esta instalación, para no contar diez veces a la misma persona. No dice quién es.</summary>
    public string? ReportId { get; set; }
    /// <summary>Último día (UTC, aaaa-mm-dd) en que se envió el resumen de uso: así va una vez al día.</summary>
    public string? ReportesEnviado { get; set; }
    /// <summary>Fecha de la elección «No mandar datos» del instalador que ya se aplicó (para aplicarla una sola vez).</summary>
    public string? ReportesInstalador { get; set; }

    // VIGIA_DATA: carpeta de datos aparte, para pruebas sin tocar la del usuario
    // (el ayudante con permisos no lo hace caso: siempre la carpeta de datos de tu cuenta)
    public static string Dir { get; } = !Elevation.InBroker && Environment.GetEnvironmentVariable("VIGIA_DATA") is { Length: > 0 } d ? d
        : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Canal.Carpeta);
    static string FilePath => Path.Combine(Dir, "settings.json");

    public static Settings Load()
    {
        try { return JsonSerializer.Deserialize<Settings>(File.ReadAllText(FilePath), Program.Json) ?? new(); }
        catch { return new(); }
    }

    public void Save()
    {
        Directory.CreateDirectory(Dir);
        File.WriteAllText(FilePath, JsonSerializer.Serialize(this, new JsonSerializerOptions(Program.Json) { WriteIndented = true }));
    }
}
