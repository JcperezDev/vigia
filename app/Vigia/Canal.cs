namespace Vigia;

/// <summary>
/// Canal de la compilación. La versión pública es «publica». «dev» (dotnet publish -p:Canal=dev, tools/dev.sh) es la
/// Vigia de pruebas del PC de desarrollo: convive con la pública sin pisarla (otra carpeta de datos, otro servicio,
/// otro nombre en el inicio de Windows y otra ventana), no busca ni instala actualizaciones, no usa Puente y no lleva
/// firma. tools/release.sh se niega a empaquetar una compilación dev (Vigia.exe --canal).
/// </summary>
public static class Canal
{
#if VIGIA_DEV
    public const bool Dev = true;
    public const string Id = "dev";
    /// <summary>Carpeta en %LOCALAPPDATA% y %PROGRAMDATA%, y sufijo de nombres compartidos con Windows.</summary>
    public const string Carpeta = "VigiaDev";
    public const string Nombre = "Vigia Dev";
#else
    public const bool Dev = false;
    public const string Id = "publica";
    public const string Carpeta = "Vigia";
    public const string Nombre = "Vigia";
#endif

    public static string SelfTest()
    {
        var log = new List<string>();
        void check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        log.Add($"info canal: {Id}");
        check(Dev ? Carpeta == "VigiaDev" : Carpeta == "Vigia", "canal: la carpeta de datos es la de su canal");
        check(Dev ? SensorHost.ServiceName == "VigiaSensoresDev" && SensorHost.MapName == @"Global\VigiaSensoresDev"
                  : SensorHost.ServiceName == "VigiaSensores" && SensorHost.MapName == @"Global\VigiaSensores",
            "canal: el servicio de sensores es el de su canal (dev no lee ni pisa el de la pública)");
        check(Settings.Dir.Contains(Carpeta, StringComparison.OrdinalIgnoreCase) || !string.IsNullOrEmpty(Environment.GetEnvironmentVariable("VIGIA_DATA")),
            "canal: los datos van en la carpeta de su canal");
        check(!Dev || !Updates.UpdatesAllowed, "canal: dev no busca ni instala actualizaciones");
        return string.Join(Environment.NewLine, log);
    }
}
