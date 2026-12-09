// Vigia de mentira para las pruebas de Puente. --install-check devuelve 0, o 3 si al lado hay un "romper.txt"
// (así se prueba una versión que no arranca). No hace nada más.
// FAKE_VIGIA_SLEEP_MS: tarda en abrir (antivirus revisándola); FAKE_VIGIA_FAIL_ONCE=<archivo>: la primera vez sale con 7 (antivirus que la corta).
if (args.Length > 0 && args[0] == "--install-check")
{
    if (int.TryParse(Environment.GetEnvironmentVariable("FAKE_VIGIA_SLEEP_MS"), out var ms)) Thread.Sleep(ms);
    if (Environment.GetEnvironmentVariable("FAKE_VIGIA_FAIL_ONCE") is { Length: > 0 } once && !File.Exists(once)) { File.WriteAllText(once, "x"); return 7; }
    return File.Exists(Path.Combine(AppContext.BaseDirectory, "romper.txt")) ? 3 : 0;
}
return 0;
